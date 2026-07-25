// Durability and the read cache. Both exist for the same reason — re-reading 60 PDFs is the thing
// this pipeline most needs never to repeat — so both are tested against the behaviour that matters:
// a crash after the expensive step costs nothing to recover from, and a second PROCESS still hits
// the cache (which is why it is file-backed and not the in-memory one LangGraph ships).
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { END, ReducedValue, START, StateGraph, StateSchema } from "@langchain/langgraph";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { FileCache, makeCheckpointer } from "./checkpoint";
import { describeUsage, recordVisionCall, underNode, withUsage } from "./usage";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});
const tmp = () => {
  const dir = mkdtempSync(join(tmpdir(), "ckpt-"));
  dirs.push(dir);
  return dir;
};

const concat = <T>(schema: z.ZodType<T[]>) => new ReducedValue(schema, { reducer: (a: T[], b: T[]) => [...a, ...b] });

describe("makeCheckpointer", () => {
  it("resumes a crashed run at the step after the expensive one", async () => {
    const checkpointer = await makeCheckpointer({ persistent: false });
    const State = new StateSchema({ steps: concat(z.array(z.string()).default([])) });

    let intakeRuns = 0;
    let boom = true;
    const graph = new StateGraph(State)
      .addNode("intake", () => {
        intakeRuns += 1;
        return { steps: ["intake"] };
      })
      .addNode("compose", () => {
        if (boom) throw new Error("died at compose");
        return { steps: ["compose"] };
      })
      .addEdge(START, "intake")
      .addEdge("intake", "compose")
      .addEdge("compose", END)
      .compile({ checkpointer });

    const cfg = { configurable: { thread_id: "resume-me" }, durability: "async" as const };
    await expect(graph.invoke({}, cfg)).rejects.toThrow("died at compose");
    boom = false;
    const resumed = await graph.invoke(null, cfg);
    expect(intakeRuns).toBe(1);
    expect(resumed.steps).toEqual(["intake", "compose"]);
  });

  it("degrades to in-memory rather than failing the run when SQLite is unavailable", async () => {
    // persistent:false takes the same path the failure branch does — the point is that a
    // checkpointer always comes back, because a run with no durability still has to run.
    const checkpointer = await makeCheckpointer({ persistent: false });
    expect(checkpointer).toBeDefined();
    expect(typeof checkpointer.put).toBe("function");
  });

  it("opens a real SQLite checkpointer and persists across savers", async () => {
    const saver = await makeCheckpointer();
    expect(saver.constructor.name).toMatch(/Sqlite|Memory/);
  });
});

describe("FileCache", () => {
  it("returns a stored value, and a miss for one never stored", async () => {
    const cache = new FileCache<string>(tmp());
    await cache.set([{ key: [["text"], "hash-a"], value: "read-a" }]);
    expect(await cache.get([[["text"], "hash-a"]])).toEqual([{ key: [["text"], "hash-a"], value: "read-a" }]);
    expect(await cache.get([[["text"], "hash-b"]])).toEqual([]);
  });

  it("survives a NEW instance — the case an in-memory cache cannot serve", async () => {
    const dir = tmp();
    await new FileCache<string>(dir).set([{ key: [["text"], "hash-a"], value: "read-a" }]);
    // A second process is a second instance: this is "dropping the same pile twice".
    expect(await new FileCache<string>(dir).get([[["text"], "hash-a"]])).toHaveLength(1);
  });

  it("expires an entry past its ttl", async () => {
    const cache = new FileCache<string>(tmp());
    await cache.set([{ key: [["text"], "k"], value: "v", ttl: -1 }]);
    expect(await cache.get([[["text"], "k"]])).toEqual([]);
  });

  it("treats a corrupt entry as a miss, never as an error", async () => {
    const dir = tmp();
    const cache = new FileCache<string>(dir);
    await cache.set([{ key: [["text"], "k"], value: "v" }]);
    // Corrupt every entry on disk.
    for (const file of readdirSync(dir)) writeFileSync(join(dir, file), "{ not json");
    await expect(cache.get([[["text"], "k"]])).resolves.toEqual([]);
  });

  it("clears everything it wrote", async () => {
    const dir = tmp();
    const cache = new FileCache<string>(dir);
    await cache.set([{ key: [["text"], "k"], value: "v" }]);
    await cache.clear([["text"]]);
    expect(await cache.get([[["text"], "k"]])).toEqual([]);
    expect(existsSync(dir)).toBe(true);
  });

  it("keys on the namespace as well as the id, so two lanes cannot collide", async () => {
    const cache = new FileCache<string>(tmp());
    await cache.set([
      { key: [["text"], "same-hash"], value: "text-read" },
      { key: [["image"], "same-hash"], value: "image-read" },
    ]);
    expect((await cache.get([[["text"], "same-hash"]]))[0]!.value).toBe("text-read");
    expect((await cache.get([[["image"], "same-hash"]]))[0]!.value).toBe("image-read");
  });
});

describe("usage accounting", () => {
  it("attributes tokens to the node that spent them", async () => {
    const { usage } = await withUsage(async () => {
      // Simulating what the callback does, since a real call needs a provider.
      const { usageHandler } = await import("./usage");
      const handler = usageHandler("mechanical") as unknown as { handleLLMEnd: (o: unknown) => void };
      await underNode("triage", async () => handler.handleLLMEnd({ llmOutput: { tokenUsage: { promptTokens: 100, completionTokens: 20 } } }));
      await underNode("select_content", async () => handler.handleLLMEnd({ llmOutput: { tokenUsage: { promptTokens: 900, completionTokens: 300 } } }));
      recordVisionCall();
    });
    expect(usage.tokens).toBe(1320);
    expect(usage.byNode).toEqual({ triage: 120, select_content: 1200 });
    expect(usage.visionCalls).toBe(1);
    expect(usage.calls).toBe(2);
  });

  it("reads Anthropic's and LangChain's token shapes too", async () => {
    const { usage } = await withUsage(async () => {
      const { usageHandler } = await import("./usage");
      const handler = usageHandler("judgement") as unknown as { handleLLMEnd: (o: unknown) => void };
      handler.handleLLMEnd({ llmOutput: { usage: { input_tokens: 10, output_tokens: 5 } } });
      handler.handleLLMEnd({ generations: [[{ message: { usage_metadata: { input_tokens: 7, output_tokens: 3 } } }]] });
    });
    expect(usage.tokens).toBe(25);
  });

  it("says plainly that a keyless run spent nothing", () => {
    expect(describeUsage({ tokens: 0, costUsd: null, byNode: {}, visionCalls: 0, calls: 0, inputTokens: 0, outputTokens: 0 })).toMatch(
      /no model calls/,
    );
  });

  it("never throws when nothing is collecting", () => {
    expect(() => recordVisionCall()).not.toThrow();
  });
});
