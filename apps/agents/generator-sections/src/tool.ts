import { tool } from "@langchain/core/tools";
import { z } from "zod";
import type { ContentBrief } from "./brief/types";
import { CANDIDATES_DEFAULT, describeModel } from "./config";
import { makeJudge, runWithCandidates } from "./judge";
import { runSmartPipeline, type SmartComposeInput, type SmartComposeResult, type StageReport } from "./pipeline";
import { emitProgress } from "./progress";

const composeSchema = z
  .object({
    data: z
      .string()
      .optional()
      .describe(
        'Property data: a fuzzy hint ("2300 Valley View", "Dallas Parkway"), a raw property folder, or a canonical data.json path',
      ),
    ds: z
      .string()
      .optional()
      .describe('Design system: a fuzzy hint ("CBRE", "JLL", "Savills") or an exact package path'),
    kind: z.enum(["brochure", "flyer", "onepager", "leavebehind"]).optional(),
    out: z
      .string()
      .optional()
      .describe("Output dir (omit to let the pipeline pick artifacts/<record>--<ds>--smart)"),
    seed: z.number().int().optional().describe("Variant-pick seed (omit for the property-name default)"),
    front: z.enum(["kit", "bleed", "auto"]).optional().describe("Front cover style (default auto)"),
    back: z.enum(["on", "off", "auto"]).optional().describe("Decorative back cover (default auto)"),
    planPath: z
      .string()
      .optional()
      .describe("Re-run a user-edited plan.json from a previous run (mutually exclusive with data/ds)"),
    candidates: z
      .number()
      .int()
      .min(2)
      .max(4)
      .optional()
      .describe(
        "Compose N seed candidates and let the vision judge pick the most cohesive (2-4). Costs ~N× the compose time — set ONLY when the user asks for candidates/options/the best-looking result",
      ),
  })
  .superRefine((v, ctx) => {
    if (v.planPath) {
      if (v.data || v.ds) {
        ctx.addIssue({ code: "custom", message: "planPath cannot be combined with data/ds" });
      }
    } else if (!v.data || !v.ds) {
      ctx.addIssue({ code: "custom", message: "data and ds are both required unless planPath is given" });
    }
  });

export type ComposeSmartInput = z.infer<typeof composeSchema>;
export type { SmartComposeResult };

/** Per-run options that aren't part of the composable input contract (not serialized over the wire). */
export interface RunSmartOptions {
  /** Live progress callback — fired once per pipeline stage so a caller can stream what's happening
   * (the apps/api worker forwards each line to the job's UI steps and the server console). */
  onLog?: (line: string) => void;
  /** select_content's constraints. Absent → the planner behaves exactly as it always has. */
  brief?: ContentBrief | null;
  /** Structured stage boundaries, for a caller drawing the run rather than printing it. */
  onStage?: StageReport;
}

/** LLM-free core with the judge as its one injectable seam — smoke drives it with none. */
export async function runSmart(input: ComposeSmartInput, opts: RunSmartOptions = {}): Promise<SmartComposeResult> {
  const pipelineInput: SmartComposeInput = { ...input, ...(opts.brief ? { brief: opts.brief } : {}) };
  const n = input.candidates ?? Number(process.env.CANDIDATES ?? CANDIDATES_DEFAULT);
  const { provider, model } = describeModel();
  if (n >= 2) {
    opts.onLog?.(`model: ${provider}/${model} — vision judge over ${n} candidates`);
    return runWithCandidates(pipelineInput, n, makeJudge(), { onLog: opts.onLog, ...(opts.onStage ? { onStage: opts.onStage } : {}) });
  }
  opts.onLog?.(`model: none — LLM-free compose (${provider}/${model} would judge if candidates≥2)`);
  return runSmartPipeline(pipelineInput, { onLog: opts.onLog, ...(opts.onStage ? { onStage: opts.onStage } : {}) });
}

// When the agent drives the run, forward the pipeline's per-stage progress to the ambient sink
// (set by runAgent via withProgress) so the job's UI steps / server console still stream live.
export const composeSmart = tool(async (input) => JSON.stringify(await runSmart(input, { onLog: emitProgress })), {
  name: "compose_smart",
  description:
    "Compose an editor-ready, brand-true HTML brochure/flyer/onepager/leavebehind from property data + a design system via the SMART planner: capacity-scored variant picks (data splits into continued sections instead of trimming), measured DP page packing, and a post-render reflow that fills sparse pages. Returns the full pipeline report; a FAIL verdict is a valid result to relay, not an error.",
  schema: composeSchema,
});
