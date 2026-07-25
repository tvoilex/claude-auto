// The deterministic narrative is what a keyless run reports, so it has to be right on its own —
// not "good enough because a model usually rewrites it". The distinctions tested here are the
// ones the old prompt spent paragraphs on: a kit-front skip is content that MOVED, a dropped
// section is content that was CUT, and coverage is a sentence a human can act on.
import { describe, expect, it } from "vitest";
import { deterministicNarrative } from "./report-fallback";
import { composeResultFixture, planReportFixture } from "./test-fixtures";

describe("deterministicNarrative", () => {
  it("separates genuine skips from kit-front relocations", () => {
    const n = deterministicNarrative({ result: composeResultFixture() });
    expect(n.sections.skipped.map((s) => s.section)).toEqual(["map", "financial", "floor"]);
    expect(n.sections.relocatedByDesign).toEqual([{ section: "contact", movedTo: "cover broker strip" }]);
  });

  it("records what data would enable a skipped section", () => {
    const n = deterministicNarrative({ result: composeResultFixture() });
    expect(n.sections.skipped.find((s) => s.section === "map")?.enabledBy).toContain("data.pois");
  });

  it("reports a dropped section as cut for the page budget, not as unsupported", () => {
    const n = deterministicNarrative({ result: composeResultFixture() });
    expect(n.sections.skipped.find((s) => s.section === "floor")?.reason).toMatch(/over the page budget/);
  });

  it("narrates coverage with the split and trim counts", () => {
    const n = deterministicNarrative({ result: composeResultFixture() });
    expect(n.dataCoverageNote).toContain("all 15 availability rows placed across 2 sections (nothing trimmed)");
    expect(n.dataCoverageNote).toContain("6 of 10 facts shown");
    expect(n.summary).toContain("nothing trimmed");
  });

  it("lists the sections that actually made the pages", () => {
    const n = deterministicNarrative({ result: composeResultFixture() });
    expect(n.sections.included).toEqual(["hero", "facts", "contact", "summary", "story", "availability", "gallery"]);
  });

  it("surfaces stale measurement data as a warning with the fix", () => {
    const n = deterministicNarrative({
      result: composeResultFixture({ planReport: planReportFixture({ calibrationStale: true, facetsStale: true }) }),
    });
    expect(n.warnings.join(" ")).toMatch(/calibration\.json is stale.*pnpm calibrate/);
    expect(n.warnings.join(" ")).toMatch(/facets\.json is stale.*pnpm facets/);
  });

  it("reports the reflow outcome with its fill numbers", () => {
    const n = deterministicNarrative({
      result: composeResultFixture({
        reflow: { ran: true, kept: true, fillBefore: [0.52, 0.61], fillAfter: [0.78, 0.74], notes: ["grow applied to gallery/gallery-triptych"] },
      }),
    });
    expect(n.repairs.join(" ")).toContain("reflow kept — fills 0.52/0.61 → 0.78/0.74");
    expect(n.repairs.join(" ")).toContain("grow applied to gallery");
  });

  it("counts mechanical repair rounds from the pipeline stages", () => {
    const base = composeResultFixture();
    const n = deterministicNarrative({
      result: {
        ...base,
        pipeline: {
          ...base.pipeline!,
          stages: [...base.pipeline!.stages, { name: "repair 1", script: "plan_repair.mjs", secs: 0.2, ok: true, exit: 0 }],
        },
      },
    });
    expect(n.repairs.join(" ")).toContain("1 mechanical plan_repair round");
  });

  it("carries the kit-front and back-cover verdicts", () => {
    const n = deterministicNarrative({ result: composeResultFixture() });
    expect(n.cover).toMatchObject({ kitFront: true, backCover: true });
    expect(n.cover.note).toMatch(/Kit front engaged/);
  });

  it("relays a pipeline that could not run, with the reason", () => {
    const n = deterministicNarrative({
      result: composeResultFixture({ ok: false, pass: null, error: "quality gate could not run (no Chrome)", planReport: null }),
    });
    expect(n.status).toBe("error");
    expect(n.summary).toContain("quality gate could not run (no Chrome)");
  });

  it("degrades to an honest error when there is no result at all", () => {
    const n = deterministicNarrative({ result: null });
    expect(n.status).toBe("error");
    expect(n.summary).toMatch(/no result/);
    expect(n.sections.included).toEqual([]);
  });

  it("folds validation findings in: hard ones into the summary, warnings into warnings", () => {
    const n = deterministicNarrative({
      result: composeResultFixture(),
      validation: {
        pass: false,
        score: 12,
        fills: [0.8, 0.4],
        thresholds: { fillMin: 0.45, fillMinSource: "quality_check.mjs", blankRunPx: 220, clipTolPx: 6 },
        commitments: { total: 10, placed: 9, misplaced: 1, missing: 0 },
        findings: [
          { kind: "MISPLACED", severity: "hard", page: 2, sectionIndex: 0, sectionType: "amenities", variant: "amenities-chips", detail: "rent figure sits in amenities", fix: "place-field" },
          { kind: "UNDERFILLED", severity: "warn", page: 5, sectionIndex: null, sectionType: null, variant: null, detail: "p5 is 40% full", fix: "grow-section" },
        ],
      },
    });
    expect(n.summary).toContain("1 hard problem(s)");
    expect(n.summary).toContain("rent figure sits in amenities");
    expect(n.warnings.join(" ")).toContain("UNDERFILLED: p5 is 40% full");
  });

  it("states the assumptions the run made instead of pausing", () => {
    const n = deterministicNarrative({
      result: composeResultFixture(),
      assumptionLines: ["building area: chose 312,000 SF over 314,000 SF"],
    });
    expect(n.summary).toContain("Assumptions made instead of pausing");
    expect(n.summary).toContain("312,000 SF");
  });
});
