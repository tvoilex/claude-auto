// The run log — the thing you read after a run where 3 of 40 files went missing.
//
// Three sinks, three jobs, ONE emit path:
//   stdout                        callers parse exactly one JSON object (untouched here)
//   the human progress line       CLI stderr / the UI's SSE feed, via progress.ts's sink
//                                 and the graph's `custom` stream channel
//   artifacts/<run>/agent.jsonl   one JSON object per line, survives the process
//
// Every node entry/exit, every lane envelope, every repair round and every skipped source goes
// through emit() once, so the JSONL and the live log can never disagree about what happened.
import { appendFileSync, existsSync, mkdirSync, renameSync } from "node:fs";
import { AsyncLocalStorage } from "node:async_hooks";
import { join } from "node:path";
import { getWriter } from "@langchain/langgraph";
import { emitProgress } from "./progress";

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogEvent {
  event: string;
  level?: LogLevel;
  node?: string;
  sourceId?: string;
  durationMs?: number;
  /** Anything else worth having at 2am. Kept small — this is a log, not a data store. */
  [key: string]: unknown;
}

/** A human line for the live log. Absent → the event is JSONL-only (too noisy for a human). */
type Liner = (event: LogEvent) => string | null;

const DEFAULT_LINER: Liner = (e) => {
  const parts: string[] = [];
  if (e.node) parts.push(`[${e.node}]`);
  parts.push(String(e.message ?? e.event));
  if (e.sourceId) parts.push(`· ${e.sourceId}`);
  if (typeof e.durationMs === "number") parts.push(`· ${(e.durationMs / 1000).toFixed(1)}s`);
  return parts.join(" ");
};

export class RunLog {
  readonly runId: string;
  private dir: string | null = null;
  private file: string | null = null;
  private traceId: string | null = null;
  /** Buffered until a directory exists — the artifact dir is only known after compose. */
  private pending: string[] = [];
  private liner: Liner;
  /** Monotonic span counter. One log per run, so a plain counter is unique within it. */
  private spans = 0;

  constructor(runId: string, opts: { dir?: string | null; liner?: Liner } = {}) {
    this.runId = runId;
    this.liner = opts.liner ?? DEFAULT_LINER;
    if (opts.dir) this.bind(opts.dir);
  }

  /** Point the log at a directory, flushing anything buffered. Re-binding MOVES the file, so
   * the log follows the run when identity resolution renames the artifact dir. */
  bind(dir: string): void {
    const target = join(dir, "agent.jsonl");
    if (this.file && existsSync(this.file) && this.file !== target) {
      try {
        mkdirSync(dir, { recursive: true });
        renameSync(this.file, target);
        this.dir = dir;
        this.file = target;
        return;
      } catch {
        /* cross-device or a vanished dir — fall through and start a fresh file */
      }
    }
    try {
      mkdirSync(dir, { recursive: true });
      this.dir = dir;
      this.file = target;
      if (this.pending.length) {
        appendFileSync(target, this.pending.join(""));
        this.pending = [];
      }
    } catch {
      /* logging must never fail a run */
    }
  }

  setTraceId(traceId: string | null): void {
    this.traceId = traceId;
  }

  get traceIdValue(): string | null {
    return this.traceId;
  }

  get path(): string | null {
    return this.file;
  }

  /** The one emit path. `runtime` is a node's second argument — pass it so the event also
   * reaches streamMode:"custom" consumers (the exported writer() helper does NOT: it reads
   * config.configurable.writer, which the runtime never populates). */
  emit(event: LogEvent, runtime?: unknown): void {
    const record = {
      ts: new Date().toISOString(),
      level: event.level ?? "info",
      runId: this.runId,
      ...(this.traceId ? { traceId: this.traceId } : {}),
      ...event,
    };
    const line = `${JSON.stringify(record)}\n`;
    try {
      if (this.file) appendFileSync(this.file, line);
      else this.pending.push(line);
    } catch {
      /* best effort, always */
    }
    const human = this.liner(event);
    if (human) emitProgress(human);
    if (runtime !== undefined) {
      try {
        getWriter(runtime as never)?.(record);
      } catch {
        /* not streaming custom — fine */
      }
    }
  }

  /**
   * Time a node: logs entry now, and exit (with duration) when you call the returned done().
   *
   * Both ends carry the same `spanId`, and `meta` is stamped on both. That pairing is what makes a
   * lifetime view possible: sixteen image workers fanning out at once emit sixteen identical
   * "image-worker…" entries, and without an id on each end there is no way to tell which exit
   * belongs to which entry — so no way to know that four of them overlapped and one took 7.3s.
   */
  node(name: string, runtime?: unknown, meta: Record<string, unknown> = {}): (detail?: LogEvent) => void {
    const t0 = Date.now();
    const spanId = `s${++this.spans}`;
    this.emit({ event: "node.enter", node: name, spanId, ...meta, message: `${name}…` }, runtime);
    return (detail: LogEvent = { event: "node.exit" }) =>
      this.emit(
        {
          ...meta,
          ...detail,
          event: detail.event ?? "node.exit",
          node: name,
          spanId,
          durationMs: Date.now() - t0,
          message: detail.message ?? `${name} done`,
        },
        runtime,
      );
  }
}

// The active log, carried across the whole async subtree of a run so any node can log without
// threading a logger through LangGraph's fixed node signature. Same pattern as progress.ts, and
// per-async-context, so two concurrent runs never cross their logs.
const store = new AsyncLocalStorage<RunLog>();

export function withRunLog<T>(log: RunLog, fn: () => Promise<T>): Promise<T> {
  return store.run(log, fn);
}

/** The active run log, or a throwaway one when nothing is bound (unit tests, direct calls). */
export function runLog(): RunLog {
  return store.getStore() ?? fallback();
}

let fallbackLog: RunLog | null = null;
const fallback = () => (fallbackLog ??= new RunLog("unbound"));

/** Convenience: log to the active run log. */
export const logEvent = (event: LogEvent, runtime?: unknown): void => runLog().emit(event, runtime);

/** A readable run id — also the checkpoint thread id and the Langfuse session id. */
export function newRunId(now: Date = new Date()): string {
  const [date, time] = now.toISOString().split("T");
  return `run-${date!.replace(/-/g, "")}-${time!.slice(0, 8).replace(/:/g, "")}`;
}
