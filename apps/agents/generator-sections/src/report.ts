import { readdirSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import type { SmartComposeResult } from "./pipeline";

// The agent's final answer is a structured ComposeReport (documented in README.md).
// The LLM authors only the NARRATIVE fields below; status/timing/artifact/error and the
// dataCoverage/theme/candidates COUNTS are assembled deterministically from the tool result
// so numbers are never re-derived.

export const narrativeSchema = z.object({
  status: z
    .enum(["pass", "fail", "error", "needs_input"])
    .describe(
      "pass/fail = the pipeline's quality-gate verdict; error = the tool could not run (env/usage/spawn); needs_input = you must ask the user something before composing (e.g. ambiguous hint)",
    ),
  summary: z
    .string()
    .describe("2-4 plain sentences a human reads first: what was composed, verdict, the one thing worth attention"),
  question: z
    .string()
    .nullable()
    .describe("Set ONLY when status=needs_input: the question the user must answer; null otherwise"),
  sections: z.object({
    included: z.array(z.string()).describe('Section types on the pages, e.g. "hero", "facts", "availability"'),
    skipped: z
      .array(
        z.object({
          section: z.string(),
          reason: z.string().describe("Verbatim-close reason from the report's ✗ skipped/dropped line"),
          enabledBy: z
            .string()
            .nullable()
            .describe('What data would enable it, e.g. "data.pois + a map image"; null if not stated'),
        }),
      )
      .describe("Sections the data could not support — genuinely missing content"),
    relocatedByDesign: z
      .array(
        z.object({
          section: z.string(),
          movedTo: z.string().describe('Where the content lives instead, e.g. "cover broker strip"'),
        }),
      )
      .describe("Kit-front skips: content that MOVED to the cover by design, not missing"),
  }),
  cover: z.object({
    kitFront: z.boolean().nullable().describe("Did the kit front-cover anatomy engage? null when no run happened"),
    backCover: z.boolean().nullable().describe("Was the decorative back cover appended? null when no run happened"),
    note: z.string().nullable().describe("Why the kit anatomy did/didn't engage, when the report says"),
  }),
  dataNotes: z
    .array(z.string())
    .describe("Record quirks the planner auto-handled or flagged (duplicate-narrative split, contradictory totals)"),
  repairs: z
    .array(z.string())
    .describe("What auto-repair rounds and packer/reflow moves changed, from the repair/reflow/swap lines"),
  warnings: z.array(z.string()).describe("Remaining warnings worth the user's eyes, e.g. a page under 45% fill or stale calibration"),
  dataCoverageNote: z
    .string()
    .nullable()
    .describe(
      'One sentence narrating the data-coverage outcome, e.g. "all 15 suites placed across two availability sections; 4 of 10 amenities trimmed to the chip grid" — counts come verbatim from the report',
    ),
  themeNote: z.string().nullable().describe("The theme line from the report (tone, preferred structures), null when absent"),
});

export type Narrative = z.infer<typeof narrativeSchema>;

export interface ComposeReport extends Narrative {
  timing: { totalSeconds: number | null; budgetSeconds: number | null; overBudget: boolean | null };
  artifact: {
    dir: string | null;
    html: string | null;
    plan: string | null;
    planReport: string | null;
    previews: string[];
  };
  dataCoverage: {
    fullyPlaced: string[];
    split: { section: string; into: number; rows: number }[];
    trimmed: { section: string; shown: number; of: number; reason: string }[];
  } | null;
  theme: { tone: string; structures: string[]; note: string } | null;
  reflow: { ran: boolean; kept: boolean; fillBefore: number[]; fillAfter: number[] } | null;
  candidates: { count: number; winnerSeed: number; rationale: string } | null;
  error: string | null;
  /** Langfuse trace for this run. A trace nobody can reach from the failure is a trace nobody
   * reads, so it travels with the report as well as with the log. Null when tracing is off. */
  traceId?: string | null;
  /** Path of this run's agent.jsonl — what you open when 3 of 40 files went missing. */
  runLog?: string | null;
  /** The vision-free audit: what it checked, what it found, and the score repair compared on. */
  validation?: {
    pass: boolean;
    score: number;
    fills: number[];
    thresholds: Record<string, number | string>;
    commitments: { total: number; placed: number; misplaced: number; missing: number };
    findings: { kind: string; severity: string; page: number | null; detail: string; fix: string }[];
  } | null;
  /** Best guesses the run made instead of pausing, in full. */
  assumptions?: { about: string; chose: string; rejected: string[]; because: string; sources: string[] }[];
  /** What was read, what was not, and why — the intake half of the story. */
  intake?: {
    sources: { sourceId: string; role: string; lane: string; partial: boolean; fragments: number }[];
    skipped: { sourceId: string; code: string; reason: string; attempts: number }[];
    identity: { name: string; address: string | null; cluster: string[]; flagged: { sourceId: string; why: string }[] } | null;
  } | null;
  /** Token/cost visibility — no budget ceiling does not mean no numbers. */
  usage?: {
    tokens: number;
    costUsd: number | null;
    byNode: Record<string, number>;
    visionCalls: number;
    calls?: number;
    inputTokens?: number;
    outputTokens?: number;
  } | null;
  /** What select_content decided, and what the planner did with it. */
  brief?: {
    emphasis: string[];
    excluded: string[];
    commitments: number;
    authoredLines: number;
    notes: string[];
    outcome: { emphasis: string[]; excluded: string[]; honoured: string[]; ignored: string[]; notes: string[] } | null;
  } | null;
}

function listPreviews(dir: string): string[] {
  try {
    return readdirSync(dir)
      .filter((f) => /^check-p\d+\.png$/.test(f))
      .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]))
      .map((f) => join(dir, f));
  } catch {
    return [];
  }
}

/** Merge the LLM narrative with the authoritative tool result — the code, not the model,
 * decides status, timing, paths, and every count. */
export function assembleReport(narrative: Narrative, toolResult: SmartComposeResult | null): ComposeReport {
  const report: ComposeReport = {
    ...narrative,
    timing: { totalSeconds: null, budgetSeconds: null, overBudget: null },
    artifact: { dir: null, html: null, plan: null, planReport: null, previews: [] },
    dataCoverage: null,
    theme: null,
    reflow: null,
    candidates: null,
    error: null,
  };
  if (!toolResult) return report;

  // needs_input survives a failed run — "which property did you mean?" beats a bare "fail".
  if (!(narrative.status === "needs_input" && narrative.question)) {
    report.status = !toolResult.ok ? "error" : toolResult.pass ? "pass" : "fail";
    report.question = null;
  }
  report.error = toolResult.error ?? null;
  if (toolResult.envHint && !report.warnings.includes(toolResult.envHint)) {
    report.warnings.push(toolResult.envHint);
  }
  if (toolResult.pipeline) {
    const { totalSeconds, budgetSeconds, overBudget } = toolResult.pipeline;
    report.timing = { totalSeconds, budgetSeconds, overBudget };
  }
  if (toolResult.artifactDir) {
    report.artifact = {
      dir: toolResult.artifactDir,
      html: toolResult.htmlPath,
      plan: toolResult.pipeline?.out.plan ?? join(toolResult.artifactDir, "plan.json"),
      planReport: toolResult.pipeline?.out.planReport ?? null,
      previews: listPreviews(toolResult.artifactDir),
    };
  }
  if (toolResult.planReport) {
    report.dataCoverage = toolResult.planReport.dataCoverage;
    report.theme = {
      tone: toolResult.planReport.theme.tone,
      structures: toolResult.planReport.theme.structures,
      note: toolResult.planReport.theme.note,
    };
  }
  if (toolResult.reflow?.ran) {
    const { ran, kept, fillBefore, fillAfter } = toolResult.reflow;
    report.reflow = { ran, kept, fillBefore, fillAfter };
  }
  report.candidates = toolResult.candidates;
  return report;
}
