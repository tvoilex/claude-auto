// LLM-free smoke test: drives the pipeline core directly (no judge, no API key) to prove
// the spawns, the planner, packing, repair, and reflow end to end.
//   smoke [data] [ds]   → default rock-creek-village × cbre
import { assertScriptsPresent, dataPresent } from "./config";
import { runSmartPipeline } from "./pipeline";

assertScriptsPresent();
const present = dataPresent();
if (!present.calibration) console.log("⚠ data/calibration.json missing — packing degrades to heuristic weights (run: pnpm calibrate)");
if (!present.facets) console.log("⚠ data/facets.json missing — cohesion scoring disabled (run: pnpm facets)");

const [data = "rock-creek-village", ds = "cbre"] = process.argv.slice(2);
console.log(`smoke: composing "${data}" × "${ds}" with the smart pipeline …`);

const result = await runSmartPipeline({ data, ds });
const { report, planReport, ...rest } = result;
console.log(JSON.stringify({ ...rest, planReport: planReport ? { seed: planReport.seed, dataCoverage: planReport.dataCoverage, theme: planReport.theme.note } : null }, null, 2));
console.log("--- report tail ---");
console.log(report.split("\n").slice(-30).join("\n"));
process.exitCode = result.ok && result.pass ? 0 : 1;
