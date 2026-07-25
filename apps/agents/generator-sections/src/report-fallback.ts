// The narrative, written from the run instead of by a model.
//
// The report's authoritative fields have always been code-assembled (assembleReport); this
// supplies the NARRATIVE half too, so the graph produces a complete ComposeReport with no API
// key. That is not a convenience: it is what lets `smoke` drive the real graph end to end
// rather than a shortcut around it, which is the only way the backbone stays tested.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { SmartComposeResult } from "./pipeline";
import type { Narrative } from "./report";
import type { PlanReport } from "./planner/types";
import type { ValidationReport } from "./validate/types";

interface QualityJson {
  pass: boolean;
  failures: string[];
  warnings: string[];
  pages: { n: number; label: string | null; sections: number; fill: number }[];
}

const readQuality = (dir: string | null): QualityJson | null => {
  if (!dir) return null;
  try {
    return JSON.parse(readFileSync(join(dir, "quality.json"), "utf8")) as QualityJson;
  } catch {
    return null;
  }
};

/** kit-front skips are content that MOVED to the cover, not content that is missing. */
const RELOCATION = /kit front/i;

const movedTo = (reason: string): string =>
  /broker strip/i.test(reason) ? "cover broker strip" : /fact grid/i.test(reason) ? "cover fact grid" : "the cover";

function coverageSentence(plan: PlanReport | null): string | null {
  if (!plan) return null;
  const parts: string[] = [];
  for (const s of plan.dataCoverage.split) parts.push(`all ${s.rows} ${s.section} rows placed across ${s.into} sections (nothing trimmed)`);
  for (const t of plan.dataCoverage.trimmed) parts.push(`${t.shown} of ${t.of} ${t.section} shown — ${t.reason}`);
  if (!parts.length && plan.dataCoverage.fullyPlaced.length) {
    parts.push(`${plan.dataCoverage.fullyPlaced.join(", ")} fully placed`);
  }
  return parts.length ? `${parts.join("; ")}.` : null;
}

export interface FallbackInput {
  result: SmartComposeResult | null;
  validation?: ValidationReport | null;
  assumptionLines?: string[];
  repairLines?: string[];
  /** Why there is no result, and whose fault it was. `kind:"record"` is a verdict, not an error. */
  fatal?: { message: string; kind: "record" | "env" | null };
  /** Sources intake could not read, so a run that composed nothing still says what it saw. */
  skippedSources?: { sourceId: string; code: string; reason: string }[];
}

/**
 * One line per placed image: what it is called, where it went, and how that was decided.
 *
 * Grouped by evidence rather than listed per file, because six photographs decided the same way is
 * one fact, and a reader only needs the exceptions spelled out.
 */
function imageNotes(plan: PlanReport | null | undefined): string[] {
  const images = plan?.images ?? [];
  if (!images.length) return [];
  const byEvidence = new Map<string, string[]>();
  for (const image of images) {
    const line = `${image.path} → ${image.section}`;
    byEvidence.set(image.evidence, [...(byEvidence.get(image.evidence) ?? []), line]);
  }
  return [...byEvidence].map(([evidence, lines]) => `images placed by ${evidence}: ${lines.join(", ")}`);
}

/** Build the narrative fields deterministically. assembleReport still overwrites status,
 * timing, paths and every count from the run itself. */
export function deterministicNarrative({
  result,
  validation,
  assumptionLines = [],
  repairLines = [],
  fatal,
  skippedSources = [],
}: FallbackInput): Narrative {
  if (!result) {
    // A pile that yields no valid record is an ANSWER: status fail, and the summary says which field
    // was missing and which sources could not be read. Reserving "error" for the machine's own
    // failures is what makes a non-zero exit code mean something.
    const aboutTheData = fatal?.kind === "record";
    const unread = skippedSources.map((s) => `${s.sourceId} (${s.code})`);
    return {
      status: aboutTheData ? "fail" : "error",
      summary: aboutTheData
        ? `Nothing was composed: ${fatal!.message}.${unread.length ? ` Unread: ${unread.join(", ")}.` : ""} Add a source that names the property, or fix the field named above, and re-run.`
        : fatal
          ? `The run could not complete — ${fatal.message}.`
          : "The run produced no result — nothing was composed.",
      question: null,
      sections: { included: [], skipped: [], relocatedByDesign: [] },
      cover: { kitFront: null, backCover: null, note: null },
      dataNotes: skippedSources.map((s) => `${s.sourceId}: ${s.reason}`),
      repairs: [],
      warnings: [],
      dataCoverageNote: null,
      themeNote: null,
    };
  }

  const plan = result.planReport;
  const quality = readQuality(result.artifactDir);
  const included = [...new Set((plan?.pages ?? []).flatMap((p) => p.sections))];

  const skipped = (plan?.skips ?? [])
    .filter(([, reason]) => !RELOCATION.test(reason))
    .map(([section, reason]) => ({
      section,
      reason,
      enabledBy: reason.match(/add (data\.[^)]+)\)?/i)?.[1] ?? null,
    }));
  const relocatedByDesign = (plan?.skips ?? [])
    .filter(([, reason]) => RELOCATION.test(reason))
    .map(([section, reason]) => ({ section, movedTo: movedTo(reason) }));
  for (const type of plan?.dropped ?? []) {
    skipped.push({ section: type, reason: `dropped — over the page budget for a ${plan?.kind ?? "brochure"}`, enabledBy: null });
  }

  const repairs: string[] = [...repairLines];
  const repairStages = (result.pipeline?.stages ?? []).filter((s) => /^repair \d+$/.test(s.name));
  if (repairStages.length) repairs.push(`${repairStages.length} mechanical plan_repair round(s) after the quality gate`);
  if (result.reflow?.ran) {
    repairs.push(
      `reflow ${result.reflow.kept ? "kept" : "reverted"} — fills ${result.reflow.fillBefore.join("/")} → ${result.reflow.fillAfter.join("/")}${result.reflow.notes.length ? ` · ${result.reflow.notes.join(" · ")}` : ""}`,
    );
  }

  const warnings: string[] = [...(quality?.warnings ?? [])];
  if (plan?.calibrationStale) warnings.push("calibration.json is stale or missing — packing ran on heuristic weights; re-run `pnpm calibrate`");
  if (plan?.facetsStale) warnings.push("facets.json is stale — cohesion scoring may mis-tag new variants; re-run `pnpm facets`");
  for (const note of plan?.mappingNotes ?? []) warnings.push(`DS mapping: ${note}`);
  for (const finding of validation?.findings ?? []) {
    if (finding.severity === "warn") warnings.push(`${finding.kind}: ${finding.detail}`);
  }
  if (result.envHint) warnings.push(result.envHint);

  const verdict = !result.ok ? "could not run" : result.pass ? "passed the quality gate" : "FAILED the quality gate";
  const where = plan ? `a ${plan.kind} for the record on ${result.pipeline?.stages.length ?? 0} stages` : "the run";
  const pageCount = quality?.pages.length ?? plan?.pages.length ?? 0;
  const hardFindings = (validation?.findings ?? []).filter((f) => f.severity === "hard");

  const summary = [
    result.ok
      ? `Composed ${pageCount} page(s) and ${verdict}${result.pipeline ? ` in ${result.pipeline.totalSeconds}s (budget ${result.pipeline.budgetSeconds}s)` : ""}.`
      : `The pipeline ${verdict}: ${result.error ?? "no error given"}.`,
    result.artifactDir ? `Artifact: ${result.artifactDir}.` : null,
    coverageSentence(plan),
    hardFindings.length
      ? `Validation found ${hardFindings.length} hard problem(s): ${hardFindings.map((f) => f.detail).join("; ")}.`
      : validation
        ? "Vision-free validation found no hard problems."
        : null,
    assumptionLines.length ? `Assumptions made instead of pausing: ${assumptionLines.join("; ")}.` : null,
    warnings.length ? `Worth a look: ${warnings[0]}.` : null,
  ]
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ");
  void where;

  return {
    status: !result.ok ? "error" : result.pass ? "pass" : "fail",
    summary,
    question: null,
    sections: { included, skipped, relocatedByDesign },
    cover: {
      kitFront: plan ? plan.kitFront : null,
      backCover: plan ? plan.backCover : null,
      note: plan?.kitFront
        ? "Kit front engaged: photo-top cover with brand header, fact grid and broker strip."
        : plan
          ? "No kit front — the design system's brochure kit did not apply to this run."
          : null,
    },
    // Where each image went and on what evidence. It rides in dataNotes rather than a new report
    // field because it answers the same question those lines answer: "why does the artifact look
    // like this?" — and "the agent guessed from a filename" is the answer worth seeing.
    dataNotes: [...(plan?.dataNotes ?? []), ...imageNotes(plan)],
    repairs,
    warnings,
    dataCoverageNote: coverageSentence(plan),
    themeNote: plan?.theme.note ?? null,
  };
}
