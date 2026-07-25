// The golden record: run intake over the committed pile and write down exactly what it produced.
//
//   pnpm fixture:golden           check the pile still produces the committed record
//   pnpm fixture:golden --write   accept the current output as the new golden record
//
// The point of a golden file is to make an extraction regression LOUD. A change to a reader, a
// heuristic or the merge shows up here as a diff, and accepting it is a deliberate `--write` that
// lands in a commit next to the change that caused it — not a silently different brochure.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PKG_DIR } from "./config";
import { runIntake } from "./intake/graph";
import { RunLog, withRunLog } from "./log";

export const PILE_DIR = join(PKG_DIR, "fixtures/pile");
export const GOLDEN_PATH = join(PKG_DIR, "fixtures/pile.golden.json");

export interface GoldenRecord {
  /** The canonical record, exactly as reconcile built it. */
  record: Record<string, unknown>;
  /** Which sources contributed, and how much. */
  sources: { sourceId: string; role: string; lane: string; partial: boolean; fragments: number }[];
  /** What was not read, and why. */
  skipped: { sourceId: string; code: string; reason: string }[];
  /** Derived identity, including anything excluded as a different asset. */
  identity: { name: string; address: string | null; cluster: string[]; flagged: { sourceId: string; why: string }[] };
  /** Best guesses the run made instead of pausing. */
  assumptions: { about: string; chose: string; rejected: string[]; because: string }[];
  /** Field paths with provenance, sorted — the count and the shape both matter. */
  provenance: string[];
}

/** Build the golden shape from a keyless intake run over the pile. */
export async function buildGolden(): Promise<GoldenRecord> {
  const log = new RunLog("golden");
  const result = await withRunLog(log, () => runIntake(PILE_DIR, { retry: { maxAttempts: 1, initialInterval: 1 } }));
  return {
    record: result.dossier.record,
    sources: [...result.dossier.sources].sort((a, b) => a.sourceId.localeCompare(b.sourceId)),
    skipped: [...result.skipped]
      .map(({ sourceId, code, reason }) => ({ sourceId, code, reason }))
      .sort((a, b) => a.sourceId.localeCompare(b.sourceId)),
    identity: result.dossier.identity,
    assumptions: result.assumptions.map(({ about, chose, rejected, because }) => ({ about, chose, rejected, because })),
    provenance: Object.keys(result.dossier.provenance).sort(),
  };
}

export const readGolden = (): GoldenRecord => JSON.parse(readFileSync(GOLDEN_PATH, "utf8")) as GoldenRecord;

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/^.*?(src\/fixtures\.ts)$/, "$1"))) {
  const golden = await buildGolden();
  if (process.argv.includes("--write")) {
    writeFileSync(GOLDEN_PATH, `${JSON.stringify(golden, null, 2)}\n`);
    console.log(`wrote ${GOLDEN_PATH}`);
    console.log(
      `  ${golden.sources.length} source(s) · ${golden.skipped.length} skipped · ${golden.provenance.length} provenance entries · ${golden.assumptions.length} assumption(s)`,
    );
  } else {
    const current = JSON.stringify(golden, null, 2);
    const committed = readFileSync(GOLDEN_PATH, "utf8").trim();
    if (current === committed) {
      console.log(`✓ the pile still produces the committed record (${golden.sources.length} sources, ${golden.provenance.length} fields)`);
    } else {
      console.error("✗ the pile produces a DIFFERENT record than the committed golden file.");
      console.error("  Run with --write to accept it, in the same commit as the change that caused it.");
      process.exitCode = 1;
    }
  }
}
