import { AIMessage, HumanMessage, ToolMessage } from "@langchain/core/messages";
import { RECURSION_LIMIT, assertScriptsPresent, dataPresent, getProvider, requireApiKey } from "./config";
import { buildGraph } from "./graph";
import type { ComposeReport } from "./report";
import { langchainCallbacks, shutdownTelemetry, traceJob } from "./telemetry";

const request = process.argv.slice(2).join(" ").trim();
if (!request) {
  console.log(`Usage: pnpm --filter @composer/generator-sections agent "<request>"

Examples:
  pnpm --filter @composer/generator-sections agent "smart CBRE brochure for the Dallas Parkway property"
  pnpm --filter @composer/generator-sections agent "quick JLL flyer for rock creek village"
  pnpm --filter @composer/generator-sections agent "compose 3 candidates for rock creek village on CBRE and pick the best"
  pnpm --filter @composer/generator-sections agent "re-run my edited plan at artifacts/<run>/plan.json"

Prints a structured JSON ComposeReport on stdout (format: README.md); progress goes to stderr.
Exit codes: 0 pass · 1 fail · 2 error · 3 needs_input.
Model comes from .env: LLM_PROVIDER (openai | anthropic | moonshot) + LLM_MODEL.
Langfuse tracing engages automatically when LANGFUSE_PUBLIC_KEY + LANGFUSE_SECRET_KEY are set.`);
  process.exit(2);
}

const EXIT_BY_STATUS: Record<ComposeReport["status"], number> = {
  pass: 0,
  fail: 1,
  error: 2,
  needs_input: 3,
};

try {
  assertScriptsPresent();
  const present = dataPresent();
  if (!present.calibration) console.error("[agent] ⚠ data/calibration.json missing — packing degrades to heuristic weights (run: pnpm calibrate)");
  if (!present.facets) console.error("[agent] ⚠ data/facets.json missing — cohesion scoring disabled (run: pnpm facets)");
  const provider = getProvider();
  const model = process.env.LLM_MODEL ?? "(default)";
  requireApiKey(provider);
  // Progress goes to stderr so stdout stays clean, pipeable JSON.
  const effort = process.env.LLM_EFFORT?.trim();
  console.error(`[agent] provider=${provider} model=${model}${effort ? ` effort=${effort}` : ""}`);

  const app = buildGraph();
  let report: ComposeReport | undefined;

  await traceJob(
    "brochure-agent-smart",
    {
      input: request,
      tags: ["brochure-agent-smart"],
      metadata: { provider, model },
      onTraceId: (traceId) => console.error(`[langfuse] trace ${traceId}`),
    },
    async () => {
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
                console.error(`[${node}] calling ${call.name} ${JSON.stringify(call.args)}`);
              }
            } else if (message instanceof ToolMessage) {
              const body = typeof message.content === "string" ? message.content : "";
              let line = `${body.length} bytes`;
              try {
                const parsed = JSON.parse(body) as { ok?: boolean; pass?: boolean | null; artifactDir?: string | null };
                line = `ok=${parsed.ok} pass=${parsed.pass} artifact=${parsed.artifactDir ?? "-"}`;
              } catch {
                /* non-JSON tool output: keep the byte count */
              }
              console.error(`[${node}] ${message.name} → ${line}`);
            }
          }
        }
      }
      return report ?? null;
    },
  );

  if (!report) throw new Error("the graph ended without producing a report");
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = EXIT_BY_STATUS[report.status];
} catch (e) {
  console.error(`error: ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 2;
} finally {
  await shutdownTelemetry();
}
