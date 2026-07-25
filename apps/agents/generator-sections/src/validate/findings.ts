// One scalar for "better".
//
// A repair loop that compares runs on preference oscillates: round 2 fixes fill, round 3 prefers
// the old spacing, and nothing converges. So "better" is a single number, computed in code, and
// the loop keeps the higher-scoring run — the same keep-better rule reflow.ts already applies.
//
// Lower is better. Hard failures dominate warnings by an order of magnitude, so no quantity of
// cosmetic warnings can outweigh one clipped page. Fill variance breaks ties: between two runs
// with identical findings, the one whose pages are evenly filled reads better, and variance
// (not mean) is what distinguishes "every page 70%" from "one page 100% and one 40%".
import type { Finding, ValidationReport } from "./types";

const HARD_WEIGHT = 100;
const WARN_WEIGHT = 4;

/** Per-kind multipliers, for the cases where two findings of the same severity are not equal. */
const KIND_WEIGHT: Partial<Record<Finding["kind"], number>> = {
  FABRICATION: 3, // an invented fact is the worst thing this pipeline can ship
  CLIPPED: 2, // content invisible in print
  MISSING: 1.5,
  MISPLACED: 1.5,
};

export function scoreFindings(findings: Finding[], fills: number[]): number {
  let score = 0;
  for (const finding of findings) {
    const base = finding.severity === "hard" ? HARD_WEIGHT : WARN_WEIGHT;
    score += base * (KIND_WEIGHT[finding.kind] ?? 1);
  }
  score += fillVariance(fills) * 10;
  return +score.toFixed(3);
}

/** Population variance of the content pages' fills; 0 when there is nothing to compare. */
export function fillVariance(fills: number[]): number {
  if (fills.length < 2) return 0;
  const mean = fills.reduce((a, b) => a + b, 0) / fills.length;
  // Rounded: float noise otherwise makes three identical fills score 1.2e-32 instead of 0, which
  // is indistinguishable in a report and just barely distinguishable to keep-better.
  return +(fills.reduce((a, f) => a + (f - mean) ** 2, 0) / fills.length).toFixed(6);
}

export const hardFindings = (findings: Finding[]): Finding[] => findings.filter((f) => f.severity === "hard");

/** Is `next` a genuine improvement on `prev`? Ties count as NO — an equal-scoring rewrite is
 * churn, and churn is how a bounded loop burns its rounds. */
export function isBetter(next: ValidationReport, prev: ValidationReport | null): boolean {
  if (!prev) return true;
  return next.score < prev.score - 1e-6;
}

/** A one-line summary of a validation outcome, for the log and the report. */
export function describeValidation(report: ValidationReport): string {
  const hard = hardFindings(report.findings).length;
  const warn = report.findings.length - hard;
  return `validate: ${report.pass ? "clean" : `${hard} hard`}${warn ? ` · ${warn} warning(s)` : ""} · score ${report.score} · commitments ${report.commitments.placed}/${report.commitments.total}`;
}
