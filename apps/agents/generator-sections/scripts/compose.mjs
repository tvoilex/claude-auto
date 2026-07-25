// compose <plan.json> <out.html> — assemble a lean, editor-ready brochure artifact from a
// section PLAN. The plan is what the skill authors: it picks a section type + variant per slot
// and supplies the content per role (facts verbatim from the record, copy in the brand voice).
// This script is a dumb, deterministic assembler — no taste decisions, no fabrication.
//
// The output is SELF-CONTAINED and obeys the editor's artifact contract:
//   • only the CHOSEN variant of each section is inlined (the artifact stays lean);
//   • only the USED types' contract-CSS is baked (covers their swap variants too);
//   • brand rides --tpl-* tokens; numeric @page; layout CSS in <style data-composer> blocks.
// The editor additionally fetches /section-library/catalog.json to offer the OTHER variants.
//
// Plan shape:
// {
//   "title": "Lumen Tower — Offering Memorandum",
//   "page": { "width": "8.5in", "height": "11in" },
//   "brand": { "tokens": ":root{--tpl-heading:#006a4d; ...}", "fontFace": "@font-face{...}" },
//   "pages": [ { "sections": [ { "type":"hero", "variant":"hero-cover", "bleed": true,
//                                "content": { "copy.heading":"…", "fact.value":["…","…"] } } ] } ]
// }
//
// A section's optional "bleed": true lets its own photo run to the true edge of the
// physical sheet (no print margin) instead of sitting inset like every other section —
// see BLEED_CAPABLE below for which variants support it, and why (their whole box is one
// self-contained photo+copy unit with nothing else stacked around it in normal flow). A
// bleed section must be the ONLY section on its page, since it fills the whole sheet.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname, join, isAbsolute } from 'node:path';
import { loadLibrary, renderSection, contractCssForTypes, DEFAULT_TOKENS } from './lib-core.mjs';

const [planPath, outPath] = process.argv.slice(2);
if (!planPath || !outPath) {
  console.error('usage: node scripts/compose.mjs <plan.json> <out.html>');
  process.exit(2);
}
const plan = JSON.parse(readFileSync(planPath, 'utf8'));

// Brand chrome (page furniture from the DS assets/ + ui_kits/brochure): a running footer and a
// cover wordmark, layered OUTSIDE the swappable <section>s (as <div>s the editor ignores) so
// only content stays swappable. Absent when the plan carries no `chrome` block → output is
// byte-for-byte the pre-chrome artifact.
const chrome = plan.chrome || null;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Fail fast on media the browser won't find: plan srcs are relative to the ARTIFACT's
// directory, so composing a plan into a different --out silently 404s every image and the
// failure only surfaces minutes later as "broken img" in the quality gate. Checking here
// turns that into a one-second error with the exact resolved path.
{
  const htmlDir = dirname(resolve(outPath));
  const missing = [];
  for (const page of plan.pages || []) {
    for (const sec of page.sections || []) {
      for (const [role, value] of Object.entries(sec.content || {})) {
        if (!role.startsWith('media.')) continue;
        for (const src of [].concat(value ?? [])) {
          if (typeof src !== 'string' || !src || /^(https?:|data:|#)/i.test(src)) continue;
          const fsPath = decodeURIComponent(src);
          const abs = isAbsolute(fsPath) ? fsPath : join(htmlDir, fsPath);
          if (!existsSync(abs)) missing.push(`  ${sec.type}/${sec.variant} ${role}: ${src}\n    → resolved to ${abs} (not found)`);
        }
      }
    }
  }
  if (missing.length) {
    console.error(`✗ ${missing.length} media path(s) in the plan don't resolve from the artifact's directory (${htmlDir}):`);
    for (const m of missing) console.error(m);
    console.error('  Plan media srcs are relative to the output html location — re-run with the out dir the plan was written for, or fix the srcs.');
    process.exit(4);
  }
}
const { sections } = loadLibrary();
const defByType = Object.fromEntries(sections.map((s) => [s.type, s]));

const width = plan.page?.width || '8.5in';
const height = plan.page?.height || '11in';
const usedTypes = [];
const totalPages = (plan.pages || []).length;
let sid = 0;

// Variants whose top-level box is a single self-contained media(+copy) unit — the photo
// fills the box edge-to-edge and any copy is an overlay INSIDE that same box, with nothing
// else stacked around it in normal flow. Only these can stand in for the entire physical
// page via a section's "bleed": true — everything else (hero-band, hero-split, hero-ribbon,
// map-compact, ...) composes its media alongside sibling content that would break if
// stretched to the sheet edge.
const BLEED_CAPABLE = new Set([
  'hero/hero-cover', 'hero/hero-glass-data', 'hero/hero-duotone',
  'map/map-full', 'story/story-cinematic',
]);

const pagesHtml = (plan.pages || [])
  .map((page, pi) => {
    const secs = page.sections || [];
    const bleedSecs = secs.filter((s) => s.bleed);
    if (bleedSecs.length > 1 || (bleedSecs.length === 1 && secs.length > 1)) {
      throw new Error(`Page ${pi + 1}: a bleed section fills the whole physical page, so it must be the ONLY section on its page.`);
    }
    for (const s of bleedSecs) {
      const key = `${s.type}/${s.variant}`;
      if (!BLEED_CAPABLE.has(key)) {
        throw new Error(`Page ${pi + 1}: "${key}" can't bleed to the page edge — only ${[...BLEED_CAPABLE].join(', ')} support it.`);
      }
    }
    const inner = secs
      .map((sec) => {
        const def = defByType[sec.type];
        if (!def) throw new Error(`Unknown section type in plan: "${sec.type}"`);
        if (!def.variants.some((v) => v.id === sec.variant)) {
          throw new Error(`Unknown variant "${sec.variant}" for type "${sec.type}"`);
        }
        usedTypes.push(sec.type);
        const html = renderSection(def, sec.variant, sec.sectionId || `s${sid++}`, sec.content || {}, {
          bleed: !!sec.bleed,
          altBySrc: plan.alt || {},
        });
        // Optional "grow": the section absorbs the page's free height (same treatment the
        // kit-cover gives its hero). Plans without the flag compose byte-identically.
        return sec.grow ? html.replace('<section class="', '<section class="size-generous ') : html;
      })
      .join('\n');
    // The editor locates print pages as `section.page` (load-artifact.ts findPageSections);
    // content sections are its direct <section> children. data-mode="flex" keeps it a
    // flex/document page (not a free-position canvas), so sections stay swappable.
    const label = page.label ? ` data-label="${page.label}"` : '';
    // Brand chrome per page (page furniture, not swappable content — plain <div>s the editor's
    // section walk skips). A bleed page fills the sheet with a photo: no dark-on-photo footer,
    // but the cover (page 0) gets the reversed wordmark over the image. Every other page gets a
    // running footer; `has-foot` reserves the space so content never collides with it. A kit
    // front (plan.chrome.front) additionally opens the cover with a brand HEADER — full logo +
    // transaction kicker over a hairline, the way the DS kit fronts mast their first page —
    // and drops the cover's page number (kit fronts foot fine print, not numbering).
    let chromeHtml = '';
    let headHtml = '';
    let pageClass = 'page';
    if (chrome) {
      const hasBleed = bleedSecs.length > 0;
      if (hasBleed) {
        if (pi === 0 && chrome.coverLogoSvg) chromeHtml += `\n<div class="cover-mark" aria-hidden="true">${chrome.coverLogoSvg}</div>`;
      } else {
        if (pi === 0 && chrome.front) {
          const headIdent = chrome.headLogoSvg
            ? `<span class="doc-head__logo">${chrome.headLogoSvg}</span>`
            : `<span class="doc-head__brand">${esc(chrome.brand || '')}</span>`;
          const kicker = chrome.front.kicker ? `<span class="doc-head__kicker">${esc(chrome.front.kicker)}</span>` : '';
          headHtml = `<div class="doc-head" aria-hidden="true">${headIdent}${kicker}</div>\n`;
          pageClass += ' kit-cover';
        }
        pageClass += ' has-foot';
        const ident = chrome.footerMarkSvg
          ? `<span class="doc-foot__mark">${chrome.footerMarkSvg}</span>`
          : `<span class="doc-foot__brand">${esc(chrome.brand || '')}</span>`;
        const disc = `<span class="doc-foot__disc">${chrome.disclaimer ? esc(chrome.disclaimer) : ''}</span>`;
        const num = chrome.pageNumbers && !(pi === 0 && chrome.front) ? `<span class="doc-foot__page">${pi + 1} / ${totalPages}</span>` : '';
        chromeHtml += `\n<div class="doc-foot" aria-hidden="true">${ident}${disc}${num}</div>`;
      }
    }
    return `<section class="${pageClass}" data-page data-page-id="p${pi + 1}" data-mode="flex"${label}>\n${headHtml}${inner}${chromeHtml}\n</section>`;
  })
  .join('\n');

// v4 BACK COVER — decorative brand close appended AFTER every content page, from
// plan.chrome.back (plan_auto gates it on the DS shipping ui_kits/brochure). Pure page
// FURNITURE: a full <section class="page"> of plain <div>s — no [data-component], no slots —
// so the editor has nothing to swap and verify_artifact ignores it. data-furniture marks it
// for the quality gate (a furniture page legitimately has zero sections; clip and image
// checks still apply). Content is verbatim plan data: property recap, listing team or link,
// the reversed wordmark on the DS's dark ground, and the foot disclaimer.
let backHtml = '';
if (chrome?.back) {
  const b = chrome.back;
  const brandBlock = chrome.coverLogoSvg
    ? `<div class="back-cover__brand">${chrome.coverLogoSvg}</div>`
    : `<div class="back-cover__brand back-cover__brand--text">${esc(chrome.brand || '')}</div>`;
  const contacts = (b.contacts || []).map((c) => `
      <div class="back-cover__person">
        <span class="back-cover__pname">${esc(c.name)}</span>
        ${c.title ? `<span class="back-cover__ptitle">${esc(c.title)}</span>` : ''}
        ${c.phone ? `<span class="back-cover__pline">${esc(c.phone)}</span>` : ''}
        ${c.email ? `<span class="back-cover__pline">${esc(c.email)}</span>` : ''}
      </div>`).join('');
  const close = (b.contacts || []).length
    ? `<div class="back-cover__team-label">Exclusively presented by</div><div class="back-cover__team">${contacts}</div>`
    : '';
  const link = b.link ? `<div class="back-cover__link">${esc(b.link)}</div>` : '';
  backHtml = `<section class="page back-cover" data-page data-page-id="p${totalPages + 1}" data-mode="flex" data-furniture="back-cover" data-label="Back Cover">
<div class="back-cover__field" aria-hidden="true">
  ${brandBlock}
  <div class="back-cover__center">
    <div class="back-cover__name">${esc(b.name || '')}</div>
    ${b.address ? `<div class="back-cover__addr">${esc(b.address)}</div>` : ''}
    <div class="back-cover__rule"></div>
  </div>
  <div class="back-cover__close">
    ${close}
    ${link}
  </div>
  <div class="back-cover__foot">
    <span class="back-cover__disc">${chrome.disclaimer ? esc(chrome.disclaimer) : ''}</span>
    <span class="back-cover__brandname">${esc(chrome.brand || '')}</span>
  </div>
</div>
</section>`;
}

const brandTokens = plan.brand?.tokens || DEFAULT_TOKENS;
const fontFace = plan.brand?.fontFace || '';
const contractCss = contractCssForTypes(usedTypes);

// Layout floor: real page geometry + print rules + vertical rhythm between sections. Brand-neutral.
const layoutCss = `
  *{box-sizing:border-box}
  html,body{margin:0;padding:0;background:#e6e6e9}
  .page{
    --page-pad-y:0.6in; --page-pad-x:0.65in;
    width:${width}; height:${height};
    margin:0 auto; padding:var(--page-pad-y) var(--page-pad-x);
    background:var(--tpl-page-bg,#fff); color:var(--tpl-ink,#1c1c22);
    display:flex; flex-direction:column; gap:34px;
    overflow:hidden;
  }
  .page + .page{margin-top:20px}
  [data-component]{break-inside:avoid}
  /* A bleed section (compose.mjs enforces it's the page's ONLY child) cancels the page's
     print margin with matching negative margins, so its own self-contained media+copy box
     reaches the true edge of the physical sheet — .page's overflow:hidden clips it exactly
     at the page boundary. Same trick as brochure-composer v1's .bleed utility, adapted to
     v3's flex-column page (sections must stay .page's direct children for the editor). */
  .page > [data-bleed]{
    flex: 1;
    margin: calc(-1 * var(--page-pad-y)) calc(-1 * var(--page-pad-x));
  }
  .page > [data-bleed] > [data-type]{
    height: 100%;
    aspect-ratio: auto;
    min-height: 0;
    border-radius: 0;
  }
  /* "grow" sections absorb the page's free height — the kit-cover hero treatment, opt-in
     per section via the plan's grow flag (planners stamp it on under-filled pages). */
  .page > .size-generous{ flex:1 1 auto; min-height:0; display:flex; flex-direction:column; }
  .page > .size-generous > [data-type]{ flex:1 1 auto; min-height:0; }
  @media print{ html,body{background:#fff} .page{margin:0;box-shadow:none} }
`;

// Brand-chrome CSS — only emitted when the plan carries a `chrome` block. The footer is
// absolutely positioned inside a reserved bottom band (`has-foot` bumps the page's bottom
// padding) so content flows above it and never collides. The cover wordmark sits over the
// bleed photo. Both use --tpl-* tokens so they restyle with the design system.
const chromeCss = chrome ? `
  .page{ position: relative; }
  .page.has-foot{ padding-bottom: calc(var(--page-pad-y) + 0.4in); }
  .doc-foot{
    position:absolute; left:var(--page-pad-x); right:var(--page-pad-x); bottom:0.3in;
    display:flex; align-items:center; gap:12px;
    border-top:1px solid var(--tpl-line,#dcdce0); padding-top:7px;
    font-size:7.5px; line-height:1.2; letter-spacing:.04em; color:var(--tpl-muted,#6b6b76);
  }
  .doc-foot__mark{ display:inline-flex; flex:none; }
  .doc-foot__mark svg{ height:13px; width:auto; display:block; }
  .doc-foot__brand{ flex:none; font-weight:600; text-transform:uppercase; letter-spacing:.12em; color:var(--tpl-heading,#111116); }
  .doc-foot__disc{ flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .doc-foot__page{ flex:none; font-variant-numeric:tabular-nums; }
  .cover-mark{ position:absolute; right:var(--page-pad-x); bottom:0.5in; z-index:6; pointer-events:none; }
  .cover-mark svg{ height:30px; width:auto; display:block; }
  /* Kit-front cover header: full logo + transaction kicker over a hairline (the kit fronts'
     masthead). A flex child, so it takes real space and the hero below never collides. */
  .doc-head{
    display:flex; align-items:center; justify-content:space-between; gap:16px; flex:none;
    border-bottom:1px solid var(--tpl-line,#dcdce0); padding-bottom:10px; margin-bottom:-14px;
  }
  .doc-head__logo svg{ height:22px; width:auto; display:block; }
  .doc-head__brand{ font-weight:700; font-size:15px; letter-spacing:.14em; text-transform:uppercase; color:var(--tpl-heading,#111116); font-family:var(--tpl-font-display); }
  .doc-head__kicker{ font-size:10px; letter-spacing:.22em; text-transform:uppercase; color:var(--tpl-accent,#2b2b31); font-weight:600; }
  /* Kit-cover proportions: the kit fronts run the photo ~55% of the sheet, so the hero
     section absorbs the page's free height and — for the photo-TOP pool plan_auto picks
     from (keep in sync) — its media box drops the catalog aspect-ratio and grows. The
     broker strip pins to the bottom, exactly where every DS kit front puts it. */
  .page.kit-cover > .sec-hero{ flex:1 1 auto; min-height:0; display:flex; flex-direction:column; }
  .page.kit-cover > .sec-hero > [data-type]{ flex:1 1 auto; min-height:0; }
  .page.kit-cover > .sec-hero [data-type="stat-media"],
  .page.kit-cover > .sec-hero [data-type="band-media"],
  .page.kit-cover > .sec-hero > [data-type="hero-spotlight"]{ aspect-ratio:auto; flex:1 1 auto; min-height:0; height:auto; }
  .page.kit-cover > .sec-contact{ margin-top:auto; }
  /* Back cover: decorative brand close on the DS's dark ground, edge to edge. Fixed, sparse
     composition — nothing here can clip, and the quality gate exempts its (zero) section
     count via data-furniture while still checking clip + images. */
  .page.back-cover{ padding:0; }
  .back-cover__field{
    flex:1; display:flex; flex-direction:column; align-items:center; text-align:center;
    background:var(--tpl-dark,#17171b); color:var(--tpl-dark-ink,#f5f5f7);
    padding:1.1in 0.85in 0.55in;
  }
  .back-cover__brand{ margin-top:1.4in; }
  .back-cover__brand svg{ height:44px; width:auto; display:block; margin:0 auto; }
  .back-cover__brand--text{ font-family:var(--tpl-font-display); font-size:34px; font-weight:700; letter-spacing:.12em; text-transform:uppercase; }
  .back-cover__center{ margin-top:0.55in; }
  .back-cover__name{ font-family:var(--tpl-font-display); font-size:24px; font-weight:600; line-height:1.15; letter-spacing:.01em; }
  .back-cover__addr{ margin-top:8px; font-size:12px; letter-spacing:.08em; opacity:.75; }
  .back-cover__rule{ width:44px; height:3px; background:var(--tpl-accent,#69be28); margin:22px auto 0; }
  .back-cover__close{ margin-top:auto; width:100%; }
  .back-cover__team-label{ font-size:9.5px; letter-spacing:.22em; text-transform:uppercase; opacity:.65; margin-bottom:16px; }
  .back-cover__team{ display:flex; justify-content:center; gap:40px; flex-wrap:wrap; }
  .back-cover__person{ display:flex; flex-direction:column; gap:2px; min-width:150px; }
  .back-cover__pname{ font-size:12.5px; font-weight:700; }
  .back-cover__ptitle{ font-size:10px; opacity:.7; letter-spacing:.04em; margin-bottom:4px; }
  .back-cover__pline{ font-size:10.5px; line-height:1.45; font-variant-numeric:tabular-nums; opacity:.9; }
  .back-cover__link{ margin-top:18px; font-size:10.5px; letter-spacing:.06em; opacity:.85; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:100%; }
  .back-cover__foot{
    margin-top:0.45in; padding-top:10px; width:100%;
    border-top:1px solid color-mix(in srgb, var(--tpl-dark-ink,#f5f5f7) 22%, transparent);
    display:flex; justify-content:space-between; gap:24px; align-items:baseline;
    font-size:7.5px; line-height:1.3; letter-spacing:.04em; opacity:.65; text-align:left;
  }
  .back-cover__disc{ flex:1; min-width:0; }
  .back-cover__brandname{ flex:none; font-weight:600; text-transform:uppercase; letter-spacing:.12em; }
` : '';

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${plan.title || 'Brochure'}</title>
<style data-composer="brand">
${brandTokens}
@page{ size:${width} ${height}; margin:0; }
${fontFace}
</style>
<style data-composer="layout">
${layoutCss.trim()}
${chromeCss.trim()}
</style>
<style data-composer="catalog-swap">
${contractCss}
</style>
</head>
<body>
<article data-doc data-repr-version="artifact-1">
${pagesHtml}${backHtml ? `\n${backHtml}` : ''}
</article>
</body>
</html>
`;

writeFileSync(outPath, html);
const n = (plan.pages || []).reduce((a, p) => a + (p.sections || []).length, 0);
console.log(`Composed ${plan.pages?.length || 0} page(s), ${n} section(s) → ${outPath}`);
console.log(`Used types (contract-css baked): ${[...new Set(usedTypes)].join(', ')}`);
if (chrome) console.log(`Brand chrome: running footer${chrome.disclaimer ? ' + disclaimer' : ''} + page numbers${chrome.front ? ', kit-front cover header' : chrome.coverLogoSvg ? ', cover wordmark' : ''}${chrome.back ? ', decorative back cover appended' : ''}.`);
