// The CLI: a request in, ONE ComposeReport JSON on stdout, everything else on stderr.
// It drives the graph through runAgent rather than reimplementing the stream loop, so tracing,
// the JSONL run log and progress all behave identically here, in the UI and in-process.
import { assertScriptsPresent, dataPresent, describeModel, getProvider, hasApiKey } from "./config";
import type { ComposeReport } from "./report";
import { runAgent } from "./run-agent";
import { shutdownTelemetry } from "./telemetry";

const request = process.argv.slice(2).join(" ").trim();
if (!request) {
  console.log(`Usage: pnpm --filter @composer/generator-sections agent "<request>"

Examples:
  pnpm --filter @composer/generator-sections agent "smart CBRE brochure for the Dallas Parkway property"
  pnpm --filter @composer/generator-sections agent "quick Savills flyer for rock creek village"
  pnpm --filter @composer/generator-sections agent "compose 3 candidates for rock creek village on CBRE and pick the best"
  pnpm --filter @composer/generator-sections agent "re-run my edited plan at artifacts/<run>/plan.json"

Prints a structured JSON ComposeReport on stdout (format: README.md); progress goes to stderr.
Exit codes: 0 pass · 1 fail · 2 error · 3 needs_input.
Model comes from .env: LLM_PROVIDER + LLM_MODEL (or LLM_MODEL_MECHANICAL / _JUDGEMENT / _VISION).
With no API key the run still completes — every decision node falls back to its deterministic path.
Langfuse tracing engages automatically when LANGFUSE_PUBLIC_KEY + LANGFUSE_SECRET_KEY are set.`);
  process.exit(2);
}

const EXIT_BY_STATUS: Record<ComposeReport["status"], number> = { pass: 0, fail: 1, error: 2, needs_input: 3 };

try {
  assertScriptsPresent();
  const present = dataPresent();
  if (!present.calibration) console.error("[agent] ⚠ data/calibration.json missing — packing degrades to heuristic weights (run: pnpm calibrate)");
  if (!present.facets) console.error("[agent] ⚠ data/facets.json missing — cohesion scoring disabled (run: pnpm facets)");
  const provider = getProvider();
  const { model } = describeModel();
  const effort = process.env.LLM_EFFORT?.trim();
  if (hasApiKey()) console.error(`[agent] provider=${provider} model=${model}${effort ? ` effort=${effort}` : ""}`);
  else console.error(`[agent] no ${provider} API key — running keyless (deterministic fallbacks at every decision node)`);

  const report = await runAgent(request, { onLog: (line) => console.error(`[agent] ${line}`) });
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = EXIT_BY_STATUS[report.status];
} catch (e) {
  console.error(`error: ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 2;
} finally {
  await shutdownTelemetry();
}
