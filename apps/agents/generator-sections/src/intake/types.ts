// The intake contracts. Everything that crosses a lane boundary is defined here, once, and
// validated by zod at that boundary — which is what makes the context split real instead of
// conventional. A lane worker's ONLY way to finish is submit_lane_result; free-form prose from
// a worker is never read, so raw page dumps cannot leak into the orchestrator's context.
import { z } from "zod";

// ---------------------------------------------------------------------------- source files
/** What triage sees: the manifest, never the content. */
export const sourceFileSchema = z.object({
  sourceId: z.string().describe("Stable id for this file — its path relative to the upload dir"),
  name: z.string(),
  path: z.string().describe("Absolute path on disk"),
  ext: z.string().describe("Lowercased extension without the dot"),
  bytes: z.number().int().nonnegative(),
  /** A cheap head of the text, present only for text-ish files. Enough to triage, not to extract. */
  head: z.string().max(600).nullable().default(null),
  sha256: z.string().describe("Content hash — the cache key, so the same file is never read twice"),
});
export type SourceFile = z.infer<typeof sourceFileSchema>;

export const ROLES = ["record", "financials", "rentroll", "image", "brand", "noise"] as const;
export const roleSchema = z.enum(ROLES);
export type SourceRole = z.infer<typeof roleSchema>;

export const LANES = ["text", "image", "skip"] as const;
export const laneSchema = z.enum(LANES);
export type Lane = z.infer<typeof laneSchema>;

/** triage's per-file decision. */
export const triagedSourceSchema = z.object({
  sourceId: z.string(),
  role: roleSchema.describe(
    "record = the property record itself · financials = rent roll / opex / pricing · rentroll = a suite or tenant table · image = a photo, map or plan · brand = a style guide (can only SUGGEST a design system) · noise = irrelevant to this property",
  ),
  lane: laneSchema.describe("text = parseable document · image = needs vision · skip = do not read it"),
  why: z.string().max(160).describe("One clause naming what in the manifest decided it"),
});
export type TriagedSource = z.infer<typeof triagedSourceSchema>;

// ------------------------------------------------------------------- canonical destinations
// The controlled vocabulary a fragment can target. Closed on purpose: a lane worker choosing
// a free-form destination would push merge decisions into prose. Anything with no typed home
// goes to `extras`, which is the open bucket — lossless without growing the schema.
export const FIELD_TARGETS = [
  "property.name",
  "property.address",
  "property.geo",
  "description",
  "locationDescription",
  "legal",
  "facts",
  "amenities",
  "availability",
  "contacts",
  "pois",
  "tenants",
  "contents",
  "links",
  "images",
  "financials.heading",
  "financials.body",
  "financials.kpis",
  "financials.lines",
  "market.heading",
  "market.body",
  "market.quote",
  "market.kpis",
  "market.comps",
  "market.highlights",
  "extras",
] as const;
export const fieldTargetSchema = z.enum(FIELD_TARGETS);
export type FieldTarget = z.infer<typeof fieldTargetSchema>;

/** Which targets hold rows (arrays) rather than a single value. */
export const ROW_TARGETS = new Set<FieldTarget>([
  "facts",
  "amenities",
  "availability",
  "contacts",
  "pois",
  "tenants",
  "contents",
  "links",
  "images",
  "financials.kpis",
  "financials.lines",
  "market.kpis",
  "market.comps",
  "market.highlights",
  "extras",
]);

/** The named parts each row target expects. `reconcile` maps these onto data.json verbatim. */
export const TARGET_FIELDS: Partial<Record<FieldTarget, readonly string[]>> = {
  facts: ["label", "value"],
  amenities: ["value"],
  availability: ["suite", "floor", "area", "rent", "status", "use"],
  contacts: ["name", "title", "phone", "email"],
  pois: ["place", "time"],
  tenants: ["name", "area", "note"],
  contents: ["label", "page"],
  links: ["value"],
  images: ["value"],
  "financials.kpis": ["value", "label"],
  "financials.lines": ["label", "value", "note"],
  "market.kpis": ["value", "label"],
  "market.comps": ["label", "value", "note"],
  "market.highlights": ["title", "body"],
  extras: ["label", "value", "note"],
};

// ------------------------------------------------------------------------------- fragments
export const fieldFragmentSchema = z.object({
  target: fieldTargetSchema.describe("Where this belongs in the canonical record"),
  key: z
    .string()
    .nullable()
    .default(null)
    .describe("The row's identity for dedupe/merge — a fact label, a suite number, a contact name. Null for scalars."),
  values: z
    .record(z.string(), z.string())
    .describe(
      'Named parts, VERBATIM from the source. Scalars use {"value":"…"}; rows use the target\'s fields, e.g. availability {"suite":"1200","area":"2,430 SF","rent":"$28.00"}',
    ),
  unit: z.string().nullable().default(null).describe('Unit when the figure has one and it is separable, e.g. "SF", "$/SF/yr"'),
  group: z
    .string()
    .nullable()
    .default(null)
    .describe('For target=extras only: the group label this belongs under, e.g. "Zoning", "Parking ratios"'),
  sourceId: z.string(),
  locator: z.string().nullable().default(null).describe('Where in the source, e.g. "p4", "Rent Roll!B7"'),
  confidence: z.number().min(0).max(1).describe("0.9+ = read straight off a labelled field; 0.5 = inferred from prose"),
});
export type FieldFragment = z.infer<typeof fieldFragmentSchema>;

export const IMAGE_SUITABILITY = ["hero", "gallery", "map", "floorplan", "logo", "portrait", "unusable"] as const;

export const imageFacetSchema = z.object({
  path: z.string().describe("Path of the image, relative to the upload dir"),
  sourceId: z.string(),
  subject: z.string().max(120).describe("What it shows, in a few words — e.g. 'glass office tower from the plaza'"),
  orientation: z.enum(["landscape", "portrait", "square"]),
  cropSafe: z
    .boolean()
    .describe("True when the subject survives an aggressive crop — no critical detail near the edges. Bleed heroes need this."),
  suitability: z.array(z.enum(IMAGE_SUITABILITY)).min(1).describe("Every role this shot could legitimately fill"),
  alt: z.string().max(200).describe("Alt text a screen reader would read"),
  slug: z
    .string()
    .max(48)
    .describe('A filename-safe name for what this shows, kebab-case, no extension — "glass-office-tower-from-plaza"'),
  dedupeKey: z
    .string()
    .describe("Short signature of the shot's content so near-identical frames collapse — same subject + framing = same key"),
  /** Did anything actually LOOK at this image? Stamped by us, never by the worker. */
  seen: z.boolean().default(true),
  confidence: z.number().min(0).max(1),
});
export type ImageFacet = z.infer<typeof imageFacetSchema>;

// ----------------------------------------------------------------------------- error codes
// The machine signal. `code` decides retry policy — never the worker's own advice, since a
// model that always claims "repeatable" would loop forever.
export const ERROR_CODES = [
  "TIMEOUT",
  "RATE_LIMIT",
  "PROVIDER_ERROR",
  "SPAWN_FAILED",
  "ENCRYPTED",
  "CORRUPT",
  "UNSUPPORTED_FORMAT",
  "EMPTY",
  "NOT_RELEVANT",
  "SCHEMA_INVALID",
] as const;
export const errorCodeSchema = z.enum(ERROR_CODES);
export type ErrorCode = z.infer<typeof errorCodeSchema>;

/** Codes worth another attempt. Everything else is a skip recorded in dataNotes. */
export const REPEATABLE_CODES = new Set<ErrorCode>(["TIMEOUT", "RATE_LIMIT", "PROVIDER_ERROR", "SPAWN_FAILED"]);
/** A schema failure is internal: re-prompt the worker, never surface it as a data problem. */
export const isInternalCode = (code: ErrorCode) => code === "SCHEMA_INVALID";

// -------------------------------------------------------------------- the lane return value
// One generic envelope for both lanes, so the orchestrator's fan-in handles one shape.
const laneOkSchema = z.object({
  isError: z.literal(false),
  sourceId: z.string().describe("Which file this describes"),
  fragments: z
    .array(z.union([fieldFragmentSchema, imageFacetSchema]))
    .describe("The structured result. NEVER raw page text — anything without a target/path belongs nowhere."),
  partial: z.boolean().default(false).describe("True when you read some of the source but not all of it"),
  warnings: z.array(z.string().max(200)).default([]),
});

const laneErrSchema = z.object({
  isError: z.literal(true),
  sourceId: z.string(),
  code: errorCodeSchema.describe("The machine signal — this, not `reason`, decides what happens next"),
  reason: z.string().max(300).describe("One line for the report. Never parsed."),
  isRepeatable: z.boolean().describe("Your advice only; the orchestrator's policy and a hard attempt cap decide"),
});

export const laneResultSchema = z.discriminatedUnion("isError", [laneOkSchema, laneErrSchema]);
export type LaneResult = z.infer<typeof laneResultSchema>;
export type LaneOk = z.infer<typeof laneOkSchema>;
export type LaneErr = z.infer<typeof laneErrSchema>;

/** A source that will not contribute — reported in dataNotes, never a failed run by itself. */
export interface SkippedSource {
  sourceId: string;
  code: ErrorCode;
  reason: string;
  attempts: number;
}

/** A disagreement `fold` saw across files and `reconcile` must adjudicate. */
export interface Conflict {
  target: FieldTarget;
  key: string | null;
  /** Every distinct value claimed, with who claimed it. */
  claims: { value: string; sourceId: string; confidence: number; partial: boolean; locator: string | null }[];
}

/** A best guess the run made instead of pausing. Surfaced in the report, every time. */
export interface Assumption {
  about: string;
  chose: string;
  rejected: string[];
  because: string;
  sources: string[];
}

// -------------------------------------------------------------------------- the dossier
/** Per-field provenance: which source, how sure, and whether the agent wrote it. */
export interface ProvenanceEntry {
  sourceId: string;
  confidence: number;
  authored: boolean;
}

/** The canonical record plus everything needed to audit it. `record` is a data.json. */
export interface Dossier {
  /** Where the sources live — becomes the record's baseDir, so relative image paths resolve. */
  uploadDir?: string;
  /** Canonical data.json — validated by lib-spec's rules before it is written. */
  record: Record<string, unknown>;
  /** field path → provenance. Not read by the planner; it makes the audit possible. */
  provenance: Record<string, ProvenanceEntry>;
  sources: { sourceId: string; role: SourceRole; lane: Lane; partial: boolean; fragments: number }[];
  skipped: SkippedSource[];
  /** Identity cluster the record was built from, and what was excluded as a different asset. */
  identity: { name: string; address: string | null; cluster: string[]; flagged: { sourceId: string; why: string }[] };
}
