// The readers. Deterministic code, no model: triage already routed the file, so the worker's job
// is to open it, not to decide whether to.
//
// Every failure mode becomes a CODE, because the code — not a model's opinion — decides whether the
// orchestrator retries. A password-protected PDF is ENCRYPTED and will never succeed; a provider
// timeout is TIMEOUT and might. Conflating them is how a run either loops forever or gives up early.
import { readFileSync } from "node:fs";
import type { ErrorCode, SourceFile } from "../types";

/** A source that will never read successfully: the lane reports it and moves on. */
export class SourceError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "SourceError";
  }
}

/** A failure that MIGHT succeed on another attempt. It is thrown, not returned, because the node's
 * retryPolicy is what retries it — and after that its errorHandler synthesizes the envelope, so
 * TIMEOUT and SPAWN_FAILED end up as observed facts rather than a model's claim. */
export class RepeatableError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "RepeatableError";
  }
}

export interface ParsedSource {
  /** How the content is shaped, which decides how it is structured downstream. */
  shape: "prose" | "table" | "record";
  /** Plain text, page- or sheet-separated with a form feed. Empty for pure tables. */
  text: string;
  /** Sheets, for tabular sources. */
  tables: { name: string; rows: string[][] }[];
  /** Parsed object, for JSON sources. */
  json?: unknown;
  /** Pages read / pages present, when the format has pages. */
  pages: { read: number; total: number } | null;
  /** True when some of the source was readable and some was not. */
  partial: boolean;
  warnings: string[];
}

const empty = (shape: ParsedSource["shape"]): ParsedSource => ({
  shape,
  text: "",
  tables: [],
  pages: null,
  partial: false,
  warnings: [],
});

/** Cap what a single source can contribute, so one 400-page PDF cannot dominate a run. */
const MAX_CHARS = 240_000;
const MAX_TABLE_ROWS = 2_000;

export async function parseSource(file: SourceFile): Promise<ParsedSource> {
  switch (file.ext) {
    case "pdf":
      return parsePdf(file);
    case "docx":
      return parseDocx(file);
    case "xlsx":
    case "xlsm":
      return parseSheet(file);
    case "csv":
    case "tsv":
      return parseDelimited(file);
    case "json":
      return parseJson(file);
    case "txt":
    case "md":
      return parsePlain(file);
    default:
      throw new SourceError("UNSUPPORTED_FORMAT", `.${file.ext} is not a format v1 reads`);
  }
}

async function parsePdf(file: SourceFile): Promise<ParsedSource> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  let pdf: Awaited<ReturnType<typeof getDocumentProxy>>;
  try {
    pdf = await getDocumentProxy(new Uint8Array(readFileSync(file.path)));
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (/password|encrypt/i.test(message)) throw new SourceError("ENCRYPTED", `the PDF is password-protected: ${message}`);
    throw new SourceError("CORRUPT", `the PDF could not be opened: ${message}`);
  }

  const result = empty("prose");
  let pagesRead = 0;
  try {
    const { text, totalPages } = await extractText(pdf, { mergePages: false });
    const pages = Array.isArray(text) ? text : [String(text)];
    const kept: string[] = [];
    let chars = 0;
    for (const page of pages) {
      if (chars >= MAX_CHARS) break;
      kept.push(String(page));
      chars += String(page).length;
      pagesRead += 1;
    }
    result.text = kept.join("\f");
    result.pages = { read: pagesRead, total: totalPages };
    result.partial = pagesRead < totalPages;
    if (result.partial) result.warnings.push(`read ${pagesRead} of ${totalPages} pages (per-source text ceiling)`);
  } catch (e) {
    throw new SourceError("CORRUPT", `the PDF's text layer could not be read: ${e instanceof Error ? e.message : String(e)}`);
  }

  // A scanned PDF has pages and no text. OCR is a phase of its own, so this is an honest skip
  // rather than a silent empty contribution.
  if (!result.text.replace(/[\s\f]/g, "")) {
    throw new SourceError("EMPTY", `no text layer (${result.pages?.total ?? "?"} page(s)) — a scan needs OCR, which is out of scope for v1`);
  }
  return result;
}

async function parseDocx(file: SourceFile): Promise<ParsedSource> {
  const mammoth = await import("mammoth");
  try {
    const { value, messages } = await mammoth.extractRawText({ path: file.path });
    const result = empty("prose");
    result.text = value.slice(0, MAX_CHARS);
    result.partial = value.length > MAX_CHARS;
    for (const message of messages.slice(0, 5)) result.warnings.push(String(message.message ?? message));
    if (!result.text.trim()) throw new SourceError("EMPTY", "the document holds no text");
    return result;
  } catch (e) {
    if (e instanceof SourceError) throw e;
    throw new SourceError("CORRUPT", `the .docx could not be read: ${e instanceof Error ? e.message : String(e)}`);
  }
}

async function parseSheet(file: SourceFile): Promise<ParsedSource> {
  const XLSX = await import("xlsx");
  try {
    const workbook = XLSX.read(readFileSync(file.path), { type: "buffer", cellDates: false, raw: false });
    const result = empty("table");
    let truncated = false;
    for (const name of workbook.SheetNames) {
      const sheet = workbook.Sheets[name];
      if (!sheet) continue;
      const rows = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, blankrows: false, defval: "" });
      const cleaned = rows
        .map((row) => (Array.isArray(row) ? row.map((cell) => String(cell ?? "").trim()) : []))
        .filter((row) => row.some((cell) => cell !== ""));
      if (cleaned.length > MAX_TABLE_ROWS) truncated = true;
      if (cleaned.length) result.tables.push({ name, rows: cleaned.slice(0, MAX_TABLE_ROWS) });
    }
    result.partial = truncated;
    if (truncated) result.warnings.push(`kept the first ${MAX_TABLE_ROWS} rows per sheet`);
    if (!result.tables.length) throw new SourceError("EMPTY", "the spreadsheet has no non-empty rows");
    // A flattened text view as well: prose-style extraction still finds labelled figures that no
    // header row describes ("Total Building Area   312,000 SF" pasted into a sheet).
    result.text = result.tables.map((t) => `${t.name}\n${t.rows.map((r) => r.join("\t")).join("\n")}`).join("\f");
    return result;
  } catch (e) {
    if (e instanceof SourceError) throw e;
    throw new SourceError("CORRUPT", `the spreadsheet could not be read: ${e instanceof Error ? e.message : String(e)}`);
  }
}

/**
 * CSV/TSV are parsed here rather than by SheetJS, deliberately.
 *
 * SheetJS type-guesses a delimited file: "$26.50" comes back as the NUMBER 26.5 with a currency
 * format, so the rent in the record stops being the rent in the source. Since verbatim values are
 * the record's one promise, a delimited file is read as text — which also means quoted commas
 * ("2,480 SF") survive, and they are everywhere in property data.
 */
function parseDelimited(file: SourceFile): ParsedSource {
  const raw = readFileSync(file.path, "utf8");
  if (!raw.trim()) throw new SourceError("EMPTY", "the file is empty");
  const delimiter = file.ext === "tsv" ? "\t" : ",";
  const rows = parseDelimitedText(raw.slice(0, MAX_CHARS), delimiter).filter((row) => row.some((cell) => cell !== ""));
  if (!rows.length) throw new SourceError("EMPTY", "the file has no non-empty rows");
  const result = empty("table");
  result.tables = [{ name: file.name, rows: rows.slice(0, MAX_TABLE_ROWS) }];
  result.partial = rows.length > MAX_TABLE_ROWS || raw.length > MAX_CHARS;
  if (result.partial) result.warnings.push(`kept the first ${MAX_TABLE_ROWS} rows`);
  result.text = rows.map((r) => r.join("\t")).join("\n");
  return result;
}

/** RFC4180-ish: quoted fields, doubled quotes inside them, CRLF or LF. */
export function parseDelimitedText(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"') {
      quoted = true;
      continue;
    }
    if (ch === delimiter) {
      row.push(cell.trim());
      cell = "";
      continue;
    }
    if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = "";
      continue;
    }
    cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell.trim());
    rows.push(row);
  }
  return rows;
}

function parseJson(file: SourceFile): ParsedSource {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(file.path, "utf8"));
  } catch (e) {
    throw new SourceError("CORRUPT", `not valid JSON: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (parsed == null || typeof parsed !== "object") throw new SourceError("EMPTY", "the JSON holds no object");
  return fromJson(parsed);
}

function fromJson(parsed: object, warning?: string): ParsedSource {
  const result = empty("record");
  result.json = parsed;
  result.text = JSON.stringify(parsed, null, 1).slice(0, MAX_CHARS);
  if (warning) result.warnings.push(warning);
  return result;
}

function parsePlain(file: SourceFile): ParsedSource {
  const raw = readFileSync(file.path, "utf8");
  if (!raw.trim()) throw new SourceError("EMPTY", "the file is empty");
  // A .txt or .md that is really a JSON document is read AS JSON. The extension is a claim about the
  // file, not a fact: a record exported from a CRM and saved as "property copy.txt" is still a
  // record, and mining its braces as prose is how `"attributes": {` once became a property's name.
  const trimmed = raw.trim();
  if (/^[[{]/.test(trimmed) && /[}\]]$/.test(trimmed)) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (parsed && typeof parsed === "object") {
        return fromJson(parsed, `.${file.ext} holds a JSON document — read as JSON, not as prose`);
      }
    } catch {
      // Not JSON after all. Prose it is — which is what the extension said in the first place.
    }
  }
  const result = empty("prose");
  result.text = raw.slice(0, MAX_CHARS);
  result.partial = raw.length > MAX_CHARS;
  return result;
}

/** Does this parsed JSON look like a record about a property (canonical or Salesforce-shaped)? */
export function looksLikeRecord(json: unknown): "canonical" | "raw" | null {
  if (!json || typeof json !== "object" || Array.isArray(json)) return null;
  const obj = json as Record<string, unknown>;
  const property = obj.property as { name?: unknown } | undefined;
  if (property && typeof property === "object" && typeof property.name === "string") return "canonical";
  // The Salesforce shape: a flat record with ascendix__/acx_ prefixed keys, or a Name plus a street.
  const keys = Object.keys(obj);
  if (keys.some((k) => /^(ascendix__|acx_dnd__)/.test(k))) return "raw";
  if (typeof obj.Name === "string" && keys.some((k) => /street|address|city/i.test(k))) return "raw";
  // A REST export carries Salesforce's own marker, `attributes: {type, url}`. This is the cheapest and
  // most certain signal there is, and the one a live run needed: a file whose only other giveaway was
  // a Name and some `__c` fields read as prose, and its first JSON key became the property's title.
  const attributes = obj.attributes as { type?: unknown } | undefined;
  if (attributes && typeof attributes === "object" && !Array.isArray(attributes) && typeof attributes.type === "string") return "raw";
  if (typeof obj.Name === "string" && keys.some((k) => /__c$/.test(k))) return "raw";
  return null;
}
