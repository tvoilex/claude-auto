// lib-intake — shared logic behind `intake.mjs` / `ds_brief.mjs`: resolve a data dir or a
// design-system dir from either an exact path or a loose hint (address fragment, brand name),
// and print a structured brief for each. The goal is that step 0 of a compose run is ONE
// script call instead of the agent opening the raw property.json (a ~300-key Salesforce-style
// record, mostly null/false) and a design-system folder by hand.
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeMapping } from './lib-ds-map.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const SKILL_DIR = resolve(HERE, '..');
export const REPO_ROOT = resolve(SKILL_DIR, '../../..'); // generator-sections -> agents -> apps -> repo root

// `uploads` is excluded on purpose: a dropped run directory holds a property.json too, and
// it is addressed by EXACT path (the UI passes uploads/<runId>), never by fuzzy hint. Leaving
// it in the walk makes every hint that used to resolve to one mock-data folder ambiguous the
// moment somebody uses the front door — "dallas parkway" would match the record and every
// upload of it.
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.next', '.turbo', 'library', 'out', 'uploads']);

function walk(root, maxDepth, visit) {
  if (!existsSync(root)) return;
  const stack = [[root, 0]];
  while (stack.length) {
    const [dir, depth] = stack.pop();
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      if (!e.isDirectory() || e.name.startsWith('.') || SKIP_DIRS.has(e.name)) continue;
      const p = join(dir, e.name);
      visit(p, depth + 1);
      if (depth + 1 < maxDepth) stack.push([p, depth + 1]);
    }
  }
}

function ancestors(start, count) {
  const out = [];
  let d = resolve(start);
  for (let i = 0; i < count; i += 1) {
    out.push(d);
    const up = dirname(d);
    if (up === d) break;
    d = up;
  }
  return out;
}

function fallbackRoots() {
  const roots = new Set([REPO_ROOT]);
  for (const a of ancestors(process.cwd(), 5)) roots.add(a);
  return [...roots];
}

// ---- data dir resolution ------------------------------------------------------
export function resolveDataDir(hint) {
  if (!hint) throw new Error('resolveDataDir: a path or hint is required');
  const direct = resolve(hint);
  if (existsSync(direct)) {
    const st = statSync(direct);
    if (st.isFile() && basename(direct) === 'property.json') return dirname(direct);
    if (st.isDirectory() && existsSync(join(direct, 'property.json'))) return direct;
  }
  const needle = hint.toLowerCase();
  const hits = new Set();
  const roots = [join(REPO_ROOT, 'mock-data'), ...fallbackRoots()];
  for (const root of roots) {
    walk(root, 3, (dir) => {
      if (!existsSync(join(dir, 'property.json'))) return;
      let hay = basename(dir).toLowerCase();
      if (!hay.includes(needle)) {
        try {
          const j = JSON.parse(readFileSync(join(dir, 'property.json'), 'utf8'));
          hay += ` ${j.Name || ''} ${j.ascendix__City__c || ''} ${j.ascendix__Street__c || ''}`.toLowerCase();
        } catch { /* unreadable — skip fuzzy content match, dir-name match still stands */ }
      }
      if (hay.includes(needle)) hits.add(dir);
    });
  }
  const uniq = [...hits];
  if (uniq.length === 1) return uniq[0];
  if (uniq.length === 0) throw new Error(`No property.json found matching "${hint}". Pass an exact folder path.`);
  throw new Error(`Ambiguous data hint "${hint}" — matches:\n  ${uniq.join('\n  ')}\nPass an exact folder path.`);
}

// ---- design-system dir resolution ----------------------------------------------
function looksLikeDsDir(dir) {
  // _ds_manifest.json is the one file unique to a genuine design-system package (see
  // design-system-from-pdf's SKILL.md). colors_and_type.css alone is NOT enough — composed
  // brochures under output/Artifacts/** often carry a copy of it for self-containment.
  return existsSync(join(dir, '_ds_manifest.json'));
}

// Common brand shorthands that don't appear literally in the DS folder name.
const DS_ALIASES = { jll: 'jones lang lasalle' };

export function resolveDsDir(hint) {
  if (!hint) throw new Error('resolveDsDir: a path or hint is required');
  const direct = resolve(hint);
  if (existsSync(direct) && statSync(direct).isDirectory() && looksLikeDsDir(direct)) return direct;
  const needle = DS_ALIASES[hint.toLowerCase()] || hint.toLowerCase();
  const hits = new Set();
  const roots = [join(REPO_ROOT, 'design-systems'), ...fallbackRoots()];
  for (const root of roots) {
    walk(root, 2, (dir) => {
      if (looksLikeDsDir(dir) && basename(dir).toLowerCase().includes(needle)) hits.add(dir);
    });
  }
  const uniq = [...hits];
  if (uniq.length === 1) return uniq[0];
  if (uniq.length === 0) throw new Error(`No design-system folder found matching "${hint}". Pass an exact path.`);
  throw new Error(`Ambiguous design-system hint "${hint}" — matches:\n  ${uniq.join('\n  ')}\nPass an exact path.`);
}

// ---- printing helpers -----------------------------------------------------------
const rule = (label) => console.log(`\n${'='.repeat(4)} ${label} ${'='.repeat(Math.max(2, 56 - label.length))}`);
const fmt = (v) => (typeof v === 'number' ? v.toLocaleString('en-US') : String(v));
const humanizeKey = (key) => key
  .replace(/^ascendix__/, '').replace(/^acx_dnd__/, '').replace(/__c$/, '').replace(/__s$/, '')
  .replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ').trim();
const isSalesforceId = (v) => typeof v === 'string' && /^[a-zA-Z0-9]{15,18}$/.test(v);
const nonEmpty = (v) => v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0);

const ADDRESS_LABELS = new Set(['street', 'city', 'state', 'postal code', 'zip', 'zip code', 'county', 'cross street']);
const SKIP_TOP_KEYS = new Set([
  'attributes', 'Id', 'OwnerId', 'IsDeleted', 'CurrencyIsoCode', 'RecordTypeId', 'CreatedDate',
  'CreatedById', 'LastModifiedDate', 'LastModifiedById', 'SystemModstamp', 'LastActivityDate',
  'LastViewedDate', 'LastReferencedDate',
]);

/** The @import/@font-face line(s) a composed artifact must carry verbatim for the DS's
 *  fonts to load — extracted once here so the printed brief and the scripted pipeline
 *  (plan_auto.mjs brand.fontFace) can never drift apart. */
export function dsFontLines(dsDir) {
  const read = (p) => (existsSync(p) ? readFileSync(p, 'utf8') : null);
  const manifest = (() => {
    try { return JSON.parse(read(join(dsDir, '_ds_manifest.json')) || '{}'); }
    catch { return {}; }
  })();
  const cssPaths = manifest.globalCssPaths?.length
    ? manifest.globalCssPaths
    : ['colors_and_type.css', 'styles.css', 'tokens.css'].filter((c) => existsSync(join(dsDir, c))).slice(0, 1);
  const fontLines = [];
  for (const rel of cssPaths) {
    const css = read(join(dsDir, rel));
    if (!css) continue;
    for (const m of css.matchAll(/@import\s+(?:url\([^)]*\)|"[^"]*"|'[^']*')[^;]*;/g)) fontLines.push(m[0]);
    for (const m of css.matchAll(/@font-face\s*{[^}]*}/g)) fontLines.push(m[0]);
  }
  return fontLines;
}

// ---- DS brief (what ds_brief.mjs used to do standalone) ------------------------
export function printDsBrief(dsDir) {
  const read = (p) => (existsSync(p) ? readFileSync(p, 'utf8') : null);
  const manifest = (() => {
    try { return JSON.parse(read(join(dsDir, '_ds_manifest.json')) || '{}'); }
    catch { return {}; }
  })();

  rule(`DESIGN SYSTEM — ${dsDir}`);

  const tokens = manifest.tokens || [];
  if (tokens.length) {
    rule('TOKENS');
    for (const kind of ['color', 'font']) {
      const items = tokens.filter((t) => (t.kind || 'other') === kind);
      if (!items.length) continue;
      console.log(`  ${kind}:`);
      for (const t of items) console.log(`    ${String(t.name).padEnd(26)} ${t.value ?? ''}`);
    }
    const rest = tokens.filter((t) => !['color', 'font'].includes(t.kind || 'other'));
    if (rest.length) console.log(`  other (${rest.length}): ${rest.map((t) => t.name).join(', ')}`);
  }

  const fontLines = dsFontLines(dsDir);
  if (manifest.brandFonts?.length || fontLines.length) {
    rule('FONTS');
    for (const f of manifest.brandFonts || []) {
      console.log(`  ${String(f.family || '?').padEnd(18)} status=${f.status || '?'} tokens=${(f.tokens || []).join(',')}`);
    }
    if (fontLines.length) {
      console.log('  copy into plan brand.fontFace (verbatim):');
      for (const l of fontLines) console.log(`    ${l.replace(/\s+/g, ' ')}`);
    }
  }

  const assetsDir = join(dsDir, 'assets');
  if (existsSync(assetsDir)) {
    const files = readdirSync(assetsDir).filter((f) => !f.startsWith('.'));
    if (files.length) { rule('ASSETS'); console.log('  ' + files.join('  ')); }
  }

  rule('--tpl-* MAPPING (auto-derived from the tokens above — sanity-check, don\'t re-derive)');
  try {
    const { tokens, sources, notes, css } = computeMapping(dsDir);
    for (const [k, v] of Object.entries(tokens)) {
      console.log(`    ${k.padEnd(20)} ${String(v).padEnd(58)} <- ${sources[k]}`);
    }
    console.log('\n  brand.tokens (paste into plan.json verbatim):');
    console.log(`    ${css}`);
    if (notes.length) {
      console.log('\n  review before using (the DS underdetermined these, not silent guesses):');
      for (const n of notes) console.log(`    - ${n}`);
    }
  } catch (err) {
    console.log(`  ✗ could not auto-map (${err.message}) — fall back to reading the tokens above by hand.`);
  }

  const readme = read(join(dsDir, 'README.md'));
  if (readme) {
    rule('README.md (voice, casing, prohibitions — binding)');
    const lines = readme.split('\n');
    const MAX = 220;
    console.log(lines.slice(0, MAX).join('\n'));
    if (lines.length > MAX) console.log(`\n  … ${lines.length - MAX} more lines — read ${join(dsDir, 'README.md')} only if the rules above feel incomplete.`);
  } else {
    rule('README.md'); console.log('  (none — derive voice from token names and stay conservative)');
  }
}

// ---- data brief ------------------------------------------------------------------
export function printDataBrief(dataDir) {
  const propPath = join(dataDir, 'property.json');
  const record = JSON.parse(readFileSync(propPath, 'utf8'));

  rule(`PROPERTY DATA — ${dataDir}`);

  const facts = {}; // humanized label -> value, in first-seen order
  const addressParts = {};
  let description = null;
  let amenitiesText = null;
  const trueFlags = [];
  const links = new Set();
  let geolocation = null;
  let contact = null;
  let availabilityKey = null;

  for (const [key, value] of Object.entries(record)) {
    if (key === 'attributes' || SKIP_TOP_KEYS.has(key)) continue;
    const label = humanizeKey(key);
    const labelLc = label.toLowerCase();

    if (Array.isArray(value) && value.length && typeof value[0] === 'object') {
      if (labelLc.includes('availabilit') || labelLc.includes('suite')) availabilityKey = availabilityKey || key;
      continue;
    }
    if (value && typeof value === 'object') {
      if (labelLc.includes('geolocation') && nonEmpty(value.latitude)) geolocation = geolocation || value;
      else if ((labelLc.includes('broker') || labelLc.includes('contact') || labelLc.includes('agent')) && value.Name) contact = contact || value;
      continue;
    }
    if (!nonEmpty(value)) continue;
    if (value === false) continue; // absent amenity flag — noise, not a fact
    if (isSalesforceId(value)) continue; // opaque foreign-key reference

    if (value === true) { trueFlags.push(label); continue; }
    if (ADDRESS_LABELS.has(labelLc)) { addressParts[labelLc] = value; continue; }
    if (labelLc === 'name') { facts.__name = value; continue; }
    if (labelLc.includes('description') && typeof value === 'string' && value.length > 40) {
      if (!description) description = value;
      continue; // dedupe a second near-identical *Description field
    }
    if (labelLc.includes('amenities') && typeof value === 'string') { amenitiesText = amenitiesText || value; continue; }
    if (labelLc === 'website' || labelLc.includes('url')) { links.add(value); continue; }
    if (/latitude|longitude/i.test(labelLc)) continue; // covered by the geolocation dict

    facts[label] = value;
  }

  rule('PROPERTY');
  if (facts.__name) console.log(`  Name: ${facts.__name}`);
  const addrLine = [addressParts.street, addressParts.city, [addressParts.state, addressParts.postal || addressParts.zip || addressParts['zip code'] || addressParts['postal code']].filter(Boolean).join(' ')]
    .filter(Boolean).join(', ');
  if (addrLine) console.log(`  Address: ${addrLine}`);
  if (geolocation) console.log(`  Geo: ${geolocation.latitude}, ${geolocation.longitude}`);

  if (description) { rule('DESCRIPTION'); console.log(`  ${description}`); }

  const factEntries = Object.entries(facts).filter(([label]) => label !== '__name');
  rule(`FACTS (${factEntries.length})`);
  for (const [label, value] of factEntries) {
    console.log(`  ${label.padEnd(28)} ${fmt(value)}`);
  }

  if (amenitiesText || trueFlags.length) {
    rule('AMENITIES');
    // Split on real list separators only — a comma directly between two digits is a
    // thousands separator (e.g. "216,879-square-foot"), not an item boundary, and
    // splitting on it there shreds the figure into "216" and "879".
    if (amenitiesText) console.log(`  (text) ${amenitiesText.split(/;|,(?!\d)/).map((s) => s.trim()).filter(Boolean).join(' · ')}`);
    if (trueFlags.length) console.log(`  (flags) ${trueFlags.join(', ')}`);
  }

  if (availabilityKey) {
    const rows = record[availabilityKey];
    rule(`AVAILABILITY (${rows.length} record${rows.length === 1 ? '' : 's'})`);
    const FIELD_PRIORITY = ['Name', 'ascendix__Floor__c', 'ascendix__AvailableArea__c', 'ascendix__RentLow__c',
      'ascendix__RentHigh__c', 'ascendix__LeaseRateType__c', 'ascendix__LeaseType__c', 'ascendix__Status__c',
      'ascendix__AvailableFrom__c', 'ascendix__UseType__c', 'ascendix__UseSubType__c'];
    let sum = 0;
    for (const row of rows) {
      const parts = [];
      for (const f of FIELD_PRIORITY) {
        if (!nonEmpty(row[f])) continue;
        parts.push(`${humanizeKey(f)}=${fmt(row[f])}`);
      }
      console.log(`  · ${parts.join('  ')}`);
      if (typeof row.ascendix__AvailableArea__c === 'number') sum += row.ascendix__AvailableArea__c;
    }
    const totalFact = facts['Total Available Area'] ?? facts['Available Direct'];
    const matchNote = totalFact != null ? (Math.round(sum) === Math.round(totalFact) ? `matches "${totalFact != null ? fmt(totalFact) : ''}"` : `⚠ does NOT match Total Available Area/Available Direct (${fmt(totalFact)})`) : '(no Total Available Area/Available Direct fact to cross-check)';
    console.log(`  SUM area: ${fmt(sum)} — ${matchNote}`);
  }

  if (contact) {
    rule('CONTACT');
    const title = contact.Title ? ` — ${contact.Title}` : '';
    console.log(`  ${contact.Name}${title}`);
    const phone = contact.Phone || contact.MobilePhone || contact.WorkPhone || contact.HomePhone;
    const email = contact.Email;
    if (phone || email) {
      console.log(`  ${[phone, email].filter(Boolean).join('  ·  ')}`);
    } else {
      console.log('  ⚠ MASKED — no phone/email in this record. Do NOT invent contact details;');
      console.log('    close with a cta.label (the listing URL below) instead of a fabricated person.');
    }
  }

  const urlFile = join(dataDir, 'url');
  if (existsSync(urlFile)) links.add(readFileSync(urlFile, 'utf8').trim());
  if (links.size) { rule('LINKS'); for (const l of links) console.log(`  ${l}`); }

  const imagesDir = existsSync(join(dataDir, 'images')) ? join(dataDir, 'images') : null;
  if (imagesDir) {
    const files = readdirSync(imagesDir).filter((f) => !f.startsWith('.')).sort();
    rule(`IMAGES (${files.length}, in ${imagesDir})`);
    console.log(`  ${files.join('  ')}`);
    if (/\s/.test(dataDir)) {
      console.log('  ⚠ this folder path contains spaces — percent-encode them in <img src> (%20), plain spaces can break the path.');
    }
  } else {
    rule('IMAGES'); console.log('  (none found — no images/ folder next to property.json)');
  }
}

// ---- canonical data extraction (spec/data.schema.json) ---------------------------
// The machine-readable twin of printDataBrief: same distillation rules, but returns the
// canonical data object the scripted pipeline consumes instead of printing a brief.
// Display formatting happens exactly once, here — downstream stages copy values verbatim.

const fmtInt = (n) => Number(n).toLocaleString('en-US');
// PSF-scale rents keep cents ($20.57); big integer amounts drop them ($700,000, not $700,000.00).
const fmtMoney = (n) => (Number.isInteger(n) && Math.abs(n) >= 1000
  ? `$${Number(n).toLocaleString('en-US')}`
  : `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

function factValue(labelLc, value) {
  if (typeof value !== 'number') return String(value);
  if (labelLc.includes('year')) return String(value); // 1985, not 1,985
  if (labelLc.includes('area') || /\bsf\b/.test(labelLc)) return `${fmtInt(value)} SF`;
  if (labelLc.includes('rent') || labelLc.includes('price')) return fmtMoney(value);
  return Number.isInteger(value) ? fmtInt(value) : String(value);
}

function availabilityRow(row) {
  const out = { suite: String(row.Name || row.ascendix__Name__c || 'Suite') };
  if (nonEmpty(row.ascendix__Floor__c)) out.floor = String(row.ascendix__Floor__c);
  if (typeof row.ascendix__AvailableArea__c === 'number') {
    out.areaSf = row.ascendix__AvailableArea__c;
    out.area = `${fmtInt(out.areaSf)} SF`;
  }
  const lo = row.ascendix__RentLow__c;
  const hi = row.ascendix__RentHigh__c;
  if (typeof lo === 'number' || typeof hi === 'number') {
    const money = typeof lo === 'number' && typeof hi === 'number' && lo !== hi
      ? `${fmtMoney(lo)}–${fmtMoney(hi)}`
      : fmtMoney(typeof lo === 'number' ? lo : hi);
    const suffix = row.ascendix__LeaseRateType__c || row.ascendix__LeaseType__c;
    out.rent = suffix ? `${money} ${suffix}` : money;
  }
  if (nonEmpty(row.ascendix__Status__c)) out.status = String(row.ascendix__Status__c);
  else if (row.ascendix__IsVacant__c === true) out.status = 'Vacant';
  if (nonEmpty(row.ascendix__AvailableFrom__c)) out.available = String(row.ascendix__AvailableFrom__c).slice(0, 10);
  if (nonEmpty(row.ascendix__UseType__c)) out.use = String(row.ascendix__UseType__c);
  return out;
}

export function extractData(dataDir) {
  const propPath = join(dataDir, 'property.json');
  const record = JSON.parse(readFileSync(propPath, 'utf8'));

  const facts = [];
  const addressParts = {};
  let name = null;
  let description = null;
  let locationDescription = null;
  let amenitiesText = null;
  const trueFlags = [];
  const links = new Set();
  let geolocation = null;
  let contactRaw = null;
  let availabilityRows = null;
  let totalAreaFact = null; // numeric, for the cross-check

  for (const [key, value] of Object.entries(record)) {
    if (key === 'attributes' || SKIP_TOP_KEYS.has(key)) continue;
    const label = humanizeKey(key);
    const labelLc = label.toLowerCase();

    if (Array.isArray(value) && value.length && typeof value[0] === 'object') {
      if ((labelLc.includes('availabilit') || labelLc.includes('suite')) && !availabilityRows) availabilityRows = value;
      continue;
    }
    if (value && typeof value === 'object') {
      if (labelLc.includes('geolocation') && nonEmpty(value.latitude)) geolocation = geolocation || value;
      else if ((labelLc.includes('broker') || labelLc.includes('contact') || labelLc.includes('agent')) && (value.Name || value.LastName)) contactRaw = contactRaw || value;
      continue;
    }
    if (!nonEmpty(value) || value === false || isSalesforceId(value)) continue;

    if (value === true) { trueFlags.push(label); continue; }
    if (ADDRESS_LABELS.has(labelLc)) { addressParts[labelLc] = value; continue; }
    if (labelLc === 'name') { name = value; continue; }
    if (labelLc.includes('description') && typeof value === 'string' && value.length > 40) {
      if (labelLc.includes('location')) locationDescription = locationDescription || value;
      else description = description || value;
      continue;
    }
    if (labelLc.includes('amenities') && typeof value === 'string') { amenitiesText = amenitiesText || value; continue; }
    if (labelLc === 'website' || labelLc.includes('url')) { links.add(value); continue; }
    if (/latitude|longitude/i.test(labelLc)) continue;

    if ((labelLc === 'total available area' || labelLc === 'available direct') && typeof value === 'number' && totalAreaFact == null) {
      totalAreaFact = value;
    }
    facts.push({ label, value: factValue(labelLc, value) });
  }

  const data = { meta: { source: propPath }, property: { name: name || basename(dataDir) } };

  const addrLine = [
    addressParts.street,
    addressParts.city,
    [addressParts.state, addressParts['postal code'] || addressParts.zip || addressParts['zip code']].filter(Boolean).join(' '),
  ].filter(Boolean).join(', ');
  if (addrLine) data.property.address = addrLine;
  if (geolocation) data.property.geo = { lat: Number(geolocation.latitude), lng: Number(geolocation.longitude) };

  if (description) data.description = description;
  if (locationDescription) data.locationDescription = locationDescription;
  if (facts.length) data.facts = facts;

  const amenities = [];
  if (amenitiesText) {
    // Comma between digits = thousands separator, not an item boundary (same rule as the brief).
    // A run of tiny fragments ("Steps from F, M, L, N, Q, R, W, 4, 5 and 6 subway lines")
    // means the commas were an in-item enumeration, not item boundaries — merge the run back.
    const parts = amenitiesText.split(/;|,(?!\d)/).map((s) => s.trim()).filter(Boolean);
    let prevShort = false;
    for (const p of parts) {
      const short = p.length <= 2;
      if (amenities.length && (short || prevShort)) amenities[amenities.length - 1] += `, ${p}`;
      else amenities.push(p);
      prevShort = short;
    }
  }
  amenities.push(...trueFlags);
  if (amenities.length) data.amenities = amenities;

  if (availabilityRows) {
    data.availability = availabilityRows.map(availabilityRow);
    const sumSf = data.availability.reduce((a, r) => a + (r.areaSf || 0), 0);
    data.availabilityCheck = {
      sumSf,
      recordTotalSf: totalAreaFact,
      match: totalAreaFact == null ? null : Math.round(sumSf) === Math.round(totalAreaFact),
    };
  }

  if (contactRaw) {
    const c = { name: contactRaw.Name || [contactRaw.FirstName, contactRaw.LastName].filter(Boolean).join(' ') };
    if (nonEmpty(contactRaw.Title)) c.title = contactRaw.Title;
    const phone = contactRaw.Phone || contactRaw.MobilePhone || contactRaw.WorkPhone || contactRaw.HomePhone;
    if (nonEmpty(phone)) c.phone = phone;
    if (nonEmpty(contactRaw.Email)) c.email = contactRaw.Email;
    data.contacts = [c];
    data.contactMasked = !c.phone && !c.email;
  } else {
    data.contacts = [];
  }

  const urlFile = join(dataDir, 'url');
  if (existsSync(urlFile)) links.add(readFileSync(urlFile, 'utf8').trim());
  if (links.size) data.links = [...links];

  const imagesDir = join(dataDir, 'images');
  if (existsSync(imagesDir)) {
    const files = readdirSync(imagesDir).filter((f) => !f.startsWith('.') && /\.(jpe?g|png|webp|avif|gif|svg)$/i.test(f)).sort();
    if (files.length) data.images = files.map((f) => join('images', f));
  }
  data.baseDir = dataDir;
  return data;
}
