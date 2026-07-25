// One-shot JSON entry for the GRAPH — the spawn target for the UI server, and the sibling of
// run-once.ts (which runs only the deterministic pipeline). Arguments arrive already resolved, so
// the interpret node short-circuits instead of guessing at a request nobody typed.
//
//   tsx src/run-graph.ts '{"runId":"run-…","data":"<path|hint>","ds":"<path|hint>","kind":"brochure","out":"<dir>"}'
//
// stdout: exactly one ComposeReport JSON. stderr: one progress line per node/stage.
// Exit: 0 pass · 1 fail · 2 error/usage · 3 needs_input.
import { forwardEvent } from "./event-channel";
import { newRunId } from "./log";
import type { ComposeReport } from "./report";
import { runAgent } from "./run-agent";
import type { ComposeIntent } from "./state";
import { shutdownTelemetry } from "./telemetry";

interface GraphRunInput {
  runId?: string;
  request?: string;
  data?: string;
  ds?: string;
  kind?: ComposeIntent["kind"];
  seed?: number;
  front?: ComposeIntent["front"];
  back?: ComposeIntent["back"];
  planPath?: string;
  candidates?: number;
  out?: string;
}

const EXIT_BY_STATUS: Record<ComposeReport["status"], number> = { pass: 0, fail: 1, error: 2, needs_input: 3 };
const msg = (e: unknown): string => (e instanceof Error ? e.message : String(e));

const raw = process.argv[2];
if (!raw) {
  console.error(
    'usage: tsx src/run-graph.ts \'{"data":"<path|hint>","ds":"<path|hint>","out":"<dir>"}\' — prints one ComposeReport JSON to stdout',
  );
  process.exit(2);
}

let input: GraphRunInput;
try {
  input = JSON.parse(raw) as GraphRunInput;
} catch (e) {
  process.stdout.write(JSON.stringify({ status: "error", error: `invalid JSON arg: ${msg(e)}` }));
  process.exit(2);
}

try {
  const runId = input.runId ?? newRunId();
  // A pre-resolved intent: the caller already knows the property and the brand, so there is
  // nothing for a model to infer. `why` records that, so the run stays explainable.
  const intent: ComposeIntent | null =
    input.data || input.ds || input.planPath
      ? {
          data: input.data ?? null,
          ds: input.ds ?? null,
          kind: input.kind ?? "brochure",
          seed: input.seed ?? null,
          front: input.front ?? "auto",
          back: input.back ?? "auto",
          planPath: input.planPath ?? null,
          candidates: input.candidates ?? null,
          out: input.out ?? null,
          why: "arguments supplied by the caller (no interpretation needed)",
        }
      : null;

  const report = await runAgent(input.request ?? "", {
    runId,
    onLog: (line) => console.error(line),
    // Every structured record the run emits, forwarded live on fd 3 for whoever spawned us. The
    // subgraph namespace rides along: it is how a worker is known to belong to the intake fan-out
    // rather than to the backbone.
    onEvent: (record, namespace) => forwardEvent(namespace.length ? { ...record, ns: namespace } : record),
    ...(intent ? { deps: { interpret: async () => intent } } : {}),
  });
  process.stdout.write(JSON.stringify(report));
  process.exitCode = EXIT_BY_STATUS[report.status];
} catch (e) {
  process.stdout.write(JSON.stringify({ status: "error", error: msg(e) }));
  process.exitCode = 2;
} finally {
  await shutdownTelemetry();
}
