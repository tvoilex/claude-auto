// Placement: did every field the brief committed to placing actually land, and land somewhere
// type-appropriate?
//
// "Type-appropriate" is DERIVED, not a hand-written table of forbidden pairings. Two mechanical
// sources, in order:
//
//   1. The plan itself. Where did the planner put this target's OTHER values? A rent figure whose
//      siblings all landed under suite.rent/line.value, sitting alone under amenity.name, is
//      misplaced by the plan's own evidence. This self-calibrates: add a section type or a
//      variant and the expectation follows automatically.
//   2. The catalog's slot roles, matched by NAME against the canonical record's own field names.
//      `availability` rows carry {suite, area, rent, status}; the catalog's `suite` family carries
//      {name, area, rent, status}; three names in common is a correspondence nobody had to write
//      down. This covers the case where a target appears nowhere in the plan.
//
// Authored copy is always an acceptable home: restating a fact in a heading is the point of
// letting the agent write. Whether that copy invented something is a different check
// (fabrication), deliberately not conflated with placement.
import type { Catalog } from "../catalog";
import { ROW_TARGETS, TARGET_FIELDS, type FieldTarget } from "../intake/types";
import type { Commitment } from "../brief/types";
import type { Finding } from "./types";
import { indexByValue, normalizeValue, type PlacedValue } from "./artifact";

/** A plan's content, flattened to (type, role, value) — what the planner intended to place. */
export interface PlannedValue {
  page: number;
  sectionIndex: number;
  sectionType: string;
  variant: string;
  role: string;
  family: string;
  value: string;
}

/** The parts of plan.json this package reads back. `bleed`/`grow` are compose flags and `label`
 * marks the cover, all of which repair has to respect. */
export interface PlanShape {
  pages: {
    label?: string;
    sections: { type: string; variant: string; content: Record<string, unknown>; bleed?: boolean; grow?: boolean }[];
  }[];
}

export function flattenPlan(plan: PlanShape): PlannedValue[] {
  const out: PlannedValue[] = [];
  plan.pages.forEach((page, pageIdx) => {
    page.sections.forEach((section, sectionIndex) => {
      for (const [role, raw] of Object.entries(section.content ?? {})) {
        for (const value of Array.isArray(raw) ? raw : [raw]) {
          if (value == null || value === "") continue;
          out.push({
            page: pageIdx + 1,
            sectionIndex,
            sectionType: section.type,
            variant: section.variant,
            role,
            family: role.split(".")[0] ?? role,
            value: String(value),
          });
        }
      }
    });
  });
  return out;
}

/** Every value the canonical record holds, indexed by normalized text → the targets it belongs
 * to. One string can belong to several (a fact value that is also a hero metric). */
export function indexRecord(record: Record<string, unknown>): Map<string, Set<FieldTarget>> {
  const index = new Map<string, Set<FieldTarget>>();
  const add = (value: unknown, target: FieldTarget) => {
    if (value == null) return;
    const key = normalizeValue(String(value));
    if (!key) return;
    const bucket = index.get(key) ?? new Set<FieldTarget>();
    bucket.add(target);
    index.set(key, bucket);
  };

  const property = record.property as { name?: string; address?: string } | undefined;
  add(property?.name, "property.name");
  add(property?.address, "property.address");
  add(record.description, "description");
  add(record.locationDescription, "locationDescription");
  add(record.legal, "legal");

  const rows = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? (value as Record<string, unknown>[]) : []);
  const scalars = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

  for (const row of rows(record.facts)) for (const f of ["label", "value"]) add(row[f], "facts");
  for (const value of scalars(record.amenities)) add(value, "amenities");
  for (const row of rows(record.availability)) for (const f of TARGET_FIELDS.availability!) add(row[f], "availability");
  for (const row of rows(record.contacts)) for (const f of TARGET_FIELDS.contacts!) add(row[f], "contacts");
  for (const row of rows(record.pois)) for (const f of TARGET_FIELDS.pois!) add(row[f], "pois");
  for (const row of rows(record.tenants)) for (const f of TARGET_FIELDS.tenants!) add(row[f], "tenants");
  for (const row of rows(record.contents)) for (const f of TARGET_FIELDS.contents!) add(row[f], "contents");
  for (const value of scalars(record.links)) add(value, "links");
  for (const value of scalars(record.images)) add(value, "images");

  const financials = record.financials as Record<string, unknown> | undefined;
  if (financials) {
    add(financials.heading, "financials.heading");
    add(financials.body, "financials.body");
    for (const row of rows(financials.kpis)) for (const f of ["value", "label"]) add(row[f], "financials.kpis");
    for (const row of rows(financials.lines)) for (const f of ["label", "value", "note"]) add(row[f], "financials.lines");
  }
  const market = record.market as Record<string, unknown> | undefined;
  if (market) {
    add(market.heading, "market.heading");
    add(market.body, "market.body");
    add(market.quote, "market.quote");
    for (const row of rows(market.kpis)) for (const f of ["value", "label"]) add(row[f], "market.kpis");
    for (const row of rows(market.comps)) for (const f of ["label", "value", "note"]) add(row[f], "market.comps");
    for (const row of rows(market.highlights)) for (const f of ["title", "body"]) add(row[f], "market.highlights");
  }
  for (const row of rows(record.extras)) for (const f of ["label", "value", "note"]) add(row[f], "extras");

  return index;
}

/** Role families the catalog offers, keyed by family → the local names in it. */
function catalogFamilies(catalog: Catalog): Map<string, Set<string>> {
  const families = new Map<string, Set<string>>();
  for (const section of catalog.sections) {
    for (const slot of section.slots) {
      const [family, local] = slot.role.split(".");
      if (!family || !local) continue;
      const bucket = families.get(family) ?? new Set<string>();
      bucket.add(local);
      families.set(family, bucket);
    }
  }
  return families;
}

/**
 * Which role families may legitimately hold a target's values.
 *
 * Source 1 (strongest): where the planner actually put this target's values in THIS plan —
 *                       but only where at least TWO of them landed together. A single placement
 *                       cannot vouch for itself, or the one misplaced rent figure in an amenities
 *                       section would be the very evidence that amenities is a fine home for it.
 * Source 2 (fallback):  catalog families whose local slot names overlap the target's own field
 *                       names by at least two — a correspondence read off both schemas.
 * copy.* is always allowed: authored prose restating a fact is the point.
 */
export function expectedFamilies(
  target: FieldTarget,
  catalog: Catalog,
  planned: PlannedValue[],
  recordIndex: Map<string, Set<FieldTarget>>,
): Set<string> {
  const families = new Set<string>(["copy"]);

  const perFamily = new Map<string, number>();
  for (const value of planned) {
    const targets = recordIndex.get(normalizeValue(value.value));
    if (targets?.has(target)) perFamily.set(value.family, (perFamily.get(value.family) ?? 0) + 1);
  }
  for (const [family, count] of perFamily) if (count >= 2) families.add(family);

  const fields = TARGET_FIELDS[target];
  if (fields) {
    const wanted = new Set(fields.map((f) => f.toLowerCase()));
    for (const [family, locals] of catalogFamilies(catalog)) {
      let overlap = 0;
      for (const local of locals) if (wanted.has(local)) overlap += 1;
      if (overlap >= 2) families.add(family);
    }
  }
  // Scalars have obvious homes and no field names to match on, so name them from the record's
  // own shape rather than leaving the set empty.
  const SCALAR_HOMES: Partial<Record<FieldTarget, string[]>> = {
    "property.name": ["copy"],
    "property.address": ["copy"],
    description: ["copy"],
    locationDescription: ["copy"],
    legal: ["legal", "copy"],
    links: ["cta", "copy"],
    images: ["media"],
    amenities: ["amenity", "highlight", "step"],
    "financials.heading": ["copy"],
    "financials.body": ["copy"],
    "market.heading": ["copy"],
    "market.body": ["copy"],
    "market.quote": ["copy"],
  };
  for (const family of SCALAR_HOMES[target] ?? []) families.add(family);

  return families;
}

export interface PlacementResult {
  findings: Finding[];
  commitments: { total: number; placed: number; misplaced: number; missing: number };
}

/**
 * Audit the brief's commitments against the finished artifact.
 *
 * It audits COMMITMENTS, not the whole record: the record is a lossless superset by design, so
 * auditing every field would flag everything the brochure legitimately chose not to place. What
 * went unplaced is dataCoverage's job to report.
 */
export function auditPlacement(args: {
  catalog: Catalog;
  commitments: Commitment[];
  record: Record<string, unknown>;
  planned: PlannedValue[];
  placed: PlacedValue[];
}): PlacementResult {
  const { catalog, commitments, record, planned, placed } = args;
  const recordIndex = indexRecord(record);
  const placedIndex = indexByValue(placed);
  const findings: Finding[] = [];
  let ok = 0;
  let misplaced = 0;
  let missing = 0;

  for (const commitment of commitments) {
    const wanted = valuesFor(record, commitment);
    if (!wanted.length) {
      // The brief committed to something the record does not hold. That is a brief bug, not an
      // artifact bug, and it must not be silent.
      findings.push({
        kind: "MISSING",
        severity: "warn",
        page: null,
        sectionIndex: null,
        sectionType: commitment.section,
        variant: null,
        detail: `the brief committed to ${commitment.target}${commitment.key ? ` "${commitment.key}"` : ""}, but the record holds no such value`,
        fix: "none",
        field: { target: commitment.target, key: commitment.key, value: "" },
      });
      missing += 1;
      continue;
    }

    const allowed = expectedFamilies(commitment.target, catalog, planned, recordIndex);
    let anyPlaced = false;
    let anyAppropriate = false;
    const wrongHomes: PlacedValue[] = [];

    for (const value of wanted) {
      const hits = placedIndex.get(normalizeValue(value)) ?? [];
      if (hits.length) {
        anyPlaced = true;
        const good = hits.filter((hit) => allowed.has(hit.family));
        if (good.length) anyAppropriate = true;
        else wrongHomes.push(...hits);
        continue;
      }
      // Not placed as a whole slot value — but authored prose that RESTATES it counts. "312,000 SF
      // in the heart of Addison" places the fact; an exact-match-only audit would call it missing
      // and send repair after a field that is already on the page.
      const needle = normalizeValue(value);
      if (needle.length >= 3 && placed.some((p) => p.family === "copy" && normalizeValue(p.value).includes(needle))) {
        anyPlaced = true;
        anyAppropriate = true;
      }
    }

    if (anyAppropriate) {
      ok += 1;
      continue;
    }
    if (anyPlaced) {
      misplaced += 1;
      const worst = wrongHomes[0]!;
      findings.push({
        kind: "MISPLACED",
        severity: "hard",
        page: worst.page,
        sectionIndex: worst.sectionIndex,
        sectionType: worst.sectionType,
        variant: worst.variant,
        detail:
          `${commitment.target}${commitment.key ? ` "${commitment.key}"` : ""} ("${truncate(worst.value)}") appears only in a ` +
          `${worst.sectionType} section under ${worst.role} — that section holds no ${[...allowed].filter((f) => f !== "copy").join("/") || "matching"} slot, ` +
          `so the figure reads as something it is not`,
        fix: "place-field",
        field: { target: commitment.target, key: commitment.key, value: worst.value },
      });
      continue;
    }
    missing += 1;
    findings.push({
      kind: "MISSING",
      severity: "hard",
      page: null,
      sectionIndex: null,
      sectionType: commitment.section,
      variant: null,
      detail: `${commitment.target}${commitment.key ? ` "${commitment.key}"` : ""} was committed to the ${commitment.section} section but appears nowhere in the artifact ("${truncate(wanted[0]!)}")`,
      fix: "place-field",
      field: { target: commitment.target, key: commitment.key, value: wanted[0]! },
    });
  }

  return { findings, commitments: { total: commitments.length, placed: ok, misplaced, missing } };
}

const truncate = (s: string, n = 60) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** The record values a commitment refers to. A keyed commitment narrows to one row. */
export function valuesFor(record: Record<string, unknown>, commitment: Commitment): string[] {
  const { target, key } = commitment;
  const pick = (row: Record<string, unknown>, fields: readonly string[]) =>
    fields.map((f) => row[f]).filter((v): v is string => typeof v === "string" && v.trim() !== "");

  if (!ROW_TARGETS.has(target)) {
    const value = scalarAt(record, target);
    return value ? [value] : [];
  }

  const container = containerFor(record, target);
  if (!Array.isArray(container)) return [];
  const fields = TARGET_FIELDS[target] ?? ["value"];

  if (target === "amenities" || target === "links" || target === "images") {
    const items = container.filter((v): v is string => typeof v === "string");
    return key ? items.filter((v) => normalizeValue(v) === normalizeValue(key)) : items;
  }

  const rows = container as Record<string, unknown>[];
  const matching = key
    ? rows.filter((row) => fields.some((f) => typeof row[f] === "string" && normalizeValue(row[f] as string) === normalizeValue(key)))
    : rows;
  return matching.flatMap((row) => pick(row, fields));
}

function scalarAt(record: Record<string, unknown>, target: FieldTarget): string | null {
  const path = target.split(".");
  let node: unknown = record;
  for (const step of path) {
    if (node == null || typeof node !== "object") return null;
    node = (node as Record<string, unknown>)[step];
  }
  return typeof node === "string" && node.trim() ? node : null;
}

function containerFor(record: Record<string, unknown>, target: FieldTarget): unknown {
  const path = target.split(".");
  let node: unknown = record;
  for (const step of path) {
    if (node == null || typeof node !== "object") return undefined;
    node = (node as Record<string, unknown>)[step];
  }
  return node;
}
