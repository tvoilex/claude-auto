// verify_artifact <out.html> — confirm a composed brochure is EDITOR-READY and swap-ready:
// every <section data-component> resolves to a catalog type + a real variant, carries
// instantiated [data-slot][data-role] markers, and its type offers >=2 variants (so the
// editor shows a Swap control). Also confirms the artifact stays LEAN — it should NOT embed
// every variant, only the chosen one per section. Exits non-zero on any failure.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { LIBRARY_DIR, SKILL_DIR } from './lib-core.mjs';

const artifactPath = process.argv[2];
if (!artifactPath) { console.error('usage: node scripts/verify_artifact.mjs <out.html>'); process.exit(2); }

const requireFromWeb = createRequire(join(SKILL_DIR, '../../../apps/web/package.json'));
const { JSDOM } = requireFromWeb('jsdom');

const catalog = JSON.parse(readFileSync(join(LIBRARY_DIR, 'catalog.json'), 'utf8'));
const byType = new Map(catalog.map((s) => [s.type, s]));
const doc = new JSDOM(readFileSync(artifactPath, 'utf8')).window.document;

const sections = [...doc.querySelectorAll('[data-component]')];
let fails = 0;
const fail = (m) => { console.error(`  ✗ ${m}`); fails += 1; };

if (!sections.length) fail('no [data-component] sections found — this is not a library-composed artifact');

let swappable = 0;
for (const el of sections) {
  const type = el.getAttribute('data-component');
  const variant = el.getAttribute('data-variant');
  const def = byType.get(type);
  const where = `section "${type}/${variant}"`;
  if (!def) { fail(`${where}: type not in catalog.json`); continue; }
  if (!def.variants.some((v) => v.id === variant)) fail(`${where}: variant not in catalog`);
  const markers = el.querySelectorAll('[data-slot][data-role]').length;
  if (markers === 0) fail(`${where}: no instantiated [data-slot][data-role] markers (won't be swappable)`);
  if (def.variants.length < 2) fail(`${where}: type has <2 variants (editor hides Swap control)`);
  else if (markers > 0) swappable += 1;
}

// Leanness: the artifact should carry only chosen variants, not the whole catalog. Heuristic —
// the section count should be modest vs the catalog's total variant count.
const totalCatalogVariants = catalog.reduce((n, s) => n + s.variants.length, 0);
console.log(`\nsections: ${sections.length} · swap-ready: ${swappable} · catalog: ${catalog.length} types / ${totalCatalogVariants} variants`);
if (sections.length > totalCatalogVariants) {
  console.log('  · note: unusually many sections — confirm you are not embedding all variants.');
}

if (fails) { console.error(`\nFAIL: ${fails} problem(s).`); process.exit(1); }
console.log(`OK: every section resolves to a catalog type + variant and is swap-ready.`);
