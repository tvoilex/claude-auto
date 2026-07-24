// runAgent — the LLM-driven entry. Unlike runSmart (deterministic, keyless), this drives the
// LangGraph ReAct agent: the model reads a natural-language request, calls compose_smart (which
// still runs the deterministic planner + pipeline), may retry a bad hint ONCE, then distills the
// run into a structured ComposeReport. It ALWAYS calls the model, so it requires an API key.
import { AIMessage, HumanMessage, ToolMessage } from "@langchain/core/messages";
import { RECURSION_LIMIT, describeModel, getProvider, requireApiKey } from "./config";
import { buildGraph } from "./graph";
import { withProgress } from "./progress";
import type { ComposeReport } from "./report";
import { langchainCallbacks } from "./telemetry";

export interface RunAgentOptions {
  /** Live progress callback — agent tool-calls/results plus (via the ambient sink) pipeline stages. */
  onLog?: (line: string) => void;
}

/** A compact one-line view of a tool result for the progress log. */
function toolResultLine(body: string): string {
  try {
    const p = JSON.parse(body) as { ok?: boolean; pass?: boolean | null; artifactDir?: string | null };
    return `ok=${p.ok} pass=${p.pass} artifact=${p.artifactDir ?? "-"}`;
  } catch {
    return `${body.length} bytes`;
  }
}

/** Run the agent over a natural-language request; resolves to the structured ComposeReport. */
export async function runAgent(request: string, opts: RunAgentOptions = {}): Promise<ComposeReport> {
  const emit = opts.onLog ?? (() => {});
  const provider = getProvider();
  requireApiKey(provider); // the agent always calls the model — fail fast with a clear message
  const { model } = describeModel();
  emit(`model: ${provider}/${model} — agent (reads the request, calls compose_smart, may retry once)`);

  const app = buildGraph();
  let report: ComposeReport | undefined;

  // withProgress makes `emit` the ambient sink so compose_smart's pipeline stages stream through it.
  await withProgress(opts.onLog, async () => {
    const stream = await app.stream(
      { messages: [new HumanMessage(request)] },
      { streamMode: "updates", recursionLimit: RECURSION_LIMIT, callbacks: langchainCallbacks() },
    );
    for await (const update of stream) {
      for (const [node, delta] of Object.entries(update)) {
        const partial = delta as { messages?: unknown[]; result?: ComposeReport | null };
        if (partial?.result) report = partial.result;
        for (const message of partial?.messages ?? []) {
          if (message instanceof AIMessage) {
            for (const call of message.tool_calls ?? []) {
              emit(`[${node}] → ${call.name} ${JSON.stringify(call.args)}`);
            }
          } else if (message instanceof ToolMessage) {
            emit(`[${node}] ${message.name} → ${toolResultLine(typeof message.content === "string" ? message.content : "")}`);
          }
        }
      }
    }
  });

  if (!report) throw new Error("the agent ended without producing a report");
  emit(`${report.status.toUpperCase()} — ${report.summary}`);
  return report;
}
