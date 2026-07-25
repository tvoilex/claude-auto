// measure_sections <out.html> [--json out/sections.json] — per-SECTION render measurement.
// quality_check.mjs measures pages; this reports each page's direct [data-component] children
// with their real rendered boxes, so a planner can calibrate per-variant height models
// (synthetic one-section-per-page docs on a tall page → natural heights) and reflow real
// artifacts against measured, not estimated, section heights.
//
// Same Chrome transport as quality_check.mjs (sibling tmp copy + injected script +
// --virtual-time-budget dump-dom + base64-through-<title>), distinct MSB64 marker.
//
// Output JSON:
//   { pageWpx, pageHpx, pages: [{ n, label, furniture, rectPx, padTopPx, padBottomPx,
//       contentBottomPx, sections: [{ i, type, variant, hPx, topPx, bottomPx, leafBottomPx }] }] }
//
// leafBottomPx is the deepest box among the section's real CONTENT leaves (filled slots and
// images), as opposed to bottomPx, which is the section's own box. The two differ exactly when a
// section was stamped `grow`: its box absorbs the page's free height while its content stays at the
// top. That gap is invisible to a fill ratio and to a section-gap scan — both see a full-height box
// — and it is the "page reads as broken" case a validator has to be able to name.
// Exit codes: 0 ok · 2 usage/environment error.
import { existsSync, readFileSync, writeFileSync, unlinkSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, dirname, join } from 'node:path';

const argv = process.argv.slice(2);
const jIdx = argv.indexOf('--json');
const jsonPath = jIdx >= 0 ? resolve(argv[jIdx + 1]) : null;
if (jIdx >= 0) argv.splice(jIdx, 2);
const htmlArg = argv[0];
if (!htmlArg) { console.error('usage: node scripts/measure_sections.mjs <out.html> [--json out/sections.json]'); process.exit(2); }
const htmlPath = resolve(htmlArg);
if (!existsSync(htmlPath)) { console.error(`✗ not found: ${htmlPath}`); process.exit(2); }
const html = readFileSync(htmlPath, 'utf8');

// Same page-box parsing as quality_check.mjs — correct for any @page size the plan chose.
const sizeMatch = html.match(/@page\{\s*size\s*:\s*([\d.]+[a-z%]*)\s+([\d.]+[a-z%]*)\s*;/i);
const PX_PER_UNIT = { in: 96, mm: 96 / 25.4, cm: 96 / 2.54, px: 1 };
const toPx = (dim, fb) => {
  const m = dim && dim.match(/^([\d.]+)([a-z%]*)$/i);
  if (!m) return fb;
  return Math.round(parseFloat(m[1]) * (PX_PER_UNIT[m[2].toLowerCase()] ?? 96));
};
const pageW = toPx(sizeMatch?.[1], 816);
const pageH = toPx(sizeMatch?.[2], 1056);

const MEASURE = `<script>
// setTimeout, not requestAnimationFrame: under --virtual-time-budget headless dump-dom,
// rAF callbacks may never fire (no frames are produced), but timers always advance.
function __msRun() {
  if (window.__msDone) return;
  window.__msDone = true;
  try {
    const pages = [...document.querySelectorAll('section.page')].map((p, i) => {
      const rect = p.getBoundingClientRect();
      const cs = getComputedStyle(p);
      let contentBottom = rect.top;
      for (const el of p.querySelectorAll('*')) {
        const b = el.getBoundingClientRect();
        if (b.height > 0 && b.bottom > contentBottom && !el.closest('.doc-foot,.doc-head,.cover-mark')) contentBottom = b.bottom;
      }
      const sections = [...p.querySelectorAll(':scope > [data-component]')].map((s, j) => {
        const b = s.getBoundingClientRect();
        // Deepest CONTENT leaf: a filled slot (compose stamps data-role on every one) or an image.
        // Empty slots are excluded — an unfilled placeholder is not content that occupies space.
        let leafBottom = b.top;
        for (const el of s.querySelectorAll('[data-role],img')) {
          const lb = el.getBoundingClientRect();
          if (lb.height <= 0) continue;
          const filled = el.tagName === 'IMG' ? el.getAttribute('src') : (el.textContent || '').trim();
          if (!filled) continue;
          if (lb.bottom > leafBottom) leafBottom = lb.bottom;
        }
        return {
          i: j,
          type: s.getAttribute('data-component'),
          variant: s.getAttribute('data-variant'),
          hPx: Math.round(b.height * 10) / 10,
          topPx: Math.round((b.top - rect.top) * 10) / 10,
          bottomPx: Math.round((b.bottom - rect.top) * 10) / 10,
          leafBottomPx: Math.round((leafBottom - rect.top) * 10) / 10,
        };
      });
      return {
        n: i + 1,
        label: p.dataset.label || null,
        furniture: p.dataset.furniture || null,
        rectPx: Math.round(rect.height * 10) / 10,
        padTopPx: parseFloat(cs.paddingTop) || 0,
        padBottomPx: parseFloat(cs.paddingBottom) || 0,
        contentBottomPx: Math.round((contentBottom - rect.top) * 10) / 10,
        sections,
      };
    });
    const payload = JSON.stringify({ pages });
    document.title = 'MSB64:' + btoa(unescape(encodeURIComponent(payload))) + ':END';
  } catch (err) {
    document.title = 'MSERR:' + String(err && err.message || err) + ':END';
  }
}
window.addEventListener('load', () => setTimeout(__msRun, 50));
setTimeout(__msRun, 6000); // fallback if load stalls — measures whatever has rendered
</script>`;

const CHROME_CANDIDATES = [
  process.env.CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);
const chrome = CHROME_CANDIDATES.find((p) => existsSync(p));
if (!chrome) { console.error('✗ no Chrome/Chromium found. Set CHROME=/path/to/chrome.'); process.exit(2); }

const tmpPath = join(dirname(htmlPath), `.measure_sections_tmp_${process.pid}.html`);
writeFileSync(tmpPath, html.replace('</body>', `${MEASURE}</body>`));
let dom;
try {
  dom = execFileSync(chrome, [
    '--headless', '--disable-gpu', '--hide-scrollbars',
    '--virtual-time-budget=8000', '--timeout=25000',
    `--window-size=${pageW},${Math.min(pageH, 4000) + 100}`,
    '--dump-dom',
    `file://${tmpPath}`,
  ], { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 }).toString();
} catch (err) {
  console.error(`✗ chrome failed: ${err.stderr?.toString().slice(0, 500) || err.message}`);
  process.exit(2);
} finally {
  if (existsSync(tmpPath)) unlinkSync(tmpPath);
}

// Anchor to the <title> element — the dumped DOM also contains the injected script's own
// SOURCE, where the marker strings appear literally.
const errM = dom.match(/<title>MSERR:([^<]*):END<\/title>/);
if (errM) { console.error(`✗ measurement script threw in-page: ${errM[1]}`); process.exit(2); }
const m = dom.match(/<title>MSB64:([A-Za-z0-9+/=]+):END<\/title>/);
if (!m) { console.error('✗ measurement script produced no result — is this a compose.mjs artifact with <body>…</body>?'); process.exit(2); }
const { pages } = JSON.parse(Buffer.from(m[1], 'base64').toString('utf8'));
if (!pages.length) { console.error('✗ no section.page pages found in the rendered artifact'); process.exit(2); }

const result = { pageWpx: pageW, pageHpx: pageH, pages };
if (jsonPath) { mkdirSync(dirname(jsonPath), { recursive: true }); writeFileSync(jsonPath, JSON.stringify(result, null, 2)); }

console.log(`section measurement — ${pages.length} page(s):`);
for (const p of pages) {
  const parts = p.sections
    .map((s) => {
      const slack = s.leafBottomPx != null ? Math.round(s.bottomPx - s.leafBottomPx) : 0;
      return `${s.type}/${s.variant} ${s.hPx}px${slack > 40 ? ` (${slack}px empty inside)` : ''}`;
    })
    .join(' + ');
  console.log(`  p${p.n}${p.label ? ` (${p.label})` : ''}: ${parts || (p.furniture ? `furniture:${p.furniture}` : 'no sections')}`);
}
if (jsonPath) console.log(`  wrote ${jsonPath}`);
