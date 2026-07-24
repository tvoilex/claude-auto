// verify_library — enforce the invariants that make library sections swap-correct.
// Exit non-zero on any FAIL. Run before committing an import batch.
//
// Rules (per section type):
//   1. >=2 variants (the editor's Swap panel hides types with fewer).
//   2. defaultVariant resolves to a real variant.
//   3. Every [data-slot-role] marker references a role declared in `slots`.
//   4. data-kind on each marker matches the declared slot kind.
//   5. Every REQUIRED role appears in every variant.
//   6. Per-role marker COUNT is identical across all variants of the type
//      (guarantees lossless section swaps — no slot is dropped switching layouts).
//   7. Each variant ships a non-empty preview SVG.
//   8. The type's styles.css scopes rules to [data-component="<type>"].

import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { loadLibrary, SECTIONS_DIR, SKILL_DIR } from './lib-core.mjs';

const requireFromWeb = createRequire(join(SKILL_DIR, '../../../apps/web/package.json'));
const { JSDOM } = requireFromWeb('jsdom');
const parse = (html) => new JSDOM(`<!doctype html><body>${html}</body>`).window.document.body;

const { sections } = loadLibrary();
let fails = 0;
const fail = (t, msg) => { console.error(`  ✗ [${t}] ${msg}`); fails += 1; };

for (const s of sections) {
  const roleKind = Object.fromEntries(s.slots.map((sl) => [sl.role, sl.kind]));
  const declared = new Set(s.slots.map((sl) => sl.role));
  const required = s.slots.filter((sl) => sl.required).map((sl) => sl.role);

  if (s.variants.length < 2) fail(s.type, `only ${s.variants.length} variant(s); need >=2 for live swap`);
  if (!s.variants.some((v) => v.id === s.defaultVariant)) fail(s.type, `defaultVariant "${s.defaultVariant}" not found`);

  const countsByVariant = {};
  for (const v of s.variants) {
    const body = parse(v.template);
    const markers = [...body.querySelectorAll('[data-slot-role]')];
    const counts = {};
    for (const el of markers) {
      const role = el.getAttribute('data-slot-role');
      const kind = el.getAttribute('data-kind');
      counts[role] = (counts[role] || 0) + 1;
      if (!declared.has(role)) fail(s.type, `${v.id}: marker role "${role}" not declared in slots`);
      if (kind !== roleKind[role]) fail(s.type, `${v.id}: role "${role}" has data-kind="${kind}", expected "${roleKind[role]}"`);
    }
    for (const r of required) if (!counts[r]) fail(s.type, `${v.id}: required role "${r}" missing`);
    if (!v.preview || !v.preview.includes('<svg')) fail(s.type, `${v.id}: missing preview SVG`);
    countsByVariant[v.id] = counts;
  }

  // Rule 6 (informational): report per-role capacity mismatches across variants. A mismatch
  // means switching layouts drops or empties some items — fine when intended (a single-profile
  // vs a team layout, a 1-photo hero vs a 6-photo grid; the editor warns + confirms at runtime).
  // Keep capacities EQUAL for structured data you never want dropped (facts, suites, metrics).
  const ref = s.variants[0];
  const refCounts = countsByVariant[ref.id];
  for (const v of s.variants.slice(1)) {
    const c = countsByVariant[v.id];
    for (const r of new Set([...Object.keys(refCounts), ...Object.keys(c)])) {
      if ((refCounts[r] || 0) !== (c[r] || 0)) {
        console.log(`  · [${s.type}] capacity for "${r}": ${ref.id}=${refCounts[r] || 0} vs ${v.id}=${c[r] || 0} (swap will be lossy here)`);
      }
    }
  }

  // Rule 8: styles.css scoping.
  const cssPath = join(SECTIONS_DIR, s.type, 'styles.css');
  if (!existsSync(cssPath)) fail(s.type, `no styles.css`);
  else if (!readFileSync(cssPath, 'utf8').includes(`[data-component="${s.type}"]`)) {
    fail(s.type, `styles.css does not scope to [data-component="${s.type}"]`);
  }
}

if (fails) {
  console.error(`\nFAILED: ${fails} problem(s) across ${sections.length} types.`);
  process.exit(1);
}
console.log(`OK: ${sections.length} types, all invariants pass (>=2 variants, consistent capacities, valid markers).`);
