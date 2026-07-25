// The lifetime timeline's assembler, tested against the event stream a real run emits.
//
// The chart's whole claim is that every bar is a measured duration and every overlap really happened.
// That claim lives in this assembly step: it pairs entries with exits, and a mis-pairing would draw a
// plausible, wrong picture — sixteen workers as one row, or a sequential pipeline as a fan-out.
//
// Assembled in the SERVER rather than the page so a tab that opens late sees the same timeline as one
// that watched from the start; these are the tests for that shared piece.
import { describe, expect, it } from "vitest";

// Imported through a computed specifier, like ui-filename.test.ts: tsc must not demand types for a
// deliberately dependency-free .mjs server, and importing it must not start the HTTP listener.
const serverUrl = new URL("../../../ui/server.mjs", import.meta.url).href;
const { ingestEvent, phaseOf, timelineStats } = (await import(/* @vite-ignore */ serverUrl)) as {
  ingestEvent: (run: ReturnType<typeof newRun>, record: Record<string, unknown>) => void;
  phaseOf: (node: string) => string;
  timelineStats: (spans: Span[]) => { wallMs: number; agentMs: number; peakConcurrency: number; spans: number };
};

/** A span, as the server assembles it for the page. */
interface Span {
  id: string;
  node: string;
  phase: string;
  label: string;
  sourceId: string | null;
  startMs: number;
  endMs: number | null;
  durationMs: number | null;
  outcome: string | null;
  detail: string | null;
}

/** A run registry entry, exactly as openRun() shapes it. */
const newRun = () => ({
  spans: [] as Span[],
  marks: [] as { atMs: number; level: string; node: string | null; text: string }[],
  openSpans: new Map<string, Span>(),
  openStages: new Map<string, Span>(),
  t0: null as number | null,
  log: [] as string[],
  clients: new Set(),
});

/** A timestamp `s` seconds (and `ms` milliseconds) into a fixed run. */
const at = (s: number, ms = 0) => new Date(Date.UTC(2026, 6, 25, 9, 0, s, ms)).toISOString();

describe("phases", () => {
  it("puts every node the graph actually runs on a track", () => {
    expect(phaseOf("interpret")).toBe("interpret");
    expect(phaseOf("triage")).toBe("intake");
    expect(phaseOf("persist_dossier")).toBe("intake");
    expect(phaseOf("text-worker")).toBe("text lane");
    expect(phaseOf("image-worker")).toBe("image lane");
    expect(phaseOf("image-fold")).toBe("image lane");
    expect(phaseOf("select_content")).toBe("content");
    expect(phaseOf("pngs")).toBe("pipeline");
    expect(phaseOf("quality")).toBe("pipeline");
    expect(phaseOf("validate")).toBe("validate");
    expect(phaseOf("report")).toBe("report");
    // An unknown node still lands somewhere rather than vanishing.
    expect(phaseOf("something-new")).toBe("run");
  });
});

describe("pairing a fan-out", () => {
  it("keeps each worker's own bar, which is the reason spanId exists", () => {
    const run = newRun();
    // Six workers enter together — six identical "image-worker…" lines, distinguishable only by id.
    for (let i = 0; i < 6; i += 1) {
      ingestEvent(run, { ts: at(0, i), event: "node.enter", node: "image-worker", spanId: `s${i}`, sourceId: `images/photo-${i}.jpg` });
    }
    // They finish out of order, as concurrent work does.
    ingestEvent(run, { ts: at(4), event: "lane.envelope", node: "image-worker", spanId: "s3", durationMs: 4000, sourceId: "images/photo-3.jpg" });
    ingestEvent(run, { ts: at(7), event: "lane.envelope", node: "image-worker", spanId: "s0", durationMs: 7000, sourceId: "images/photo-0.jpg" });

    expect(run.spans).toHaveLength(6);
    expect(run.spans.find((s) => s.id === "s3")).toMatchObject({ durationMs: 4000, outcome: "ok", label: "photo-3.jpg" });
    expect(run.spans.find((s) => s.id === "s0")).toMatchObject({ durationMs: 7000, endMs: 7000 });
    // The four that never reported are still open — an unfinished bar, not a missing one.
    expect(run.spans.filter((s) => s.endMs == null)).toHaveLength(4);
  });

  it("reports the concurrency that really happened", () => {
    const run = newRun();
    for (let i = 0; i < 3; i += 1) ingestEvent(run, { ts: at(0), event: "node.enter", node: "image-worker", spanId: `s${i}`, sourceId: `${i}.jpg` });
    for (let i = 0; i < 3; i += 1) ingestEvent(run, { ts: at(2), event: "lane.envelope", node: "image-worker", spanId: `s${i}`, durationMs: 2000, sourceId: `${i}.jpg` });
    const stats = timelineStats(run.spans);
    expect(stats).toMatchObject({ wallMs: 2000, agentMs: 6000, peakConcurrency: 3, spans: 3 });
  });

  it("does not count sequential work as concurrent", () => {
    const run = newRun();
    ingestEvent(run, { ts: at(0), event: "node.enter", node: "validate", spanId: "s1" });
    ingestEvent(run, { ts: at(1), event: "validate.exit", node: "validate", spanId: "s1", durationMs: 1000 });
    ingestEvent(run, { ts: at(1), event: "node.enter", node: "report", spanId: "s2" });
    ingestEvent(run, { ts: at(2), event: "report.done", node: "report", spanId: "s2", durationMs: 1000 });
    expect(timelineStats(run.spans).peakConcurrency).toBe(1);
  });
});

describe("outcomes", () => {
  const closed = (exit: Record<string, unknown>) => {
    const run = newRun();
    ingestEvent(run, { ts: at(0), event: "node.enter", node: "image-worker", spanId: "s1", sourceId: "x.jpg" });
    ingestEvent(run, { ts: at(1), node: "image-worker", spanId: "s1", durationMs: 1000, ...exit });
    return run.spans[0]!;
  };

  it("reads a skip, a failure, a partial read and a clean finish off the exit event", () => {
    expect(closed({ event: "lane.envelope", code: "CORRUPT" }).outcome).toBe("skipped");
    expect(closed({ event: "lane.envelope", level: "error" }).outcome).toBe("error");
    expect(closed({ event: "lane.envelope", partial: true }).outcome).toBe("partial");
    expect(closed({ event: "lane.envelope", fragments: 3 }).outcome).toBe("ok");
  });

  it("carries the exit's own message, so hovering a bar says what the worker returned", () => {
    expect(closed({ event: "lane.envelope", message: "image: x.jpg → 1 fragment(s)" }).detail).toBe("image: x.jpg → 1 fragment(s)");
  });
});

describe("pipeline stages", () => {
  it("draws one bar per stage, from the stage's own measurements", () => {
    const run = newRun();
    ingestEvent(run, { ts: at(0), event: "node.enter", node: "select_content", spanId: "s1" });
    ingestEvent(run, { ts: at(0, 100), event: "select.done", node: "select_content", spanId: "s1", durationMs: 100 });
    const t0 = Date.UTC(2026, 6, 25, 9, 0, 0);
    ingestEvent(run, { ts: at(0, 200), event: "stage.enter", node: "compose", group: "compose", startedAtMs: t0 + 200 });
    ingestEvent(run, { ts: at(4, 200), event: "stage.exit", node: "compose", group: "compose", startedAtMs: t0 + 200, durationMs: 4000 });

    const compose = run.spans.find((s) => s.node === "compose")!;
    expect(compose).toMatchObject({ phase: "pipeline", startMs: 200, endMs: 4200, durationMs: 4000, outcome: "ok" });
    // One bar, not two: the exit closed the bar the enter opened.
    expect(run.spans.filter((s) => s.node === "compose")).toHaveLength(1);
  });

  it("still draws a stage that only reported when it finished", () => {
    const run = newRun();
    ingestEvent(run, { ts: at(0), event: "node.enter", node: "validate", spanId: "s1" });
    const t0 = Date.UTC(2026, 6, 25, 9, 0, 0);
    ingestEvent(run, { ts: at(3), event: "stage.exit", node: "reflow", group: "compose", startedAtMs: t0 + 2900, durationMs: 100 });
    expect(run.spans.find((s) => s.node === "reflow")).toMatchObject({ startMs: 2900, endMs: 3000, durationMs: 100 });
  });

  it("never lets consecutive stages overlap, however the durations round", () => {
    // The scripts run one after another. Both ends therefore come from real timestamps: reconstructing
    // an end as start + a duration rounded to hundredths of a second pushed it past the next stage's
    // start, and the concurrency sweep then reported two agents where there was one.
    const run = newRun();
    const t0 = Date.UTC(2026, 6, 25, 9, 0, 0);
    const stage = (name: string, startAt: number, endAt: number, roundedSecs: number) => {
      ingestEvent(run, { ts: new Date(t0 + startAt).toISOString(), event: "stage.enter", node: name, group: "compose", startedAtMs: t0 + startAt });
      ingestEvent(run, {
        ts: new Date(t0 + endAt).toISOString(),
        event: "stage.exit",
        node: name,
        group: "compose",
        startedAtMs: t0 + startAt,
        durationMs: Math.round(roundedSecs * 1000), // what the script reported, to 2 decimals
      });
    };
    stage("normalize", 15, 93, 0.08);
    stage("context", 93, 473, 0.38);
    stage("compose", 474, 4214, 3.74);
    expect(timelineStats(run.spans).peakConcurrency).toBe(1);
    const sorted = run.spans.slice().sort((a, b) => a.startMs - b.startMs);
    for (let i = 1; i < sorted.length; i += 1) expect(sorted[i]!.startMs).toBeGreaterThanOrEqual(sorted[i - 1]!.endMs!);
    // And a bar's length always equals its label.
    for (const span of run.spans) expect(span.durationMs).toBe(span.endMs! - span.startMs);
  });

  it("prefers the reported start over one inferred from a rounded duration", () => {
    // Back-computing start from a duration rounded to hundredths made two sequential stages overlap
    // by a millisecond, and the chart then claimed two agents ran at once.
    const run = newRun();
    const t0 = Date.UTC(2026, 6, 25, 9, 0, 0);
    ingestEvent(run, { ts: at(0), event: "node.enter", node: "interpret", spanId: "s1" });
    ingestEvent(run, { ts: at(0), event: "interpret.done", node: "interpret", spanId: "s1", durationMs: 0 });
    ingestEvent(run, { ts: at(1, 4), event: "stage.exit", node: "verify", group: "compose", startedAtMs: t0 + 400, durationMs: 640 });
    ingestEvent(run, { ts: at(1, 700), event: "stage.exit", node: "quality", group: "compose", startedAtMs: t0 + 1044, durationMs: 660 });
    expect(timelineStats(run.spans).peakConcurrency).toBe(1);
  });
});

describe("what a reader must not lose", () => {
  it("pins warnings and errors on the axis instead of only in the log", () => {
    const run = newRun();
    ingestEvent(run, { ts: at(0), event: "node.enter", node: "intake", spanId: "s1" });
    ingestEvent(run, { ts: at(2), event: "lane.no_envelope", node: "image-fold", level: "error", message: "x.png returned nothing usable" });
    expect(run.marks).toEqual([{ atMs: 2000, level: "error", node: "image-fold", text: "x.png returned nothing usable" }]);
  });

  it("keeps an entry with no exit, because a worker that died is the thing worth seeing", () => {
    const run = newRun();
    ingestEvent(run, { ts: at(0), event: "node.enter", node: "image-worker", spanId: "s1", sourceId: "images/dead.png" });
    expect(run.spans).toHaveLength(1);
    expect(run.spans[0]).toMatchObject({ endMs: null, outcome: null, label: "dead.png" });
    expect(run.openSpans.size).toBe(1);
  });

  it("measures every offset from the first event, so the axis starts at zero", () => {
    const run = newRun();
    ingestEvent(run, { ts: at(30), event: "node.enter", node: "interpret", spanId: "s1" });
    ingestEvent(run, { ts: at(31), event: "interpret.done", node: "interpret", spanId: "s1", durationMs: 1000 });
    expect(run.spans[0]).toMatchObject({ startMs: 0, endMs: 1000 });
  });

  it("survives a record with no usable timestamp", () => {
    const run = newRun();
    ingestEvent(run, { event: "node.enter", node: "interpret", spanId: "s1" });
    expect(run.spans).toHaveLength(1);
    expect(Number.isFinite(run.spans[0]!.startMs)).toBe(true);
  });

  it("reports nothing rather than NaN for a run with no spans", () => {
    expect(timelineStats([])).toEqual({ wallMs: 0, agentMs: 0, peakConcurrency: 0, spans: 0 });
  });
});
