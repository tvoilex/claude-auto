// The intake subgraph: scan → triage → two lanes in parallel → reconcile → persist_dossier.
//
// Each lane is its own compiled subgraph with its own state, so extraction chatter never reaches
// the orchestrator's context — the orchestrator holds folded fragments and nothing else. Inside a
// lane the work fans out per file with Send, because 40 text files in a single lane context is the
// same problem at half scale.
//
// The runtime owns the hard parts, per the plan:
//   retryPolicy   repeatable failures (a 429, a socket hang-up) retry with backoff
//   timeout       a hanging PDF parse cannot stall the run
//   cachePolicy   keyed on the file's content hash — a repeat drop re-reads nothing
//   errorHandler  runs only after retries are exhausted, and SYNTHESIZES the isError envelope, so a
//                 worker that died never looks like an empty success
//   defer         the fold waits for its whole branch: a barrier without a hand-rolled counter
//
// Defaults are NOT inherited by subgraphs, so each lane sets its own.
import { Command, END, ReducedValue, START, Send, StateGraph, StateSchema } from "@langchain/langgraph";
import { z } from "zod";
import { MAX_CONCURRENCY, WORKER_TIMEOUT_MS } from "../config";
import { logEvent, runLog } from "../log";
import { foldImages } from "./image/fold";
import { runImageWorker, type VisionDeps } from "./image/vision";
import { buildDossier } from "./reconcile";
import { scanSources } from "./scan";
import { foldText } from "./text/fold";
import { runTextWorker, type WorkerDeps } from "./text/worker";
import { triageSources, type TriageDeps } from "./triage";
import {
  REPEATABLE_CODES,
  type Conflict,
  type Dossier,
  type FieldFragment,
  type ImageFacet,
  type LaneResult,
  type SkippedSource,
  type SourceFile,
  type TriagedSource,
} from "./types";

const concat = <T>(schema: z.ZodType<T[]>) => new ReducedValue(schema, { reducer: (a: T[], b: T[]) => [...(a ?? []), ...(b ?? [])] });

/** One lane's state. Same shape for both lanes, so the orchestrator's fan-in handles one thing. */
const LaneState = new StateSchema({
  files: z.array(z.custom<SourceFile>()).default([]),
  triaged: z.array(z.custom<TriagedSource>()).default([]),
  /** Every worker's envelope, valid or error. The fold interprets them. */
  envelopes: concat(z.array(z.custom<LaneResult>()).default([])),
  fragments: z.array(z.custom<FieldFragment>()).default([]),
  facets: z.array(z.custom<ImageFacet>()).default([]),
  conflicts: z.array(z.custom<Conflict>()).default([]),
  skipped: z.array(z.custom<SkippedSource>()).default([]),
  contributions: z.custom<Record<string, number>>().default({}),
  partial: z.array(z.string()).default([]),
});
type LaneStateType = typeof LaneState.State;

export interface IntakeDeps {
  triage?: TriageDeps;
  text?: WorkerDeps;
  image?: VisionDeps;
  /** Bounded retries per worker attempt; tests pin the interval to keep the suite fast. */
  retry?: { maxAttempts?: number; initialInterval?: number };
}

/** A lane: Send fan-out over its files, one worker per file, one deferred fold. */
function buildLane(lane: "text" | "image", deps: IntakeDeps) {
  const worker = async (input: { file?: SourceFile; triaged?: TriagedSource }, runtime: unknown) => {
    const file = input.file!;
    const log = runLog();
    // The sourceId goes on BOTH ends of the span: a fan-out of sixteen workers is otherwise sixteen
    // indistinguishable entries, and which file a 7-second worker was reading is the whole question.
    const done = log.node(`${lane}-worker`, runtime, { sourceId: file.sourceId, lane });
    const result =
      lane === "text" ? await runTextWorker(file, input.triaged, deps.text ?? {}) : await runImageWorker(file, deps.image ?? {});
    done({
      event: "lane.envelope",
      sourceId: file.sourceId,
      message: result.isError
        ? `${lane}: ${file.sourceId} → ${result.code} (${result.reason.slice(0, 80)})`
        : `${lane}: ${file.sourceId} → ${result.fragments.length} fragment(s)${result.partial ? " (partial)" : ""}`,
      ...(result.isError ? { code: result.code } : { fragments: result.fragments.length, partial: result.partial }),
    });
    return { envelopes: [result] };
  };

  const fold = (state: LaneStateType, runtime: unknown) => {
    const log = runLog();
    const done = log.node(`${lane}-fold`, runtime);

    const ok = state.envelopes.filter((e): e is Extract<LaneResult, { isError: false }> => !e.isError);
    const failed = state.envelopes.filter((e): e is Extract<LaneResult, { isError: true }> => e.isError);
    const skipped: SkippedSource[] = failed.map((e) => ({
      sourceId: e.sourceId,
      code: e.code,
      reason: e.reason,
      attempts: REPEATABLE_CODES.has(e.code) ? (deps.retry?.maxAttempts ?? 2) : 1,
    }));

    // A worker branch that produced NO valid envelope is an internal error, not an empty success.
    // Treating silence as success is exactly how three of forty files go missing unnoticed.
    const answered = new Set(state.envelopes.map((e) => e.sourceId));
    for (const file of state.files) {
      if (answered.has(file.sourceId)) continue;
      skipped.push({ sourceId: file.sourceId, code: "SCHEMA_INVALID", reason: "the worker produced no valid envelope", attempts: 1 });
      logEvent({
        event: "lane.no_envelope",
        node: `${lane}-fold`,
        sourceId: file.sourceId,
        level: "error",
        message: `${lane}: ${file.sourceId} returned nothing usable — counted as an internal error, not an empty read`,
      });
    }

    const partial = ok.filter((e) => e.partial).map((e) => e.sourceId);

    if (lane === "text") {
      const fragments = ok.flatMap((e) => e.fragments as FieldFragment[]);
      const folded = foldText(fragments);
      done({
        event: "fold.text",
        message: `text fold: ${folded.fragments.length} fragment(s) from ${ok.length} source(s)${folded.conflicts.length ? ` · ${folded.conflicts.length} conflict(s) flagged` : ""}`,
        conflicts: folded.conflicts.length,
      });
      return { fragments: folded.fragments, conflicts: folded.conflicts, contributions: folded.contributions, skipped, partial };
    }

    const facets = ok.flatMap((e) => e.fragments as ImageFacet[]);
    const folded = foldImages(facets);
    for (const dropped of folded.dropped) {
      logEvent({ event: "fold.image_dropped", node: "image-fold", level: "debug", message: `${dropped.path}: ${dropped.because}` });
    }
    done({
      event: "fold.image",
      message: `image fold: ${folded.facets.length} kept of ${facets.length}${folded.dropped.length ? ` · ${folded.dropped.length} near-duplicate/unusable` : ""}${folded.ranked.hero?.length ? ` · hero candidate ${folded.ranked.hero[0]}` : ""}`,
    });
    const contributions: Record<string, number> = {};
    for (const facet of folded.facets) contributions[facet.sourceId] = (contributions[facet.sourceId] ?? 0) + 1;
    return { facets: folded.facets, skipped, contributions, partial };
  };

  return new StateGraph(LaneState)
    .addNode("worker", worker, {
      // Repeatable failures are the runtime's job. A non-repeatable one never throws, so it never
      // reaches here — which is the whole point of splitting the error classes.
      retryPolicy: {
        maxAttempts: deps.retry?.maxAttempts ?? 2,
        initialInterval: deps.retry?.initialInterval ?? 800,
        backoffFactor: 2,
        jitter: true,
        retryOn: () => true,
      },
      timeout: WORKER_TIMEOUT_MS,
      // Keyed on the file's CONTENT hash, so the same pile dropped twice — or a repair round that
      // re-enters intake — reads nothing again.
      cachePolicy: { keyFunc: (args: unknown[]) => `${lane}:${(args[0] as { file?: SourceFile })?.file?.sha256 ?? "?"}`, ttl: 3600 },
      // Runs only after retryPolicy is exhausted. It synthesizes the envelope from the caught
      // NodeError, so a dead branch is an OBSERVED fact rather than a model's claim.
      //
      // It returns a Command routing to `fold`, and that is load-bearing: a branch that ends in the
      // error handler does NOT traverse the worker→fold edge, so a plain state update leaves the
      // deferred fold unscheduled and the envelope is written into a state nobody reads. The symptom
      // is the worst possible one — the file silently vanishes from both the record and the skip list.
      errorHandler: (input: unknown, error: { node: string; error: Error }) => {
        const file = (input as { file?: SourceFile })?.file;
        const message = error.error?.message ?? String(error.error);
        const code = /timeout|timed out/i.test(message)
          ? "TIMEOUT"
          : /spawn|ENOENT/i.test(message)
            ? "SPAWN_FAILED"
            : /429|rate.?limit/i.test(message)
              ? "RATE_LIMIT"
              : "PROVIDER_ERROR";
        logEvent({
          event: "lane.worker_died",
          node: `${lane}-worker`,
          sourceId: file?.sourceId,
          level: "error",
          message: `${lane}: ${file?.sourceId ?? "?"} died after its retries — ${code}: ${message.slice(0, 160)}`,
        });
        return new Command({
          goto: "fold",
          update: {
            envelopes: [
              {
                isError: true as const,
                sourceId: file?.sourceId ?? "unknown",
                code,
                reason: message.slice(0, 300),
                isRepeatable: true,
              },
            ],
          },
        });
      },
    })
    .addNode("fold", fold, { defer: true })
    .addConditionalEdges(
      START,
      (state: LaneStateType) => {
        if (!state.files.length) return "fold";
        // Bounded fan-out: the cap is per lane, so a slow image lane cannot starve the text lane.
        // Sends beyond the cap still run — the runtime queues them as slots free up.
        return state.files
          .slice(0, MAX_CONCURRENCY * 20)
          .map((file) => new Send("worker", { file, triaged: state.triaged.find((t) => t.sourceId === file.sourceId) }));
      },
      ["worker", "fold"],
    )
    .addEdge("worker", "fold")
    .addEdge("fold", END)
    .compile();
}

export interface IntakeResult {
  dossier: Dossier;
  assumptions: import("./types").Assumption[];
  skipped: SkippedSource[];
  /** Sources the ceilings excluded before any lane saw them. */
  rejected: { name: string; reason: string }[];
  triaged: TriagedSource[];
}

/**
 * Run intake over an upload directory.
 *
 * Written as a function driving two compiled lane subgraphs rather than one giant graph: the lanes
 * ARE subgraphs (their own state, their own defaults, their own fan-out), and the orchestration
 * between them is a barrier — both lanes must finish before reconcile can merge them — which is
 * exactly what awaiting two compiled graphs expresses.
 */
export async function runIntake(uploadDir: string, deps: IntakeDeps = {}): Promise<IntakeResult> {
  const log = runLog();
  const scanned = scanSources(uploadDir);
  log.emit({
    event: "intake.scanned",
    node: "scan",
    message: `scan: ${scanned.sources.length} source(s), ${(scanned.totalBytes / 1024 / 1024).toFixed(1)}MB${scanned.rejected.length ? ` · ${scanned.rejected.length} rejected` : ""}`,
  });
  for (const rejected of scanned.rejected) {
    log.emit({ event: "intake.rejected", node: "scan", level: "warn", message: `${rejected.name}: ${rejected.reason}` });
  }

  const triaged = await triageSources(scanned.sources, deps.triage ?? {});
  log.emit({
    event: "intake.triaged",
    node: "triage",
    message: `triage: ${count(triaged, "text")} text · ${count(triaged, "image")} image · ${count(triaged, "skip")} skipped`,
  });

  const laneFiles = (lane: "text" | "image") =>
    scanned.sources.filter((file) => triaged.find((t) => t.sourceId === file.sourceId)?.lane === lane);

  const textLane = buildLane("text", deps);
  const imageLane = buildLane("image", deps);

  // Both lanes at once: the split is by modality, and neither waits on the other.
  const [text, image] = await Promise.all([
    textLane.invoke({ files: laneFiles("text"), triaged }),
    imageLane.invoke({ files: laneFiles("image"), triaged }),
  ]);

  const skipped: SkippedSource[] = [
    ...text.skipped,
    ...image.skipped,
    // Files triage refused to read at all, and files the ceilings excluded.
    ...triaged
      .filter((t) => t.lane === "skip")
      .map((t) => ({ sourceId: t.sourceId, code: "NOT_RELEVANT" as const, reason: t.why, attempts: 0 })),
    ...scanned.rejected.map((r) => ({ sourceId: r.name, code: "UNSUPPORTED_FORMAT" as const, reason: r.reason, attempts: 0 })),
  ];

  const { dossier, assumptions } = buildDossier({
    fragments: text.fragments,
    facets: image.facets,
    conflicts: text.conflicts,
    skipped,
    triaged,
    contributions: { ...text.contributions, ...image.contributions },
    partialSources: new Set([...text.partial, ...image.partial]),
  });
  dossier.uploadDir = uploadDir;

  log.emit({
    event: "intake.reconciled",
    node: "reconcile",
    message:
      `reconcile: "${dossier.identity.name || "(unnamed)"}" from ${dossier.identity.cluster.length} source(s)` +
      `${dossier.identity.flagged.length ? ` · ${dossier.identity.flagged.length} flagged as a different asset` : ""}` +
      `${assumptions.length ? ` · ${assumptions.length} assumption(s)` : ""}`,
  });

  return { dossier, assumptions, skipped, rejected: scanned.rejected, triaged };
}

const count = (triaged: TriagedSource[], lane: string) => triaged.filter((t) => t.lane === lane).length;
