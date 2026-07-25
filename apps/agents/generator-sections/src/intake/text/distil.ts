// A raw property record, distilled by the script that owns that job.
//
// `normalize.mjs` has always turned a Salesforce-shaped record into our canonical one: noise
// stripped, values display-formatted once, suite areas summed and cross-checked, contact masking
// detected. It identifies such a record by its FOLDER — a directory containing `property.json` —
// because that is how mock-data is laid out and how the scripted pipeline is invoked.
//
// Intake gets the same thing through the front door with no folder around it: someone drops the JSON
// they exported, under whatever name their browser gave it. A real run dropped one called
// "property copy.txt", and because nothing recognised it, the text lane mined the JSON as PROSE —
// which is how the brochure's property name became the string `"attributes": {`.
//
// So: give the record the folder the script wants and let the script do the work. Re-implementing the
// distiller here would be a second definition of what a raw record means, and the two would drift.
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NORMALIZE_MJS } from "../../config";
import { logEvent } from "../../log";
import { runNode } from "../../spawn";

/**
 * Distil a raw record into the canonical shape. Returns null when normalize refuses it — the caller
 * then falls back to what it already had, which is never worse than nothing.
 */
export async function distilRawRecord(json: unknown, sourceId: string): Promise<Record<string, unknown> | null> {
  const dir = mkdtempSync(join(tmpdir(), "intake-raw-"));
  const out = join(dir, "data.json");
  writeFileSync(join(dir, "property.json"), JSON.stringify(json, null, 2));

  const result = await runNode(NORMALIZE_MJS, [dir, "-o", out], { cwd: dir });
  if (result.code !== 0) {
    logEvent({
      event: "lane.distil_failed",
      node: "text-lane",
      sourceId,
      level: "warn",
      message: `normalize.mjs could not distil the raw record: ${(result.stderr || result.stdout).trim().split("\n").slice(-3).join(" · ").slice(0, 300)}`,
    });
    return null;
  }

  try {
    const parsed = JSON.parse(readFileSync(out, "utf8")) as Record<string, unknown>;
    // baseDir points into the temp folder we just made; the caller's own upload dir is the truth.
    delete parsed.baseDir;
    logEvent({
      event: "lane.distilled",
      node: "text-lane",
      sourceId,
      message: `raw property record distilled by normalize.mjs — ${Object.keys(parsed).length} top-level field(s)`,
    });
    return parsed;
  } catch {
    return null;
  }
}
