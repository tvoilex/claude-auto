// persist_dossier — the hard gate. Code, not a model.
//
// It validates the canonical record against spec/data.schema.json's rules (the same hand-rolled
// validator normalize.mjs uses, spawned in place so there is ONE definition of valid) and writes
// data.json. A malformed record fails HERE with a field name, exactly as normalize.mjs does today —
// not as a half-empty brochure discovered at the render check.
//
// Zero usable data is a first-class OUTCOME, not a crash: the run ends ok:true / pass:false and the
// report says which sources were skipped and why.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { NORMALIZE_MJS } from "../config";
import { logEvent } from "../log";
import { runNode } from "../spawn";
import { pruneUnusableRows } from "./prune";
import type { Dossier } from "./types";

export interface PersistResult {
  ok: boolean;
  /** Where the canonical record landed. */
  dataPath: string;
  /** Validation errors, each naming its field. Empty when ok. */
  errors: string[];
  /** normalize.mjs's own inventory line, for the log. */
  inventory: string | null;
  /** Rows dropped before the gate because the spec would have rejected them. */
  pruned: string[];
}

/**
 * Write the record, then prove it by running the REAL normalize.mjs over it.
 *
 * Re-validating through the script rather than reimplementing its rules is the point: normalize is
 * what the pipeline runs anyway, so a record that satisfies this cannot fail later for a reason
 * this step did not see.
 */
export async function persistDossier(dossier: Dossier, artifactDir: string): Promise<PersistResult> {
  mkdirSync(artifactDir, { recursive: true });
  const draftPath = join(artifactDir, "dossier.json");
  const dataPath = join(artifactDir, "data.json");

  // baseDir anchors relative image paths. Uploaded images live beside the record they came from.
  const record = { ...dossier.record };
  if (!record.baseDir && dossier.sources.length) record.baseDir = dossier.uploadDir ?? undefined;

  // A row the spec would reject cannot reach a page whatever we do; failing the whole run over one
  // nameless contact just means nothing reaches a page either. Drop them, name them, keep going —
  // the gate below still has the final word on everything that is left.
  const { record: pruned, dropped } = pruneUnusableRows(record);
  if (dropped.length) {
    logEvent({
      event: "persist.pruned",
      node: "persist_dossier",
      level: "warn",
      message: `dropped ${dropped.length} row(s) the data spec would reject: ${dropped.join("; ")}`,
    });
  }

  writeFileSync(draftPath, JSON.stringify({ ...dossier, record: pruned }, null, 2));
  writeFileSync(dataPath, JSON.stringify(pruned, null, 2));

  const normalized = await runNode(NORMALIZE_MJS, [dataPath, "-o", dataPath], { cwd: dirname(artifactDir) });
  if (normalized.code === 0) {
    const inventory = normalized.stdout
      .split("\n")
      .find((line) => line.trim().startsWith("inventory:"))
      ?.trim();
    logEvent({
      event: "persist.ok",
      node: "persist_dossier",
      message: `canonical record written — ${inventory ?? "validated"}`,
      dataPath,
    });
    return { ok: true, dataPath, errors: [], inventory: inventory ?? null, pruned: dropped };
  }

  // normalize prints one "- <field> …" line per violation; those field names are the whole value of
  // failing here rather than three stages later.
  const errors = `${normalized.stdout}${normalized.stderr}`
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("- "))
    .map((line) => line.slice(2));
  const fallback = errors.length ? errors : [normalized.stderr.trim() || `normalize exited ${normalized.code}`];
  logEvent({
    event: "persist.failed",
    node: "persist_dossier",
    level: "error",
    message: `the record does not conform to the data spec: ${fallback.join("; ")}`,
  });
  return { ok: false, dataPath, errors: fallback, inventory: null, pruned: dropped };
}
