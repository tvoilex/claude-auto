// The backbone. Deterministic control flow with LLM nodes at the decision points, which is the
// opposite of the flat ReAct loop this replaces: the model no longer decides WHETHER to compose,
// only what to compose from and how to describe it.
//
//   START → interpret → compose → validate → (repair ⇄ compose) → report → END
//
// Why not two more tools on the old loop: 40 uploaded files means 40 tool results in one message
// list, per-file work is embarrassingly parallel but a ReAct loop serialises it, and a repair
// cycle needs its own bounded counter rather than a shared step budget the model can burn on
// retries. The nodes added by later phases (the intake lanes, select_content) slot in front of
// compose without touching this shape.
import { HumanMessage } from "@langchain/core/messages";
import { Command, END, START, StateGraph } from "@langchain/langgraph";
import { MAX_REPAIR_ROUNDS } from "./config";
import { interpretRequest } from "./interpret";
import { logEvent, newRunId, runLog } from "./log";
import { deterministicNarrative } from "./report-fallback";
import { assembleReport, type ComposeReport } from "./report";
import { narrate } from "./report-llm";
import { AgentState, type ComposeIntent, type State } from "./state";
import { runSectionsPipeline } from "./tools/run_sections_pipeline";

/** Everything the graph needs that a test may want to replace. */
export interface GraphDeps {
  interpret?: (request: string) => Promise<ComposeIntent>;
  compose?: typeof runSectionsPipeline;
  /** Absent → the deterministic narrative. Present and keyed → the model writes it. */
  narrate?: typeof narrate;
}

export function buildGraph(deps: GraphDeps = {}) {
  const interpret = deps.interpret ?? ((request: string) => interpretRequest(request));
  const compose = deps.compose ?? runSectionsPipeline;

  // ---------------------------------------------------------------------------- interpret
  const interpretNode = async (state: State, runtime: unknown) => {
    const log = runLog();
    const done = log.node("interpret", runtime);
    const runId = state.runId || newRunId();
    const intent = state.intent ?? (await interpret(state.request));
    done({ event: "interpret.done", message: `interpret: ${intent.why}`, intent: { ...intent } });
    if (!intent.planPath && (!intent.data || !intent.ds)) {
      return {
        runId,
        intent,
        fatal: `could not resolve compose arguments from the request — ${!intent.data ? "no property hint" : "no design system"} (${intent.why})`,
      };
    }
    return { runId, intent };
  };

  // ------------------------------------------------------------------------------ compose
  const composeNode = async (state: State, runtime: unknown) => {
    const intent = state.intent!;
    const result = await compose(
      {
        ...(intent.planPath
          ? { planPath: intent.planPath }
          : { data: intent.data ?? undefined, ds: intent.ds ?? undefined }),
        kind: intent.kind,
        ...(intent.seed != null ? { seed: intent.seed } : {}),
        ...(intent.front !== "auto" ? { front: intent.front } : {}),
        ...(intent.back !== "auto" ? { back: intent.back } : {}),
        ...(intent.candidates ? { candidates: intent.candidates } : {}),
        ...(intent.out ? { out: intent.out } : {}),
      },
      runtime,
    );
    // The run log follows the artifact: buffered lines flush into the run's own directory, so
    // agent.jsonl sits next to the brochure it describes.
    if (result.artifactDir) runLog().bind(result.artifactDir);
    return { run: result, ...(result.ok ? {} : { fatal: result.error ?? "the pipeline could not run" }) };
  };

  // ------------------------------------------------------------------------------- report
  const reportNode = async (state: State, runtime: unknown) => {
    const log = runLog();
    const done = log.node("report", runtime);
    const assumptionLines = state.assumptions.map((a) => `${a.about}: chose ${a.chose}${a.rejected.length ? ` over ${a.rejected.join(", ")}` : ""}`);
    const fallback = deterministicNarrative({
      result: state.run,
      validation: state.validation,
      assumptionLines,
      repairLines: state.repairs,
    });
    // The model only ever writes prose. Every number, path and verdict is merged in by code
    // below, so a narrative that drifts cannot change what the report asserts.
    const narrative = deps.narrate
      ? await deps.narrate({ state, fallback })
      : await narrate({ state, fallback });
    const report = assembleReport(narrative, state.run);
    if (state.fatal && !report.error) report.error = state.fatal;
    for (const assumption of state.assumptions) {
      const line = `assumption — ${assumption.about}: chose ${assumption.chose}${assumption.rejected.length ? ` over ${assumption.rejected.join(", ")}` : ""} (${assumption.because})`;
      if (!report.warnings.includes(line)) report.warnings.push(line);
    }
    if (log.traceIdValue) report.traceId = log.traceIdValue;
    report.runLog = log.path;
    done({ event: "report.done", status: report.status, message: `report: ${report.status.toUpperCase()}` });
    return { result: report };
  };

  // ---- routing ------------------------------------------------------------------------
  // A fatal problem skips straight to the report: a run that could not compose still owes the
  // caller a structured explanation, not a thrown error.
  const afterInterpret = (state: State) => (state.fatal ? "report" : "compose");

  return new StateGraph(AgentState)
    .addNode("interpret", interpretNode)
    .addNode("compose", composeNode)
    .addNode("report", reportNode)
    .addEdge(START, "interpret")
    .addConditionalEdges("interpret", afterInterpret, ["compose", "report"])
    .addEdge("compose", "report")
    .addEdge("report", END)
    .compile();
}

/** The graph's initial state for a natural-language request. */
export function initialState(request: string, runId = newRunId()): Partial<State> {
  return { request, runId, messages: [new HumanMessage(request)] };
}

export { MAX_REPAIR_ROUNDS, Command, logEvent };
export type { ComposeReport };
