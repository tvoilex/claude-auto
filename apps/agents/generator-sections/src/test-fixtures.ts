// Shared fixtures: a realistic SmartComposeResult and PlanReport, shaped exactly like the ones
// a real run produces (the numbers below come from an actual Dallas Parkway × CBRE run). Tests
// that need a "run that happened" build from these instead of inventing a fifth partial shape.
import type { SmartComposeResult } from "./pipeline";
import type { PlanReport } from "./planner/types";

export function planReportFixture(overrides: Partial<PlanReport> = {}): PlanReport {
  return {
    seed: 1_581_353_402,
    kind: "brochure",
    theme: {
      tone: "dark-accented",
      structures: ["card-led", "grid"],
      darkBudget: 1,
      note: "dark-accented theme, card-led + grid structures preferred, dark budget 1",
    },
    placed: [
      { type: "hero", variant: "hero-stat", why: "kit front — photo-top cover (1.webp)" },
      { type: "facts", variant: "facts-outline", why: "6 of 10 facts (prioritized, deduped)" },
      { type: "story", variant: "story-magazine-deck", why: "locationDescription, 612 chars" },
      { type: "availability", variant: "availability-table", why: "8 suite(s) — part 1 of 2" },
      { type: "availability", variant: "availability-ledger", why: "7 suite(s) — part 2 of 2" },
      { type: "gallery", variant: "gallery-triptych", why: "3 photos" },
    ],
    skips: [
      ["map", "no pois in data (add data.pois + a map image to enable)"],
      ["contact", "kit front — broker strip on the cover + back-cover team recap"],
      ["financial", "no data.financials (add {heading?, body?, kpis:[{value,label}], lines:[{label,value,note}]})"],
    ],
    dropped: ["floor"],
    dataNotes: ["description and locationDescription were the same text — split it: 3 sentence(s) → summary, 2 → story"],
    mappingNotes: [],
    dataCoverage: {
      fullyPlaced: ["availability", "gallery"],
      split: [{ section: "availability", into: 2, rows: 15 }],
      trimmed: [
        { section: "facts", shown: 6, of: 10, reason: "facts-outline capacity (facts are prioritized highlights, not ledger rows)" },
        { section: "amenities", shown: 6, of: 13, reason: "amenities-badge-wall chip capacity" },
      ],
    },
    pages: [
      { label: "Cover", sections: ["hero", "facts", "contact"], projectedFill: null },
      { sections: ["summary", "facts"], projectedFill: 0.82 },
      { sections: ["story"], projectedFill: 0.71 },
      { sections: ["availability", "availability"], projectedFill: 0.88 },
      { sections: ["gallery"], projectedFill: 0.62 },
    ],
    calibrationStale: false,
    facetsStale: false,
    kitFront: true,
    backCover: true,
    brief: null,
    images: [],
    ...overrides,
  };
}

export function composeResultFixture(overrides: Partial<SmartComposeResult> = {}): SmartComposeResult {
  return {
    ok: true,
    pass: true,
    artifactDir: "/tmp/artifacts/dallas-parkway--cbre--smart",
    htmlPath: "/tmp/artifacts/dallas-parkway--cbre--smart/brochure.html",
    report: "plan: smart brochure (seed 1581353402)\n  result: PASS",
    pipeline: {
      pass: true,
      note: null,
      totalSeconds: 11.74,
      budgetSeconds: 120,
      overBudget: false,
      stages: [
        { name: "normalize", script: "normalize.mjs", secs: 0.13, ok: true, exit: 0 },
        { name: "compose", script: "compose.mjs", secs: 4.68, ok: true, exit: 0 },
        { name: "quality", script: "quality_check.mjs", secs: 0.8, ok: true, exit: 0 },
      ],
      out: {
        data: "/tmp/artifacts/dallas-parkway--cbre--smart/data.json",
        plan: "/tmp/artifacts/dallas-parkway--cbre--smart/plan.json",
        planReport: "/tmp/artifacts/dallas-parkway--cbre--smart/plan-report.json",
        html: "/tmp/artifacts/dallas-parkway--cbre--smart/brochure.html",
        quality: "/tmp/artifacts/dallas-parkway--cbre--smart/quality.json",
      },
    },
    planReport: planReportFixture(),
    reflow: null,
    candidates: null,
    stderrTail: "",
    ...overrides,
  };
}
