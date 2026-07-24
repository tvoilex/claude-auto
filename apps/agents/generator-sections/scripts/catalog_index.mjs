// catalog_index — print every section type, its slot roles, and its variants, so the
// composer can choose types + variants when writing a plan. Usage: node scripts/catalog_index.mjs
import { loadLibrary } from './lib-core.mjs';

const { sections } = loadLibrary();
let totalVariants = 0;
for (const s of sections.sort((a, b) => a.type.localeCompare(b.type))) {
  totalVariants += s.variants.length;
  console.log(`\n■ ${s.type}  —  ${s.label}   [${s.category || '-'}]   default: ${s.defaultVariant}`);
  console.log(`  ${s.description}`);
  console.log(`  roles: ${s.slots.map((sl) => `${sl.role}(${sl.kind}/${sl.cardinality}${sl.required ? ',req' : ''})`).join('  ')}`);
  console.log(`  variants (${s.variants.length}):`);
  for (const v of s.variants) console.log(`    - ${v.id}`);
}
console.log(`\n${sections.length} types · ${totalVariants} variants total.`);
