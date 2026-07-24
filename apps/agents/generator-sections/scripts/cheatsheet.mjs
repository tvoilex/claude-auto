// cheatsheet — regenerate references/catalog-cheatsheet.md from the library source.
// The cheatsheet is the planner's ONLY view of the catalog during a compose run (no
// library files are opened at compose time), so rerun this after any library sync:
//   node scripts/build_catalog.mjs && node scripts/cheatsheet.mjs
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { SKILL_DIR, SECTIONS_DIR } from './lib-core.mjs';

const types = readdirSync(SECTIONS_DIR).filter((d) => existsSync(join(SECTIONS_DIR, d, 'section.json'))).sort();

const lines = [
  '# Catalog cheatsheet (generated — do not hand-edit)',
  '',
  'Every section type, its slot roles, and its variants with repeat capacities.',
  'A `many` role takes an array, filled in order; entries beyond the variant\'s',
  'capacity (the ×N after each variant id) are dropped, extra template capacity',
  'trims cleanly. Regenerate with `node scripts/cheatsheet.mjs`.',
  '',
];

let typeCount = 0;
let variantCount = 0;
for (const type of types) {
  const def = JSON.parse(readFileSync(join(SECTIONS_DIR, type, 'section.json'), 'utf8'));
  const variantsDir = join(SECTIONS_DIR, type, 'variants');
  const variantIds = readdirSync(variantsDir).filter((f) => f.endsWith('.html')).map((f) => f.replace(/\.html$/, '')).sort();
  typeCount += 1;
  variantCount += variantIds.length;

  const roles = def.slots
    .map((s) => `${s.role}(${s.kind}/${s.cardinality}${s.required ? ',req' : ''})`)
    .join(' · ');

  lines.push(`## ${type} — ${def.label}  [${def.category}]  default: ${def.defaultVariant}`);
  lines.push(def.description || '');
  lines.push(`roles: ${roles}`);
  const vs = variantIds.map((id) => {
    const html = readFileSync(join(variantsDir, `${id}.html`), 'utf8');
    const caps = [...html.matchAll(/<[^>]*\bdata-repeat="([^"]+)"[^>]*>/g)].map((m) => {
      const cap = m[0].match(/\bdata-capacity="(\d+)"/);
      return `${m[1]}×${cap ? cap[1] : 6}`;
    });
    return caps.length ? `${id}(${caps.join(',')})` : id;
  });
  lines.push(`variants: ${vs.join(' · ')}`);
  lines.push('');
}
lines.push(`_${typeCount} types · ${variantCount} variants._`);

const out = join(SKILL_DIR, 'references', 'catalog-cheatsheet.md');
writeFileSync(out, lines.join('\n') + '\n');
console.log(`wrote ${out} (${typeCount} types, ${variantCount} variants)`);
