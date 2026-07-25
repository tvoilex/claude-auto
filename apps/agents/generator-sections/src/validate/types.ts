// What the vision-free audit returns. A Finding is machine-actionable on purpose: `fix` is
// what the repair node turns into a diff, so a finding nobody can act on is a bug in the
// finding, not a hard case for the model.
import { z } from "zod";

export const FINDING_KINDS = [
  "MISPLACED", //   a committed field landed in a type-inappropriate section
  "MISSING", //     a committed field is nowhere in the artifact
  "CLIPPED", //     content extends past the page bottom (print-invisible)
  "UNDERFILLED", // page fill under quality_check's own floor
  "BLANK_RUN", //   a contiguous vertical hole big enough to read as broken
  "ORPHAN_HEAD", // a heading with no content under it on the page
  "BROKEN_IMAGE", //a src the browser could not load
  "EMPTY_PAGE", //  a page with no sections that is not furniture
  "FABRICATION", // authored copy introduced a specific that is nowhere in the record
] as const;
export const findingKindSchema = z.enum(FINDING_KINDS);
export type FindingKind = z.infer<typeof findingKindSchema>;

export const SEVERITIES = ["hard", "warn"] as const;
export type Severity = (typeof SEVERITIES)[number];

/** The moves repair is allowed to make. Anything outside this list is not a repair. */
export const FIX_HINTS = [
  "swap-variant", //  same type, a variant with more/less capacity
  "move-section", //  same content, a different page
  "split-rows", //    one data section becomes two "(continued)" sections
  "grow-section", //  let a media section absorb the page's free height
  "drop-lowvalue", // shed a low-value fact to fix a clipped page (recorded, never silent)
  "place-field", //   a committed field is missing — put it somewhere type-appropriate
  "rewrite-copy", //  authored copy must lose an invented specific
  "none", //          real, but nothing mechanical will fix it
] as const;
export const fixHintSchema = z.enum(FIX_HINTS);
export type FixHint = z.infer<typeof fixHintSchema>;

export interface Finding {
  kind: FindingKind;
  severity: Severity;
  /** 1-based page, or null when the finding is about the record rather than a page. */
  page: number | null;
  /** Section index on that page, when the finding is about one section. */
  sectionIndex: number | null;
  sectionType: string | null;
  variant: string | null;
  /** Human sentence — goes into the report verbatim. */
  detail: string;
  /** What repair should try. */
  fix: FixHint;
  /** The field this is about, for MISPLACED/MISSING/FABRICATION. */
  field?: { target: string; key: string | null; value: string };
  /** Measured numbers behind the finding, for the score and the report. */
  measured?: Record<string, number>;
}

export interface ValidationReport {
  /** No hard findings. Warnings are allowed — same ok-vs-pass split as the pipeline. */
  pass: boolean;
  findings: Finding[];
  /** Lower is better. The single scalar the repair loop compares runs on. */
  score: number;
  /** Per-page fill as measured, for the report and the UI. */
  fills: number[];
  /** Every threshold this audit used, and where it came from — so a reader can check drift. */
  thresholds: { fillMin: number; fillMinSource: string; blankRunPx: number; clipTolPx: number };
  /** Placement coverage: what the brief committed to, and how much of it landed. */
  commitments: { total: number; placed: number; misplaced: number; missing: number };
}
