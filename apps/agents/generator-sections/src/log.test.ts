// The run log's contract: nothing is lost before a directory exists, the file FOLLOWS the run
// when the artifact dir changes, and one emit call feeds both the JSONL and the live log. Each of
// those is a way the log could quietly stop being the thing you read after a bad run.
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { RunLog, newRunId, runLog, withRunLog } from "./log";
import { withProgress } from "./progress";

const dirs: string[] = [];
const tmp = () => {
  const dir = mkdtempSync(join(tmpdir(), "runlog-"));
  dirs.push(dir);
  return dir;
};
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const lines = (file: string) =>
  readFileSync(file, "utf8")
    .trim()
    .split("\n")
    .map((l) => JSON.parse(l) as Record<string, unknown>);

describe("RunLog", () => {
  it("buffers events until a directory exists, then flushes them in order", () => {
    const log = new RunLog("run-x");
    log.emit({ event: "run.start" });
    log.emit({ event: "node.enter", node: "interpret" });
    expect(log.path).toBeNull();

    const dir = tmp();
    log.bind(dir);
    log.emit({ event: "node.exit", node: "interpret" });

    const written = lines(join(dir, "agent.jsonl"));
    expect(written.map((l) => l.event)).toEqual(["run.start", "node.enter", "node.exit"]);
    expect(written.every((l) => l.runId === "run-x")).toBe(true);
    expect(written.every((l) => typeof l.ts === "string")).toBe(true);
  });

  it("moves the file when the run is re-bound, so the log follows the artifact", () => {
    const first = tmp();
    const second = tmp();
    const log = new RunLog("run-y", { dir: first });
    log.emit({ event: "early" });
    log.bind(second);
    log.emit({ event: "late" });

    expect(existsSync(join(first, "agent.jsonl"))).toBe(false);
    expect(lines(join(second, "agent.jsonl")).map((l) => l.event)).toEqual(["early", "late"]);
  });

  it("carries the trace id on every event once it is known", () => {
    const dir = tmp();
    const log = new RunLog("run-z", { dir });
    log.emit({ event: "before" });
    log.setTraceId("trace-abc");
    log.emit({ event: "after" });
    const written = lines(join(dir, "agent.jsonl"));
    expect(written[0]!.traceId).toBeUndefined();
    expect(written[1]!.traceId).toBe("trace-abc");
  });

  it("feeds the live log and the JSONL from ONE emit call", async () => {
    const dir = tmp();
    const log = new RunLog("run-w", { dir });
    const live: string[] = [];
    await withProgress(
      (line) => live.push(line),
      async () => {
        log.emit({ event: "pipeline.stage", node: "compose", message: "▶ normalize…" });
      },
    );
    expect(live).toEqual(["[compose] ▶ normalize…"]);
    expect(lines(join(dir, "agent.jsonl"))).toHaveLength(1);
  });

  it("times a node and records the duration on exit", async () => {
    const dir = tmp();
    const log = new RunLog("run-v", { dir });
    const done = log.node("compose");
    await new Promise((r) => setTimeout(r, 12));
    done({ event: "pipeline.done", pass: true });
    const written = lines(join(dir, "agent.jsonl"));
    expect(written.map((l) => l.event)).toEqual(["node.enter", "pipeline.done"]);
    expect(written[1]!.node).toBe("compose");
    expect(written[1]!.durationMs as number).toBeGreaterThanOrEqual(10);
  });

  it("gives every span an id and stamps its meta on BOTH ends", () => {
    // Sixteen image workers emit sixteen identical "image-worker…" entries. Without an id on each
    // end there is no way to know which exit closed which entry — so no way to know that six
    // overlapped, or which file the seven-second one was reading.
    const dir = tmp();
    const log = new RunLog("run-s", { dir });
    const first = log.node("image-worker", undefined, { sourceId: "a.jpg", lane: "image" });
    const second = log.node("image-worker", undefined, { sourceId: "b.jpg", lane: "image" });
    second({ event: "lane.envelope", fragments: 1 });
    first({ event: "lane.envelope", fragments: 1 });

    const written = lines(join(dir, "agent.jsonl"));
    const ids = written.map((l) => l.spanId);
    expect(new Set(ids).size).toBe(2);
    // Entry and exit for the same worker share an id, and both name the file.
    const [enterA, enterB, exitB, exitA] = written;
    expect(enterA!.spanId).toBe(exitA!.spanId);
    expect(enterB!.spanId).toBe(exitB!.spanId);
    expect(enterA!.sourceId).toBe("a.jpg");
    expect(exitA!.sourceId).toBe("a.jpg");
    expect(exitB!.sourceId).toBe("b.jpg");
    // Ids are unique per run, so a later worker cannot collide with an earlier one.
    expect(log.node("text-worker")).toBeTypeOf("function");
    expect(lines(join(dir, "agent.jsonl")).at(-1)!.spanId).toBe("s3");
  });

  it("lets an exit override its own meta without losing the id", () => {
    const dir = tmp();
    const log = new RunLog("run-r", { dir });
    const done = log.node("image-worker", undefined, { sourceId: "a.jpg" });
    done({ event: "lane.envelope", sourceId: "a.jpg", code: "CORRUPT", level: "warn" });
    const exit = lines(join(dir, "agent.jsonl"))[1]!;
    expect(exit).toMatchObject({ spanId: "s1", code: "CORRUPT", level: "warn", sourceId: "a.jpg" });
  });

  it("never throws when the directory is gone — logging must not fail a run", () => {
    const dir = tmp();
    const log = new RunLog("run-u", { dir });
    rmSync(dir, { recursive: true, force: true });
    expect(() => log.emit({ event: "after-rm" })).not.toThrow();
  });

  it("carries the active log across the async subtree", async () => {
    const dir = tmp();
    const log = new RunLog("run-t", { dir });
    await withRunLog(log, async () => {
      await Promise.resolve();
      runLog().emit({ event: "deep" });
    });
    expect(lines(join(dir, "agent.jsonl"))[0]!.event).toBe("deep");
  });

  it("returns an unbound log rather than throwing when nothing is active", () => {
    expect(() => runLog().emit({ event: "orphan" })).not.toThrow();
  });
});

describe("newRunId", () => {
  it("is readable, sortable and safe as a directory name", () => {
    const id = newRunId(new Date("2026-07-25T09:08:07.123Z"));
    expect(id).toBe("run-20260725-090807");
    expect(id).toMatch(/^[A-Za-z0-9-]+$/);
  });
});
