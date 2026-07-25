// runAgent — the one place the graph is driven. The CLI, the UI server and an in-process caller
// all come through here, so tracing, the run log and progress streaming are wired once.
//
// Unlike runSmart (deterministic, keyless, no graph), this runs the backbone: interpret the
// request, compose, validate, repair within bounds, report. It no longer REQUIRES an API key —
// every LLM node has a deterministic fallback, so a keyless run still produces a real report
// through the real graph rather than a shortcut around it.
import { FileCache, makeCheckpointer } from "./checkpoint";
import { RECURSION_LIMIT, describeModel, getProvider, hasApiKey } from "./config";
import { buildGraph, initialState, type GraphDeps } from "./graph";
import { RunLog, newRunId, withRunLog } from "./log";
import { withProgress } from "./progress";
import type { ComposeReport } from "./report";
import type { State } from "./state";
import { langchainCallbacks, traceJob } from "./telemetry";
import { describeUsage, withUsage } from "./usage";

export interface RunAgentOptions {
  /** Live progress: node lines, pipeline stages, lane envelopes — one line each. */
  onLog?: (line: string) => void;
  /** Structured events off the graph's `custom` channel, namespaced by subgraph. */
  onEvent?: (event: Record<string, unknown>, namespace: string[]) => void;
  /** Reuse a run id (the UI's), so uploads, artifacts, checkpoints and traces all agree. */
  runId?: string;
  /** Seams for tests. */
  deps?: GraphDeps;
  /** Resume the run with this id instead of starting it: the checkpointer replays what already
   * finished, so a crash after intake costs nothing to recover from. */
  resume?: boolean;
  /** false → in-memory checkpoints and no cross-process read cache (tests). */
  persist?: boolean;
}

/** Run the agent over a natural-language request; resolves to the structured ComposeReport. */
export async function runAgent(request: string, opts: RunAgentOptions = {}): Promise<ComposeReport> {
  const emit = opts.onLog ?? (() => {});
  const provider = getProvider();
  const { model } = describeModel();
  const runId = opts.runId ?? newRunId();
  const keyed = hasApiKey();
  emit(
    keyed
      ? `model: ${provider}/${model} — agent backbone (interpret → compose → report)`
      : "model: none — keyless run: every decision node uses its deterministic fallback",
  );

  const log = new RunLog(runId);
  // Durability and the read cache are wired here, once, so every entry point gets them.
  const checkpointer = await makeCheckpointer({ persistent: opts.persist !== false });
  const app = buildGraph({
    checkpointer,
    ...(opts.persist === false ? {} : { cache: new FileCache() }),
    ...opts.deps,
  });
  let report: ComposeReport | undefined;

  const { usage } = await withUsage(() =>
    withProgress(opts.onLog, () =>
    withRunLog(log, async () => {
      log.emit({ event: "run.start", runId, message: `run ${runId} — "${request}"`, provider, model, keyed });
      // One root trace per run, with sessionId = runId so the trace, the JSONL log and the
      // artifact directory can all be reached from each other.
      return traceJob(
        "brochure-run",
        {
          input: request,
          sessionId: runId,
          tags: ["brochure-agent-smart", provider, model],
          metadata: { provider, model, runId, keyless: !keyed },
          onTraceId: (traceId) => {
            log.setTraceId(traceId);
            log.emit({ event: "trace.open", traceId, message: `langfuse trace ${traceId}` });
          },
        },
        async () => {
          // `null` input RESUMES the thread; an input restarts it from START, which would re-read
          // every PDF. That distinction is the whole value of the checkpointer.
          const input = opts.resume ? null : (initialState(request, runId) as Partial<State>);
          const stream = await app.stream(input, {
            streamMode: ["updates", "custom"],
            subgraphs: true,
            recursionLimit: RECURSION_LIMIT,
            configurable: { thread_id: runId },
            durability: "async",
            callbacks: langchainCallbacks(),
          });
          for await (const chunk of stream) {
            const [namespace, mode, payload] = normalizeChunk(chunk);
            if (mode === "custom") {
              opts.onEvent?.(payload as Record<string, unknown>, namespace);
              continue;
            }
            for (const delta of Object.values((payload ?? {}) as Record<string, { result?: ComposeReport | null }>)) {
              if (delta?.result) report = delta.result;
            }
          }
          log.emit({
            event: "run.end",
            runId,
            status: report?.status ?? "unknown",
            message: `run ${runId} → ${report?.status ?? "no report"}`,
          });
          return report ?? null;
        },
      );
    }),
  ),
  );

  if (!report) throw new Error("the graph ended without producing a report");
  // Usage is attached after the fact: the report node cannot know what the report node itself spent.
  report.usage = usage.calls ? usage : null;
  log.emit({ event: "usage", ...usage, message: describeUsage(usage) });
  if (usage.calls) emit(describeUsage(usage));
  emit(`${report.status.toUpperCase()} — ${report.summary}`);
  return report;
}

/** `subgraphs: true` yields [namespace, mode, payload]; without it, [mode, payload]. Accept both
 * so a config change cannot silently stop the event forwarding. */
function normalizeChunk(chunk: unknown): [string[], string, unknown] {
  if (Array.isArray(chunk) && chunk.length === 3) return [chunk[0] as string[], chunk[1] as string, chunk[2]];
  if (Array.isArray(chunk) && chunk.length === 2) return [[], chunk[0] as string, chunk[1]];
  return [[], "updates", chunk];
}
