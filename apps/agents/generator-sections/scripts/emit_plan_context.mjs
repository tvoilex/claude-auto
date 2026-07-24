// emit_plan_context <data.json> [--ds <hint|path>] [--kind brochure|flyer|onepager|leavebehind]
//
// JSON seam for out-of-repo planners (from-section): replicates exactly the
// brand + chrome resolution plan_auto.mjs performs inline (lines ~91-109) and prints ONE JSON
// object to stdout — nothing else lands on stdout, notes go to stderr. The planner-side
// chrome.front / chrome.back blocks are NOT emitted here: they are planner decisions derived
// from the data (kicker, back-cover team), not DS facts.
//
//   { dsDir, brand: { tokens, fontFace }, mappingNotes, chrome }
//
// chrome is resolveBrandChrome()'s profile or null (DS ships no usable mark / no --ds given).
// Exit codes: 0 ok · 1 DS resolution/mapping error · 2 usage.
import { resolve } from 'node:path';
import { resolveDsDir, dsFontLines } from './lib-intake.mjs';
import { computeMapping } from './lib-ds-map.mjs';
import { resolveBrandChrome } from './lib-assets.mjs';
import { loadData } from './lib-spec.mjs';
import { DEFAULT_TOKENS } from './lib-core.mjs';

const argv = process.argv.slice(2);
const flag = (name) => {
  const i = argv.indexOf(name);
  if (i < 0) return undefined;
  const v = argv[i + 1];
  argv.splice(i, 2);
  return v;
};
const dsHint = flag('--ds');
const kindArg = flag('--kind');
const dataPath = argv[0];
if (!dataPath) {
  console.error('usage: node scripts/emit_plan_context.mjs <data.json> [--ds <hint|path>] [--kind brochure|flyer|onepager|leavebehind]');
  process.exit(2);
}

const data = loadData(resolve(dataPath));
const kind = kindArg && kindArg !== 'auto' ? kindArg : (data.meta?.kind || 'brochure');

let out = { dsDir: null, brand: { tokens: DEFAULT_TOKENS, fontFace: '' }, mappingNotes: [], chrome: null };
if (dsHint) {
  try {
    const dsDir = resolveDsDir(dsHint);
    const mapping = computeMapping(dsDir);
    out = {
      dsDir,
      brand: { tokens: mapping.css, fontFace: dsFontLines(dsDir).join('\n') },
      mappingNotes: mapping.notes || [],
      chrome: resolveBrandChrome(dsDir, { legal: data.legal || null, kind }),
    };
  } catch (err) {
    console.error(`✗ design system: ${err.message}`);
    process.exit(1);
  }
}
process.stdout.write(JSON.stringify(out));
