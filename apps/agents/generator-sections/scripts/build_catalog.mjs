// build_catalog — compile the file-based library into the two artifacts the editor fetches:
//   library/catalog.json  (SectionDefinition[] — the swap catalog)
//   library/contract.css  (concatenated per-type structural/token styling floor)
// Run after authoring or editing any section. Idempotent.

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadLibrary, LIBRARY_DIR } from './lib-core.mjs';

const { sections, contractCss } = loadLibrary();

const catalogPath = join(LIBRARY_DIR, 'catalog.json');
writeFileSync(catalogPath, JSON.stringify(sections, null, 2) + '\n');

const header =
  '/* COMPILED by scripts/build_catalog.mjs — do not edit here.\n' +
  '   Source: library/sections/<type>/styles.css. Brand rides --tpl-* tokens set by the design system. */\n\n';
const cssPath = join(LIBRARY_DIR, 'contract.css');
writeFileSync(cssPath, header + contractCss + '\n');

const totalVariants = sections.reduce((n, s) => n + s.variants.length, 0);
console.log(`Compiled ${sections.length} section types / ${totalVariants} variants`);
console.log(`  → ${catalogPath}`);
console.log(`  → ${cssPath}`);
for (const s of sections) {
  console.log(`  ${s.type.padEnd(14)} ${String(s.variants.length).padStart(2)} variants  (default: ${s.defaultVariant})`);
}
