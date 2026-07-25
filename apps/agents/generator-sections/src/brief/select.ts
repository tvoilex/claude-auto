// select_content — the content decision the README's TODO called out as missing.
//
// Given the canonical record and the catalog's section vocabulary, decide what matters for THIS
// property: which sections lead, which are left out, which facts and amenities survive a variant's
// capacity, what the headings say, and what the piece commits to placing.
//
// What it emits is a ContentBrief of CONSTRAINTS, deliberately not a plan. Capacity scoring, page
// packing and variant choice stay in code where they are testable and byte-identical across runs —
// so the model decides what the brochure is ABOUT and never how it is laid out.
import { SystemMessage } from "@langchain/core/messages";
import { loadCatalog, roleCapacity } from "../catalog";
import { hasApiKey, makeModel } from "../config";
import { logEvent } from "../log";
import { contentBriefSchema, EMPTY_BRIEF, SECTION_TYPES, type ContentBrief, type SectionType } from "./types";
import { ROW_TARGETS, type FieldTarget } from "../intake/types";

const SELECT_PROMPT = `You choose what a property brochure is ABOUT. You do not lay it out.

You are given the canonical record and the section types available. Decide:

- emphasis: up to 6 section types this property LEADS with, strongest first. Pick from what the
  record can actually support. A property whose story is its rent roll leads with availability; one
  whose story is its location leads with story and map.
- exclude: section types to leave out even though the data would support them, when including them
  would dilute the piece. Say why in notes. Excluding is a real decision — use it sparingly.
- factOrder: fact LABELS in priority order. A variant's fact capacity is small, so this decides
  WHICH facts a reader sees. Use the record's exact labels.
- amenityOrder: same, for amenities.
- copy: headings and connective prose in a professional but plain voice. ONLY copy.* roles. You may
  restate what the record holds; you may NOT introduce a number, date or name that is not in it —
  an invented specific is a hard failure downstream, and derived aggregates ("three suites
  available") are fine when they follow from the record.
- commitments: the fields this brochure PROMISES to place. Every one is audited in the finished
  artifact, so commit to what matters and not to everything: 10-30 is a normal range. Name the
  section each belongs in.
- notes: what you emphasised and what you left out, in a sentence or two each.

Never invent a value. Never choose a variant. Never mention page numbers or layout.`;

export interface SelectDeps {
  choose?: (args: { record: Record<string, unknown>; sections: string[] }) => Promise<ContentBrief>;
}

/** Which section types this record could support at all — the menu, from the record's own shape. */
export function supportedSections(record: Record<string, unknown>): SectionType[] {
  const has = (key: string) => {
    const value = record[key];
    return Array.isArray(value) ? value.length > 0 : typeof value === "string" ? value.trim() !== "" : value != null;
  };
  const financials = record.financials as Record<string, unknown> | undefined;
  const market = record.market as Record<string, unknown> | undefined;
  const images = (record.images as string[] | undefined) ?? [];

  const supported: SectionType[] = [];
  if (has("description")) supported.push("summary");
  if (market && (Array.isArray(market.kpis) || Array.isArray(market.comps) || Array.isArray(market.highlights))) supported.push("market");
  if (financials && (Array.isArray(financials.lines) || Array.isArray(financials.kpis))) supported.push("financial");
  if (((record.tenants as unknown[]) ?? []).length >= 2) supported.push("tenants");
  if (((record.facts as unknown[]) ?? []).length >= 3) supported.push("facts");
  if (((record.amenities as unknown[]) ?? []).length >= 3) supported.push("amenities");
  if (has("locationDescription")) supported.push("story");
  if (images.some((i) => /plan|floor/i.test(i))) supported.push("floor");
  if (((record.availability as unknown[]) ?? []).length > 0) supported.push("availability");
  if (((record.pois as unknown[]) ?? []).length > 0 && images.some((i) => /map/i.test(i))) supported.push("map");
  if (images.length >= 2) supported.push("gallery");
  if (((record.contacts as unknown[]) ?? []).length > 0 || ((record.links as unknown[]) ?? []).length > 0) supported.push("contact");
  if (((record.contents as unknown[]) ?? []).length > 0 || has("legal")) supported.push("divider");
  return supported;
}

/**
 * The deterministic brief: what a careful person would choose without taste.
 *
 * It commits to the record's spine (identity, the headline facts, every suite, the contacts) and
 * orders facts by the same priority the planner has always used. No emphasis, no exclusions, no
 * authored copy — a keyless run should not pretend to editorial judgement it does not have. The
 * value is real anyway: the commitments make the placement audit meaningful.
 */
export function heuristicBrief(record: Record<string, unknown>): ContentBrief {
  const commitments: ContentBrief["commitments"] = [];
  const commit = (target: FieldTarget, key: string | null, section: SectionType, why: string) =>
    commitments.push({ target, key, section, why });

  const supported = new Set(supportedSections(record));
  const rows = (key: string) => ((record[key] as Record<string, unknown>[] | undefined) ?? []);

  if ((record.property as { name?: string })?.name) commit("property.name", null, "summary", "the property's identity");
  // Facts: commit to no more than the catalog can actually SHOW. Committing to eight when the
  // densest facts variant holds six guarantees two audit failures that say nothing about the
  // artifact — the mistake would be in the brief, and the report would blame the brochure.
  const facts = rows("facts").slice(0, maxFactCapacity());
  for (const fact of facts) {
    const label = String(fact.label ?? "");
    if (label) commit("facts", label, supported.has("facts") ? "facts" : "summary", "a headline fact");
  }
  // Every suite: this is the pipeline's headline feature — rows split rather than get trimmed.
  if (supported.has("availability")) {
    for (const row of rows("availability")) {
      const suite = String(row.suite ?? "");
      if (suite) commit("availability", suite, "availability", "an available suite");
    }
  }
  if (supported.has("contact")) {
    for (const row of rows("contacts")) {
      const name = String(row.name ?? "");
      if (name) commit("contacts", name, "contact", "the listing contact");
    }
  }
  if (supported.has("amenities")) {
    for (const value of ((record.amenities as string[] | undefined) ?? []).slice(0, 6)) {
      commit("amenities", value, "amenities", "an amenity worth showing");
    }
  }

  return {
    ...EMPTY_BRIEF,
    factOrder: facts.map((f) => String(f.label ?? "")).filter(Boolean),
    commitments,
    notes: ["brief chosen mechanically (no model): the record's spine, in the planner's own priority order"],
  };
}

/** Choose the brief. Falls back to the mechanical one with no API key. */
export async function selectContent(record: Record<string, unknown>, deps: SelectDeps = {}): Promise<ContentBrief> {
  const floor = heuristicBrief(record);
  const choose = deps.choose ?? (hasApiKey() ? modelChoose : null);
  if (!choose) return floor;

  try {
    const chosen = await choose({ record, sections: supportedSections(record) });
    // The model's brief is validated, then filtered against what the record can actually support:
    // a commitment to a field the record does not hold would become a validation finding about the
    // artifact, when the mistake was in the brief.
    const brief: ContentBrief = contentBriefSchema.parse(chosen);
    const supported = new Set(supportedSections(record));
    const dropped: string[] = [];
    const commitments = brief.commitments.filter((c) => {
      if (!recordHolds(record, c.target, c.key)) {
        dropped.push(`${c.target}${c.key ? ` "${c.key}"` : ""} — the record holds no such value`);
        return false;
      }
      return true;
    });
    for (const line of dropped) logEvent({ event: "brief.commitment_dropped", node: "select_content", level: "warn", message: line });
    return {
      ...brief,
      emphasis: brief.emphasis.filter((t) => supported.has(t)),
      exclude: brief.exclude.filter((t) => supported.has(t)),
      commitments: commitments.length ? commitments : floor.commitments,
      notes: [...brief.notes, ...(dropped.length ? [`dropped ${dropped.length} commitment(s) the record cannot support`] : [])],
    };
  } catch (e) {
    logEvent({
      event: "brief.failed",
      node: "select_content",
      level: "warn",
      message: `select_content failed, using the mechanical brief: ${e instanceof Error ? e.message : String(e)}`,
    });
    return floor;
  }
}

/** The most facts any facts variant can display — the honest ceiling for a fact commitment. */
export function maxFactCapacity(): number {
  const catalog = loadCatalog();
  const def = catalog.byType.facts;
  if (!def) return 6;
  return Math.max(...def.variants.map((v) => roleCapacity(catalog, "facts", v.id, "fact.label")), 1);
}

/** Does the record actually hold what a commitment names? */
export function recordHolds(record: Record<string, unknown>, target: FieldTarget, key: string | null): boolean {
  const node = target.split(".").reduce<unknown>((acc, part) => {
    if (acc == null || typeof acc !== "object") return undefined;
    return (acc as Record<string, unknown>)[part];
  }, record);
  if (node == null) return false;
  if (!ROW_TARGETS.has(target)) return typeof node === "string" ? node.trim() !== "" : true;
  if (!Array.isArray(node) || !node.length) return false;
  if (!key) return true;
  const needle = key.trim().toLowerCase();
  return node.some((row) => {
    if (typeof row === "string") return row.trim().toLowerCase() === needle;
    if (row && typeof row === "object") {
      return Object.values(row as Record<string, unknown>).some((v) => typeof v === "string" && v.trim().toLowerCase() === needle);
    }
    return false;
  });
}

async function modelChoose({ record, sections }: { record: Record<string, unknown>; sections: string[] }): Promise<ContentBrief> {
  const catalog = loadCatalog();
  // The vocabulary, from the catalog itself: what each section type is FOR, in its own words.
  const vocabulary = SECTION_TYPES.filter((type) => sections.includes(type))
    .map((type) => {
      const def = catalog.byType[type];
      return `- ${type}: ${def?.description?.split(". ").slice(-1)[0] ?? def?.label ?? type}`;
    })
    .join("\n");

  // Parsed on the way out, not just typed: withStructuredOutput returns the schema's INPUT shape
  // (every .default() still optional), and the rest of the code relies on a fully-populated brief.
  const raw = await makeModel({ role: "judgement", maxTokens: 8192 })
    .withStructuredOutput(contentBriefSchema)
    .invoke([
      new SystemMessage(SELECT_PROMPT),
      {
        role: "user",
        content: [
          "SECTION TYPES THIS RECORD CAN SUPPORT:",
          vocabulary || "(none — the record is nearly empty)",
          "",
          "THE RECORD:",
          JSON.stringify(record, null, 1).slice(0, 40_000),
        ].join("\n"),
      } as never,
    ]);
  return contentBriefSchema.parse(raw);
}
