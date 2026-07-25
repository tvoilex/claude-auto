// validate_artifact's implementation: read the finished artifact back and prove the piece is what
// the plan promised — with NO vision.
//
// Inputs, all already on disk next to the brochure:
//   brochure.html   the self-describing artifact (compose leaves data-role markers on every slot)
//   plan.json       what was meant to be placed, and where
//   data.json       the canonical record, for the fabrication corpus and commitment lookup
//   quality.json    Chrome's measurements: fill, clipping, broken images
//   sections.json   Chrome's per-section boxes, for contiguous blank runs (measured on demand)
//
// Chrome is a measuring instrument here, not a pair of eyes: the audit reads numbers and markers.
// "No vision" means no model looks at a picture, not that geometry is guessed.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { loadCatalog } from "../catalog";
import { MEASURE_SECTIONS_MJS } from "../config";
import { EMPTY_BRIEF, type ContentBrief } from "../brief/types";
import { logEvent } from "../log";
import { runNode } from "../spawn";
import { normalizeValue, readArtifact } from "./artifact";
import { auditFabrication } from "./fabrication";
import { describeValidation, hardFindings, scoreFindings } from "./findings";
import { auditPlacement, flattenPlan, indexRecord, type PlanShape } from "./placement";
import type { Finding, ValidationReport } from "./types";
import { BLANK_RUN_PX, auditGeometry, readClipTol, readFillMin, type QualityJson, type SectionsJson } from "./whitespace";

export interface ValidateInput {
  /** The run's output directory — everything the audit reads lives here. */
  artifactDir: string;
  /** The brief whose commitments are audited. Absent → commitments are derived from the plan. */
  brief?: ContentBrief | null;
  /** Skip the section measurement (blank runs) when Chrome is unavailable. */
  measure?: boolean;
}

const readJson = <T>(path: string): T | null => {
  try {
    return JSON.parse(readFileSync(path, "utf8")) as T;
  } catch {
    return null;
  }
};

/**
 * When there is no brief (phases before select_content, or a plan re-run), the commitments are
 * derived from the plan: every data-bearing value the planner placed is something the artifact is
 * expected to show. That keeps the audit meaningful without a brief, and makes the brief's arrival
 * a narrowing of scope rather than a switch being turned on.
 */
export function commitmentsFromPlan(plan: PlanShape, record: Record<string, unknown>): ContentBrief["commitments"] {
  const recordIndex = indexRecord(record);
  const seen = new Set<string>();
  const commitments: ContentBrief["commitments"] = [];
  for (const value of flattenPlan(plan)) {
    if (value.family === "copy" || value.family === "media" || value.family === "cta") continue;
    const targets = recordIndex.get(normalizeValue(value.value));
    if (!targets) continue;
    for (const target of targets) {
      const key = `${target}·${value.value}`;
      if (seen.has(key)) continue;
      seen.add(key);
      commitments.push({
        target,
        key: value.value,
        section: value.sectionType as ContentBrief["commitments"][number]["section"],
        why: "placed by the planner",
      });
    }
  }
  return commitments;
}

export async function validateArtifact(input: ValidateInput): Promise<ValidationReport> {
  const { artifactDir } = input;
  const htmlPath = join(artifactDir, "brochure.html");
  const planPath = join(artifactDir, "plan.json");
  const dataPath = join(artifactDir, "data.json");
  const qualityPath = join(artifactDir, "quality.json");
  const sectionsPath = join(artifactDir, "sections.json");

  const catalog = loadCatalog();
  const plan = readJson<PlanShape>(planPath);
  const record = readJson<Record<string, unknown>>(dataPath) ?? {};
  const quality = readJson<QualityJson>(qualityPath);

  const fillMin = readFillMin();
  const thresholds = {
    fillMin: fillMin.value,
    fillMinSource: fillMin.source,
    blankRunPx: BLANK_RUN_PX,
    clipTolPx: readClipTol(),
  };

  if (!existsSync(htmlPath) || !plan || !quality) {
    const missing = [!existsSync(htmlPath) && "brochure.html", !plan && "plan.json", !quality && "quality.json"].filter(Boolean);
    const findings: Finding[] = [
      {
        kind: "MISSING",
        severity: "hard",
        page: null,
        sectionIndex: null,
        sectionType: null,
        variant: null,
        detail: `cannot audit this run — ${missing.join(", ")} not readable in ${artifactDir}`,
        fix: "none",
      },
    ];
    return {
      pass: false,
      findings,
      score: scoreFindings(findings, []),
      fills: [],
      thresholds,
      commitments: { total: 0, placed: 0, misplaced: 0, missing: 0 },
    };
  }

  // Per-section geometry: only measure_sections has it, and only Chrome can produce it.
  //
  // Re-measured on EVERY audit, never reused. A repair round recomposes the artifact, so a cached
  // sections.json describes the previous one — which showed up as a repaired page still being
  // reported with the 300px hole its grow had just closed. A ~0.5s Chrome spawn is worth strictly
  // more than that: the whole point of the audit is to describe the artifact that exists now.
  // measure:false is the no-Chrome path (unit tests, environments without a browser): it uses
  // whatever geometry is already on disk and simply skips blank-run detection when there is none.
  let sections: SectionsJson | null = null;
  if (input.measure === false) {
    sections = readJson<SectionsJson>(sectionsPath);
  } else {
    const measured = await runNode(MEASURE_SECTIONS_MJS, [htmlPath, "--json", sectionsPath]);
    if (measured.code === 0) sections = readJson<SectionsJson>(sectionsPath);
    else {
      logEvent({
        event: "validate.measure_failed",
        node: "validate",
        level: "warn",
        message: `section measurement unavailable (exit ${measured.code}) — blank-run detection skipped for this run`,
      });
    }
  }

  const artifact = readArtifact(htmlPath);
  const planned = flattenPlan(plan);
  // Precedence matters: the run's own brief, then the one RECORDED IN THE PLAN, then plan-derived.
  // The middle step is what makes "the brief is recorded into plan.json" mean something — without
  // it, a planPath re-run audited a different (larger, plan-derived) set of commitments and could
  // report PASS on the very artifact the original run had just failed.
  const recorded = (plan as PlanShape & { brief?: ContentBrief }).brief;
  const brief = input.brief ?? recorded ?? EMPTY_BRIEF;
  const commitments = brief.commitments.length ? brief.commitments : commitmentsFromPlan(plan, record);

  const placement = auditPlacement({ catalog, commitments, record, planned, placed: artifact.values });
  const geometry = auditGeometry({ quality, sections, pages: artifact.pages });
  const authoredRoles = brief.copy.length ? new Set(brief.copy.map((c) => `${c.section}.${c.role}`)) : undefined;
  const fabrication = auditFabrication({ record, planned, ...(authoredRoles ? { authoredRoles } : {}) });

  const findings = [...placement.findings, ...geometry.findings, ...fabrication];
  const report: ValidationReport = {
    pass: hardFindings(findings).length === 0,
    findings,
    score: scoreFindings(findings, geometry.fills),
    fills: geometry.fills,
    thresholds,
    commitments: placement.commitments,
  };
  logEvent({
    event: "validate.done",
    node: "validate",
    message: describeValidation(report),
    pass: report.pass,
    score: report.score,
    findings: findings.length,
  });
  return report;
}
