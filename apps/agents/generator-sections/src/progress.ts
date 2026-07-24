// A per-run progress channel. runSmart takes an onLog callback directly, but when the agent drives
// composition the tool (compose_smart) is invoked deep inside LangGraph with no way to thread a
// callback through its fixed (input-only) signature. AsyncLocalStorage carries the caller's onLog
// across that gap so the deterministic pipeline's per-stage lines still surface — and it is
// per-async-context, so two concurrent jobs (JOB_CONCURRENCY) never cross their progress streams.
import { AsyncLocalStorage } from "node:async_hooks";

type Sink = (line: string) => void;

const store = new AsyncLocalStorage<Sink>();

/** Run `fn` with `sink` as the ambient progress sink for everything it (transitively) awaits. */
export function withProgress<T>(sink: Sink | undefined, fn: () => Promise<T>): Promise<T> {
  return sink ? store.run(sink, fn) : fn();
}

/** Emit a progress line to the ambient sink, if one is active. A no-op otherwise. */
export function emitProgress(line: string): void {
  store.getStore()?.(line);
}
