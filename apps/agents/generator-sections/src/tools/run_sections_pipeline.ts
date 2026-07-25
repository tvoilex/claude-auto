// run_sections_pipeline — a thin wrapper over the existing scripted pipeline. The pipeline
// itself is UNCHANGED: normalize → context → smart plan → compose → verify → quality (with
// bounded plan_repair) → reflow → PNGs. Nothing here makes layout decisions.
//
// It is a tool because the orchestrator and an agent-driven path both need to invoke it by
// name, but the graph's compose node calls `runSectionsPipeline` directly — routing a
// deterministic step through a ToolNode would add a model round trip to run a function.
import { tool } from "@langchain/core/tools";
import { z } from "zod";
import type { ContentBrief } from "../brief/types";
import { logEvent } from "../log";
import { type SmartComposeResult } from "../pipeline";
import { runSmart, type ComposeSmartInput } from "../tool";

export const runSectionsPipelineSchema = z.object({
  data: z.string().optional().describe("Property data: a fuzzy hint, a raw property folder, or a canonical data.json path"),
  ds: z.string().optional().describe("Design system: a hint or an exact package path"),
  kind: z.enum(["brochure", "flyer", "onepager", "leavebehind"]).optional(),
  out: z.string().optional().describe("Output dir (omit to let the pipeline pick artifacts/<record>--<ds>--smart)"),
  seed: z.number().int().optional(),
  front: z.enum(["kit", "bleed", "auto"]).optional(),
  back: z.enum(["on", "off", "auto"]).optional(),
  planPath: z.string().optional().describe("Re-run an edited plan.json (mutually exclusive with data/ds)"),
  candidates: z.number().int().min(2).max(4).optional().describe("Compose N seed candidates and let the vision judge pick"),
});

export interface RunSectionsInput extends ComposeSmartInput {
  /** select_content's constraints. The planner still owns capacity, packing and variant choice. */
  brief?: ContentBrief | null;
}

/** Run the pipeline once, logging its stage lines through the run log's single emit path. */
export async function runSectionsPipeline(input: RunSectionsInput, runtime?: unknown): Promise<SmartComposeResult> {
  const { brief, ...composeInput } = input;
  const done = timed();
  const result = await runSmart(composeInput, {
    onLog: (line) => logEvent({ event: "pipeline.stage", node: "compose", message: line, level: "debug" }),
    // The same boundary, structured and carrying `runtime` — so it reaches the live event channel
    // rather than only agent.jsonl. Without it the pipeline is a 13-second hole in the timeline,
    // which is most of the run: the part a reader most wants to see broken down.
    onStage: ({ name, secs, ok, startedAtMs, running }) =>
      logEvent(
        running
          ? { event: "stage.enter", node: name, group: "compose", startedAtMs, level: "debug", message: `${name}…` }
          : {
              event: "stage.exit",
              node: name,
              group: "compose",
              startedAtMs,
              durationMs: Math.round((secs ?? 0) * 1000),
              level: ok ? "info" : "warn",
              message: `${name}: ${ok ? "✓" : "✗"} in ${(secs ?? 0).toFixed(1)}s`,
            },
        runtime,
      ),
    ...(brief ? { brief } : {}),
  });
  logEvent(
    {
      event: "pipeline.done",
      node: "compose",
      ok: result.ok,
      pass: result.pass,
      artifactDir: result.artifactDir,
      durationMs: done(),
      message: `compose: ${result.ok ? (result.pass ? "PASS" : "FAIL") : "ERROR"}${result.error ? ` — ${result.error}` : ""}`,
    },
    runtime,
  );
  return result;
}

const timed = () => {
  const t0 = Date.now();
  return () => Date.now() - t0;
};

export const runSectionsPipelineTool = tool(async (input) => JSON.stringify(await runSectionsPipeline(input)), {
  name: "run_sections_pipeline",
  description:
    "Compose an editor-ready, brand-true HTML brochure/flyer/onepager/leavebehind from property data + a design system via the smart planner: capacity-scored variant picks (data splits into continued sections instead of trimming), measured DP page packing, and a post-render reflow that fills sparse pages. Returns the full pipeline report; a FAIL verdict is a valid result to relay, not an error.",
  schema: runSectionsPipelineSchema,
});
