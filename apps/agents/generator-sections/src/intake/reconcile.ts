// reconcile — the orchestrator's own step. It never sees raw file content: folded fragments only.
//
// Three jobs:
//   1. IDENTITY. The property is unknown until the files are read, so it is derived: cluster the
//      fragments by candidate identity and take the dominant cluster. Fragments outside it are
//      flagged sources — a stray file about a different asset never merges in silently.
//   2. MERGE. Everything extracted is kept: combined and rolled up where possible (duplicate labels
//      merged, near-identical amenities deduped), typed where it fits, `extras` otherwise. The record
//      is a lossless superset; select_content then decides what THIS brochure places.
//   3. ADJUDICATE. Every conflict the fold raised is decided here, and every decision becomes an
//      Assumption on the report. It NEVER pauses: a best guess plus a visible record of what was
//      chosen and what was rejected beats a run that stops and waits.
import type {
  Assumption,
  Conflict,
  Dossier,
  FieldFragment,
  FieldTarget,
  ImageFacet,
  ProvenanceEntry,
  SkippedSource,
  TriagedSource,
} from "./types";
import { TARGET_FIELDS } from "./types";
import { foldImages } from "./image/fold";

const norm = (s: string) => s.replace(/\s+/g, " ").trim();
const lower = (s: string) => norm(s).toLowerCase();

/** A number inside a string, for rollups and tie-breaks. */
const numeric = (value: string): number | null => {
  const match = value.replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : null;
};

// ------------------------------------------------------------------------------- identity
export interface IdentityCluster {
  name: string;
  address: string | null;
  /** sourceIds that agree on this identity. */
  cluster: string[];
  flagged: { sourceId: string; why: string }[];
}

/** Tokens that identify a property: the distinctive words of a name or a street address. */
const identityTokens = (value: string): Set<string> =>
  new Set(
    lower(value)
      .replace(/[^a-z0-9 ]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !STOP.has(w)),
  );

const STOP = new Set([
  "the", "and", "for", "suite", "floor", "street", "avenue", "road", "drive", "boulevard", "blvd",
  "ave", "st", "rd", "dr", "ste", "unit", "building", "tower", "center", "centre", "plaza", "park",
  "north", "south", "east", "west", "usa", "inc", "llc",
]);

const overlap = (a: Set<string>, b: Set<string>): number => {
  if (!a.size || !b.size) return 0;
  let hits = 0;
  for (const token of a) if (b.has(token)) hits += 1;
  return hits / Math.min(a.size, b.size);
};

/**
 * Could this string be the name of a place?
 *
 * The name is the one field that becomes the cover, the output directory and every heading, so a
 * claim that is obviously not a name should never win by being the only one. Structural debris —
 * `"attributes": {`, `<div class=`, `name=value` — is rejected outright; a real name that happens to
 * contain a bracket is not, because the test is on the SHAPE of the whole string, not on any
 * character being forbidden. Rejecting every candidate leaves the record nameless, which
 * persist_dossier then fails with the field named: an honest failure beats a nonsense cover.
 */
export function plausibleIdentity(value: string): boolean {
  const text = value.trim();
  if (text.length < 2 || text.length > 120) return false;
  if (!/\p{L}/u.test(text)) return false; // no letters at all: a figure, a date, punctuation
  if (/^["'`]|["`]\s*[:=]|[{}[\]<>|]|=>|::/.test(text)) return false; // JSON/markup/code debris
  // One token carrying a dot or an underscore is a field name, not a place: property.name, Name__c.
  if (!/\s/.test(text) && /[._]/.test(text)) return false;
  // A name is words, not a sentence: five commas or a terminal period is a paragraph that leaked in.
  if ((text.match(/,/g)?.length ?? 0) > 4) return false;
  return true;
}

/**
 * Cluster the identity claims and take the dominant one.
 *
 * The consequence, worth stating: the output directory cannot be named before this runs. A run
 * starts under artifacts/<runId>/ and is renamed once identity resolves.
 */
export function resolveIdentity(fragments: FieldFragment[]): IdentityCluster {
  const claims = fragments
    .filter((f) => f.target === "property.name" || f.target === "property.address")
    .map((f) => ({ sourceId: f.sourceId, target: f.target, value: norm(f.values.value ?? ""), confidence: f.confidence }))
    .filter((c) => c.value && plausibleIdentity(c.value));

  if (!claims.length) {
    // No file named the property. Everything still merges — the record just has no name yet, and
    // persist_dossier will fail it against the schema with the field named.
    return { name: "", address: null, cluster: [...new Set(fragments.map((f) => f.sourceId))], flagged: [] };
  }

  // Group name claims by token overlap; the biggest, most confident group wins.
  const nameClaims = claims.filter((c) => c.target === "property.name");
  const groups: { tokens: Set<string>; members: typeof nameClaims }[] = [];
  for (const claim of nameClaims) {
    const tokens = identityTokens(claim.value);
    const hit = groups.find((g) => overlap(g.tokens, tokens) >= 0.5);
    if (hit) {
      hit.members.push(claim);
      for (const token of tokens) hit.tokens.add(token);
    } else groups.push({ tokens, members: [claim] });
  }
  groups.sort((a, b) => b.members.length - a.members.length || confidenceOf(b) - confidenceOf(a));

  const winner = groups[0];
  const name = winner ? winner.members.reduce((best, c) => (c.confidence > best.confidence ? c : best), winner.members[0]!).value : "";
  const winningTokens = winner?.tokens ?? new Set<string>();

  const addressClaim = claims
    .filter((c) => c.target === "property.address")
    .sort((a, b) => b.confidence - a.confidence)
    .find((c) => !winningTokens.size || overlap(identityTokens(c.value), winningTokens) > 0 || true);

  // A source is flagged only when it made an identity claim that does not belong to the winner:
  // silence is not disagreement, and most files never name the property at all.
  const flagged: { sourceId: string; why: string }[] = [];
  const inCluster = new Set<string>();
  for (const claim of nameClaims) {
    const belongs = !winningTokens.size || overlap(identityTokens(claim.value), winningTokens) >= 0.5;
    if (belongs) inCluster.add(claim.sourceId);
    else flagged.push({ sourceId: claim.sourceId, why: `names a different property ("${claim.value}") — excluded from this record` });
  }
  const flaggedIds = new Set(flagged.map((f) => f.sourceId));
  const cluster = [...new Set(fragments.map((f) => f.sourceId))].filter((id) => !flaggedIds.has(id));

  return { name, address: addressClaim?.value ?? null, cluster, flagged };
}

const confidenceOf = (group: { members: { confidence: number }[] }) => Math.max(...group.members.map((m) => m.confidence));

// --------------------------------------------------------------------------------- merge
interface MergeContext {
  provenance: Record<string, ProvenanceEntry>;
  assumptions: Assumption[];
}

/**
 * A slug that is unique across the record, deterministically.
 *
 * Two photographs of the same lobby legitimately produce the same words, and a name is only useful
 * if it identifies one file. Suffixing in path order keeps a re-run stable.
 */
function uniqueSlug(slug: string, path: string, taken: Map<string, string>): string {
  const existing = taken.get(slug);
  if (!existing || existing === path) {
    taken.set(slug, path);
    return slug;
  }
  for (let n = 2; ; n += 1) {
    const candidate = `${slug}-${n}`;
    if (!taken.has(candidate)) {
      taken.set(candidate, path);
      return candidate;
    }
  }
}

/** Build the canonical record from folded fragments. Everything is kept; nothing is reformatted. */
export function mergeRecord(
  fragments: FieldFragment[],
  facets: ImageFacet[],
  identity: IdentityCluster,
  conflicts: Conflict[],
): { record: Record<string, unknown>; provenance: Record<string, ProvenanceEntry>; assumptions: Assumption[] } {
  const ctx: MergeContext = { provenance: {}, assumptions: [] };
  const record: Record<string, unknown> = {};
  const excluded = new Set(identity.flagged.map((f) => f.sourceId));
  const slugsTaken = new Map<string, string>();
  const usable = fragments.filter((f) => !excluded.has(f.sourceId));

  const byTarget = new Map<FieldTarget, FieldFragment[]>();
  for (const fragment of usable) {
    const bucket = byTarget.get(fragment.target);
    if (bucket) bucket.push(fragment);
    else byTarget.set(fragment.target, [fragment]);
  }

  const strongest = (candidates: FieldFragment[]) => candidates.reduce((best, f) => (f.confidence > best.confidence ? f : best), candidates[0]!);
  const note = (path: string, fragment: FieldFragment) => {
    ctx.provenance[path] = { sourceId: fragment.sourceId, confidence: fragment.confidence, authored: false };
  };

  // ---- scalars
  record.property = { name: identity.name };
  if (identity.address) (record.property as Record<string, unknown>).address = identity.address;
  const nameFragment = byTarget.get("property.name")?.[0];
  if (nameFragment) note("property.name", nameFragment);
  const addressFragment = byTarget.get("property.address")?.[0];
  if (addressFragment) note("property.address", addressFragment);

  for (const target of ["description", "locationDescription", "legal"] as const) {
    const candidates = byTarget.get(target);
    if (!candidates?.length) continue;
    // The longest prose wins: a fuller description is more useful than a snippet, and the loser is
    // not lost — it lands in extras below if it says something different.
    const chosen = candidates.reduce((best, f) => ((f.values.value ?? "").length > (best.values.value ?? "").length ? f : best), candidates[0]!);
    record[target] = norm(chosen.values.value ?? "");
    note(target, chosen);
  }

  // ---- row families
  const rowFamily = (target: FieldTarget, keyField: string, path: string) => {
    const candidates = byTarget.get(target);
    if (!candidates?.length) return;
    const fields = TARGET_FIELDS[target] ?? ["value"];
    const rows = new Map<string, Record<string, string>>();
    const sources = new Map<string, FieldFragment>();
    for (const fragment of candidates) {
      const key = lower(fragment.key ?? fragment.values[keyField] ?? JSON.stringify(fragment.values));
      const existing = rows.get(key);
      if (!existing) {
        rows.set(key, pick(fragment.values, fields));
        sources.set(key, fragment);
        continue;
      }
      // Combine: a row named by two sources keeps every column either supplied.
      for (const field of fields) {
        const value = fragment.values[field];
        if (value && !existing[field]) existing[field] = norm(value);
      }
      if (fragment.confidence > (sources.get(key)?.confidence ?? 0)) sources.set(key, fragment);
    }
    const list = [...rows.entries()].map(([key, values], i) => {
      const fragment = sources.get(key)!;
      note(`${path}[${i}]`, fragment);
      return values;
    });
    if (list.length) record[path.split(".")[0]!] = nest(record, path, list);
  };

  rowFamily("facts", "label", "facts");
  rowFamily("availability", "suite", "availability");
  rowFamily("contacts", "name", "contacts");
  rowFamily("pois", "place", "pois");
  rowFamily("tenants", "name", "tenants");
  rowFamily("contents", "label", "contents");
  rowFamily("financials.kpis", "label", "financials.kpis");
  rowFamily("financials.lines", "label", "financials.lines");
  rowFamily("market.kpis", "label", "market.kpis");
  rowFamily("market.comps", "label", "market.comps");
  rowFamily("market.highlights", "title", "market.highlights");

  // ---- string families, deduped on near-identical phrasing
  const stringFamily = (target: FieldTarget, path: string) => {
    const candidates = byTarget.get(target);
    if (!candidates?.length) return;
    const kept: string[] = [];
    const seen = new Set<string>();
    for (const fragment of candidates.sort((a, b) => b.confidence - a.confidence)) {
      const value = norm(fragment.values.value ?? "");
      if (!value) continue;
      const key = lower(value).replace(/[^a-z0-9]/g, "");
      if (seen.has(key)) continue;
      seen.add(key);
      note(`${path}[${kept.length}]`, fragment);
      kept.push(value);
    }
    if (kept.length) record[path] = kept;
  };
  stringFamily("amenities", "amenities");
  stringFamily("links", "links");

  // ---- headings/bodies for the OM blocks
  for (const target of ["financials.heading", "financials.body", "market.heading", "market.body", "market.quote"] as const) {
    const candidates = byTarget.get(target);
    if (!candidates?.length) continue;
    const chosen = strongest(candidates);
    nest(record, target, norm(chosen.values.value ?? ""));
    note(target, chosen);
  }

  // ---- images + facets
  if (facets.length) {
    const usableFacets = facets.filter((f) => !excluded.has(f.sourceId));
    record.images = usableFacets.map((f) => f.path);
    record.imageFacets = usableFacets.map((f) => ({
      path: f.path,
      subject: f.subject,
      orientation: f.orientation,
      cropSafe: f.cropSafe,
      suitability: f.suitability,
      alt: f.alt,
      slug: uniqueSlug(f.slug, f.path, slugsTaken),
      seen: f.seen,
      confidence: f.confidence,
    }));
    // WHICH image can fill WHICH role, ranked — the planner's routing input. Recomputed with
    // foldImages so there is one definition of "best hero": the lane's fold already ranked these,
    // and a second ordering written by hand in the planner would drift from it.
    record.imageRoles = foldImages(usableFacets).ranked;
    usableFacets.forEach((facet, i) => {
      ctx.provenance[`images[${i}]`] = { sourceId: facet.sourceId, confidence: facet.confidence, authored: false };
    });
  }

  // ---- extras: the open bucket. Anything with no typed home lands here rather than vanishing.
  const extras = byTarget.get("extras") ?? [];
  if (extras.length) {
    const rows = extras.map((fragment, i) => {
      note(`extras[${i}]`, fragment);
      return {
        group: fragment.group ?? "Other",
        label: norm(fragment.values.label ?? fragment.key ?? ""),
        value: norm(fragment.values.value ?? ""),
        ...(fragment.values.note ? { note: norm(fragment.values.note) } : {}),
      };
    });
    record.extras = rows.filter((r) => r.label || r.value);
  }

  // ---- rollups: a computed total is worth more than the rows alone, and is not fabrication.
  const availability = record.availability as { area?: string }[] | undefined;
  if (availability && availability.length > 1) {
    let sum = 0;
    let counted = 0;
    for (const row of availability) {
      const n = row.area ? numeric(row.area) : null;
      if (n != null) {
        sum += n;
        counted += 1;
      }
    }
    if (counted > 1) {
      const facts = (record.facts as { label: string; value: string }[] | undefined) ?? [];
      const label = "Total Available Area";
      if (!facts.some((f) => lower(f.label) === lower(label))) {
        facts.push({ label, value: `${sum.toLocaleString("en-US")} SF` });
        record.facts = facts;
        ctx.provenance[`facts[${facts.length - 1}]`] = { sourceId: "computed", confidence: 0.9, authored: false };
        ctx.assumptions.push({
          about: "total available area",
          chose: `${sum.toLocaleString("en-US")} SF`,
          rejected: [],
          because: `summed the ${counted} suite areas — no source stated a total`,
          sources: [...new Set(availability.map(() => "availability"))],
        });
      }
    }
  }

  // ---- adjudicate every conflict the fold raised
  //
  // `chose` is read back OFF THE RECORD, not recomputed. The merge rules above are not all
  // confidence-ranked — the longest prose wins for a description, and row columns are combined
  // rather than picked — so re-deriving a winner here produced assumptions that named a value the
  // record did not actually hold. An assumption that disagrees with the record is worse than none.
  for (const conflict of conflicts) {
    const claims = [...conflict.claims].sort((a, b) => b.confidence - a.confidence || (a.partial ? 1 : -1));
    const settled = valueAt(record, conflict.target, conflict.key);
    const chose = settled ?? claims[0]!.value;
    const rejected = claims.filter((c) => clip(c.value) !== clip(chose)).map((c) => `${clip(c.value)} (${c.sourceId})`);
    const decidedByConfidence = claims.length > 1 && claims[0]!.confidence > claims[1]!.confidence && clip(claims[0]!.value) === clip(chose);
    ctx.assumptions.push({
      about: `${conflict.target}${conflict.key ? ` "${conflict.key}"` : ""}`,
      chose: clip(chose),
      rejected,
      because: decidedByConfidence
        ? `${claims[0]!.sourceId} stated it more definitely (confidence ${claims[0]!.confidence.toFixed(2)} vs ${claims[1]!.confidence.toFixed(2)})`
        : rejected.length
          ? `${claims.length} sources disagreed; kept what the merge settled on and recorded the rest`
          : `${claims.length} sources described it differently; the merge combined them`,
      sources: [...new Set(claims.map((c) => c.sourceId))],
    });
  }

  record.meta = { kind: "brochure", source: "intake" };
  return { record, provenance: ctx.provenance, assumptions: ctx.assumptions };
}

/** Assumptions are read by humans: a 300-character prose dump is not an explanation. */
const clip = (value: string, n = 160) => (value.length > n ? `${value.slice(0, n - 1)}…` : value);

/** What the record ENDED UP with at a target, so an assumption can quote it rather than guess. */
function valueAt(record: Record<string, unknown>, target: FieldTarget, key: string | null): string | null {
  const node = target.split(".").reduce<unknown>((acc, part) => {
    if (acc == null || typeof acc !== "object") return undefined;
    return (acc as Record<string, unknown>)[part];
  }, record);
  if (typeof node === "string") return node;
  if (Array.isArray(node) && key) {
    const needle = lower(key);
    for (const row of node) {
      if (typeof row === "string" && lower(row) === needle) return row;
      if (row && typeof row === "object") {
        const values = Object.values(row as Record<string, unknown>).filter((v): v is string => typeof v === "string");
        if (values.some((v) => lower(v) === needle)) return values.join(" · ");
      }
    }
  }
  return null;
}

const pick = (values: Record<string, string>, fields: readonly string[]): Record<string, string> => {
  const row: Record<string, string> = {};
  for (const field of fields) {
    const value = values[field];
    if (value && norm(value)) row[field] = norm(value);
  }
  return row;
};

/** Set a dotted path on the record, creating intermediate objects. Returns the value set. */
function nest(record: Record<string, unknown>, path: string, value: unknown): unknown {
  const parts = path.split(".");
  if (parts.length === 1) {
    record[parts[0]!] = value;
    return value;
  }
  let node = record;
  for (const part of parts.slice(0, -1)) {
    if (typeof node[part] !== "object" || node[part] === null) node[part] = {};
    node = node[part] as Record<string, unknown>;
  }
  node[parts[parts.length - 1]!] = value;
  return value;
}

// ------------------------------------------------------------------------------- assemble
export function buildDossier(args: {
  fragments: FieldFragment[];
  facets: ImageFacet[];
  conflicts: Conflict[];
  skipped: SkippedSource[];
  triaged: TriagedSource[];
  contributions: Record<string, number>;
  partialSources: Set<string>;
}): { dossier: Dossier; assumptions: Assumption[] } {
  const identity = resolveIdentity([...args.fragments]);
  const { record, provenance, assumptions } = mergeRecord(args.fragments, args.facets, identity, args.conflicts);

  const sources: Dossier["sources"] = args.triaged
    .filter((t) => t.lane !== "skip")
    .map((t) => ({
      sourceId: t.sourceId,
      role: t.role,
      lane: t.lane,
      partial: args.partialSources.has(t.sourceId),
      fragments: args.contributions[t.sourceId] ?? 0,
    }));

  return {
    dossier: {
      record,
      provenance,
      sources,
      skipped: args.skipped,
      identity: { name: identity.name, address: identity.address, cluster: identity.cluster, flagged: identity.flagged },
    },
    assumptions,
  };
}
