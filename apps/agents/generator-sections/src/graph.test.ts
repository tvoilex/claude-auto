// The backbone, with compose stubbed. What matters here is the SHAPE: a run that cannot resolve
// arguments still produces a structured report instead of throwing, the authoritative fields come
// from the run rather than the narrative, and the whole graph completes with no API key.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MAX_REPAIR_ROUNDS, buildGraph, initialState } from "./graph";
import { RunLog, withRunLog } from "./log";
import { composeResultFixture } from "./test-fixtures";
import type { Finding, ValidationReport } from "./validate/types";

/** A clean audit — the default, so a test only says what it is actually about. */
const cleanValidation = (): ValidationReport => ({
  pass: true,
  findings: [],
  score: 0,
  fills: [0.8, 0.82],
  thresholds: { fillMin: 0.45, fillMinSource: "test", blankRunPx: 216, clipTolPx: 6 },
  commitments: { total: 4, placed: 4, misplaced: 0, missing: 0 },
});

const hardFinding = (detail: string): Finding => ({
  kind: "CLIPPED",
  severity: "hard",
  page: 2,
  sectionIndex: 0,
  sectionType: "facts",
  variant: "facts-table",
  detail,
  fix: "swap-variant",
});

const failingValidation = (score: number, detail = "p2 is clipped"): ValidationReport => ({
  ...cleanValidation(),
  pass: false,
  findings: [hardFinding(detail)],
  score,
});

const runGraph = async (request: string, deps: Parameters<typeof buildGraph>[0]) => {
  // Every graph test stubs the I/O: compose and validate both touch the filesystem, and the shape
  // of the backbone is what is under test here, not the pipeline.
  const app = buildGraph({ validate: async () => cleanValidation(), measure: false, ...deps });
  const log = new RunLog("test-run");
  return withRunLog(log, () => app.invoke(initialState(request, "test-run")));
};

describe("the graph backbone", () => {
  it("interprets, composes and reports — keyless, in that order", async () => {
    const seen: string[] = [];
    const out = await runGraph("smart CBRE brochure for the Dallas Parkway property", {
      interpret: async (request) => {
        seen.push("interpret");
        expect(request).toContain("Dallas Parkway");
        return {
          data: "Dallas Parkway",
          ds: "CBRE",
          kind: "brochure",
          seed: null,
          front: "auto",
          back: "auto",
          planPath: null,
          candidates: null,
          out: null,
          why: "test",
        };
      },
      compose: async () => {
        seen.push("compose");
        return composeResultFixture();
      },
    });

    expect(seen).toEqual(["interpret", "compose"]);
    expect(out.result?.status).toBe("pass");
    expect(out.result?.timing.totalSeconds).toBe(11.74);
    expect(out.result?.artifact.dir).toBe("/tmp/artifacts/dallas-parkway--cbre--smart");
    expect(out.result?.dataCoverage?.split).toEqual([{ section: "availability", into: 2, rows: 15 }]);
  });

  it("passes the resolved intent through to compose", async () => {
    const seenArgs: Record<string, unknown>[] = [];
    const compose = async (args: unknown) => {
      seenArgs.push(args as Record<string, unknown>);
      return composeResultFixture();
    };
    await runGraph("CBRE flyer for westgate seed 7", {
      interpret: async () => ({
        data: "westgate",
        ds: "CBRE",
        kind: "flyer",
        seed: 7,
        front: "bleed",
        back: "off",
        planPath: null,
        candidates: 3,
        out: null,
        why: "test",
      }),
      compose,
    });
    expect(seenArgs).toHaveLength(1);
    expect(seenArgs[0]!).toMatchObject({
      data: "westgate",
      ds: "CBRE",
      kind: "flyer",
      seed: 7,
      front: "bleed",
      back: "off",
      candidates: 3,
    });
  });

  it("sends a plan resume through as planPath alone, never with data/ds", async () => {
    const seenArgs: Record<string, unknown>[] = [];
    const compose = async (args: unknown) => {
      seenArgs.push(args as Record<string, unknown>);
      return composeResultFixture();
    };
    await runGraph("re-run artifacts/x/plan.json", {
      interpret: async () => ({
        data: null,
        ds: null,
        kind: "brochure",
        seed: null,
        front: "auto",
        back: "auto",
        planPath: "artifacts/x/plan.json",
        candidates: null,
        out: null,
        why: "test",
      }),
      compose,
    });
    const args = seenArgs[0]!;
    expect(args.planPath).toBe("artifacts/x/plan.json");
    expect(args.data).toBeUndefined();
    expect(args.ds).toBeUndefined();
  });

  it("reports instead of composing when the arguments cannot be resolved", async () => {
    const compose = vi.fn(async () => composeResultFixture());
    const out = await runGraph("make me something nice", {
      interpret: async () => ({
        data: null,
        ds: null,
        kind: "brochure",
        seed: null,
        front: "auto",
        back: "auto",
        planPath: null,
        candidates: null,
        out: null,
        why: "nothing in the request named a property or a brand",
      }),
      compose,
    });
    expect(compose).not.toHaveBeenCalled();
    expect(out.result?.status).toBe("error");
    expect(out.result?.error).toMatch(/could not resolve compose arguments/);
    expect(out.result?.error).toMatch(/nothing in the request named a property/);
  });

  it("keeps a failed gate as a FAIL result that still ships the artifact", async () => {
    const out = await runGraph("CBRE brochure for westgate", {
      interpret: async () => ({
        data: "westgate", ds: "CBRE", kind: "brochure", seed: null, front: "auto", back: "auto",
        planPath: null, candidates: null, out: null, why: "test",
      }),
      compose: async () => composeResultFixture({ pass: false }),
    });
    expect(out.result?.status).toBe("fail");
    expect(out.result?.artifact.html).toContain("brochure.html");
  });

  it("surfaces a pipeline that could not run as an error with its envHint", async () => {
    const out = await runGraph("CBRE brochure for westgate", {
      interpret: async () => ({
        data: "westgate", ds: "CBRE", kind: "brochure", seed: null, front: "auto", back: "auto",
        planPath: null, candidates: null, out: null, why: "test",
      }),
      compose: async () =>
        composeResultFixture({
          ok: false,
          pass: null,
          error: "quality gate could not run (no Chrome)",
          envHint: "headless Chrome not found — set CHROME=/path/to/chrome",
          planReport: null,
        }),
    });
    expect(out.result?.status).toBe("error");
    expect(out.result?.error).toBe("quality gate could not run (no Chrome)");
    expect(out.result?.warnings.join(" ")).toContain("headless Chrome not found");
  });

  it("lets the narrative write prose but never the numbers", async () => {
    const out = await runGraph("CBRE brochure for westgate", {
      interpret: async () => ({
        data: "westgate", ds: "CBRE", kind: "brochure", seed: null, front: "auto", back: "auto",
        planPath: null, candidates: null, out: null, why: "test",
      }),
      compose: async () => composeResultFixture(),
      // A narrative that claims the run failed in 999 seconds must not change the report.
      narrate: async ({ fallback }) => ({ ...fallback, status: "fail", summary: "It took 999 seconds and failed." }),
    });
    expect(out.result?.status).toBe("pass");
    expect(out.result?.timing.totalSeconds).toBe(11.74);
    expect(out.result?.summary).toBe("It took 999 seconds and failed.");
  });
});

describe("the repair loop", () => {
  // repair genuinely reads and writes plan.json, so these run against a real temp artifact dir.
  // That is the point: the loop's shape AND the real applyRepair are under test together, because
  // "the round ran but changed nothing" is the failure mode that would quietly burn the budget.
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  const artifactDir = () => {
    const dir = mkdtempSync(join(tmpdir(), "graph-repair-"));
    dirs.push(dir);
    writeFileSync(
      join(dir, "plan.json"),
      JSON.stringify({
        pages: [
          {
            sections: [
              { type: "gallery", variant: "gallery-triptych", content: { "media.photo": ["a.webp", "b.webp", "c.webp"] } },
              { type: "facts", variant: "facts-table", content: { "fact.label": ["A", "B", "C", "D"], "fact.value": ["1", "2", "3", "4"] } },
            ],
          },
        ],
      }),
    );
    writeFileSync(join(dir, "data.json"), JSON.stringify({ property: { name: "X" } }));
    return dir;
  };

  const composeSpy = (dir: string) => {
    const calls: Record<string, unknown>[] = [];
    return {
      calls,
      compose: async (args: unknown) => {
        calls.push(args as Record<string, unknown>);
        return composeResultFixture({ artifactDir: dir, htmlPath: join(dir, "brochure.html") });
      },
    };
  };
  const passingIntent = async () => ({
    data: "westgate", ds: "CBRE", kind: "brochure" as const, seed: null, front: "auto" as const,
    back: "auto" as const, planPath: null, candidates: null, out: null, why: "test",
  });

  it("does not repair a clean artifact", async () => {
    const { calls, compose } = composeSpy(artifactDir());
    const out = await runGraph("CBRE brochure for westgate", { interpret: passingIntent, compose });
    expect(calls).toHaveLength(1);
    expect(out.rounds).toBe(0);
    expect(out.result?.status).toBe("pass");
  });

  it("repairs, recomposes, and stops as soon as the audit is clean", async () => {
    const dir = artifactDir();
    const { calls, compose } = composeSpy(dir);
    let audit = 0;
    const out = await runGraph("CBRE brochure for westgate", {
      interpret: passingIntent,
      compose,
      validate: async () => (++audit === 1 ? failingValidation(120) : cleanValidation()),
      propose: async () => ({ ops: [{ op: "grow", page: 1, sectionIndex: 0 }], why: "close the hole" }),
    });
    expect(audit).toBe(2);
    expect(out.rounds).toBe(1);
    expect(out.result?.status).toBe("pass");
    expect(out.result?.repairs.join(" ")).toMatch(/grow gallery/);
    // The plan on disk really changed.
    expect(JSON.parse(readFileSync(join(dir, "plan.json"), "utf8")).pages[0].sections[0].grow).toBe(true);
    // The second compose re-enters through the PLAN, not the planner — re-planning would discard
    // the edit the repair round just made.
    expect(calls).toHaveLength(2);
    expect(calls[1]!.planPath).toContain("plan.json");
    expect(calls[1]!.data).toBeUndefined();
  });

  it("stops at MAX_REPAIR_ROUNDS instead of looping on an unfixable finding", async () => {
    const dir = artifactDir();
    const { calls, compose } = composeSpy(dir);
    let round = 0;
    const out = await runGraph("CBRE brochure for westgate", {
      interpret: passingIntent,
      compose,
      validate: async () => failingValidation(120),
      // A different applicable op each round, so the loop is stopped by its BUDGET rather than by
      // running out of moves.
      propose: async () => ({
        ops: [round++ === 0 ? { op: "grow", page: 1, sectionIndex: 0 } : { op: "trim-role", page: 1, sectionIndex: 1, role: "fact.label", keep: 2 }],
        why: "try again",
      }),
    });
    expect(out.rounds).toBe(MAX_REPAIR_ROUNDS);
    expect(calls).toHaveLength(1 + MAX_REPAIR_ROUNDS);
    expect(out.result?.status).toBe("fail");
  });

  it("leaves the loop immediately when no move applies, rather than spending the budget", async () => {
    const dir = artifactDir();
    const { calls, compose } = composeSpy(dir);
    const out = await runGraph("CBRE brochure for westgate", {
      interpret: passingIntent,
      compose,
      validate: async () => failingValidation(120, "a field is missing and nothing mechanical places it"),
      propose: async () => ({ ops: [], why: "no mechanical move exists" }),
    });
    expect(out.rounds).toBe(1);
    expect(calls).toHaveLength(1);
    expect(out.result?.repairs.join(" ")).toMatch(/no applicable move/);
  });

  it("says so and stops when every proposed move is refused", async () => {
    const dir = artifactDir();
    const { calls, compose } = composeSpy(dir);
    const out = await runGraph("CBRE brochure for westgate", {
      interpret: passingIntent,
      compose,
      validate: async () => failingValidation(120),
      propose: async () => ({ ops: [{ op: "swap-variant", page: 1, sectionIndex: 1, variant: "facts-does-not-exist" }], why: "bad idea" }),
    });
    expect(calls).toHaveLength(1);
    expect(out.result?.repairs.join(" ")).toMatch(/refused|no applicable move/);
  });

  it("restores the better plan when a repair round made things worse", async () => {
    const dir = artifactDir();
    const { calls, compose } = composeSpy(dir);
    const before = readFileSync(join(dir, "plan.json"), "utf8");
    let audit = 0;
    const out = await runGraph("CBRE brochure for westgate", {
      interpret: passingIntent,
      compose,
      // round 0 scores 50; the repair makes it 400 — worse. finalize must put the first plan back.
      validate: async () => (++audit === 1 ? failingValidation(50) : failingValidation(400)),
      propose: async () => ({ ops: [{ op: "grow", page: 1, sectionIndex: 0 }], why: "make it worse" }),
    });
    expect(out.result?.repairs.join(" ")).toMatch(/reverted to the best run \(score 50\)/);
    expect(readFileSync(join(dir, "plan.json"), "utf8")).toBe(before);
    // initial compose + repair recompose + the restore recompose
    expect(calls).toHaveLength(3);
  });

  it("fails the report on a hard validation finding even when the scripted gate passed", async () => {
    const dir = artifactDir();
    const out = await runGraph("CBRE brochure for westgate", {
      interpret: passingIntent,
      compose: async () => composeResultFixture({ pass: true, artifactDir: dir, htmlPath: join(dir, "brochure.html") }),
      validate: async () => failingValidation(120, "a rent figure sits in an amenities section"),
      propose: async () => ({ ops: [], why: "nothing mechanical" }),
    });
    // The scripted gate cannot see a misplaced field; the audit exists precisely for that.
    expect(out.result?.status).toBe("fail");
    expect(out.result?.validation?.pass).toBe(false);
    expect(out.result?.validation?.findings[0]!.detail).toMatch(/rent figure/);
  });

  it("carries the audit's thresholds and commitment counts into the report", async () => {
    const dir = artifactDir();
    const out = await runGraph("CBRE brochure for westgate", {
      interpret: passingIntent,
      compose: async () => composeResultFixture({ artifactDir: dir, htmlPath: join(dir, "brochure.html") }),
    });
    expect(out.result?.validation).toMatchObject({
      pass: true,
      score: 0,
      commitments: { total: 4, placed: 4 },
      thresholds: { fillMin: 0.45 },
    });
  });
});
