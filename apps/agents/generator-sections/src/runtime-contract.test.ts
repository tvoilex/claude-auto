// The runtime contract this package's graph leans on, asserted against the INSTALLED
// @langchain/langgraph rather than trusted from docs. Every case here corresponds to a
// primitive the intake/compose graph would silently mis-behave without, and each one was a
// real surprise during the design spike (see docs/plan-agent-v2.md, "Verified against the
// installed runtime"):
//
//   • defer:true as the fan-in barrier — including in the same graph as Command(goto+update)
//     and conditional edges, which the plan flagged as a possible interaction bug;
//   • cachePolicy.keyFunc receives an ARGS ARRAY (args[0] is the node input), not the input —
//     the obvious reading caches every input under one key and silently serves stale results;
//   • the module-level writer() export is a no-op here (it reads config.configurable.writer,
//     which the runtime never sets); runtime.writer / getWriter(runtime) are the live surfaces;
//   • resume is invoke(null, config) — passing input again restarts the thread from START,
//     which would re-read every PDF after a crash;
//   • errorHandler runs after retryPolicy is exhausted and may return a state update, which is
//     how a dead lane worker becomes an isError envelope instead of an empty success.
//
// Keyless and fast: no model, no filesystem, retry intervals pinned to 1ms.
import { InMemoryCache } from "@langchain/langgraph-checkpoint";
import {
  Command,
  END,
  MemorySaver,
  ReducedValue,
  START,
  Send,
  StateGraph,
  StateSchema,
  getWriter,
} from "@langchain/langgraph";
import { describe, expect, it } from "vitest";
import { z } from "zod";

const concat = <T>(schema: z.ZodType<T[]>) =>
  new ReducedValue(schema, { reducer: (a: T[], b: T[]) => [...a, ...b] });

describe("langgraph runtime contract", () => {
  it("runs a defer:true fan-in exactly once, after every Send branch", async () => {
    const State = new StateSchema({
      sources: z.array(z.string()).default([]),
      frags: concat(z.array(z.string()).default([])),
      folded: z.string().default(""),
    });
    type S = typeof State.State;

    let foldCalls = 0;
    const graph = new StateGraph(State)
      .addNode("triage", () => ({ sources: ["a", "b", "c", "d"] }))
      .addNode("worker", (s: { source?: string }) => ({ frags: [`frag:${s.source}`] }))
      .addNode(
        "fold",
        (s: S) => {
          foldCalls += 1;
          return { folded: [...s.frags].sort().join(",") };
        },
        { defer: true },
      )
      .addEdge(START, "triage")
      .addConditionalEdges("triage", (s: S) => s.sources.map((source) => new Send("worker", { source })), ["worker"])
      .addEdge("worker", "fold")
      .addEdge("fold", END)
      .compile();

    const out = await graph.invoke({});
    expect(foldCalls).toBe(1);
    expect(out.folded).toBe("frag:a,frag:b,frag:c,frag:d");
  });

  it("combines defer, Command(goto+update) and conditional edges in a bounded loop", async () => {
    const State = new StateSchema({
      items: z.array(z.number()).default([]),
      scores: concat(z.array(z.number()).default([])),
      rounds: z.number().default(0),
      log: concat(z.array(z.string()).default([])),
    });
    type S = typeof State.State;

    const graph = new StateGraph(State)
      .addNode("plan", () => ({ items: [1, 2, 3] }))
      .addNode("score", (s: { item?: number }) => ({ scores: [(s.item ?? 0) * 10] }))
      .addNode("judge", (s: S) => ({ log: [`judge:${s.rounds}`] }), { defer: true })
      .addNode(
        "repair",
        (s: S) => new Command({ goto: "plan", update: { rounds: s.rounds + 1, log: [`repair:${s.rounds + 1}`] } }),
      )
      .addNode("report", (s: S) => ({ log: [`report:${s.rounds}`] }))
      .addEdge(START, "plan")
      .addConditionalEdges("plan", (s: S) => s.items.map((item) => new Send("score", { item })), ["score"])
      .addEdge("score", "judge")
      .addConditionalEdges("judge", (s: S) => (s.rounds < 2 ? "repair" : "report"), ["repair", "report"])
      .addEdge("report", END)
      .compile();

    const out = await graph.invoke({}, { recursionLimit: 50 });
    expect(out.rounds).toBe(2);
    expect(out.log.filter((l) => l.startsWith("judge:"))).toHaveLength(3);
    expect(out.log.filter((l) => l.startsWith("repair:"))).toHaveLength(2);
    expect(out.log).toContain("report:2");
  });

  it("keys cachePolicy off args[0], so a repeat input is served from cache", async () => {
    const State = new StateSchema({
      reads: concat(z.array(z.string()).default([])),
      file: z.string().default(""),
    });
    type S = typeof State.State;

    let realReads = 0;
    const graph = new StateGraph(State)
      .addNode(
        "read",
        (s: S) => {
          realReads += 1;
          return { reads: [`read:${s.file}`] };
        },
        { cachePolicy: { keyFunc: (args: unknown[]) => `file:${(args[0] as S | undefined)?.file ?? "?"}`, ttl: 60 } },
      )
      .addEdge(START, "read")
      .addEdge("read", END)
      .compile({ cache: new InMemoryCache() });

    await graph.invoke({ file: "same.pdf" });
    await graph.invoke({ file: "same.pdf" });
    await graph.invoke({ file: "other.pdf" });
    expect(realReads).toBe(2);
  });

  it("delivers custom-stream progress from a subgraph worker via the runtime writer", async () => {
    const LaneState = new StateSchema({
      sources: z.array(z.string()).default([]),
      frags: concat(z.array(z.string()).default([])),
    });
    type L = typeof LaneState.State;

    const lane = new StateGraph(LaneState)
      .addNode("worker", (s: { source?: string }, runtime: unknown) => {
        getWriter(runtime as never)?.({ event: "worker", sourceId: s.source });
        return { frags: [`lane:${s.source}`] };
      })
      .addNode("fold", () => ({}), { defer: true })
      .addConditionalEdges(START, (s: L) => s.sources.map((source) => new Send("worker", { source })), ["worker"])
      .addEdge("worker", "fold")
      .addEdge("fold", END)
      .compile();

    const Root = new StateSchema({
      sources: z.array(z.string()).default([]),
      frags: concat(z.array(z.string()).default([])),
    });
    const root = new StateGraph(Root)
      .addNode("seed", () => ({ sources: ["x", "y"] }))
      .addNode("lane", lane)
      .addEdge(START, "seed")
      .addEdge("seed", "lane")
      .addEdge("lane", END)
      .compile();

    const custom: Record<string, unknown>[] = [];
    const namespaces: string[] = [];
    for await (const chunk of await root.stream({}, { streamMode: ["updates", "custom"], subgraphs: true })) {
      const [ns, mode, payload] = chunk as [string[], string, Record<string, unknown>];
      if (mode === "custom") {
        custom.push(payload);
        namespaces.push((ns ?? []).join("|"));
      }
    }
    expect(custom.map((c) => c.sourceId).sort()).toEqual(["x", "y"]);
    // Per-lane visibility depends on the namespace being carried, not just the payload.
    expect(namespaces.every((ns) => ns.startsWith("lane"))).toBe(true);
  });

  it("runs errorHandler after retryPolicy is exhausted and accepts its state update", async () => {
    const State = new StateSchema({ envelopes: concat(z.array(z.string()).default([])) });

    let attempts = 0;
    const graph = new StateGraph(State)
      .addNode(
        "flaky",
        () => {
          attempts += 1;
          throw new Error("provider exploded");
        },
        {
          retryPolicy: { maxAttempts: 2, initialInterval: 1, maxInterval: 1, jitter: false, retryOn: () => true, logWarning: false },
          // (state, NodeError, config) — the failed node's NAME is the second arg's .node,
          // which is what lets one shared handler label the envelope it synthesizes.
          errorHandler: (_state: unknown, err: { node: string; error: Error }) => ({
            envelopes: [`PROVIDER_ERROR:${err.node}:${err.error.message}`],
          }),
        },
      )
      .addEdge(START, "flaky")
      .addEdge("flaky", END)
      .compile();

    const out = await graph.invoke({});
    expect(attempts).toBe(2);
    expect(out.envelopes).toEqual(["PROVIDER_ERROR:flaky:provider exploded"]);
  });

  it("does NOT run a deferred fan-in for a branch that ended in the error handler", async () => {
    // The one that cost real debugging time: a state update returned by an errorHandler lands in
    // state, but the branch never traverses worker→fold, so a deferred fold is never scheduled and
    // the synthesized envelope is written where nobody reads it. The file then vanishes from BOTH
    // the record and the skip list — the worst possible symptom. The fix is for the handler to
    // return a Command routing to the fan-in, which the second half of this test pins.
    const State = new StateSchema({
      files: z.array(z.string()).default([]),
      envelopes: concat(z.array(z.string()).default([])),
      folded: z.string().default("(fold never ran)"),
    });
    type S = typeof State.State;

    const build = (handlerRoutes: boolean) =>
      new StateGraph(State)
        .addNode(
          "worker",
          (s: { file?: string }) => {
            if (s.file === "bad") throw new Error("dead");
            return { envelopes: [`ok:${s.file}`] };
          },
          {
            retryPolicy: { maxAttempts: 1, initialInterval: 1, jitter: false, retryOn: () => true, logWarning: false },
            errorHandler: (input: unknown) =>
              handlerRoutes
                ? new Command({ goto: "fold", update: { envelopes: [`err:${(input as { file?: string }).file}`] } })
                : { envelopes: [`err:${(input as { file?: string }).file}`] },
          },
        )
        .addNode("fold", (s: S) => ({ folded: [...s.envelopes].sort().join(",") }), { defer: true })
        .addConditionalEdges(START, (s: S) => s.files.map((file) => new Send("worker", { file })), ["worker"])
        .addEdge("worker", "fold")
        .addEdge("fold", END)
        .compile();

    const plain = await build(false).invoke({ files: ["bad"] });
    expect(plain.folded).toBe("(fold never ran)");
    expect(plain.envelopes).toEqual(["err:bad"]); // written, but nothing consumed it

    const routed = await build(true).invoke({ files: ["good", "bad"] });
    expect(routed.folded).toBe("err:bad,ok:good");
  });

  it("resumes a crashed thread with invoke(null, config) without re-running earlier nodes", async () => {
    const State = new StateSchema({ steps: concat(z.array(z.string()).default([])) });

    let expensiveRuns = 0;
    let boom = true;
    const graph = new StateGraph(State)
      .addNode("expensive", () => {
        expensiveRuns += 1;
        return { steps: ["intake"] };
      })
      .addNode("fragile", () => {
        if (boom) throw new Error("died at compose");
        return { steps: ["compose"] };
      })
      .addEdge(START, "expensive")
      .addEdge("expensive", "fragile")
      .addEdge("fragile", END)
      .compile({ checkpointer: new MemorySaver() });

    const cfg = { configurable: { thread_id: "contract-resume" }, durability: "async" as const };
    await expect(graph.invoke({}, cfg)).rejects.toThrow("died at compose");
    boom = false;
    const resumed = await graph.invoke(null, cfg);
    expect(expensiveRuns).toBe(1);
    expect(resumed.steps).toEqual(["intake", "compose"]);
  });
});
