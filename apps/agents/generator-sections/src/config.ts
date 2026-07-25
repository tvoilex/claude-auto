import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ChatAnthropic } from "@langchain/anthropic";
import { ChatOpenAI } from "@langchain/openai";
import { config as loadDotenv } from "dotenv";
import { usageHandler } from "./usage";
/** Intake ceilings and format scope. Shared verbatim with apps/ui/server.mjs, which reads the
 * same JSON — the UI accepting a file intake would reject is exactly the drift to avoid. */
import INTAKE_LIMITS from "../intake-limits.json";

export { INTAKE_LIMITS };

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
/** The ONE definition of a valid record. `intake/prune.ts` reads its row requirements out of here. */
export const LIB_SPEC_MJS = join(SKILL_SCRIPTS_DIR, "lib-spec.mjs");
export const CATALOG_JSON = join(LIBRARY_DIR, "catalog.json");
export const SAMPLE_DATA_JSON = join(LIBRARY_DIR, "sample-data.json");

/** Where compose runs land and where design systems live (dirs keyed on _ds_manifest.json). */
export const ARTIFACTS_DIR = join(REPO_ROOT, "artifacts");
export const DS_OUTPUT_DIR = join(REPO_ROOT, "design-systems");

/** Checked-in measurement/tagging data the planner consumes (regenerate: pnpm calibrate / facets). */
export const DATA_DIR = join(PKG_DIR, "data");
export const CALIBRATION_JSON = join(DATA_DIR, "calibration.json");
export const FACETS_JSON = join(DATA_DIR, "facets.json");

export const MAX_FILE_BYTES = INTAKE_LIMITS.maxFileBytes;
export const MAX_FILES_PER_RUN = INTAKE_LIMITS.maxFilesPerRun;
export const MAX_RUN_BYTES = INTAKE_LIMITS.maxRunBytes;
/** A hanging PDF parse must not stall the run: a hard wall-clock cap per worker ATTEMPT. */
export const WORKER_TIMEOUT_MS = INTAKE_LIMITS.workerTimeoutMs;
/** 40 files × one vision call each will hit provider limits; this is the one knob to turn. */
export const MAX_CONCURRENCY = INTAKE_LIMITS.maxConcurrency;
/** Repair must not oscillate: two rounds, keep-better, then ship the best one. */
export const MAX_REPAIR_ROUNDS = INTAKE_LIMITS.maxRepairRounds;

/**
 * Cache generation for intake's per-file reads. BUMP IT when an extractor, a lane prompt or the
 * fragment/facet schema changes.
 *
 * The cache key is content hash + reader identity + this. The hash proves the FILE did not change;
 * nothing else proves the CODE that read it did not. Without a generation, editing `text/extract.ts`
 * or a worker prompt leaves an hour (the ttl) of envelopes produced by logic that no longer exists —
 * and a stale envelope is indistinguishable from a fresh one, which is this repo's whole catalogue of
 * bugs in one sentence.
 */
export const INTAKE_CACHE_VERSION = 1;

/** Where run state that outlives a process lives: checkpoints and the read cache. */
export const STATE_DIR = join(PKG_DIR, ".state");
export const CHECKPOINT_DB = join(STATE_DIR, "checkpoints.sqlite");
export const READ_CACHE_DIR = join(STATE_DIR, "cache");

/** Whole-pipeline wall-clock budget (reported, not enforced per-stage). */
export const PIPELINE_BUDGET_S = 120;
/** Per-spawn ceilings: Chrome stages get one page-load each; compose/normalize are instant. */
export const STAGE_TIMEOUT_MS = 60_000;
/** Calibration composes multi-page synthetic docs — give Chrome more room. */
export const CALIBRATE_TIMEOUT_MS = 120_000;

/** Sized to the backbone's real worst case, not guessed. One super-step each for interpret,
 * triage, the two lanes (a subgraph is one step to its parent — the fan-out inside it spends the
 * lane's own budget), reconcile, persist_dossier, select_content, then compose+validate, then
 * MAX_REPAIR_ROUNDS × (repair+compose+validate), then report: ~9 + 3×2 + 1 = 16. 40 leaves room
 * for a node added without re-deriving this, and still stops a runaway loop long before a
 * provider bill does. */
export const RECURSION_LIMIT = 40;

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

/** Is a key present for the configured provider? The graph's LLM nodes each degrade to a
 * deterministic fallback when it isn't, which is what keeps `smoke` keyless end to end. */
export function hasApiKey(): boolean {
  const provider = process.env.LLM_PROVIDER ?? "anthropic";
  const envVar = KEY_VARS[provider as Provider];
  return Boolean(envVar && process.env[envVar]);
}

/** Per-node model choice. Mechanical nodes (triage, per-file workers, folds) are cheap and
 * high-volume; judgement nodes (reconcile, select_content, repair) decide what the piece says;
 * vision reads images. Splitting them is the difference between "the image lane costs 20× the
 * text lane" being a surprise and being a budget line. */
export type ModelRole = "mechanical" | "judgement" | "vision";

const ROLE_MODELS: Record<Provider, Record<ModelRole, string>> = {
  // gpt-5.4-mini supports only its single default effort — leave LLM_EFFORT unset for it.
  // gpt-5.6-luna refuses tools + reasoning on chat completions, so any effort above "none"
  // flips it to the Responses API (see makeModel).
  openai: { mechanical: "gpt-5.4-mini", judgement: "gpt-5.6-luna", vision: "gpt-5.6-luna" },
  anthropic: { mechanical: "claude-sonnet-5", judgement: "claude-sonnet-5", vision: "claude-sonnet-5" },
  moonshot: { mechanical: "kimi-k2-turbo-preview", judgement: "kimi-k2-turbo-preview", vision: "kimi-k2-turbo-preview" },
};

const ROLE_ENV: Record<ModelRole, string> = {
  mechanical: "LLM_MODEL_MECHANICAL",
  judgement: "LLM_MODEL_JUDGEMENT",
  vision: "LLM_MODEL_VISION",
};

const DEFAULT_MODELS: Record<Provider, string> = {
  openai: ROLE_MODELS.openai.mechanical,
  anthropic: ROLE_MODELS.anthropic.mechanical,
  moonshot: ROLE_MODELS.moonshot.mechanical,
};

/** Which model a role resolves to: explicit override → per-role env → global LLM_MODEL → default. */
export function modelForRole(role: ModelRole, provider: Provider = getProvider()): string {
  return process.env[ROLE_ENV[role]] ?? process.env.LLM_MODEL ?? ROLE_MODELS[provider][role];
}

/** The provider/model that WOULD be used for an LLM call (the judge). Read straight from env so it
 * never throws — logging the model must never break an LLM-free compose over a bad LLM_PROVIDER. */
export function describeModel(): { provider: string; model: string } {
  const provider = process.env.LLM_PROVIDER ?? "anthropic";
  const known = provider === "openai" || provider === "anthropic" || provider === "moonshot";
  const model = process.env.LLM_MODEL ?? (known ? DEFAULT_MODELS[provider as Provider] : "unknown");
  return { provider, model };
}

const EFFORT_LEVELS = ["none", "minimal", "low", "medium", "high", "xhigh"] as const;
export type Effort = (typeof EFFORT_LEVELS)[number];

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

export interface ModelOptions {
  /** Which tier this call belongs to. Ignored when `model` is given explicitly. */
  role?: ModelRole;
  /** Exact model id, overriding role and env. */
  model?: string;
  /** Reasoning effort, overriding LLM_EFFORT for this call. */
  effort?: Effort;
  /** Output ceiling — raise it for nodes that emit long structured records. */
  maxTokens?: number;
}

/** Completions here are short report relays (≤4k tokens) plus the occasional judge vision
 * call — the apps/api streaming:true requirement for 32k-token calls does not apply. */
export function makeModel(opts: ModelOptions = {}): ChatAnthropic | ChatOpenAI {
  const provider = getProvider();
  const model = opts.model ?? (opts.role ? modelForRole(opts.role, provider) : (process.env.LLM_MODEL ?? DEFAULT_MODELS[provider]));
  const maxTokens = opts.maxTokens ?? 4096;
  const effort = opts.effort ?? getEffort();
  // Usage accounting is attached HERE, at construction, so a new call site cannot forget to measure
  // itself — the alternative is discovering the image lane's cost on an invoice.
  const callbacks = [usageHandler(opts.role ?? "default")];
  switch (provider) {
    case "anthropic":
      return new ChatAnthropic({ model, maxTokens, callbacks });
    case "openai":
      // gpt-5.6-luna only allows tools + real reasoning effort on /v1/responses, so any
      // effort above "none" flips the client to the Responses API; unset/none stays on
      // chat completions (gpt-5.4-mini's proven path).
      return new ChatOpenAI({
        model,
        maxTokens,
        callbacks,
        ...(effort ? { reasoning: { effort } } : {}),
        useResponsesApi: effort !== undefined && effort !== "none",
      });
    case "moonshot":
      // Moonshot (Kimi) speaks the OpenAI protocol, including tool calling.
      return new ChatOpenAI({
        model,
        maxTokens,
        callbacks,
        apiKey: process.env.MOONSHOT_API_KEY,
        configuration: { baseURL: process.env.MOONSHOT_BASE_URL ?? "https://api.moonshot.ai/v1" },
      });
  }
}
