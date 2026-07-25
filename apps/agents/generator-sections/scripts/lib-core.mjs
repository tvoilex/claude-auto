// lib-core — shared helpers for the brochure-composer-v2 section library.
// The library is file-based: library/sections/<type>/{section.json, styles.css, variants/<id>.html + <id>.svg}.
// This module loads it, expands DRY `data-repeat` units to capacity, and instantiates
// a variant with real content (marker-walk, fill by role, prune empty repeat units).
// DOM work uses jsdom, resolved from the workspace (apps/web depends on it).

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = dirname(fileURLToPath(import.meta.url));
export const SKILL_DIR = join(HERE, '..');
export const REPO_ROOT = join(SKILL_DIR, '../../..'); // scripts' parent -> generator-sections -> agents -> apps -> repo root
export const LIBRARY_DIR = join(REPO_ROOT, 'library');
export const SECTIONS_DIR = join(LIBRARY_DIR, 'sections');

// jsdom is hoisted in the monorepo; resolve it from apps/web.
const requireFromWeb = createRequire(join(SKILL_DIR, '../../../apps/web/package.json'));
const { JSDOM } = requireFromWeb('jsdom');
const parse = (html) => new JSDOM(`<!doctype html><body>${html}</body>`).window.document.body;

/** Expand every [data-repeat] unit to `data-capacity` copies; strip the authoring attrs.
 *  Returns clean expanded inner HTML (no internal markers leak into the compiled catalog). */
export function expandTemplate(html) {
  const body = parse(html);
  body.querySelectorAll('[data-repeat]').forEach((unit) => {
    const capacity = parseInt(unit.getAttribute('data-capacity') || '6', 10);
    unit.removeAttribute('data-repeat');
    unit.removeAttribute('data-capacity');
    for (let i = 1; i < capacity; i += 1) {
      unit.parentNode.insertBefore(unit.cloneNode(true), unit.nextSibling);
    }
  });
  return body.innerHTML;
}

/** Distinct `many` roles that appear inside repeat units — used to derive repeatGroups. */
function repeatRolesOf(html, slots) {
  const body = parse(html);
  const manyRoles = new Set(slots.filter((s) => s.cardinality === 'many').map((s) => s.role));
  const roles = new Set();
  body.querySelectorAll('[data-repeat] [data-slot-role]').forEach((el) => {
    const r = el.getAttribute('data-slot-role');
    if (manyRoles.has(r)) roles.add(r);
  });
  return [...roles];
}

/** Load one section type from disk into a compiled SectionDefinition. */
export function loadSection(type) {
  const dir = join(SECTIONS_DIR, type);
  const def = JSON.parse(readFileSync(join(dir, 'section.json'), 'utf8'));
  const vdir = join(dir, 'variants');
  if (!existsSync(vdir)) throw new Error(`${type}: no variants/ directory yet`);
  const files = readdirSync(vdir).filter((f) => f.endsWith('.html')).sort();
  def.variants = files.map((f) => {
    const id = f.replace(/\.html$/, '');
    const rawTemplate = readFileSync(join(vdir, f), 'utf8').trim();
    const svgPath = join(vdir, `${id}.svg`);
    const repeatRoles = repeatRolesOf(rawTemplate, def.slots);
    return {
      id,
      label: def.variantLabels?.[id] || id,
      preview: existsSync(svgPath) ? readFileSync(svgPath, 'utf8').trim() : '',
      template: expandTemplate(rawTemplate),
      ...(repeatRoles.length ? { repeatGroups: [{ roles: repeatRoles, minItems: def.minItems ?? 2 }] } : {}),
    };
  });
  delete def.variantLabels;
  return { def, dir };
}

/** Load the whole library → { sections: SectionDefinition[], contractCss: string }. */
export function loadLibrary() {
  const types = readdirSync(SECTIONS_DIR).filter((t) => existsSync(join(SECTIONS_DIR, t, 'section.json'))).sort();
  const sections = [];
  const cssChunks = [];
  const skipped = [];
  for (const type of types) {
    try {
      const { def, dir } = loadSection(type);
      if (!def.variants.length) throw new Error(`${type}: no variant .html files yet`);
      sections.push(def);
      const cssPath = join(dir, 'styles.css');
      if (existsSync(cssPath)) cssChunks.push(readFileSync(cssPath, 'utf8').trim());
    } catch (err) {
      skipped.push(`${type} (${err.message})`); // half-authored during a parallel import — skip for now
    }
  }
  if (skipped.length) console.warn(`[loadLibrary] skipped incomplete types: ${skipped.join(', ')}`);
  return { sections, contractCss: cssChunks.join('\n\n') };
}

/** The contract-CSS chunks for just the given types (order-preserving, de-duped). Baked into
 *  a composed artifact so it renders standalone AND every in-editor swap within a used type
 *  is already styled (the chunk covers all of that type's variants). */
export function contractCssForTypes(types) {
  const chunks = [];
  for (const t of [...new Set(types)]) {
    const p = join(SECTIONS_DIR, t, 'styles.css');
    if (existsSync(p)) chunks.push(readFileSync(p, 'utf8').trim());
  }
  return chunks.join('\n\n');
}

/** Instantiate a variant into concrete section markup with content filled by role.
 *  content = { 'copy.eyebrow': 'Text', 'fact.label': ['a','b'], 'fact.value': ['1','2'], ... }
 *  Many-roles are filled in document order; empty repeat-unit clones are pruned. */
export function instantiate(def, variant, sectionId, content = {}, opts = {}) {
  const body = parse(variant.template);
  const kindOf = Object.fromEntries(def.slots.map((s) => [s.role, s.kind]));
  const cardOf = Object.fromEntries(def.slots.map((s) => [s.role, s.cardinality]));
  const idx = {};
  let n = 0;
  const visited = new Set();
  body.querySelectorAll('[data-slot-role]').forEach((el) => {
    const role = el.getAttribute('data-slot-role');
    visited.add(role);
    const kind = el.getAttribute('data-kind') || kindOf[role] || 'text';
    el.removeAttribute('data-slot-role');
    el.setAttribute('data-slot', `${sectionId}-r${n}`);
    el.setAttribute('data-role', role);
    el.setAttribute('data-kind', kind);
    el.setAttribute('data-source', 'ai');
    n += 1;
    let value;
    if (cardOf[role] === 'many') {
      // A `many` role silently dropped its content forever, undetected until the render
      // check, when a plan author passed a plain string instead of an array (an easy
      // mistake — the cheatsheet marks it `(…/many)` but that's easy to miss under time
      // pressure). Fail loud here instead: it's a compose-time typo, not a runtime case.
      if (content[role] !== undefined && !Array.isArray(content[role])) {
        throw new Error(`role "${role}" is many-cardinality (see catalog-cheatsheet.md) but got ${JSON.stringify(content[role])} — wrap it in an array, e.g. "${role}": [${JSON.stringify(content[role])}]`);
      }
      const arr = content[role] || [];
      value = arr[(idx[role] = (idx[role] ?? -1) + 1)];
    } else {
      if (Array.isArray(content[role])) {
        throw new Error(`role "${role}" is one-cardinality (see catalog-cheatsheet.md) but got an array ${JSON.stringify(content[role])} — pass a single value`);
      }
      value = content[role];
    }
    if (value == null || value === '') return; // leave empty; may be pruned
    if (kind === 'image') {
      const src = String(value);
      el.setAttribute('src', src);
      // Alt text comes from the plan's `alt` sidecar (src → text), written from what the vision lane
      // saw. When nothing looked at the image the attribute is left OFF rather than set to "" —
      // alt="" asserts "decorative, skip me", which is a lie about a building photograph.
      const alt = opts.altBySrc?.[src];
      if (alt) el.setAttribute('alt', String(alt));
    } else el.innerHTML = String(value);
  });
  // Prune unfilled repeat items: a wrapper whose every `many`-role leaf is empty is a
  // leftover capacity clone. Containers keep at least one filled item so they survive.
  // A wrapper with FILLED `one`-role leaves is never a capacity clone though — it's the
  // section's own shell (heading/body/CTA) that legitimately has zero repeat entries
  // (a summary without highlights, a masked-contact CTA with no person cards). Removing
  // it would silently delete the whole section's content.
  const isEmpty = (s) => !(s.getAttribute('data-kind') === 'image' ? s.getAttribute('src') : s.textContent.trim());
  for (const el of [...body.querySelectorAll('*')]) {
    if (el.hasAttribute('data-role')) continue; // a slot leaf, not a wrapper
    const leaves = [...el.querySelectorAll('[data-role]')];
    const manyLeaves = leaves.filter((s) => cardOf[s.getAttribute('data-role')] === 'many');
    const filledOneLeaf = leaves.some((s) => cardOf[s.getAttribute('data-role')] !== 'many' && !isEmpty(s));
    if (manyLeaves.length && manyLeaves.every(isEmpty) && !filledOneLeaf) el.remove();
  }
  // A role the plan supplied real content for, but this specific variant's template has
  // no matching slot at all — the content silently vanishes (e.g. cta.label/cta.line on
  // contact-card, which is a bare profile card with no CTA markup — a real problem when
  // the contact is masked and the closing CTA is the only way to reach the listing).
  // The cheatsheet lists roles per TYPE, not per variant, so this can't be caught by
  // reading it more carefully; warn here instead of leaving it to a render-check squint.
  // Excluded: purely decorative roles that variants routinely and legitimately omit for a
  // cleaner look (an eyebrow-less or caption-less variant isn't a content-loss bug) — without
  // this exclusion the warning fires on nearly every real plan and the one case that matters
  // (a dropped CTA, contact, or fact) gets lost in the noise.
  const DECORATIVE_ROLES = new Set(['copy.eyebrow', 'copy.heading', 'copy.subhead', 'media.caption']);
  for (const [role, value] of Object.entries(content)) {
    if (DECORATIVE_ROLES.has(role)) continue;
    const has = Array.isArray(value) ? value.length > 0 : value != null && value !== '';
    if (has && !visited.has(role)) {
      console.warn(`⚠ ${sectionId} (${def.type}/${variant.id}): role "${role}" has content but this variant has no slot for it — dropped. Pick a variant that supports it (check the cheatsheet's roles line) or remove the content.`);
    }
  }
  return body.innerHTML;
}

/** Wrap instantiated inner markup as a composed brochure <section> the editor recognizes.
 *  class="sec-<type>" + data-component/data-variant match the editor's artifact contract
 *  (see apps/web load-artifact.ts): the section resolves to a catalog component and, because
 *  its inner markup carries data-slot/data-role markers, the editor marks it swappable.
 *  opts.bleed stamps data-bleed, which compose.mjs's layout CSS uses to let this section's
 *  own self-contained media box escape the page's print margin and reach the sheet edge. */
export function renderSection(def, variantId, sectionId, content = {}, opts = {}) {
  const variant = def.variants.find((v) => v.id === variantId) || def.variants.find((v) => v.id === def.defaultVariant);
  const inner = instantiate(def, variant, sectionId, content, opts);
  const bleedAttr = opts.bleed ? ' data-bleed' : '';
  return `<section class="sec-${def.type}" data-section data-component="${def.type}" data-variant="${variant.id}"${bleedAttr}>\n${inner}\n</section>`;
}

/** Canonical role vocabulary → sample-data resolver. Every section type draws its slot
 *  roles from THIS shared vocabulary so one sample fixture fills any variant and section
 *  swaps stay meaningful. Authoring a new type? Reuse these role names; only invent a new
 *  family when no existing one fits (then add it here + to references/library-format.md). */
export const ROLE_SAMPLE = {
  'copy.eyebrow': (s) => s.eyebrow,
  'copy.heading': (s) => s.headline || s.property,
  'copy.subhead': (s) => s.address,
  'copy.body': (s) => s.summary,
  'copy.quote': (s) => s.quote,
  'copy.byline': (s) => s.contacts[0] && `${s.contacts[0].name}, ${s.contacts[0].title}`,
  'fact.label': (s) => s.facts.map((f) => f.label),
  'fact.value': (s) => s.facts.map((f) => f.value),
  'metric.value': (s) => s.metrics.map((m) => m.value),
  'metric.label': (s) => s.metrics.map((m) => m.label),
  'highlight.title': (s) => s.highlights.map((h) => h.title),
  'highlight.body': (s) => s.highlights.map((h) => h.body),
  'amenity.name': (s) => s.amenities.map((a) => a.name),
  'amenity.body': (s) => s.amenities.map((a) => a.body),
  'amenity.photo': (s) => s.photos.concat(s.photos),
  'step.title': (s) => s.steps.map((x) => x.title),
  'step.body': (s) => s.steps.map((x) => x.body),
  'milestone.year': (s) => s.milestones.map((m) => m.year),
  'milestone.label': (s) => s.milestones.map((m) => m.label),
  'milestone.body': (s) => s.milestones.map((m) => m.body || m.label),
  'poi.place': (s) => s.pois.map((p) => p.place),
  'poi.time': (s) => s.pois.map((p) => p.time),
  'suite.name': (s) => s.suites.map((x) => x.suite),
  'suite.area': (s) => s.suites.map((x) => x.area),
  'suite.rent': (s) => s.suites.map((x) => x.rent),
  'suite.status': (s) => s.suites.map((x) => x.status),
  // OM ledger rows (financial rent roll / opex / sale comps, market comp set) — a generic
  // 3-column family: label · primary figure · secondary note (RSF, %, PSF, cap rate…).
  'line.label': (s) => (s.ledger || []).map((x) => x.label),
  'line.value': (s) => (s.ledger || []).map((x) => x.value),
  'line.note': (s) => (s.ledger || []).map((x) => x.note),
  // Tenant roster (name · occupied area · credit/term note).
  'tenant.name': (s) => (s.tenants || []).map((x) => x.name),
  'tenant.area': (s) => (s.tenants || []).map((x) => x.area),
  'tenant.note': (s) => (s.tenants || []).map((x) => x.note),
  // Table of contents / chapter index (chapter title · page number).
  'toc.label': (s) => (s.contents || []).map((x) => x.label),
  'toc.page': (s) => (s.contents || []).map((x) => x.page),
  'contact.name': (s) => s.contacts.map((c) => c.name),
  'contact.title': (s) => s.contacts.map((c) => c.title),
  'contact.phone': (s) => s.contacts.map((c) => c.phone),
  'contact.email': (s) => s.contacts.map((c) => c.email),
  'contact.photo': (s) => s.contacts.map((_, i) => s.photos[i % s.photos.length]),
  'media.photo': (s) => s.photos,
  'media.caption': (s) => s.captions,
  'media.map': (s) => s.map,
  'media.plan': (s) => [s.plan, s.plan], // array: floor uses media.plan as `many` (compare shows two)
  'cta.label': (s) => s.cta.label,
  'cta.line': (s) => s.cta.line,
  'brand.logo': () => null,
  'legal.text': (s) => s.legal,
};

/** Build a content object for a section def from the sample fixture. */
export function sampleContentFor(def, sample) {
  const content = {};
  for (const slot of def.slots) {
    const fn = ROLE_SAMPLE[slot.role];
    if (!fn) continue;
    let value = fn(sample);
    // A `one` slot must receive a scalar. Some resolvers (e.g. media.photo, shared
    // with `many` galleries) return an array — take the first item for singletons
    // so a single-image cover gets one URL instead of a comma-joined broken src.
    if (slot.cardinality === 'one' && Array.isArray(value)) value = value[0];
    content[slot.role] = value;
  }
  return content;
}

/** Achromatic default token set — the library renders cleanly with no design system. */
export const DEFAULT_TOKENS = `:root{
  --tpl-ink:#1c1c22; --tpl-heading:#111116; --tpl-muted:#6b6b76;
  --tpl-accent:#2b2b31; --tpl-accent-ink:#ffffff;
  --tpl-accent-2:var(--tpl-accent); --tpl-accent-2-ink:var(--tpl-accent-ink); --tpl-font-mono:var(--tpl-font-body);
  --tpl-surface:#f4f4f5; --tpl-surface-2:#ececee; --tpl-line:#dcdce0;
  --tpl-dark:#17171b; --tpl-dark-ink:#f5f5f7; --tpl-page-bg:#ffffff;
  --tpl-radius:0px; --tpl-space:24px;
  --tpl-font-body:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;
  --tpl-font-display:var(--tpl-font-body);
}`;

/** A brand token preset (CBRE-like) for montage verification that DS restyling works. */
export const BRAND_TOKENS = `:root{
  --tpl-ink:#00011f; --tpl-heading:#006a4d; --tpl-muted:#5b6b64;
  --tpl-accent:#69be28; --tpl-accent-ink:#00011f;
  --tpl-accent-2:#006a4d; --tpl-accent-2-ink:#eaf5ee; --tpl-font-mono:var(--tpl-font-body);
  --tpl-surface:#eef4ec; --tpl-surface-2:#e2ece0; --tpl-line:#cfe0c9;
  --tpl-dark:#00281c; --tpl-dark-ink:#eaf5ee; --tpl-page-bg:#ffffff;
  --tpl-radius:0px; --tpl-space:24px;
  --tpl-font-body:'Jost',ui-sans-serif,system-ui,sans-serif;
  --tpl-font-display:'Jost',ui-sans-serif,system-ui,sans-serif;
}`;
