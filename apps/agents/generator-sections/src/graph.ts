// The backbone. Deterministic control flow with LLM nodes at the decision points, which is the
// opposite of the flat ReAct loop this replaces: the model no longer decides WHETHER to compose,
// only what to compose from, how to repair it, and how to describe it.
//
//   START → interpret → [intake → persist] → select_content → compose → validate ⇄ repair → finalize → report → END
//
// The intake branch engages only when the run was given a PILE rather than a record: triage, two
// modality lanes fanning out per file, a fold per lane, reconcile, and persist_dossier as the hard
// gate. A run driven by a hint or an existing data.json skips it entirely.
//
// Why not two more tools on the old loop: 40 uploaded files means 40 tool results in one message
// list, per-file work is embarrassingly parallel but a ReAct loop serialises it, and a repair
// cycle needs its own bounded counter rather than a shared step budget the model can burn on
// retries. The intake nodes slot in front of compose without touching this shape.
//
// The repair cycle is bounded twice over: MAX_REPAIR_ROUNDS caps the rounds, and keep-better means
// a round that makes the artifact worse is discarded rather than built upon — the same discipline
// reflow.ts already follows, against the same single score.
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { HumanMessage } from "@langchain/core/messages";
import { Command, END, START, StateGraph, type BaseCheckpointSaver } from "@langchain/langgraph";
import type { BaseCache } from "@langchain/langgraph-checkpoint";
import { ARTIFACTS_DIR, MAX_REPAIR_ROUNDS } from "./config";
import { selectContent, type SelectDeps } from "./brief/select";
import { runIntake, type IntakeDeps } from "./intake/graph";
import { persistDossier } from "./intake/persist";
import { interpretRequest } from "./interpret";
import { logEvent, newRunId, runLog } from "./log";
import { underNode } from "./usage";
import { proposeRepair, pruneImpossibleOps } from "./repair/diff";
import { applyRepair } from "./repair/apply";
import { deterministicNarrative } from "./report-fallback";
import { assembleReport, type ComposeReport } from "./report";
import { narrate } from "./report-llm";
import { AgentState, type ComposeIntent, type State } from "./state";
import { runSectionsPipeline } from "./tools/run_sections_pipeline";
import { validateArtifact } from "./tools/validate_artifact";
import { describeValidation, isBetter } from "./validate/findings";
import type { PlanShape } from "./validate/placement";
import type { ValidationReport } from "./validate/types";

/** Everything the graph needs that a test may want to replace. */
export interface GraphDeps {
  interpret?: (request: string) => Promise<ComposeIntent>;
  compose?: typeof runSectionsPipeline;
  validate?: typeof validateArtifact;
  /** Absent → the deterministic narrative. Present and keyed → the model writes it. */
  narrate?: typeof narrate;
  /** Injected repair proposer (the model's, by default). */
  propose?: NonNullable<Parameters<typeof proposeRepair>[2]>["propose"];
  /** Skip Chrome's per-section measurement (unit tests, no-Chrome environments). */
  measure?: boolean;
  /** Seams for the intake lanes (triage, the text worker's structurer, the vision call). */
  intake?: IntakeDeps;
  /** Seam for select_content. */
  select?: SelectDeps;
  /** Checkpointer, so a crashed run resumes rather than re-reading every PDF. */
  checkpointer?: BaseCheckpointSaver;
  /**
   * The read cache. Threaded DOWN into the intake lanes by `intakeNode`, which is where the only
   * `cachePolicy` in this package is — a cache is read off the compiled graph that owns the task, so
   * one handed to this graph does not reach a lane. It is also passed to this graph's own `compile()`,
   * which caches nothing today (no node here declares a `cachePolicy`) and exists so that the first
   * one to do so works instead of silently not caching. Absent → no caching, which is what the tests
   * and `pnpm determinism` need.
   */
  cache?: BaseCache;
}

const readJson = <T>(path: string): T | null => {
  try {
    return JSON.parse(readFileSync(path, "utf8")) as T;
  } catch {
    return null;
  }
};

export function buildGraph(deps: GraphDeps = {}) {
  const interpret = deps.interpret ?? ((request: string) => interpretRequest(request));
  const compose = deps.compose ?? runSectionsPipeline;
  const validate = deps.validate ?? validateArtifact;
  const select = deps.select?.choose ? (record: Record<string, unknown>) => selectContent(record, deps.select) : selectContent;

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

  // ------------------------------------------------------------------------------- intake
  // Reads an arbitrary pile into the canonical record. Everything expensive happens here, which is
  // why the checkpointer matters: re-reading 60 PDFs is the thing we most need never to repeat.
  const intakeNode = async (state: State, runtime: unknown) => {
    const log = runLog();
    const done = log.node("intake", runtime);
    const uploadDir = state.intent!.data!;
    // The cache goes DOWN into the lanes, where the only `cachePolicy` in this package lives. A cache
    // on this graph's own `compile()` would never reach them: it is read off the compiled graph that
    // owns the task, and the lanes are compiled graphs of their own.
    const { dossier, assumptions, skipped, triaged } = await runIntake(uploadDir, {
      ...(deps.intake ?? {}),
      ...(deps.cache && !deps.intake?.cache ? { cache: deps.cache } : {}),
    });
    done({
      event: "intake.done",
      message: `intake: ${dossier.sources.length} source(s) read, ${skipped.length} skipped, ${assumptions.length} assumption(s)`,
      sources: dossier.sources.length,
      skipped: skipped.length,
    });
    return { dossier, assumptions, skipped, triaged, sources: [] };
  };

  // The hard gate: a malformed record fails HERE with a field name, not as a half-empty brochure.
  const persistNode = async (state: State, runtime: unknown) => {
    const log = runLog();
    const done = log.node("persist_dossier", runtime);
    const dossier = state.dossier!;
    // The record lands in the run's own directory, which is also where the artifact will go.
    const artifactDir = state.intent!.out ?? join(ARTIFACTS_DIR, state.runId || "run");
    const persisted = await persistDossier({ ...dossier, uploadDir: dossier.uploadDir }, artifactDir);
    done({
      event: "persist.exit",
      message: persisted.ok ? `persist: ${persisted.inventory ?? "record validated"}` : `persist: FAILED — ${persisted.errors.join("; ")}`,
      ok: persisted.ok,
    });
    const notes = persisted.pruned.map((line) => `dropped from the record — ${line}`);
    if (!persisted.ok) {
      // Zero usable data is an OUTCOME, not a crash: the report says which sources were skipped and
      // why, and the run ends ok:true / pass:false. `fatalKind` is what keeps that promise — without
      // it the report reads "the tool errored out", which blames the machine for a thin pile.
      return {
        fatal: `the pile did not yield a valid property record — ${persisted.errors.join("; ")}`,
        fatalKind: "record" as const,
        notes,
      };
    }
    // Compose from the canonical record we just wrote, into the same directory.
    return { intent: { ...state.intent!, data: persisted.dataPath, out: artifactDir }, notes };
  };

  // ------------------------------------------------------------------ select_content
  // The content decision: given the record and the catalog's vocabulary, what is THIS brochure
  // about? Emits constraints, never a plan — capacity, packing and variant choice stay in code.
  const selectNode = async (state: State, runtime: unknown) => {
    const log = runLog();
    const done = log.node("select_content", runtime);
    const record = readRecord(state);
    if (!record) {
      done({ event: "select.skipped", message: "select_content skipped — no canonical record to read" });
      return {};
    }
    const brief = await underNode("select_content", () => select(record, deps.select ?? {}));
    done({
      event: "select.done",
      message:
        `brief: ${brief.commitments.length} commitment(s)` +
        `${brief.emphasis.length ? ` · leads with ${brief.emphasis.join(", ")}` : ""}` +
        `${brief.exclude.length ? ` · excludes ${brief.exclude.join(", ")}` : ""}` +
        `${brief.copy.length ? ` · ${brief.copy.length} authored line(s)` : ""}`,
      commitments: brief.commitments.length,
    });
    return { brief };
  };

  // ------------------------------------------------------------------------------ compose
  const composeNode = async (state: State, runtime: unknown) => {
    const intent = state.intent!;
    const result = await compose(
      {
        ...(intent.planPath ? { planPath: intent.planPath } : { data: intent.data ?? undefined, ds: intent.ds ?? undefined }),
        ...(intent.planPath ? {} : { kind: intent.kind }),
        ...(intent.seed != null && !intent.planPath ? { seed: intent.seed } : {}),
        ...(intent.front !== "auto" && !intent.planPath ? { front: intent.front } : {}),
        ...(intent.back !== "auto" && !intent.planPath ? { back: intent.back } : {}),
        ...(intent.candidates && !intent.planPath ? { candidates: intent.candidates } : {}),
        ...(intent.out ? { out: intent.out } : {}),
        // The brief rides along on a fresh plan; a planPath re-entry already has it recorded inside
        // the plan, so re-supplying it would let a stale brief overwrite the plan being resumed.
        ...(state.brief && !intent.planPath ? { brief: state.brief } : {}),
      },
      runtime,
    );
    // The run log follows the artifact: buffered lines flush into the run's own directory, so
    // agent.jsonl sits next to the brochure it describes.
    if (result.artifactDir) runLog().bind(result.artifactDir);
    return { run: result, ...(result.ok ? {} : { fatal: result.error ?? "the pipeline could not run" }) };
  };

  // ----------------------------------------------------------------------------- validate
  const validateNode = async (state: State, runtime: unknown) => {
    const log = runLog();
    const done = log.node("validate", runtime);
    const dir = state.run?.artifactDir;
    if (!dir) {
      done({ event: "validate.skipped", message: "validate skipped — no artifact directory" });
      return {};
    }
    const validation = await validate({
      artifactDir: dir,
      brief: state.brief,
      ...(deps.measure === false ? { measure: false } : {}),
    });
    done({ event: "validate.exit", message: describeValidation(validation), score: validation.score, pass: validation.pass });

    // Keep-better: remember the best run seen so far, with the exact plan that produced it.
    // The plan snapshot is best-effort — a run whose plan cannot be read is still the best run so
    // far, it just cannot be restored later, and losing the audit over a missing file is worse.
    const update: Partial<State> = { validation, findings: validation.findings };
    if (isBetter(validation, state.best?.validation ?? null)) {
      let planJson = "";
      try {
        planJson = readFileSync(join(dir, "plan.json"), "utf8");
      } catch {
        /* nothing to restore from, which finalize checks for */
      }
      update.best = { run: state.run!, validation, planJson };
      logEvent({ event: "validate.best", node: "validate", message: `keeping this run — score ${validation.score}`, level: "debug" });
    }
    return update;
  };

  // ------------------------------------------------------------------------------- repair
  const repairNode = async (state: State, runtime: unknown) => {
    const log = runLog();
    const done = log.node("repair", runtime);
    const dir = state.run!.artifactDir!;
    const planPath = join(dir, "plan.json");
    const plan = readJson<PlanShape>(planPath);
    const round = state.rounds + 1;

    if (!plan) {
      done({ event: "repair.skipped", message: "repair skipped — the plan is not readable" });
      return new Command({ goto: "finalize", update: { rounds: round } });
    }

    const diff = await proposeRepair(state.findings, plan, deps.propose ? { propose: deps.propose } : {});
    const { ops, dropped } = pruneImpossibleOps(diff, plan);
    for (const line of dropped) logEvent({ event: "repair.op_dropped", node: "repair", level: "warn", message: `round ${round}: ${line}` });

    if (!ops.length) {
      done({ event: "repair.nothing", message: `repair round ${round}: nothing mechanical applies — ${diff.why}` });
      return new Command({ goto: "finalize", update: { rounds: round, repairs: [`round ${round}: no applicable move — ${diff.why}`] } });
    }

    const applied = applyRepair(planPath, join(dir, "data.json"), ops);
    for (const line of applied.rejected) logEvent({ event: "repair.op_rejected", node: "repair", level: "warn", message: `round ${round}: ${line}` });
    if (!applied.changed) {
      done({ event: "repair.no_change", message: `repair round ${round}: every proposed move was refused` });
      return new Command({
        goto: "finalize",
        update: { rounds: round, repairs: [`round ${round}: every proposed move was refused (${applied.rejected.join("; ")})`] },
      });
    }

    done({
      event: "repair.applied",
      message: `repair round ${round}: ${applied.applied.join(" · ")}`,
      ops: ops.length,
      rejected: applied.rejected.length,
    });
    // Re-enter compose through the plan, not through the planner: re-planning would discard the
    // edit we just made. This is the same planPath re-entry a user gets after editing a plan.
    return new Command({
      goto: "compose",
      update: {
        rounds: round,
        repairs: applied.applied.map((line) => `round ${round}: ${line}`),
        intent: { ...state.intent!, planPath, out: dir },
      },
    });
  };

  // ----------------------------------------------------------------------------- finalize
  // Keep-better's other half: if the loop ended on a worse artifact than one it already had,
  // restore that plan and recompose once. Without this, a repair round that regressed would ship.
  const finalizeNode = async (state: State, runtime: unknown) => {
    const best = state.best;
    const dir = state.run?.artifactDir;
    if (!best || !dir || !state.validation || !best.planJson) return {};
    if (!isBetter(best.validation, state.validation) && state.validation.score <= best.validation.score) return {};

    const log = runLog();
    const done = log.node("finalize", runtime);
    const planPath = join(dir, "plan.json");
    const current = readFileSync(planPath, "utf8");
    if (current === best.planJson) {
      done({ event: "finalize.noop", message: "the best plan is already in place" });
      return {};
    }
    writeFileSync(planPath, best.planJson);
    const restored = await compose({ planPath, out: dir }, runtime);
    const validation = restored.artifactDir
      ? await validate({ artifactDir: restored.artifactDir, brief: state.brief, ...(deps.measure === false ? { measure: false } : {}) })
      : best.validation;
    done({
      event: "finalize.reverted",
      message: `repair regressed (score ${state.validation.score} vs ${best.validation.score}) — restored the better plan`,
    });
    return {
      run: restored,
      validation,
      findings: validation.findings,
      repairs: [`reverted to the best run (score ${best.validation.score}) — the last repair round scored ${state.validation.score}`],
    };
  };

  // ------------------------------------------------------------------------------- report
  const reportNode = async (state: State, runtime: unknown) => {
    const log = runLog();
    const done = log.node("report", runtime);
    const assumptionLines = state.assumptions.map(
      (a) => `${a.about}: chose ${a.chose}${a.rejected.length ? ` over ${a.rejected.join(", ")}` : ""}`,
    );
    const fallback = deterministicNarrative({
      result: state.run,
      validation: state.validation,
      assumptionLines,
      repairLines: state.repairs,
      ...(state.fatal ? { fatal: { message: state.fatal, kind: state.fatalKind } } : {}),
      skippedSources: state.dossier?.skipped ?? [],
    });
    // The model only ever writes prose. Every number, path and verdict is merged in by code
    // below, so a narrative that drifts cannot change what the report asserts.
    const narrative = deps.narrate ? await deps.narrate({ state, fallback }) : await narrate({ state, fallback });
    const report = assembleReport(narrative, state.run);
    // `error` is what makes a run ok:false, so only an ENV fatal may set it. A pile that could not
    // produce a record is a verdict about the pile: status fail, exit 1, and the reason in the report
    // rather than an "the tool errored out" that sends someone debugging the wrong thing.
    if (state.fatal && !report.error && state.fatalKind !== "record") report.error = state.fatal;
    if (state.fatal && state.fatalKind === "record" && !report.warnings.includes(state.fatal)) report.warnings.push(state.fatal);
    for (const note of state.notes) if (!report.warnings.includes(note)) report.warnings.push(note);
    for (const assumption of state.assumptions) {
      const line = `assumption — ${assumption.about}: chose ${assumption.chose}${assumption.rejected.length ? ` over ${assumption.rejected.join(", ")}` : ""} (${assumption.because})`;
      if (!report.warnings.includes(line)) report.warnings.push(line);
    }
    if (state.validation) report.validation = summarizeValidation(state.validation);
    if (state.assumptions.length) report.assumptions = state.assumptions;
    if (state.dossier) {
      report.intake = { sources: state.dossier.sources, skipped: state.dossier.skipped, identity: state.dossier.identity };
    }
    if (state.usage) report.usage = state.usage;
    if (state.brief) {
      report.brief = {
        emphasis: state.brief.emphasis,
        excluded: state.brief.exclude,
        commitments: state.brief.commitments.length,
        authoredLines: state.brief.copy.length,
        notes: state.brief.notes,
        outcome: state.run?.planReport?.brief ?? null,
      };
    }
    if (log.traceIdValue) report.traceId = log.traceIdValue;
    report.runLog = log.path;
    // A hard validation finding is a FAIL even when the scripted gate passed: the gate cannot see
    // a misplaced field or an invented figure, which is the entire reason this audit exists.
    if (report.status === "pass" && state.validation && !state.validation.pass) report.status = "fail";
    done({ event: "report.done", status: report.status, message: `report: ${report.status.toUpperCase()}` });
    return { result: report };
  };

  // ---- routing ------------------------------------------------------------------------
  // A fatal problem skips straight to the report: a run that could not compose still owes the
  // caller a structured explanation, not a thrown error.
  const afterInterpret = (state: State) => {
    if (state.fatal) return "report";
    // A directory of dropped files needs reading; a hint or a data.json does not. A plan re-entry
    // skips the brief too — the plan already records the one it was built from.
    if (needsIntake(state.intent)) return "intake";
    return state.intent?.planPath ? "compose" : "select_content";
  };
  const afterPersist = (state: State) => (state.fatal ? "report" : "select_content");
  const afterCompose = (state: State) => (state.fatal ? "report" : "validate");
  const afterValidate = (state: State) => {
    if (!state.validation || state.validation.pass) return "finalize";
    if (state.rounds >= MAX_REPAIR_ROUNDS) {
      logEvent({
        event: "repair.exhausted",
        node: "validate",
        level: "warn",
        message: `repair budget spent (${MAX_REPAIR_ROUNDS} round(s)) with ${state.validation.findings.filter((f) => f.severity === "hard").length} hard finding(s) left`,
      });
      return "finalize";
    }
    return "repair";
  };

  return new StateGraph(AgentState)
    .addNode("interpret", interpretNode)
    .addNode("intake", intakeNode)
    .addNode("persist_dossier", persistNode)
    .addNode("select_content", selectNode)
    .addNode("compose", composeNode)
    .addNode("validate", validateNode)
    .addNode("repair", repairNode, { ends: ["compose", "finalize"] })
    .addNode("finalize", finalizeNode)
    .addNode("report", reportNode)
    .addEdge(START, "interpret")
    .addConditionalEdges("interpret", afterInterpret, ["intake", "select_content", "compose", "report"])
    .addEdge("intake", "persist_dossier")
    .addConditionalEdges("persist_dossier", afterPersist, ["select_content", "report"])
    .addEdge("select_content", "compose")
    .addConditionalEdges("compose", afterCompose, ["validate", "report"])
    .addConditionalEdges("validate", afterValidate, ["repair", "finalize"])
    .addEdge("finalize", "report")
    .addEdge("report", END)
    .compile({
      ...(deps.checkpointer ? { checkpointer: deps.checkpointer } : {}),
      ...(deps.cache ? { cache: deps.cache } : {}),
    });
}

/** The canonical record this run composes from — the dossier's, or the data.json on disk. */
function readRecord(state: State): Record<string, unknown> | null {
  if (state.dossier) return state.dossier.record;
  const path = state.intent?.data;
  if (!path || !path.endsWith(".json")) return null;
  return readJson<Record<string, unknown>>(path);
}

function summarizeValidation(validation: ValidationReport): NonNullable<ComposeReport["validation"]> {
  return {
    pass: validation.pass,
    score: validation.score,
    fills: validation.fills,
    thresholds: validation.thresholds,
    commitments: validation.commitments,
    findings: validation.findings.map((f) => ({
      kind: f.kind,
      severity: f.severity,
      page: f.page,
      detail: f.detail,
      fix: f.fix,
    })),
  };
}

/**
 * Does this run need intake?
 *
 * Only a DIRECTORY of dropped files does. A fuzzy hint resolves through the existing (tested)
 * mock-data path, and a canonical data.json is already our format — running intake over either
 * would replace a known-good extraction with a guess.
 */
export function needsIntake(intent: ComposeIntent | null): boolean {
  if (!intent?.data || intent.planPath) return false;
  try {
    if (!existsSync(intent.data) || !statSync(intent.data).isDirectory()) return false;
  } catch {
    return false;
  }
  // A raw property.json folder is mock-data's shape: normalize.mjs owns it, as it always has.
  return !existsSync(join(intent.data, "property.json"));
}

/** The graph's initial state for a natural-language request. */
export function initialState(request: string, runId = newRunId()): Partial<State> {
  return { request, runId, messages: [new HumanMessage(request)] };
}

export { MAX_REPAIR_ROUNDS, Command, logEvent };
export type { ComposeReport };
