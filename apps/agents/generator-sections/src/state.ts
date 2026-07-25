// The graph's state. Minimal and explicit: reducers only where branches genuinely accumulate,
// everything else last-write-wins. `ReducedValue` is the accumulating primitive in langgraph
// 1.4.x (there is no `withReducer`); `UntrackedValue` is the escape hatch for anything bulky we
// refuse to put in every checkpoint.
//
// Retry accounting is deliberately NOT a channel — node-level retryPolicy already owns it, and
// a hand-rolled attempts map would be a second, disagreeing source of truth.
import { MessagesValue, ReducedValue, StateSchema } from "@langchain/langgraph";
import { z } from "zod";
import type { ContentBrief } from "./brief/types";
import type { Assumption, Conflict, Dossier, FieldFragment, ImageFacet, SkippedSource, SourceFile, TriagedSource } from "./intake/types";
import type { SmartComposeResult } from "./pipeline";
import type { ComposeReport } from "./report";
import type { Finding, ValidationReport } from "./validate/types";

/** Append-only channel: the shape parallel branches write without overwriting each other. */
export const concat = <T>(schema: z.ZodType<T[]>) =>
  new ReducedValue(schema, { reducer: (a: T[], b: T[]) => [...(a ?? []), ...(b ?? [])] });

/** The compose arguments `interpret` resolves from the request. */
export interface ComposeIntent {
  data: string | null;
  ds: string | null;
  kind: "brochure" | "flyer" | "onepager" | "leavebehind";
  seed: number | null;
  front: "kit" | "bleed" | "auto";
  back: "on" | "off" | "auto";
  planPath: string | null;
  candidates: number | null;
  out: string | null;
  /** How the arguments were resolved — recorded so a surprising run is explainable. */
  why: string;
}

export const AgentState = new StateSchema({
  /** Supervisor-level conversation only. Lane chatter never reaches here. */
  messages: MessagesValue,
  /** The natural-language request, when there was one. */
  request: z.string().default(""),
  /** Run id — also the checkpoint thread and the trace session. */
  runId: z.string().default(""),
  /** Compose arguments, resolved once. */
  intent: z.custom<ComposeIntent | null>().default(null),

  // ---- intake ------------------------------------------------------------------------
  sources: z.array(z.custom<SourceFile>()).default([]),
  triaged: z.array(z.custom<TriagedSource>()).default([]),
  /** The two fan-in channels: separate because the lanes run concurrently and carry different
   * shapes, and accumulating because every worker branch writes its own slice. */
  textFrags: concat(z.array(z.custom<FieldFragment>()).default([])),
  imageFrags: concat(z.array(z.custom<ImageFacet>()).default([])),
  conflicts: z.array(z.custom<Conflict>()).default([]),
  skipped: concat(z.array(z.custom<SkippedSource>()).default([])),
  dossier: z.custom<Dossier | null>().default(null),

  // ---- compose -----------------------------------------------------------------------
  brief: z.custom<ContentBrief | null>().default(null),
  run: z.custom<SmartComposeResult | null>().default(null),
  /** The best run kept so far, and its score — the keep-better rule across repair rounds. */
  best: z.custom<{ run: SmartComposeResult; validation: ValidationReport; planJson: string } | null>().default(null),

  // ---- validate / repair -------------------------------------------------------------
  validation: z.custom<ValidationReport | null>().default(null),
  findings: z.array(z.custom<Finding>()).default([]),
  /** Repair counter, incremented in code and hard-capped. */
  rounds: z.number().default(0),
  repairs: concat(z.array(z.string()).default([])),

  // ---- reporting ---------------------------------------------------------------------
  /** Best guesses made instead of pausing. Every one surfaces in the report. */
  assumptions: concat(z.array(z.custom<Assumption>()).default([])),
  usage: z.custom<{ tokens: number; costUsd: number | null; byNode: Record<string, number>; visionCalls: number } | null>().default(null),
  result: z.custom<ComposeReport | null>().default(null),
  /** Set when a node decided the run cannot continue. */
  fatal: z.string().nullable().default(null),
  /**
   * WHOSE fault the fatal was, which is the whole ok-vs-pass split.
   *
   * "record" means the pile could not produce a valid record — a real answer about the input, so the
   * run ends ok:true / pass:false and reports what was skipped. "env" means the machine failed us
   * (spawn, usage, timeout) and there is nothing to say about the data: ok:false.
   */
  fatalKind: z.enum(["record", "env"]).nullable().default(null),
  /** Lines the run owes the reader that are not warnings from a script — pruned rows, mostly. */
  notes: concat(z.array(z.string()).default([])),
});

export type State = typeof AgentState.State;
export type StateUpdate = Partial<{
  [K in keyof State]: State[K];
}>;
