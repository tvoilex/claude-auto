// intake <data hint|path> <design-system hint|path> — the ENTIRE "read burst" in one call.
// Resolves both paths (an exact path always works; a loose hint like "2300 Valley View" or
// "CBRE" is fuzzy-matched against mock-data/** and <repo root>/design-systems/** so you don't have
// to `ls`/`find` first), then prints the design-system brief (tokens/fonts/computed --tpl-* mapping/README)
// and a data brief distilled from the raw property.json (a ~300-key Salesforce-style record,
// mostly null/false) — facts, amenities, an availability table with a summed/cross-checked
// area, contact + masked-broker detection, links, and the images/ listing. Nothing else needs
// to be opened before writing the brand block + plan.
//
// usage: node scripts/intake.mjs "<data hint or path>" "<design-system hint or path>"
import { resolveDataDir, resolveDsDir, printDsBrief, printDataBrief } from './lib-intake.mjs';

const [dataHint, dsHint] = process.argv.slice(2);
if (!dataHint) {
  console.error('usage: node scripts/intake.mjs "<data hint or path>" "<design-system hint or path>"');
  process.exit(2);
}

let dataDir;
try {
  dataDir = resolveDataDir(dataHint);
} catch (err) {
  console.error(`✗ data: ${err.message}`);
  process.exit(1);
}

let dsDir = null;
if (dsHint) {
  try {
    dsDir = resolveDsDir(dsHint);
  } catch (err) {
    console.error(`✗ design system: ${err.message}`);
    process.exit(1);
  }
}

console.log(`resolved data dir: ${dataDir}`);
if (dsDir) console.log(`resolved design system: ${dsDir}`);

if (dsDir) printDsBrief(dsDir);
printDataBrief(dataDir);
