// plan_auto <data.json> --ds <hint|path> [--kind brochure|flyer|onepager|leavebehind]
//           [-o plan.json] [--html-dir <dir>] [--seed <n>] [--front kit|bleed|auto] [--back on|off|auto]
//
// The scripted planner: reads ONE canonical data.json (spec/data.schema.json), decides which
// section types the data supports (and prints why, including what was skipped), picks a
// variant per section deterministically, trims every `many` role to the chosen variant's real
// template capacity, packs pages by weight so nothing clips or floats half-empty, and writes
// the plan.json that compose.mjs assembles. Two properties never look identical — variant
// picks rotate on a seed derived from the property name — but the same inputs always produce
// the same plan (no Date/random), so a re-run is reproducible.
//
// Taste encoded here (mirrors references/taste.md): cover hero owns its page; 2 sections per
// page is the packing norm; no dark variants in the default pools; no variant used twice;
// facts prioritized and near-duplicate figures suppressed; masked contact → link CTA, never
// an invented person; every figure copied verbatim from data.json.
//
// v4: when the DS ships ui_kits/brochure, the document takes the kit's two-cover anatomy —
// a KIT FRONT (still swappable sections: a photo-top hero + a headline fact grid + a broker
// strip, mirroring the kit's photo-led front) and, for the brochure kind, a decorative BACK
// COVER appended after every content page as brand furniture (compose.mjs renders it from
// plan.chrome.back — it is not a section and never swaps). --front/--back override the gate.
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, dirname, join, relative, isAbsolute } from 'node:path';
import { loadLibrary, DEFAULT_TOKENS } from './lib-core.mjs';
import { resolveDsDir, dsFontLines } from './lib-intake.mjs';
import { computeMapping } from './lib-ds-map.mjs';
import { resolveBrandChrome } from './lib-assets.mjs';
import { loadData } from './lib-spec.mjs';

// ---- args -----------------------------------------------------------------------
const argv = process.argv.slice(2);
const flag = (name, hasValue = true) => {
  const i = argv.indexOf(name);
  if (i < 0) return undefined;
  const v = hasValue ? argv[i + 1] : true;
  argv.splice(i, hasValue ? 2 : 1);
  return v;
};
const dsHint = flag('--ds');
const kindArg = flag('--kind') || 'auto';
const outArg = flag('-o');
const htmlDirArg = flag('--html-dir');
const seedArg = flag('--seed');
const frontArg = flag('--front') || 'auto'; // kit | bleed | auto (auto: kit when the DS ships ui_kits/brochure)
const backArg = flag('--back') || 'auto';   // on | off | auto (auto: on for kind=brochure when the DS ships the kit)
const dataPath = argv[0];
if (!dataPath) {
  console.error('usage: node scripts/plan_auto.mjs <data.json> --ds <hint|path> [--kind brochure|flyer|onepager|leavebehind] [-o plan.json] [--html-dir <dir>] [--seed <n>] [--front kit|bleed|auto] [--back on|off|auto]');
  process.exit(2);
}
if (!['kit', 'bleed', 'auto'].includes(frontArg)) { console.error(`✗ unknown --front "${frontArg}" (kit|bleed|auto)`); process.exit(2); }
if (!['on', 'off', 'auto'].includes(backArg)) { console.error(`✗ unknown --back "${backArg}" (on|off|auto)`); process.exit(2); }

const data = loadData(resolve(dataPath));
const outPath = outArg ? resolve(outArg) : resolve(dirname(resolve(dataPath)), 'plan.json');
const htmlDir = resolve(htmlDirArg || dirname(outPath));

const KINDS = { brochure: 'Brochure', flyer: 'Flyer', onepager: 'One-Pager', leavebehind: 'Leave-Behind' };
const kind = kindArg === 'auto' ? (data.meta?.kind || 'brochure') : kindArg;
if (!KINDS[kind]) { console.error(`✗ unknown --kind "${kind}" (${Object.keys(KINDS).join('|')})`); process.exit(2); }

// ---- library: variant templates give REAL per-role capacities ---------------------
const { sections: defs } = loadLibrary();
const defByType = Object.fromEntries(defs.map((d) => [d.type, d]));
const variantOf = (type, id) => defByType[type]?.variants.find((v) => v.id === id);
const roleCount = (type, variantId, role) => {
  const v = variantOf(type, variantId);
  return v ? (v.template.match(new RegExp(`data-slot-role="${role.replace('.', '\\.')}"`, 'g')) || []).length : 0;
};

// ---- deterministic seed ------------------------------------------------------------
const fnv1a = (s) => { let h = 0x811c9dc5; for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h; };
const seed = seedArg !== undefined ? Number(seedArg) : fnv1a(`${data.property.name}·${kind}`);
const used = new Set();
function pick(pool, salt = 0) {
  const avail = pool.filter((id) => !used.has(id));
  const from = avail.length ? avail : pool;
  const choice = from[(seed + salt) % from.length];
  used.add(choice);
  return choice;
}

// ---- content prep -------------------------------------------------------------------
const name = data.property.name;
const address = data.property.address || '';
const city = address.split(',')[1]?.trim() || '';
const links = data.links || [];
const legal = data.legal || null;

// ---- brand + chrome (resolved EARLY — the kit front/back decisions steer the cover build) ----
let brand = { tokens: DEFAULT_TOKENS, fontFace: '' };
let dsDir = null;
let mappingNotes = [];
let chrome = null;
if (dsHint) {
  try {
    dsDir = resolveDsDir(dsHint);
    const mapping = computeMapping(dsDir);
    brand = { tokens: mapping.css, fontFace: dsFontLines(dsDir).join('\n') };
    mappingNotes = mapping.notes || [];
    // Brand CHROME from the DS assets/ + ui_kits/brochure: a running footer (mark +
    // disclaimer + page number), a cover header, a cover wordmark, and (v4) the back-cover
    // furniture, layered by compose.mjs as page furniture. Null when the DS ships no usable
    // logo/mark → composition unchanged.
    chrome = resolveBrandChrome(dsDir, { legal, kind });
  } catch (err) {
    console.error(`✗ design system: ${err.message}`);
    process.exit(1);
  }
}

// The kit's two-cover anatomy is a CONVENTION of the DS brochure kit, so it gates on the kit
// being present (exactly like the foot disclaimer) — a DS without ui_kits/brochure, or no DS
// at all, composes exactly as before. --front/--back force it either way.
const kitFrontWanted = frontArg === 'kit'
  || (frontArg === 'auto' && !!chrome?.hasKit && ['brochure', 'flyer', 'leavebehind'].includes(kind));
const backWanted = backArg === 'on' ? !!chrome
  : (backArg === 'auto' && !!chrome?.hasKit && kind === 'brochure');

// Duplicate-narrative guard: some records (Crexi exports do this) ship the SAME paragraph
// as both `description` and `locationDescription` — printing it verbatim on the summary AND
// story pages reads as a copy/paste bug and overloads the story page. When the two texts are
// effectively one, split at sentence boundaries: the contiguous location/transit-flavored
// TAIL becomes the story body, the rest stays the summary — both verbatim subsets, nothing
// rewritten. (Tail, not per-sentence classification: listing prose drops "corridor"/"located"
// everywhere, but the connectivity pitch conventionally closes the paragraph.)
const SENT_SPLIT = /(?<=[.!?]["'”’)]?)\s+(?=["'“‘(]?[A-Z0-9])/;
const LOCATION_TAIL = /(position|situated|connectivit|subway|transit|commut|bus (?:lines?|routes?)|highway|interstate|airport|walking distance|walk score|neighborhood|surrounding|proximity|access to|steps (?:away|from)|minutes (?:away|from))/i;
const normWs = (s) => (s || '').replace(/\s+/g, ' ').trim();
let summaryBody = data.description || '';
let storyBody = data.locationDescription || '';
const dataNotes = [];
{
  const a = normWs(summaryBody);
  const b = normWs(storyBody);
  if (a && b && (a === b || a.includes(b) || b.includes(a))) {
    const sentences = (a.length >= b.length ? a : b).split(SENT_SPLIT);
    let tail = sentences.length;
    while (tail > Math.ceil(sentences.length / 2) && LOCATION_TAIL.test(sentences[tail - 1])) tail -= 1;
    if (tail === sentences.length) tail = Math.max(1, sentences.length - Math.max(1, Math.ceil(sentences.length / 3)));
    summaryBody = sentences.slice(0, tail).join(' ');
    storyBody = sentences.slice(tail).join(' ');
    dataNotes.push(`description and locationDescription were the same text — split it: ${tail} sentence(s) → summary, ${sentences.length - tail} → story (verbatim subsets, nothing rewritten)`);
  }
}

// Record-internal sanity notes: facts stay verbatim, but quirks a reader will notice get
// surfaced so the agent can mention them instead of discovering them on the printed page.
{
  const num = (v) => { const m = String(v).replace(/,/g, '').match(/[\d.]+/); return m ? parseFloat(m[0]) : null; };
  const building = (data.facts || []).find((f) => /total building area/i.test(f.label));
  const avail = (data.facts || []).find((f) => /total available area/i.test(f.label));
  const bN = building && num(building.value);
  const aN = avail && num(avail.value);
  if (bN != null && aN != null && aN > bN) {
    dataNotes.push(`record quirk: ${avail.label} (${avail.value}) exceeds ${building.label} (${building.value}) — both kept verbatim; worth a sentence to the user`);
  }
}

// Facts: priority-sort, then suppress near-duplicate figures (e.g. "Available Direct 39,879"
// vs "Total Available Area 39,879 SF" — the reader sees the same number twice and trusts less).
const FACT_PRIORITY = [
  /total building area/i, /total available area/i, /available direct/i, /year built/i,
  /floors|stories/i, /parking/i, /max contiguous/i, /tenancy/i, /building status/i,
  /land use/i, /property sub type/i, /average rent/i, /min available/i, /zoning/i,
];
const factScore = (f) => { const i = FACT_PRIORITY.findIndex((re) => re.test(f.label)); return i < 0 ? FACT_PRIORITY.length : i; };
const factsSorted = [...(data.facts || [])].sort((a, b) => factScore(a) - factScore(b));
const facts = [];
const seenDigits = new Set();
for (const f of factsSorted) {
  const digits = String(f.value).replace(/\D/g, '');
  if (digits.length > 2 && seenDigits.has(digits)) continue;
  if (digits.length > 2) seenDigits.add(digits);
  facts.push(f);
}
const heroMetrics = facts.filter((f) => String(f.value).length <= 12).slice(0, 4);

// Images: reserve map/plan files for their sections; the rest flow hero → story → gallery.
const toSrc = (rel) => {
  const abs = isAbsolute(rel) ? rel : join(data.baseDir || dirname(resolve(dataPath)), rel);
  return relative(htmlDir, abs).split('/').map((seg) => seg.replace(/ /g, '%20')).join('/');
};
const allImages = data.images || [];
const mapImg = allImages.find((f) => /map/i.test(f)) || null;
const planImg = allImages.find((f) => /plan|floor/i.test(f)) || null;
const photos = allImages.filter((f) => f !== mapImg && f !== planImg);
let photoCursor = 0;
const takePhoto = () => (photoCursor < photos.length ? toSrc(photos[photoCursor++]) : null);

// ---- section builders -----------------------------------------------------------------
// Each returns { type, variant, content, weight, bleed?, why } or null (with a printed skip
// reason recorded in `skips`). Weight ≈ fraction of a page the section wants; the packer
// fits ~1.0 per page so 2 medium sections share a page and a 12-row table gets one alone.
const skips = [];
const skip = (type, why) => { skips.push([type, why]); return null; };

function trimContent(type, variantId, content) {
  const out = {};
  for (const [role, value] of Object.entries(content)) {
    if (value == null || value === '' || (Array.isArray(value) && !value.length)) continue;
    const cap = roleCount(type, variantId, role);
    if (cap === 0) continue; // this variant has no slot for the role — don't feed it content that would vanish
    out[role] = Array.isArray(value) ? value.slice(0, cap) : value;
  }
  return out;
}

function section(type, variantId, content, weight, extra = {}) {
  // `raw` keeps the untrimmed content so a later variant swap (e.g. contact → footer bar
  // under page pressure) can re-trim against the new variant's own capacities.
  return { type, variant: variantId, content: trimContent(type, variantId, content), raw: content, weight, ...extra };
}

const compact = kind === 'onepager' || kind === 'leavebehind';

function buildHero() {
  const photo = takePhoto();
  const eyebrow = (data.facts || []).find((f) => /property sub type|land use/i.test(f.label))?.value.split(',')[0].trim()
    || `${KINDS[kind]}`;
  const base = { 'copy.eyebrow': eyebrow, 'copy.heading': name, 'copy.subhead': address };
  const coverKinds = kind === 'brochure' || kind === 'leavebehind';
  if (photo && kitFrontWanted) {
    // Kit front: the DS brochure kit's photo-led cover anatomy, still swappable sections.
    // Pool = photo-TOP variants only (photo dominates the upper region, copy at/below it),
    // so the page reads photo → name → fact grid → broker strip like the kit's front. The
    // hero does NOT bleed: the kit front keeps the white margin and the fine-print foot.
    // Compose's kit-cover CSS lets exactly these variants' media boxes grow to the kit's
    // ~55%-photo proportion — keep the two lists in sync.
    const id = pick(['hero-stat', 'hero-spotlight', 'hero-band']);
    const content = { ...base, 'media.photo': photo };
    if (roleCount('hero', id, 'metric.value') > 0) {
      content['metric.value'] = heroMetrics.map((f) => f.value);
      content['metric.label'] = heroMetrics.map((f) => f.label);
    }
    return section('hero', id, content, 0.55, { kitFront: true, why: `kit front — photo-top cover (${photos[0]})` });
  }
  if (photo && coverKinds) {
    // Pool restricted to compose.mjs's BLEED_CAPABLE hero variants — a pick outside that
    // set (billboard/spotlight compose their media alongside siblings) throws at compose.
    const id = pick(['hero-cover', 'hero-glass-data', 'hero-duotone']);
    const content = { ...base, 'media.photo': photo, 'metric.value': heroMetrics.map((f) => f.value), 'metric.label': heroMetrics.map((f) => f.label) };
    return section('hero', id, content, 1, { bleed: true, why: `cover photo ${photos[0]}` });
  }
  if (photo) {
    const id = pick(['hero-split', 'hero-band', 'hero-editorial', 'hero-layered', 'hero-diagonal',
      'hero-datacard', 'hero-diag-dark', 'hero-rift', 'hero-inlay', 'hero-bracket', 'hero-spectrum',
      'hero-panorama', 'hero-passport', 'hero-underline', 'hero-window', 'hero-quote', 'hero-mirror']);
    return section('hero', id, { ...base, 'media.photo': photo }, 0.55, { why: `compact photo hero (${kind})` });
  }
  const id = pick(['hero-solid', 'hero-poster', 'hero-band']);
  return section('hero', id, { ...base, 'metric.value': heroMetrics.map((f) => f.value), 'metric.label': heroMetrics.map((f) => f.label) },
    coverKinds ? 0.7 : 0.55, { why: 'no photos — typographic hero' });
}

function buildSummary() {
  if (!summaryBody) return skip('summary', 'no description in data');
  const id = pick(['summary-executive-card', 'summary-kpi-strip', 'summary-two-column', 'summary-lede', 'summary-callout', 'summary-sidebar-metrics']);
  const content = {
    'copy.eyebrow': city || 'Overview', 'copy.heading': 'Property Overview', 'copy.body': summaryBody,
    'metric.value': heroMetrics.map((f) => f.value), 'metric.label': heroMetrics.map((f) => f.label),
  };
  return section('summary', id, content, 0.5 + Math.min(0.3, summaryBody.length / 4000), { why: `description, ${summaryBody.length} chars` });
}

function buildFacts() {
  if (facts.length < 3) return skip('facts', `only ${facts.length} fact(s)`);
  // Flyers are at-a-glance documents — keep their facts stat-forward (KPI tiles, anchor
  // stat) rather than tabular.
  const id = compact ? pick(['facts-chips', 'facts-stack'])
    : kind === 'flyer' ? pick(['facts-kpi', 'facts-anchor', 'facts-iconband', 'facts-outline'])
      : pick(['facts-kpi', 'facts-table', 'facts-spec', 'facts-ledger', 'facts-cards', 'facts-sidebar', 'facts-outline']);
  const content = { 'copy.eyebrow': 'Property Facts', 'fact.label': facts.map((f) => f.label), 'fact.value': facts.map((f) => f.value) };
  const cap = roleCount('facts', id, 'fact.label');
  return section('facts', id, content, compact ? 0.3 : 0.45, { why: `${Math.min(cap, facts.length)} of ${facts.length} facts (prioritized, deduped)` });
}

function buildAmenities() {
  let items = data.amenities || [];
  if (items.length < 3) return skip('amenities', `only ${items.length} amenit${items.length === 1 ? 'y' : 'ies'}`);
  // Data gives names only (no per-amenity blurbs) — chips/badges carry a bare name cleanly.
  // Chip layouts want short labels: when the list mixes phrases with sentence-length items
  // and there are enough short ones to fill the section, prefer the short ones.
  const short = items.filter((s) => s.length <= 60);
  if (short.length >= 4) items = short;
  const id = pick(['amenities-chips', 'amenities-badge-wall']);
  const content = { 'copy.eyebrow': 'Amenities', 'copy.heading': 'Amenities & Services', 'amenity.name': items, 'amenity.body': [] };
  const cap = roleCount('amenities', id, 'amenity.name');
  return section('amenities', id, content, compact ? 0.35 : 0.45, { why: `${Math.min(cap, items.length)} of ${items.length} amenities` });
}

function buildStory() {
  if (!storyBody) return skip('story', 'no locationDescription in data');
  const photo = takePhoto();
  // Pools carry only variants the builder's content reads well in: 1 photo + heading + body
  // (with-photo) or heading + body alone (no-photo). Caption/metric/list-led layouts from the
  // July 2026 import stay editor-only — this builder never fills those roles.
  const id = pick(photo
    ? ['story-magazine-deck', 'story-centered-image', 'story-image-number',
      'story-magazine-deck-a', 'story-magazine-deck-b', 'story-magazine-deck-c',
      'story-centered-image-a', 'story-centered-image-b', 'story-centered-image-c',
      'story-cinematic-a', 'story-cinematic-b', 'story-cinematic-c',
      'story-image-number-a', 'story-image-number-b', 'story-image-number-c',
      'story-chapter-card', 'story-chapter-card-b', 'story-chapter-card-c',
      'story-vertical-rail', 'story-vertical-rail-b', 'story-vertical-rail-c']
    : ['story-magazine-deck', 'story-quote-opener',
      'story-brand-band', 'story-brand-band-b', 'story-brand-band-c',
      'story-question', 'story-question-b', 'story-question-c',
      'story-split-manifesto', 'story-split-manifesto-b', 'story-split-manifesto-c']);
  const content = { 'copy.eyebrow': city || 'Location', 'copy.heading': 'The Location', 'copy.body': storyBody, 'media.photo': photo ? [photo] : [] };
  return section('story', id, content, 0.5 + Math.min(0.3, storyBody.length / 4000), { why: `locationDescription, ${storyBody.length} chars` });
}

function buildAvailability() {
  const rows = data.availability || [];
  if (!rows.length) return skip('availability', 'no suites in data');
  const maxRows = compact || kind === 'flyer' ? 6 : 12;
  const shown = rows.slice(0, maxRows);
  const id = rows.length <= 2 ? pick(['availability-price', 'availability-cards', 'availability-spotlight'])
    : compact ? 'availability-table'
      : pick(['availability-table', 'availability-cards', 'availability-floors', 'availability-status', 'availability-ledger', 'availability-bars', 'availability-timeline']);
  used.add(id);
  const content = {
    'copy.eyebrow': 'Availability', 'copy.heading': 'Available Suites',
    'suite.name': shown.map((r) => r.suite), 'suite.area': shown.map((r) => r.area || ''),
    'suite.rent': shown.map((r) => r.rent || ''), 'suite.status': shown.map((r) => r.status || ''),
  };
  const trimNote = rows.length > shown.length ? ` — trimmed to ${shown.length} of ${rows.length} (largest first as given)` : '';
  return section('availability', id, content, Math.min(0.95, 0.25 + shown.length * 0.055), { why: `${shown.length} suite(s)${trimNote}` });
}

function buildMap() {
  if (!data.pois?.length) return skip('map', 'no pois in data (add data.pois + a map image to enable)');
  if (!mapImg) return skip('map', 'pois present but no image matching /map/i');
  const id = pick(['map-split', 'map-list', 'map-frame', 'map-band', 'map-cards']);
  const content = {
    'copy.eyebrow': city || 'Location', 'copy.heading': 'Getting Around', 'media.map': toSrc(mapImg),
    'poi.place': data.pois.map((p) => p.place), 'poi.time': data.pois.map((p) => p.time),
  };
  return section('map', id, content, 0.6, { why: `${data.pois.length} POIs + ${mapImg}` });
}

function buildFloor() {
  if (!planImg) return skip('floor', 'no image matching /plan|floor/i');
  // Plan-only pool: buildFloor supplies no fact/spec rows, so only variants that read well
  // from a plan + heading (+ optional caption) alone are eligible; spec/legend variants stay
  // editor-only where the user can add the fact rows.
  const id = pick(['floor-caption', 'floor-frame', 'floor-banner']);
  return section('floor', id, { 'copy.eyebrow': 'Floor Plan', 'copy.heading': 'Floor Plan', 'media.plan': [toSrc(planImg)] }, 0.6, { why: planImg });
}

function buildGallery() {
  const remaining = photos.length - photoCursor;
  if (remaining < 2) return skip('gallery', `${remaining} unused photo(s) left after hero/story`);
  // Pool matched to the exact photo count — a 6-cell grid holding 4 photos renders with a
  // hole where the pruned cells were, so only offer variants whose capacity the photos fill.
  const pool = remaining === 2 ? ['gallery-showcase', 'gallery-cover-caption',
    'gallery-chevron', 'gallery-diagonal', 'gallery-inset', 'gallery-overlap', 'gallery-portal', 'gallery-tintsplit', 'gallery-wedge']
    : remaining === 3 ? ['gallery-triptych', 'gallery-banner', 'gallery-editorial',
      'gallery-bandtriptych', 'gallery-depthtrio', 'gallery-facet', 'gallery-layered', 'gallery-sequence',
      'gallery-showcase-a', 'gallery-spread', 'gallery-splitfeature', 'gallery-stack-a', 'gallery-story', 'gallery-triptych-a']
      : remaining === 4 ? ['gallery-filmstrip', 'gallery-collage', 'gallery-diaggrid', 'gallery-gradientmat', 'gallery-progression']
        : remaining === 5 ? ['gallery-mosaic', 'gallery-filmstrip', 'gallery-stack',
          'gallery-bento', 'gallery-halfgrid', 'gallery-herostrip', 'gallery-monopop']
          : remaining >= 9 ? ['gallery-nine', 'gallery-masonry', 'gallery-contactsheet', 'gallery-grid', 'gallery-mosaic-a']
            : remaining === 8 ? ['gallery-masonry', 'gallery-contactsheet', 'gallery-grid', 'gallery-grid-a', 'gallery-mosaic-a']
              : ['gallery-grid', 'gallery-mosaic', 'gallery-filmstrip', 'gallery-stack',
                'gallery-duotone', 'gallery-filmstrip-a', 'gallery-grid-a', 'gallery-more', 'gallery-mosaic-a', 'gallery-mosaictall', 'gallery-slash'];
  const id = pick(pool);
  const shots = [];
  let p; while ((p = takePhoto())) shots.push(p);
  const content = { 'copy.eyebrow': city || 'Gallery', 'copy.heading': 'Property Gallery', 'media.photo': shots };
  return section('gallery', id, content, 0.55, { why: `${shots.length} photos` });
}

function buildContact() {
  const usable = (data.contacts || []).filter((c) => c.phone || c.email);
  if (usable.length) {
    const id = usable.length === 1 ? pick(['contact-card', 'contact-cta', 'contact-signature']) : pick(['contact-duo', 'contact-grid', 'contact-panel', 'contact-cards', 'contact-splitcta']);
    const content = {
      'copy.eyebrow': 'Contact', 'copy.heading': 'Leasing Contacts',
      'contact.name': usable.map((c) => c.name), 'contact.title': usable.map((c) => c.title || ''),
      'contact.phone': usable.map((c) => c.phone || ''), 'contact.email': usable.map((c) => c.email || ''),
      'cta.label': links[0] ? 'View the Full Listing' : null, 'cta.line': links[0] || null,
    };
    return section('contact', id, content, compact ? 0.25 : 0.4, { why: `${usable.length} contact(s) with real phone/email` });
  }
  // Masked or absent contact: never invent a person — close with the listing link.
  const line = links[0] || null;
  const id = compact ? 'contact-footer' : 'contact-cta';
  used.add(id);
  const content = { 'copy.heading': 'Interested in ' + name + '?', 'cta.label': line ? 'View the Full Listing' : 'Contact the Listing Team', 'cta.line': line };
  const why = data.contactMasked ? 'contact MASKED → link CTA, no invented person' : 'no contact in data → link CTA';
  return section('contact', id, content, compact ? 0.18 : 0.3, { why });
}

// ---- OM-grade sections (offering memorandum): gated on optional canonical fields the normal
// property flow never carries, so they SKIP cleanly on an ordinary record and only fire when a
// hand-written / OM data.json supplies the data. See spec/data.schema.json.
function buildFinancial() {
  const f = data.financials;
  if (!f || (!f.lines?.length && !f.kpis?.length)) {
    return skip('financial', 'no data.financials (add {heading?, body?, kpis:[{value,label}], lines:[{label,value,note}]})');
  }
  const id = f.lines?.length
    ? pick(['financial-rent-roll', 'financial-opex', 'financial-cap-rate', 'financial-noi-bridge'])
    : 'financial-pricing';
  if (!f.lines?.length) used.add(id);
  const content = {
    'copy.eyebrow': 'Financial Summary', 'copy.heading': f.heading || 'Financial Summary', 'copy.body': f.body || '',
    'metric.value': (f.kpis || []).map((k) => k.value), 'metric.label': (f.kpis || []).map((k) => k.label),
    'line.label': (f.lines || []).map((l) => l.label), 'line.value': (f.lines || []).map((l) => l.value),
    'line.note': (f.lines || []).map((l) => l.note || ''),
  };
  return section('financial', id, content, 0.55, { why: `${(f.lines || []).length} line(s), ${(f.kpis || []).length} KPI(s)` });
}

function buildTenants() {
  const rows = data.tenants || [];
  if (rows.length < 2) return skip('tenants', `only ${rows.length} tenant(s) (add data.tenants:[{name,area,note}])`);
  const shown = rows.slice(0, 6);
  const id = pick(['tenants-credit-table', 'tenants-anchor', 'tenants-logo-wall', 'tenants-expiry']);
  const content = {
    'copy.eyebrow': 'Tenancy', 'copy.heading': 'Tenant Roster',
    'tenant.name': shown.map((t) => t.name), 'tenant.area': shown.map((t) => t.area || ''), 'tenant.note': shown.map((t) => t.note || ''),
  };
  const trimNote = rows.length > shown.length ? ` — trimmed to ${shown.length} of ${rows.length}` : '';
  return section('tenants', id, content, Math.min(0.9, 0.3 + shown.length * 0.06), { why: `${shown.length} tenant(s)${trimNote}` });
}

function buildMarket() {
  const m = data.market;
  if (!m || (!m.kpis?.length && !m.comps?.length && !m.highlights?.length)) {
    return skip('market', 'no data.market (add {heading?, body?, quote?, kpis, comps, highlights})');
  }
  const id = m.comps?.length ? 'market-comps' : m.highlights?.length ? 'market-employers' : 'market-kpi';
  used.add(id);
  const content = {
    'copy.eyebrow': 'Market', 'copy.heading': m.heading || 'Market Overview', 'copy.body': m.body || '', 'copy.quote': m.quote || '',
    'metric.value': (m.kpis || []).map((k) => k.value), 'metric.label': (m.kpis || []).map((k) => k.label),
    'highlight.title': (m.highlights || []).map((h) => h.title), 'highlight.body': (m.highlights || []).map((h) => h.body),
    'line.label': (m.comps || []).map((c) => c.label), 'line.value': (m.comps || []).map((c) => c.value), 'line.note': (m.comps || []).map((c) => c.note || ''),
  };
  return section('market', id, content, 0.55, { why: `${(m.kpis || []).length} KPI · ${(m.comps || []).length} comp · ${(m.highlights || []).length} highlight` });
}

function buildDivider() {
  // A contents page when the record supplies an explicit TOC; otherwise the required legal
  // disclaimer gets a real page (the library now carries legal.text) instead of a dangling note.
  if (data.contents?.length) {
    const id = pick(['divider-toc', 'divider-toc-dots']);
    return section('divider', id, {
      'copy.eyebrow': 'Contents', 'copy.heading': 'Contents',
      'toc.label': data.contents.map((c) => c.label), 'toc.page': data.contents.map((c) => c.page || ''),
    }, 0.5, { why: `${data.contents.length} contents entries` });
  }
  if (legal) {
    used.add('divider-legal');
    return section('divider', 'divider-legal', {
      'copy.eyebrow': 'Disclaimer', 'copy.heading': 'Confidentiality & Disclaimer', 'legal.text': legal,
    }, 0.5, { why: 'data.legal → disclaimer page' });
  }
  return skip('divider', 'no data.contents (TOC) or data.legal (disclaimer)');
}

// ---- assemble + pack ---------------------------------------------------------------------
const BUILDERS = {
  summary: buildSummary, market: buildMarket, financial: buildFinancial, tenants: buildTenants,
  facts: buildFacts, amenities: buildAmenities, story: buildStory,
  floor: buildFloor, availability: buildAvailability, map: buildMap, gallery: buildGallery,
  contact: buildContact, divider: buildDivider,
};
const KIND_FLOW = {
  brochure: ['summary', 'market', 'financial', 'tenants', 'facts', 'amenities', 'story', 'floor', 'availability', 'map', 'gallery', 'contact', 'divider'],
  flyer: ['facts', 'availability', 'amenities', 'contact'],
  onepager: ['facts', 'contact'],
  leavebehind: ['facts', 'availability', 'contact'],
};
// Brochure cap is 8 (was 7) to give the OM sections room; a normal record still packs to ≤7
// because the OM builders skip. Over the cap, DROP_ORDER sheds the most decorative first.
const MAX_PAGES = { brochure: 8, flyer: 2, onepager: 1, leavebehind: 2 };
const DROP_ORDER = ['gallery', 'floor', 'story', 'divider', 'market', 'tenants', 'financial', 'amenities', 'map', 'summary', 'availability', 'facts'];

const hero = buildHero();

// Kit-front cover companions (still swappable sections, packed WITH the hero on the cover):
// a headline fact grid (unless the picked hero variant already carries its own metric strip)
// and a one-broker strip — the kit front's anatomy of photo → name → facts → broker.
const coverExtras = [];
if (hero.kitFront) {
  if (!hero.content['metric.value'] && heroMetrics.length >= 3) {
    const fid = pick(['facts-kpi', 'facts-outline', 'facts-iconband', 'facts-chips']);
    coverExtras.push(section('facts', fid, {
      'fact.label': heroMetrics.map((f) => f.label), 'fact.value': heroMetrics.map((f) => f.value),
    }, 0.22, { why: `kit front fact grid — ${heroMetrics.length} headline facts` }));
  }
  const usable = (data.contacts || []).filter((c) => c.phone || c.email);
  used.add('contact-footer');
  const stripContent = usable.length ? {
    'contact.name': [usable[0].name], 'contact.title': [usable[0].title || ''],
    'contact.phone': [usable[0].phone || ''], 'contact.email': [usable[0].email || ''],
    'cta.label': links[0] ? 'View the Full Listing' : null, 'cta.line': links[0] || null,
  } : {
    'cta.label': links[0] ? 'View the Full Listing' : 'Contact the Listing Team', 'cta.line': links[0] || null,
  };
  coverExtras.push(section('contact', 'contact-footer', stripContent, 0.16, {
    why: usable.length ? `kit front broker strip (${usable[0].name})` : 'kit front broker strip — masked/absent contact → link CTA, no invented person',
  }));
}

const flow = [];
for (const t of KIND_FLOW[kind]) {
  // The kit front already places contact (broker strip) on the cover — and on the tight
  // kinds (flyer/onepager/leavebehind) its fact grid IS the fact presentation, so the
  // inner duplicates skip. The full facts table stays in a multi-page brochure.
  if (hero.kitFront && t === 'contact') {
    skips.push(['contact', `kit front — broker strip on the cover${backWanted ? ' + back-cover team recap' : ''}`]);
    continue;
  }
  if (hero.kitFront && t === 'facts' && (compact || kind === 'flyer')) {
    skips.push(['facts', 'kit front — the cover fact grid carries the headline facts']);
    continue;
  }
  const s = BUILDERS[t]();
  if (s) flow.push(s);
}
for (const t of Object.keys(BUILDERS).filter((t) => !KIND_FLOW[kind].includes(t))) skips.push([t, `not part of a ${kind}`]);

// Greedy weight packing: ~1 page of weight per page, order preserved, cover page separate.
// Compact kinds run a slightly higher cap — their sections are deliberately thin (chips,
// footer bar), and squeezing facts+availability+contact onto one sheet is the whole point.
const heroOwnsPage = !!hero.bleed || !!hero.kitFront || kind === 'brochure' || kind === 'leavebehind';
const loadCap = compact ? 1.12 : 1.02;
function packAll(flowList) {
  const pgs = [];
  let current = heroOwnsPage ? [] : [hero];
  let load = heroOwnsPage ? 0 : hero.weight;
  if (heroOwnsPage) pgs.push({ label: 'Cover', sections: [hero, ...coverExtras] });
  for (const s of flowList) {
    if (current.length && load + s.weight > loadCap) { pgs.push({ sections: current }); current = []; load = 0; }
    current.push(s); load += s.weight;
  }
  if (current.length) pgs.push({ sections: current });
  // Orphan-thin last page → merge back if the previous page can absorb it without clipping risk.
  if (pgs.length > 1) {
    const last = pgs[pgs.length - 1];
    const prev = pgs[pgs.length - 2];
    const sum = (pg) => pg.sections.reduce((a, s) => a + s.weight, 0);
    if (!prev.label && !prev.sections.some((s) => s.bleed) && sum(last) < 0.45 && sum(prev) + sum(last) <= Math.max(1.05, loadCap)) {
      prev.sections.push(...last.sections);
      pgs.pop();
    }
  }
  return pgs;
}

// Page budget: before dropping any content, try shrinking the close — contact as a thin
// footer bar frees ~a quarter page and keeps every section. Only then drop the most
// decorative sections (never facts/contact), RE-PACKING after each change — deleting in
// place would leave later sections stranded on their own pages.
const dropped = [];
let flowRemaining = flow;
let pages = packAll(flowRemaining);
let footerTried = false;
while (pages.length > MAX_PAGES[kind]) {
  if (!footerTried) {
    footerTried = true;
    const ci = flowRemaining.findIndex((s) => s.type === 'contact' && s.variant !== 'contact-footer');
    if (ci >= 0) {
      const c = flowRemaining[ci];
      const footer = section('contact', 'contact-footer', c.raw, 0.18, { why: `${c.why} → footer bar (page budget)` });
      flowRemaining = flowRemaining.toSpliced(ci, 1, footer);
      pages = packAll(flowRemaining);
      continue;
    }
  }
  const dropType = DROP_ORDER.find((t) => flowRemaining.some((s) => s.type === t));
  if (!dropType) break;
  dropped.push(dropType);
  const i = flowRemaining.findIndex((s) => s.type === dropType);
  flowRemaining = flowRemaining.toSpliced(i, 1);
  pages = packAll(flowRemaining);
}

// ---- chrome front/back blocks (v4) --------------------------------------------------------
// The kicker names the transaction the way the kits' front markers do (":: FOR SALE",
// "FOR LEASE & SALE"): an OM with financials is a sale, availability rows mean a lease,
// otherwise the document kind. Data-derived, deterministic, no fabrication.
if (chrome && hero.kitFront) {
  chrome.front = {
    kicker: data.financials ? 'For Sale' : (data.availability?.length ? 'For Lease' : KINDS[kind]),
  };
}
if (chrome && backWanted) {
  // Decorative brand close, rendered by compose.mjs as furniture (never a section): the
  // reversed wordmark on the DS's dark ground, a property recap, the listing team verbatim
  // (masked contact → the listing link, never an invented person), and the foot disclaimer.
  const team = (data.contacts || []).filter((c) => c.phone || c.email).slice(0, 3);
  chrome.back = {
    name,
    address,
    contacts: team.map((c) => ({ name: c.name, title: c.title || '', phone: c.phone || '', email: c.email || '' })),
    link: links[0] || null,
  };
}

// ---- write + report -----------------------------------------------------------------------
const plan = {
  title: `${name} — ${KINDS[kind]}`,
  page: { width: '8.5in', height: '11in' },
  brand,
  ...(chrome ? { chrome } : {}),
  pages: pages.map((pg) => ({
    ...(pg.label ? { label: pg.label } : {}),
    sections: pg.sections.map(({ weight, why, raw, ...s }) => s),
  })),
};
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(plan, null, 2));

console.log(`plan: ${KINDS[kind]} for "${name}"  (seed ${seed}${dsDir ? ` · DS ${dsDir.split('/').pop()}` : ' · neutral tokens'})`);
console.log('\nsection support (decided from data.json):');
const placed = [hero, ...coverExtras, ...flow].filter((s) => pages.some((pg) => pg.sections.includes(s)));
for (const s of placed) console.log(`  ✓ ${s.type.padEnd(13)} ${s.variant.padEnd(24)} ${s.why}`);
for (const [t, why] of skips) console.log(`  ✗ ${t.padEnd(13)} ${''.padEnd(24)} ${why}`);
for (const t of dropped) console.log(`  ✗ ${t.padEnd(13)} ${''.padEnd(24)} dropped — over the ${MAX_PAGES[kind]}-page budget for a ${kind}`);
if (dataNotes.length) {
  console.log('\ndata notes (record quirks handled or worth relaying — not errors):');
  for (const n of dataNotes) console.log(`  - ${n}`);
}
console.log('\npages:');
pages.forEach((pg, i) => {
  const w = pg.sections.reduce((a, s) => a + s.weight, 0);
  console.log(`  p${i + 1}${pg.label ? ` (${pg.label})` : ''}: ${pg.sections.map((s) => `${s.type}/${s.variant}${s.bleed ? ' [bleed]' : ''}`).join(' + ')}  · load ${w.toFixed(2)}`);
});
if (chrome) {
  console.log(`\nbrand chrome (from DS assets/${chrome.hasKit ? ' + ui_kits/brochure' : ''}): running footer` +
    `${chrome.footerMarkSvg ? ' with logo mark' : ''}${chrome.disclaimer ? ' + disclaimer' : ''} + page numbers` +
    `${!hero.kitFront && chrome.coverLogoSvg ? ', reversed wordmark on the cover' : ''}.`);
  if (hero.kitFront) {
    console.log(`  kit front: photo-top cover with brand header ("${chrome.front?.kicker || ''}" kicker), fact grid, broker strip — all still swappable sections.`);
  } else if (kitFrontWanted) {
    console.log('  kit front: wanted but no photo in the data — typographic cover instead.');
  }
  if (chrome.back) {
    console.log(`  back cover: decorative brand close appended after the content pages (furniture, not a section) — wordmark, property recap, ${chrome.back.contacts.length ? `${chrome.back.contacts.length} contact(s)` : chrome.back.link ? 'listing link' : 'no contact in data'}.`);
  } else if (backArg === 'auto' && chrome.hasKit && kind !== 'brochure') {
    console.log(`  back cover: skipped for a ${kind} (a one-sheet kind has no spare page) — force with --back on.`);
  }
} else if (dsDir) {
  console.log('\nbrand chrome: none (this DS ships no usable logo/mark in assets/) — composed without a brand footer.');
}
if (mappingNotes.length) {
  console.log('\nDS mapping notes (underdetermined by the DS — sanity-check, don\'t re-derive):');
  for (const n of mappingNotes) console.log(`  - ${n}`);
}
if (legal && !placed.some((s) => s.type === 'divider' && s.variant === 'divider-legal')) {
  console.log('\nnote: data.legal present but its disclaimer page was dropped (page budget) or superseded by a contents page — add it back with a divider/divider-legal section if the brand requires it.');
}
console.log(`\nwrote ${outPath}`);
