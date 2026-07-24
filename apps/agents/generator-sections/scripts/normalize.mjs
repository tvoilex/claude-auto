// normalize <data hint|folder|data.json> [-o out/data.json] — step 1 of the scripted
// pipeline: turn whatever identifies the content into ONE canonical, validated data.json
// (spec/data.schema.json). Two input forms:
//   • a raw property folder (or a fuzzy hint matched under mock-data/**) → distilled via
//     extractData(): noise stripped, values display-formatted once, suite areas summed and
//     cross-checked, contact masking detected, images listed;
//   • an existing canonical data.json → validated and passed through unchanged, so
//     hand-written or externally-produced data enters the same pipeline.
// Prints a one-line inventory (what sections the data can support) and exits non-zero on
// any spec violation — a malformed field fails HERE with a name, not as a half-empty page.
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { resolveDataDir, extractData } from './lib-intake.mjs';
import { validateData, looksCanonical } from './lib-spec.mjs';

const args = process.argv.slice(2);
const oIdx = args.indexOf('-o');
const outPath = oIdx >= 0 ? resolve(args[oIdx + 1]) : null;
if (oIdx >= 0) args.splice(oIdx, 2);
const input = args[0];
if (!input) {
  console.error('usage: node scripts/normalize.mjs <data hint|folder|data.json> [-o out/data.json]');
  process.exit(2);
}

let data;
let mode;
const asPath = resolve(input);
if (existsSync(asPath) && statSync(asPath).isFile() && asPath.endsWith('.json')) {
  let parsed;
  try { parsed = JSON.parse(readFileSync(asPath, 'utf8')); }
  catch (err) { console.error(`✗ cannot parse ${asPath}: ${err.message}`); process.exit(1); }
  if (looksCanonical(parsed)) {
    data = parsed;
    mode = `canonical data.json (${asPath})`;
    // A canonical file may use images relative to its own folder if baseDir is absent.
    if (!data.baseDir) data.baseDir = dirname(asPath);
  } else {
    console.error(`✗ ${asPath} is a JSON file but not a canonical data file (no property.name).`);
    console.error('  Raw records are identified by their FOLDER (containing property.json) — pass that folder or a hint.');
    process.exit(1);
  }
} else {
  let dataDir;
  try { dataDir = resolveDataDir(input); }
  catch (err) { console.error(`✗ ${err.message}`); process.exit(1); }
  data = extractData(dataDir);
  mode = `raw property folder (${dataDir})`;
}

const errors = validateData(data);
if (errors.length) {
  console.error(`✗ data does not conform to spec/data.schema.json:`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

if (outPath) {
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(data, null, 2));
}

const n = (x) => (Array.isArray(x) ? x.length : 0);
console.log(`normalized from ${mode}`);
console.log(`  property: ${data.property.name}${data.property.address ? ` — ${data.property.address}` : ''}`);
console.log(`  inventory: facts ${n(data.facts)} · amenities ${n(data.amenities)} · suites ${n(data.availability)}` +
  ` · images ${n(data.images)} · contacts ${n(data.contacts)}${data.contactMasked ? ' (MASKED)' : ''}` +
  ` · pois ${n(data.pois)} · links ${n(data.links)}` +
  `${data.description ? ' · description ✓' : ''}${data.locationDescription ? ' · locationDescription ✓' : ''}`);
if (data.availabilityCheck) {
  const c = data.availabilityCheck;
  console.log(`  availability cross-check: suites sum ${c.sumSf.toLocaleString('en-US')} SF vs record total ` +
    `${c.recordTotalSf == null ? '(none)' : c.recordTotalSf.toLocaleString('en-US') + ' SF'} → ${c.match === null ? 'n/a' : c.match ? 'match' : '⚠ MISMATCH'}`);
}
if (outPath) console.log(`  wrote ${outPath}`);
console.log('  spec: OK (spec/data.schema.json)');
