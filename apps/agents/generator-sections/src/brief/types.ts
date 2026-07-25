// The ContentBrief — the missing content-decision step. This is a set of CONSTRAINTS handed to
// the deterministic planner, deliberately not a plan: capacity scoring, page packing and
// variant choice stay in code, where they are testable and byte-identical across runs.
//
// The brief is also the audit target. `commitments` is what validate_artifact checks landed —
// the record is a lossless superset by design, so auditing the whole record would flag every
// field the brochure legitimately did not place. What went unplaced is dataCoverage's job.
import { z } from "zod";
import { fieldTargetSchema } from "../intake/types";

export const SECTION_TYPES = [
  "summary",
  "market",
  "financial",
  "tenants",
  "facts",
  "amenities",
  "story",
  "floor",
  "availability",
  "map",
  "gallery",
  "contact",
  "divider",
] as const;
export const sectionTypeSchema = z.enum(SECTION_TYPES);
export type SectionType = z.infer<typeof sectionTypeSchema>;

export const commitmentSchema = z.object({
  target: fieldTargetSchema.describe("Which canonical field this commits to placing"),
  key: z
    .string()
    .nullable()
    .default(null)
    .describe("For a row family, WHICH row — the fact label, suite number or contact name. Null commits to the family as a whole."),
  section: sectionTypeSchema.describe("The section type it should appear in"),
  why: z.string().max(160).describe("Why this matters for THIS property — one clause"),
});
export type Commitment = z.infer<typeof commitmentSchema>;

export const contentBriefSchema = z.object({
  /** Ordering hint: types named here are kept before anything else when the page budget bites. */
  emphasis: z
    .array(sectionTypeSchema)
    .max(6)
    .default([])
    .describe("Up to 6 section types this property leads with, strongest first"),
  exclude: z
    .array(sectionTypeSchema)
    .default([])
    .describe("Section types to leave out even though the data would support them — say why in `notes`"),
  factOrder: z
    .array(z.string())
    .max(20)
    .default([])
    .describe("Fact LABELS in priority order. The planner trims facts to a variant's capacity from the top of this list."),
  amenityOrder: z.array(z.string()).max(30).default([]).describe("Amenity texts in priority order, same trimming rule"),
  /** Authored copy, allowed ONLY for copy.* roles — enforced downstream, not trusted here. */
  copy: z
    .array(
      z.object({
        section: sectionTypeSchema,
        role: z
          .string()
          .regex(/^copy\.(eyebrow|heading|subhead|body|quote|byline)$/)
          .describe("Must be a copy.* role. Facts, figures, names and addresses come from the record verbatim."),
        text: z.string().max(1200).describe("May restate what the record holds. May NOT introduce a new number, date or name."),
      }),
    )
    .default([])
    .describe("Headings and connective prose in the brand's voice"),
  commitments: z
    .array(commitmentSchema)
    .max(60)
    .default([])
    .describe("The fields this brochure promises to place. Every one is audited in the finished artifact."),
  notes: z.array(z.string().max(240)).default([]).describe("Reasoning worth surfacing: what was emphasised and what was left out"),
});
export type ContentBrief = z.infer<typeof contentBriefSchema>;

/** An empty brief — the deterministic planner's behaviour is unchanged by it. */
export const EMPTY_BRIEF: ContentBrief = {
  emphasis: [],
  exclude: [],
  factOrder: [],
  amenityOrder: [],
  copy: [],
  commitments: [],
  notes: [],
};
