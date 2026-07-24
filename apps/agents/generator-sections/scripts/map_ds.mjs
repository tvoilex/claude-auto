// map_ds <design-system dir or hint> — auto-map a built DS's own semantic tokens
// (--fg-*/--bg-*/--accent-*/--border-*, --font-*, --radius-0) onto the --tpl-* skeleton
// compose.mjs's brand.tokens expects. This used to be a by-hand step every run (SKILL.md
// §1's heuristics table, applied by eye against raw hex codes); it's now the same logic
// codified once: resolve var() chains to literal values, pick --tpl-heading from --bg-brand
// (falling back to --fg-1 when the DS doesn't define one), escalate --tpl-accent past a
// heading-duplicate to a genuinely distinct accent token, and choose ink-on-accent/dark by
// actual WCAG contrast rather than a fixed rule.
//
// Prints a ready-to-paste one-line :root{...} block plus short notes on the handful of
// spots the DS's structure alone can't fully settle (a missing token, a plausible alternate
// heading) — read those, but the mechanical lookups don't need to be redone by hand.
//
// usage: node scripts/map_ds.mjs "<design-system dir or hint>"
import { resolveDsDir } from './lib-intake.mjs';
import { printMapping } from './lib-ds-map.mjs';

const hint = process.argv[2];
if (!hint) {
  console.error('usage: node scripts/map_ds.mjs "<design-system dir or hint>"');
  process.exit(2);
}

try {
  printMapping(resolveDsDir(hint));
} catch (err) {
  console.error(`✗ ${err.message}`);
  process.exit(1);
}
