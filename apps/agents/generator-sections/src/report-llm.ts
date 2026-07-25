// The report's narrative half, when a model is available.
//
// The model is given the deterministic narrative as its starting point rather than the raw
// conversation: it is editing a correct draft, not deriving facts. That is deliberate — every
// number in the report comes from the run, and a model that "improves" a figure is the one
// failure mode a structured report exists to prevent.
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { hasApiKey, makeModel } from "./config";
import { logEvent } from "./log";
import { underNode } from "./usage";
import { REPORT_PROMPT } from "./prompt";
import { narrativeSchema, type Narrative } from "./report";
import type { State } from "./state";

export interface NarrateInput {
  state: State;
  /** The code-written narrative: correct, if plain. */
  fallback: Narrative;
}

/** Polish the narrative with a model when one is configured; otherwise return the draft. */
export async function narrate({ state, fallback }: NarrateInput): Promise<Narrative> {
  if (!hasApiKey()) return fallback;
  try {
    const narrative = await underNode("report", () =>
      makeModel({ role: "judgement" })
        .withStructuredOutput(narrativeSchema)
        .invoke([
        new SystemMessage(REPORT_PROMPT),
        // The trailing HumanMessage is required: Anthropic rejects a structured call that ends
        // on an assistant turn, and the draft is the user's ask here.
        new HumanMessage(
          [
            "Here is the run, already distilled correctly. Rewrite the SUMMARY so a human reads it first and",
            "understands what happened; keep every other field's facts exactly as given (you may reorder or",
            "merge duplicate lines). Never introduce a number, path or section that is not below.",
            "",
            `REQUEST: ${state.request || "(none — the run was driven by explicit arguments)"}`,
            `RESOLVED ARGUMENTS: ${JSON.stringify(state.intent)}`,
            "",
            "DRAFT:",
            JSON.stringify(fallback, null, 2),
            "",
            state.run?.report ? `RUN LOG (for context only — do not quote numbers that are not in the draft):\n${state.run.report.slice(-6000)}` : "",
          ].join("\n"),
        ),
      ]),
    );
    return narrative;
  } catch (e) {
    // A failed narrative must not cost the run its report.
    logEvent({
      event: "report.narrate_failed",
      node: "report",
      level: "warn",
      message: `narrative model call failed, using the deterministic draft: ${e instanceof Error ? e.message : String(e)}`,
    });
    return fallback;
  }
}
