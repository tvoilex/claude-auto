// inspect_content — one tool, two modes. It READS a source; it does not decide anything.
//
// Inside a lane the read is deterministic code, not a model decision: triage already routed the
// file, so the worker parses it (or hands the bytes to a vision call) and spends its single model
// call on structuring, not on deciding to open a file. The tool stays a real tool because the
// orchestrator and an agent-driven path need to re-read a specific source on demand — it is just
// not a per-file ReAct loop.
import { readFileSync, statSync } from "node:fs";
import { basename, extname } from "node:path";
import { tool } from "@langchain/core/tools";
import { z } from "zod";
import type { SourceFile } from "../intake/types";
import { SourceError, parseSource } from "../intake/text/parse";

export const inspectContentSchema = z.object({
  path: z.string().describe("Absolute path of the source to read"),
  mode: z.enum(["text", "image"]).describe("text = parse a document · image = return the bytes for a vision call"),
  /** Bound so a re-read can't dump a whole book into a context. */
  maxChars: z.number().int().min(200).max(200_000).optional().describe("Cap on returned characters (default 20000)"),
});

/** Build a SourceFile for an arbitrary path, so the readers can be used outside a scanned run. */
export function sourceFileFor(path: string): SourceFile {
  const stat = statSync(path);
  return {
    sourceId: basename(path),
    name: basename(path),
    path,
    ext: extname(path).replace(/^\./, "").toLowerCase(),
    bytes: stat.size,
    head: null,
    sha256: `adhoc-${stat.size}-${stat.mtimeMs}`,
  };
}

export interface InspectResult {
  mode: "text" | "image";
  sourceId: string;
  /** Text mode: the parsed content, truncated to maxChars. */
  text?: string;
  tables?: { name: string; rows: string[][] }[];
  pages?: { read: number; total: number } | null;
  /** Image mode: a data URI a vision call can consume directly. */
  dataUri?: string;
  bytes: number;
  partial: boolean;
  warnings: string[];
}

const IMAGE_MIME: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

export async function inspectContent(input: z.infer<typeof inspectContentSchema>): Promise<InspectResult> {
  const file = sourceFileFor(input.path);
  const maxChars = input.maxChars ?? 20_000;

  if (input.mode === "image") {
    const mime = IMAGE_MIME[file.ext];
    if (!mime) throw new SourceError("UNSUPPORTED_FORMAT", `.${file.ext} is not an image format v1 reads`);
    return {
      mode: "image",
      sourceId: file.sourceId,
      dataUri: `data:${mime};base64,${readFileSync(file.path).toString("base64")}`,
      bytes: file.bytes,
      partial: false,
      warnings: [],
    };
  }

  const parsed = await parseSource(file);
  return {
    mode: "text",
    sourceId: file.sourceId,
    text: parsed.text.slice(0, maxChars),
    tables: parsed.tables.map((t) => ({ name: t.name, rows: t.rows.slice(0, 60) })),
    pages: parsed.pages,
    bytes: file.bytes,
    partial: parsed.partial || parsed.text.length > maxChars,
    warnings: parsed.warnings,
  };
}

export const inspectContentTool = tool(
  async (input) => {
    try {
      const result = await inspectContent(input);
      // The data URI never goes back through a tool message — it would blow the context it exists
      // to protect. A caller that needs bytes uses inspectContent() directly.
      const { dataUri, ...rest } = result;
      return JSON.stringify({ ...rest, ...(dataUri ? { image: `[${result.bytes} bytes ready for a vision call]` } : {}) });
    } catch (e) {
      const code = e instanceof SourceError ? e.code : "CORRUPT";
      return JSON.stringify({ isError: true, code, reason: e instanceof Error ? e.message : String(e) });
    }
  },
  {
    name: "inspect_content",
    description:
      "Read ONE source. text mode parses a pdf/docx/xlsx/csv/txt/md/json into text plus tables; image mode prepares the bytes for a vision call. Returns a structured result, never prose.",
    schema: inspectContentSchema,
  },
);
