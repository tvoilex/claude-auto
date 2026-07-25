// One text-lane worker: read ONE source, report ONE envelope.
//
// The read is code. The single model call — when there is a key — is spent on structuring what was
// read, starting from the deterministic extraction as a floor. Whatever comes back is validated
// against the fragment schema; a worker turn that produces no valid envelope is a schema failure,
// not an empty success, and the lane's fold drops it as an internal error rather than believing it.
import { SystemMessage } from "@langchain/core/messages";
import { hasApiKey, makeModel } from "../../config";
import { logEvent } from "../../log";
import { underNode } from "../../usage";
import { submitTextLaneResult, textLaneResultSchema } from "../../tools/submit_lane_result";
import { fieldFragmentSchema, type FieldFragment, type LaneResult, type SourceFile, type TriagedSource } from "../types";
import { extractFragments, dedupeFragments } from "./extract";
import { SourceError, looksLikeRecord, parseSource } from "./parse";

const WORKER_PROMPT = `You read ONE document from a property pile and report what it says as structured fragments.

Rules that matter more than completeness:
- VERBATIM values. "312,000 SF" stays "312,000 SF" — never reformat, round, convert or retype a
  figure. The record's promise is that a number in the brochure is the number in the source.
- Every fragment needs a target from the closed list. Anything real with no typed home goes to
  extras with a group label; nothing is dropped for lack of a home.
- Confidence means something: 0.9+ for a value read off a labelled field or a table cell, ~0.6 when
  you inferred it from prose, lower when you are guessing.
- One row per row. A rent roll with 20 suites is 20 availability fragments, not a summary.
- Do NOT invent. If the document does not say the year built, there is no year-built fragment.
- You are given a mechanical extraction as a starting point. Correct it, complete it, and keep the
  parts that are right — it is usually right about tables and often wrong about prose.

Report through submit_lane_result and nothing else.`;

export interface WorkerDeps {
  /** Injected structurer; the default is one forced-tool-choice model call. */
  structure?: (args: { file: SourceFile; text: string; tables: { name: string; rows: string[][] }[]; floor: FieldFragment[] }) => Promise<FieldFragment[]>;
}

/** How much of a source's text one model call is shown. Beyond this the floor carries it. */
const MODEL_TEXT_BUDGET = 24_000;

export async function runTextWorker(file: SourceFile, triaged: TriagedSource | undefined, deps: WorkerDeps = {}): Promise<LaneResult> {
  try {
    const parsed = await parseSource(file);
    const canonical = parsed.json && looksLikeRecord(parsed.json) === "canonical" ? (parsed.json as Record<string, unknown>) : undefined;
    const floor = extractFragments(file, parsed, canonical ? { canonical } : {});

    // A canonical record is already our format — a model would only add drift.
    if (canonical) {
      return { isError: false, sourceId: file.sourceId, fragments: floor, partial: parsed.partial, warnings: parsed.warnings };
    }
    // A raw Salesforce-shaped record is distilled by normalize.mjs (the tested path) in the
    // orchestrator, not here: guessing at a 300-key mostly-null record would be strictly worse.
    if (parsed.json && looksLikeRecord(parsed.json) === "raw") {
      return {
        isError: false,
        sourceId: file.sourceId,
        fragments: [],
        partial: false,
        warnings: ["raw property record — distilled by normalize.mjs rather than read here"],
      };
    }

    const structure = deps.structure ?? (hasApiKey() ? modelStructure : null);
    if (!structure) {
      return { isError: false, sourceId: file.sourceId, fragments: floor, partial: parsed.partial, warnings: parsed.warnings };
    }

    try {
      const proposed = await structure({
        file,
        text: parsed.text.slice(0, MODEL_TEXT_BUDGET),
        tables: parsed.tables,
        floor,
      });
      // Re-stamped HERE, at the boundary, not inside one structurer: a worker must not be able to
      // attribute its findings to a different file, and a guarantee that only holds for the default
      // implementation is not a guarantee.
      const refined = proposed.map((fragment) => ({ ...fragment, sourceId: file.sourceId }));
      const fragments = dedupeFragments([...refined, ...floor.filter((f) => !refined.some((r) => sameFragment(r, f)))]);
      return {
        isError: false,
        sourceId: file.sourceId,
        fragments,
        partial: parsed.partial || parsed.text.length > MODEL_TEXT_BUDGET,
        warnings: parsed.warnings,
      };
    } catch (e) {
      // The read succeeded; only the structuring failed. Reporting the floor is a real result, and
      // strictly better than turning a readable file into a skip.
      logEvent({
        event: "lane.structure_failed",
        node: "text-lane",
        sourceId: file.sourceId,
        level: "warn",
        message: `structuring failed, keeping the mechanical extraction: ${e instanceof Error ? e.message : String(e)}`,
      });
      return {
        isError: false,
        sourceId: file.sourceId,
        fragments: floor,
        partial: parsed.partial,
        warnings: [...parsed.warnings, "structured by the mechanical extractor — the model call failed"],
      };
    }
  } catch (e) {
    if (e instanceof SourceError) {
      return { isError: true, sourceId: file.sourceId, code: e.code, reason: e.message, isRepeatable: false };
    }
    throw e; // a real crash: the node's errorHandler synthesizes the envelope, so it is an OBSERVED fact
  }
}

const sameFragment = (a: FieldFragment, b: FieldFragment) =>
  a.target === b.target && (a.key ?? "").toLowerCase() === (b.key ?? "").toLowerCase() && JSON.stringify(a.values) === JSON.stringify(b.values);

/** The default structurer: ONE model call, forced through submit_lane_result. */
async function modelStructure({
  file,
  text,
  tables,
  floor,
}: {
  file: SourceFile;
  text: string;
  tables: { name: string; rows: string[][] }[];
  floor: FieldFragment[];
}): Promise<FieldFragment[]> {
  const model = makeModel({ role: "mechanical", maxTokens: 8192 }).bindTools([submitTextLaneResult], {
    tool_choice: submitTextLaneResult.name,
  });

  const tablePreview = tables
    .map((t) => `--- sheet "${t.name}" (${t.rows.length} rows) ---\n${t.rows.slice(0, 40).map((r) => r.join(" | ")).join("\n")}`)
    .join("\n\n");

  const response = await underNode("text-lane", () =>
    model.invoke([
    new SystemMessage(WORKER_PROMPT),
    {
      role: "user",
      content: [
        `SOURCE: ${file.name} (${file.ext}, ${file.bytes} bytes, sourceId "${file.sourceId}")`,
        "",
        tablePreview ? `TABLES:\n${tablePreview}\n` : "",
        text ? `TEXT:\n${text}` : "",
        "",
        `MECHANICAL EXTRACTION (${floor.length} fragment(s)) — correct and complete it:`,
        JSON.stringify(floor.slice(0, 80), null, 1),
      ]
        .filter(Boolean)
        .join("\n"),
    } as never,
  ]),
  );

  const call = response.tool_calls?.[0];
  if (!call) throw new Error("the worker answered without submit_lane_result — schema failure");
  const parsed = textLaneResultSchema.safeParse(call.args);
  if (!parsed.success) throw new Error(`submit_lane_result did not validate: ${parsed.error.issues.map((i) => i.message).join("; ")}`);

  // Every fragment is re-validated against the schema; the caller re-stamps the sourceId.
  const fragments: FieldFragment[] = [];
  for (const raw of parsed.data.fragments) {
    const fragment = fieldFragmentSchema.safeParse(raw);
    if (fragment.success) fragments.push(fragment.data);
  }
  return fragments;
}
