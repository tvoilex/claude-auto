// render_check <out.html> [out/check] — the ONE render check, scripted. Counts pages in the
// composed artifact itself (no manual arithmetic), then screenshots EACH page separately at its
// true rendered size — no page-count math or Chrome command-line building, and critically, no
// squinting at one giant stitched image and hand-writing sips/PIL crop math to see a page
// clearly (that ad hoc slicing was costing several minutes per run before this script did it).
//
// How the per-page shot works: it writes a throwaway sibling copy of the artifact (same
// directory, so relative image paths keep resolving) with one extra rule — hide every `.page`
// except the Nth — and screenshots just that. No JS is injected into the real artifact; the
// sibling copy is deleted immediately after.
//
// usage: node scripts/render_check.mjs out/brochure.html [out/check]
//   → writes out/check-p1.png .. out/check-pN.png
import { existsSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, dirname, join, basename } from 'node:path';

const [htmlArg, stemArg] = process.argv.slice(2);
if (!htmlArg) {
  console.error('usage: node scripts/render_check.mjs <out.html> [out/check-stem]');
  process.exit(2);
}
const htmlPath = resolve(htmlArg);
if (!existsSync(htmlPath)) { console.error(`✗ not found: ${htmlPath}`); process.exit(1); }
const htmlDir = dirname(htmlPath);
// stemArg may be a full "out/check.png" (legacy call shape) or a bare stem — strip a trailing
// .png either way so "-p1.png" appends cleanly.
const stem = stemArg ? resolve(stemArg).replace(/\.png$/i, '') : join(htmlDir, 'check');

const html = readFileSync(htmlPath, 'utf8');
// data-page-id="..." is emitted exactly once per page by compose.mjs (unlike the bare
// `data-page` boolean attribute, which also substring-matches inside `data-page-id` itself).
const pages = (html.match(/data-page-id="/g) || []).length;
if (!pages) { console.error('✗ no [data-page-id] sections found — is this a compose.mjs output?'); process.exit(1); }

// Read the real page box from the artifact's own @page rule instead of assuming Letter
// portrait — compose.mjs writes `@page{ size:WIDTH HEIGHT; margin:0; }` straight from
// plan.page, so this stays correct for any page size/orientation the plan chose.
const sizeMatch = html.match(/@page\{\s*size\s*:\s*([\d.]+[a-z%]*)\s+([\d.]+[a-z%]*)\s*;/i);
const PX_PER_UNIT = { in: 96, mm: 96 / 25.4, cm: 96 / 2.54, px: 1 };
function toPx(dim, fallback) {
  const m = dim && dim.match(/^([\d.]+)([a-z%]*)$/i);
  if (!m) return fallback;
  const [, num, unit] = m;
  const factor = PX_PER_UNIT[unit.toLowerCase()] ?? PX_PER_UNIT.in; // bare number ~ CSS px
  return Math.round(parseFloat(num) * factor);
}
const pageWidthPx = toPx(sizeMatch?.[1], 816); // 8.5in @ 96dpi
const pageHeightPx = toPx(sizeMatch?.[2], 1056); // 11in @ 96dpi

const CHROME_CANDIDATES = [
  process.env.CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);
const chrome = CHROME_CANDIDATES.find((p) => existsSync(p));
if (!chrome) {
  console.error(`✗ no Chrome/Chromium found. Set CHROME=/path/to/chrome and retry. Tried:\n  ${CHROME_CANDIDATES.join('\n  ')}`);
  process.exit(1);
}

// A little slack below the page's own height: .page has overflow:hidden and a fixed height,
// so a real overflow is clipped exactly at pageHeightPx regardless of window size — the slack
// just keeps the shot from feeling cropped tight against the page edge.
const shotWidth = pageWidthPx;
const shotHeight = pageHeightPx + 40;

const tmpHtmlPath = join(htmlDir, `.render_check_tmp_${process.pid}.html`);
const written = [];
try {
  for (let i = 1; i <= pages; i += 1) {
    // Hiding every OTHER .page removes them from flow entirely, so the one page left visible
    // renders flush at the top of the viewport — no scrolling or anchor-navigation needed.
    const isolated = html.replace(
      '</head>',
      `<style>.page:not(:nth-of-type(${i})){display:none !important}</style></head>`,
    );
    writeFileSync(tmpHtmlPath, isolated);
    const pngPath = `${stem}-p${i}.png`;
    try {
      execFileSync(chrome, [
        '--headless', '--disable-gpu', '--hide-scrollbars',
        '--virtual-time-budget=6000', '--timeout=20000',
        `--window-size=${shotWidth},${shotHeight}`,
        `--screenshot=${pngPath}`,
        `file://${tmpHtmlPath}`,
      ], { stdio: ['ignore', 'ignore', 'pipe'] });
    } catch (err) {
      console.error(`✗ chrome failed on page ${i}:\n${err.stderr?.toString() || err.message}`);
      process.exit(1);
    }
    written.push(pngPath);
  }
} finally {
  if (existsSync(tmpHtmlPath)) unlinkSync(tmpHtmlPath);
}

console.log(`Rendered ${pages} page(s), one PNG each (${shotWidth}×${shotHeight}px, true page size — no cropping needed):`);
written.forEach((p) => console.log(`  ${p}`));
console.log('Look at each one: nothing clipped at the bottom edge, images load and aren\'t');
console.log('grotesquely cropped, dark sections readable, brand color/faces evident, and no page');
console.log('reads as mostly-empty (a page that\'s <half full almost always means: pick a denser');
console.log('variant, merge it with a neighbor, or the plan under-supplied that section\'s content).');
