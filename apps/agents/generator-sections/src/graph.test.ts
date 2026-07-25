// The backbone, with compose stubbed. What matters here is the SHAPE: a run that cannot resolve
// arguments still produces a structured report instead of throwing, the authoritative fields come
// from the run rather than the narrative, and the whole graph completes with no API key.
import { describe, expect, it, vi } from "vitest";
import { buildGraph, initialState } from "./graph";
import { RunLog, withRunLog } from "./log";
import { composeResultFixture } from "./test-fixtures";

const runGraph = async (request: string, deps: Parameters<typeof buildGraph>[0]) => {
  const app = buildGraph(deps);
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
    const compose = async (args: Record<string, unknown>) => {
      seenArgs.push(args);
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
    const compose = async (args: Record<string, unknown>) => {
      seenArgs.push(args);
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
