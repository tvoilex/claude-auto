// ds_brief <design-system dir or hint> — the design-system half of `intake.mjs`, standalone.
// Prefer `intake.mjs` for a normal compose run (it gets the data brief too, in the same call);
// this stays for a DS-only look. Accepts an exact path or a loose hint (fuzzy-matched under
// <repo root>/design-systems/**).
import { resolveDsDir, printDsBrief } from './lib-intake.mjs';

const hint = process.argv[2];
if (!hint) {
  console.error('usage: node scripts/ds_brief.mjs "<design-system dir or hint>"');
  process.exit(2);
}

try {
  const dsDir = resolveDsDir(hint);
  printDsBrief(dsDir);
} catch (err) {
  console.error(`✗ ${err.message}`);
  process.exit(1);
}
