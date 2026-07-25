// The lane boundary, made repairable.
//
// `submit_lane_result` is the contract and it stays strict — reconcile relies on every fragment
// having a target, and the layout relies on `subject`/`alt` being short enough to render. But
// rejection is not the only way to enforce a contract, and it is the most expensive one. A real
// 16-image run lost its floor plan, its site map and a skyline strip because the model wrote a
// 240-character subject for a drawing full of labels and forgot `dedupeKey` — three times, through
// every retry, because a schema violation is not a transient fault and retrying it just repeats it.
//
// Truncating an over-long subject and deriving a missing signature costs nothing anyone can see.
// Dropping the file costs the only floor plan in the pile. So this module repairs what is
// mechanically repairable and leaves the schema to reject only what is genuinely unusable — and it
// NOTES every repair, because a boundary that silently rewrites its input is worse than one that
// rejects it.
//
// One thing it deliberately will NOT repair: a value that is not a string. `{area: 2430}` where the
// source said "2,430 SF" is a figure that has already lost its formatting, and the record's one
// promise is that a number on the page is the number in the file. Such values are dropped, not
// stringified — the mechanical extraction still carries the verbatim row.
import { IMAGE_SUITABILITY, ROW_TARGETS, FIELD_TARGETS, type FieldTarget, type ImageFacet } from "./types";

/** Thrown when even a repaired envelope does not validate. NON-repeatable: a retry repeats it. */
export class SchemaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SchemaError";
  }
}

export interface Coerced {
  args: Record<string, unknown>;
  /** One line per repair, for the envelope's warnings. Empty when the model got it right. */
  notes: string[];
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);

/** Cut to `max` characters on a word boundary. The ellipsis is part of the budget. */
export function clip(value: string, max: number): string {
  const text = value.trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  // The budget may already end exactly at a word boundary — then nothing was broken to back away from.
  if (/\s/.test(text[max - 1] ?? "")) return `${cut.trimEnd()}…`;
  const space = cut.lastIndexOf(" ");
  // Back up to the last whole word, unless that throws away most of the budget on one long token.
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

const clamp01 = (v: unknown, fallback: number): number => (typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback);

/**
 * What a filename alone says an image is for.
 *
 * Shared with the keyless heuristic facet on purpose: this is also the last line when a vision call
 * comes back unusable, and two definitions of "this file is a floor plan" would drift.
 */
export function suitabilityFromName(name: string): ImageFacet["suitability"] {
  const lower = name.toLowerCase();
  if (/\bmap\b|site.?map|location/.test(lower)) return ["map"];
  if (/plan|floor/.test(lower)) return ["floorplan"];
  if (/logo|mark|wordmark/.test(lower)) return ["logo"];
  if (/head.?shot|portrait|team|broker/.test(lower)) return ["portrait"];
  return ["hero", "gallery"];
}

/**
 * A filename-safe name, deterministically. A model may propose anything; this decides what lands.
 *
 * It does NOT decide which section the image goes in — `suitability` does. That separation is the
 * point: encoding a classification into a name and re-parsing it out is how "plan-view-of-the-plaza"
 * becomes a floor plan.
 */
export function slugify(value: string, fallback: string): string {
  const slug = value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\.[a-z0-9]{2,4}$/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .split("-")
    .filter(Boolean)
    .slice(0, 6)
    .join("-")
    .slice(0, 48)
    .replace(/-+$/, "");
  if (slug && /[a-z]/.test(slug)) return slug;
  // An opaque name — "hsjoah12673" — is not a name, and a slug of digits is no better than none.
  // The empty-fallback guard is what stops the recursion: without it, a value and a fallback that
  // both slug to nothing call each other until the stack runs out.
  if (!fallback) return "image";
  return slugify(fallback, "") || "image";
}

const readableName = (name: string): string =>
  name
    .replace(/\.\w+$/, "")
    .replace(/[-_/]+/g, " ")
    .trim();

/** Repair an image lane envelope. `file` supplies what only we can know. */
export function coerceImageArgs(raw: unknown, file: { sourceId: string; name: string; sha256: string }): Coerced {
  const notes: string[] = [];
  const envelope = isObj(raw) ? raw : {};
  // A model that answered with one bare facet, or wrapped it under `facet`, said something usable.
  const facetsIn = asArray(envelope.facets ?? envelope.facet ?? (isObj(envelope) && "subject" in envelope ? envelope : undefined));
  if (!Array.isArray(envelope.facets)) notes.push("the envelope did not carry a `facets` array — read the facet it did return");

  const facets = facetsIn.filter(isObj).map((facet) => {
    const subject = typeof facet.subject === "string" ? facet.subject.trim() : "";
    const alt = typeof facet.alt === "string" ? facet.alt.trim() : "";
    const named = readableName(file.name);

    if (subject && subject.length > 120) notes.push(`subject was ${subject.length} chars — clipped to 120`);
    if (alt && alt.length > 200) notes.push(`alt was ${alt.length} chars — clipped to 200`);
    if (!subject && alt) notes.push("no subject — took the first clause of the alt text");
    if (!subject && !alt) notes.push("neither subject nor alt came back — described from the filename");
    if (typeof facet.dedupeKey !== "string" || !facet.dedupeKey.trim()) notes.push("no dedupeKey — derived one from the file's hash");
    if (typeof facet.slug !== "string" || !facet.slug.trim()) notes.push("no slug — named it from the subject");

    const suitability = asArray(facet.suitability).filter(
      (s): s is ImageFacet["suitability"][number] => typeof s === "string" && (IMAGE_SUITABILITY as readonly string[]).includes(s),
    );
    if (!suitability.length && facet.suitability !== undefined) notes.push("no usable role in `suitability` — inferred from the filename");

    return {
      path: file.sourceId,
      sourceId: file.sourceId,
      subject: clip(subject || alt || named, 120),
      orientation: facet.orientation === "portrait" || facet.orientation === "square" ? facet.orientation : "landscape",
      // Never claim crop-safety we were not told: a bad bleed hero is a ruined cover.
      cropSafe: facet.cropSafe === true,
      suitability: suitability.length ? [...new Set(suitability)] : suitabilityFromName(file.name),
      alt: clip(alt || subject || named, 200),
      slug: slugify(typeof facet.slug === "string" && facet.slug.trim() ? facet.slug : subject || alt, file.name),
      dedupeKey: typeof facet.dedupeKey === "string" && facet.dedupeKey.trim() ? facet.dedupeKey.trim() : `file:${file.sha256.slice(0, 12)}`,
      // A reply from the vision model means the image WAS looked at. Not the model's to claim.
      seen: true,
      confidence: clamp01(facet.confidence, 0.6),
    };
  });

  return {
    args: {
      sourceId: file.sourceId,
      facets,
      partial: envelope.partial === true,
      warnings: asArray(envelope.warnings)
        .filter((w): w is string => typeof w === "string")
        .map((w) => clip(w, 200)),
    },
    notes,
  };
}

const TARGETS = new Set<string>(FIELD_TARGETS);

/** Repair a text lane envelope. */
export function coerceTextArgs(raw: unknown, file: { sourceId: string }): Coerced {
  const notes: string[] = [];
  const envelope = isObj(raw) ? raw : {};
  const fragmentsIn = asArray(envelope.fragments ?? envelope.fragment);
  if (!Array.isArray(envelope.fragments)) notes.push("the envelope did not carry a `fragments` array — read what it did return");

  const fragments: Record<string, unknown>[] = [];
  for (const raw of fragmentsIn) {
    if (!isObj(raw)) continue;

    // Values must be strings, verbatim. A number here has already lost the source's formatting, so
    // it is dropped rather than stringified — the mechanical floor still has the real row.
    const values: Record<string, string> = {};
    let dropped = 0;
    for (const [key, value] of Object.entries(isObj(raw.values) ? raw.values : {})) {
      if (typeof value === "string" && value.trim()) values[key] = value;
      else if (value !== undefined && value !== null && value !== "") dropped += 1;
    }
    if (dropped) notes.push(`${dropped} value(s) came back as something other than a string — dropped rather than reformatted`);
    if (!Object.keys(values).length) continue;

    // An unrecognised target is not a reason to lose the fact: extras is the lossless bucket, and
    // the model's own word for it becomes the group label.
    let target = typeof raw.target === "string" && TARGETS.has(raw.target) ? (raw.target as FieldTarget) : null;
    let group = typeof raw.group === "string" && raw.group.trim() ? raw.group.trim() : null;
    if (!target) {
      const wanted = typeof raw.target === "string" ? raw.target : "no target";
      notes.push(`"${wanted}" is not a target — filed under extras`);
      group = group ?? (typeof raw.target === "string" ? raw.target.replace(/[._]+/g, " ") : "Other");
      target = "extras";
    }
    // A row target needs its row fields; a scalar target needs {value}. A row that arrived as a bare
    // {value} has nothing to merge on, so it goes to extras rather than becoming a nameless row.
    if (ROW_TARGETS.has(target) && target !== "extras" && Object.keys(values).length === 1 && values.value !== undefined) {
      notes.push(`${target} arrived as a bare value with no row fields — filed under extras`);
      group = group ?? target;
      target = "extras";
      values.label = values.label ?? "";
    }

    fragments.push({
      target,
      key: typeof raw.key === "string" && raw.key.trim() ? raw.key.trim() : null,
      values,
      unit: typeof raw.unit === "string" && raw.unit.trim() ? raw.unit.trim() : null,
      group,
      sourceId: file.sourceId, // re-stamped by the worker too; never the model's to choose
      locator: typeof raw.locator === "string" && raw.locator.trim() ? raw.locator.trim() : null,
      confidence: clamp01(raw.confidence, 0.6),
    });
  }

  return {
    args: {
      sourceId: file.sourceId,
      fragments,
      partial: envelope.partial === true,
      warnings: asArray(envelope.warnings)
        .filter((w): w is string => typeof w === "string")
        .map((w) => clip(w, 200)),
    },
    notes: [...new Set(notes)],
  };
}
