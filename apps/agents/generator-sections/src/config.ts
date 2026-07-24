import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ChatAnthropic } from "@langchain/anthropic";
import { ChatOpenAI } from "@langchain/openai";
import { config as loadDotenv } from "dotenv";

/** apps/agents/generator-sections/ (src/ is one level down from the package root). */
export const PKG_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// generator-sections -> agents -> apps -> repo root (3 up from the package root).
export const REPO_ROOT = resolve(PKG_DIR, "../../..");

loadDotenv({ path: join(PKG_DIR, ".env"), quiet: true });

/** The v4 compose scripts are vendored into this package's ./scripts — their path anchors
 * (repo root, jsdom via apps/web, library, mock-data, design-systems, artifacts) were rewritten
 * for this location. The smart planner itself is TS in this package; it reads the BUILT library
 * catalog (<repo root>/library/catalog.json, rebuilt by build_catalog.mjs after any library change). */
export const SKILL_SCRIPTS_DIR = join(PKG_DIR, "scripts");
export const LIBRARY_DIR = join(REPO_ROOT, "library");
export const NORMALIZE_MJS = join(SKILL_SCRIPTS_DIR, "normalize.mjs");
export const EMIT_PLAN_CONTEXT_MJS = join(SKILL_SCRIPTS_DIR, "emit_plan_context.mjs");
export const COMPOSE_MJS = join(SKILL_SCRIPTS_DIR, "compose.mjs");
export const VERIFY_ARTIFACT_MJS = join(SKILL_SCRIPTS_DIR, "verify_artifact.mjs");
export const QUALITY_CHECK_MJS = join(SKILL_SCRIPTS_DIR, "quality_check.mjs");
export const PLAN_REPAIR_MJS = join(SKILL_SCRIPTS_DIR, "plan_repair.mjs");
export const RENDER_CHECK_MJS = join(SKILL_SCRIPTS_DIR, "render_check.mjs");
export const MEASURE_SECTIONS_MJS = join(SKILL_SCRIPTS_DIR, "measure_sections.mjs");
export const CATALOG_JSON = join(LIBRARY_DIR, "catalog.json");
export const SAMPLE_DATA_JSON = join(LIBRARY_DIR, "sample-data.json");

/** Where compose runs land and where design systems live (dirs keyed on _ds_manifest.json). */
export const ARTIFACTS_DIR = join(REPO_ROOT, "artifacts");
export const DS_OUTPUT_DIR = join(REPO_ROOT, "design-systems");

/** Checked-in measurement/tagging data the planner consumes (regenerate: pnpm calibrate / facets). */
export const DATA_DIR = join(PKG_DIR, "data");
export const CALIBRATION_JSON = join(DATA_DIR, "calibration.json");
export const FACETS_JSON = join(DATA_DIR, "facets.json");

/** Whole-pipeline wall-clock budget (reported, not enforced per-stage). */
export const PIPELINE_BUDGET_S = 120;
/** Per-spawn ceilings: Chrome stages get one page-load each; compose/normalize are instant. */
export const STAGE_TIMEOUT_MS = 60_000;
/** Calibration composes multi-page synthetic docs — give Chrome more room. */
export const CALIBRATE_TIMEOUT_MS = 120_000;

/** One tool call costs 3 super-steps (agent → tools → agent); 13 allows compose plus one
 * corrective retry (e.g. an ambiguous data hint) and the respond tail, never a runaway loop. */
export const RECURSION_LIMIT = 13;

/** Candidates judge is OFF unless the tool arg or CANDIDATES env asks for 2-4 seeds. */
export const CANDIDATES_DEFAULT = 0;

const REQUIRED_SCRIPTS = [
  NORMALIZE_MJS,
  EMIT_PLAN_CONTEXT_MJS,
  COMPOSE_MJS,
  VERIFY_ARTIFACT_MJS,
  QUALITY_CHECK_MJS,
  PLAN_REPAIR_MJS,
  RENDER_CHECK_MJS,
  MEASURE_SECTIONS_MJS,
];

export function assertScriptsPresent(): void {
  for (const script of REQUIRED_SCRIPTS) {
    if (!existsSync(script)) throw new Error(`brochure-composer-v4 script not found at ${script}`);
  }
  if (!existsSync(CATALOG_JSON)) {
    throw new Error(
      `library catalog not found at ${CATALOG_JSON} — run: node ${join(SKILL_SCRIPTS_DIR, "build_catalog.mjs")}`,
    );
  }
}

/** Calibration/facets are checked-in data; missing files degrade the planner (heuristic
 * weights, no cohesion facets) rather than failing — callers surface the warning. */
export function dataPresent(): { calibration: boolean; facets: boolean } {
  return { calibration: existsSync(CALIBRATION_JSON), facets: existsSync(FACETS_JSON) };
}

export type Provider = "openai" | "anthropic" | "moonshot";

export function getProvider(): Provider {
  const provider = process.env.LLM_PROVIDER ?? "anthropic";
  if (provider === "openai" || provider === "anthropic" || provider === "moonshot") {
    return provider;
  }
  throw new Error(`LLM_PROVIDER must be openai | anthropic | moonshot, got "${provider}"`);
}

const KEY_VARS: Record<Provider, string> = {
  openai: "OPENAI_API_KEY",
  anthropic: "ANTHROPIC_API_KEY",
  moonshot: "MOONSHOT_API_KEY",
};

export function requireApiKey(provider: Provider): void {
  const envVar = KEY_VARS[provider];
  if (!process.env[envVar]) {
    throw new Error(`${envVar} is not set — copy .env.example to .env in ${PKG_DIR} and fill it`);
  }
}

const DEFAULT_MODELS: Record<Provider, string> = {
  openai: "gpt-5.4-mini",
  anthropic: "claude-sonnet-5",
  moonshot: "kimi-k2-turbo-preview",
};

/** The provider/model that WOULD be used for an LLM call (the judge). Read straight from env so it
 * never throws — logging the model must never break an LLM-free compose over a bad LLM_PROVIDER. */
export function describeModel(): { provider: string; model: string } {
  const provider = process.env.LLM_PROVIDER ?? "anthropic";
  const known = provider === "openai" || provider === "anthropic" || provider === "moonshot";
  const model = process.env.LLM_MODEL ?? (known ? DEFAULT_MODELS[provider as Provider] : "unknown");
  return { provider, model };
}

const EFFORT_LEVELS = ["none", "minimal", "low", "medium", "high", "xhigh"] as const;
type Effort = (typeof EFFORT_LEVELS)[number];

/** OpenAI reasoning effort (LLM_EFFORT). Unset sends nothing — the model's own default.
 * Efforts above "none" route through the Responses API (see makeModel) because gpt-5.6-luna
 * forbids tools + reasoning on /v1/chat/completions; gpt-5.4-mini only supports its single
 * default effort, so leave LLM_EFFORT unset there. */
function getEffort(): Effort | undefined {
  const effort = process.env.LLM_EFFORT?.trim();
  if (!effort) return undefined;
  if ((EFFORT_LEVELS as readonly string[]).includes(effort)) return effort as Effort;
  throw new Error(`LLM_EFFORT must be one of ${EFFORT_LEVELS.join(" | ")}, got "${effort}"`);
}

/** Completions here are short report relays (≤4k tokens) plus the occasional judge vision
 * call — the apps/api streaming:true requirement for 32k-token calls does not apply. */
export function makeModel(): ChatAnthropic | ChatOpenAI {
  const provider = getProvider();
  const model = process.env.LLM_MODEL ?? DEFAULT_MODELS[provider];
  const maxTokens = 4096;
  const effort = getEffort();
  switch (provider) {
    case "anthropic":
      return new ChatAnthropic({ model, maxTokens });
    case "openai":
      // gpt-5.6-luna only allows tools + real reasoning effort on /v1/responses, so any
      // effort above "none" flips the client to the Responses API; unset/none stays on
      // chat completions (gpt-5.4-mini's proven path).
      return new ChatOpenAI({
        model,
        maxTokens,
        ...(effort ? { reasoning: { effort } } : {}),
        useResponsesApi: effort !== undefined && effort !== "none",
      });
    case "moonshot":
      // Moonshot (Kimi) speaks the OpenAI protocol, including tool calling.
      return new ChatOpenAI({
        model,
        maxTokens,
        apiKey: process.env.MOONSHOT_API_KEY,
        configuration: { baseURL: process.env.MOONSHOT_BASE_URL ?? "https://api.moonshot.ai/v1" },
      });
  }
}
