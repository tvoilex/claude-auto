// The manifest: what was dropped, described cheaply enough that triage can route it without
// reading anything. Names, sizes, extensions, a content hash, and — for text-ish files only — a
// few hundred characters off the top.
//
// The hash is the point of doing this before anything else: it is what makes dropping the same pile
// twice re-read nothing. It is not the whole cache key — the lane adds who read the file and
// `INTAKE_CACHE_VERSION`, because a hash proves the FILE did not change and nothing else proves the
// code that read it did not. And it is only across runs: a repair round re-enters compose through
// `planPath`, never intake.
//
// This is also where the per-run ceilings are enforced, and where they BELONG. A file over a ceiling
// is rejected here with a reason that names it; the lane's fan-out deliberately truncates nothing, so
// no ceiling can reach the fold disguised as "the worker produced no valid envelope".
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { extname, join, relative } from "node:path";
import { INTAKE_LIMITS, MAX_FILES_PER_RUN, MAX_RUN_BYTES } from "../config";
import type { SourceFile } from "./types";

const TEXTISH = new Set(["txt", "md", "csv", "tsv", "json"]);
const HEAD_CHARS = 600;

const extOf = (name: string) => extname(name).replace(/^\./, "").toLowerCase();

/** Walk the drop, deepest-last, skipping dotfiles and anything not a regular file. */
function walk(root: string, depth = 0): string[] {
  if (depth > 3 || !existsSync(root)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(root, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.name.startsWith(".")) continue;
    const full = join(root, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, depth + 1));
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

export interface ScanResult {
  sources: SourceFile[];
  /** Files the ceilings excluded, with the reason — reported, never silently dropped. */
  rejected: { name: string; reason: string }[];
  totalBytes: number;
}

/** Build the manifest for an upload directory. */
export function scanSources(uploadDir: string): ScanResult {
  const files = walk(uploadDir);
  const sources: SourceFile[] = [];
  const rejected: { name: string; reason: string }[] = [];
  let totalBytes = 0;

  for (const path of files) {
    const sourceId = relative(uploadDir, path).split("\\").join("/");
    const name = sourceId.split("/").pop() ?? sourceId;
    const bytes = statSync(path).size;

    if (sources.length >= MAX_FILES_PER_RUN) {
      rejected.push({ name: sourceId, reason: `over the ${MAX_FILES_PER_RUN}-file per-run ceiling` });
      continue;
    }
    if (bytes > INTAKE_LIMITS.maxFileBytes) {
      rejected.push({ name: sourceId, reason: `${(bytes / 1024 / 1024).toFixed(1)}MB is over the per-file ceiling` });
      continue;
    }
    if (totalBytes + bytes > MAX_RUN_BYTES) {
      rejected.push({ name: sourceId, reason: `would put the run over the ${Math.round(MAX_RUN_BYTES / 1024 / 1024)}MB ceiling` });
      continue;
    }

    const ext = extOf(name);
    let head: string | null = null;
    if (TEXTISH.has(ext) && bytes < 4 * 1024 * 1024) {
      try {
        head = readFileSync(path, "utf8").slice(0, HEAD_CHARS);
      } catch {
        head = null;
      }
    }

    sources.push({
      sourceId,
      name,
      path,
      ext,
      bytes,
      head,
      sha256: sha256(path),
    });
    totalBytes += bytes;
  }

  return { sources, rejected, totalBytes };
}

function sha256(path: string): string {
  try {
    return createHash("sha256").update(readFileSync(path)).digest("hex").slice(0, 32);
  } catch {
    // A file we cannot read still needs a stable id; the lane will report it as CORRUPT.
    return `unreadable-${path.length}`;
  }
}

/** Is this extension in scope for v1? Out-of-scope files are SKIPPED with a stated reason. */
export function scopeOf(ext: string): { inScope: boolean; lane: "text" | "image" | "skip"; reason?: string } {
  if (INTAKE_LIMITS.imageExtensions.includes(ext)) return { inScope: true, lane: "image" };
  if (INTAKE_LIMITS.textExtensions.includes(ext)) return { inScope: true, lane: "text" };
  const stated = (INTAKE_LIMITS.outOfScope as Record<string, string>)[ext];
  return { inScope: false, lane: "skip", reason: stated ?? `.${ext} is not a format v1 reads` };
}
