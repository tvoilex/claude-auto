// quality_check <out.html> [--json out/quality.json] — the "does everything look good"
// check, SCRIPTED. Loads the artifact once in headless Chrome with an injected measurement
// script and evaluates, per page: clipping (any element's box extending past the page's
// bottom edge — .page is overflow:hidden, so that content is silently invisible in print),
// broken images (naturalWidth 0 after load), empty pages, and fill ratio (a page under
// ~45% full reads as unfinished). This replaces eyeballing every PNG: the render check's
// screenshots stay available for a human look, but PASS/FAIL comes from measurements.
//
// Output: a human-readable report + machine-readable quality.json:
//   { pass, failures: [..], warnings: [..], pages: [{n, sections, clipPx, fill, brokenImages}] }
// Exit codes: 0 pass (warnings allowed) · 1 hard failure · 2 usage/environment error.
import { existsSync, readFileSync, writeFileSync, unlinkSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, dirname, join, isAbsolute } from 'node:path';

const argv = process.argv.slice(2);
const jIdx = argv.indexOf('--json');
const jsonPath = jIdx >= 0 ? resolve(argv[jIdx + 1]) : null;
if (jIdx >= 0) argv.splice(jIdx, 2);
const htmlArg = argv[0];
if (!htmlArg) { console.error('usage: node scripts/quality_check.mjs <out.html> [--json out/quality.json]'); process.exit(2); }
const htmlPath = resolve(htmlArg);
if (!existsSync(htmlPath)) { console.error(`✗ not found: ${htmlPath}`); process.exit(2); }
const html = readFileSync(htmlPath, 'utf8');

// Same page-box parsing as render_check.mjs — correct for any @page size the plan chose.
const sizeMatch = html.match(/@page\{\s*size\s*:\s*([\d.]+[a-z%]*)\s+([\d.]+[a-z%]*)\s*;/i);
const PX_PER_UNIT = { in: 96, mm: 96 / 25.4, cm: 96 / 2.54, px: 1 };
const toPx = (dim, fb) => {
  const m = dim && dim.match(/^([\d.]+)([a-z%]*)$/i);
  if (!m) return fb;
  return Math.round(parseFloat(m[1]) * (PX_PER_UNIT[m[2].toLowerCase()] ?? 96));
};
const pageW = toPx(sizeMatch?.[1], 816);
const pageH = toPx(sizeMatch?.[2], 1056);

// Measurement runs in the page itself. Clipping is judged by element boxes vs the page's
// border box (layout is unaffected by overflow:hidden, so clipped content still has a rect
// below the page bottom). This is also bleed-safe: a bleed cover's media box lands exactly
// on the page edge, not past it.
//
// FILL is measured from CONTENT only: the brand chrome (.doc-foot pinned at the page
// bottom, .doc-head masthead, .cover-mark wordmark) is excluded from the fill scan —
// otherwise the running footer defines maxBottom on every chrome'd page and fill reads
// ~0.97 no matter how empty the page is, silently disabling the under-fill warning and
// the compact pass. Clipping still scans EVERY element (chrome included), so clip
// detection is unchanged. With chrome excluded, a genuinely full page measures ~0.85
// (top padding + reserved foot band are outside the content run) — the 0.45 floor and
// plan_repair's compact cap are calibrated against that honest scale.
const MEASURE = `<script>
// setTimeout, not requestAnimationFrame: under --virtual-time-budget headless dump-dom,
// rAF callbacks may never fire (no frames are produced), but timers always advance.
function __qcRun() {
  if (window.__qcDone) return;
  window.__qcDone = true;
  try {
    const pages = [...document.querySelectorAll('section.page')].map((p, i) => {
      const rect = p.getBoundingClientRect();
      let maxBottom = rect.top;     // every element → clipping
      let contentBottom = rect.top; // chrome excluded → fill
      for (const el of p.querySelectorAll('*')) {
        const b = el.getBoundingClientRect();
        if (b.height > 0 && b.bottom > maxBottom) maxBottom = b.bottom;
        if (b.height > 0 && b.bottom > contentBottom && !el.closest('.doc-foot,.doc-head,.cover-mark')) contentBottom = b.bottom;
      }
      const images = [...p.querySelectorAll('img')]
        .map((img) => ({ src: img.getAttribute('src'), ok: img.complete && img.naturalWidth > 0 }));
      return {
        n: i + 1,
        label: p.dataset.label || null,
        furniture: p.dataset.furniture || null,
        sections: p.querySelectorAll(':scope > [data-component]').length,
        clipPx: Math.round(Math.max(0, maxBottom - rect.bottom)),
        fill: rect.height ? Math.min(1, (contentBottom - rect.top) / rect.height) : 0,
        brokenImages: images.filter((im) => !im.ok).map((im) => im.src),
        imageCount: images.length,
      };
    });
    const payload = JSON.stringify({ pages });
    document.title = 'QCB64:' + btoa(unescape(encodeURIComponent(payload))) + ':END';
  } catch (err) {
    document.title = 'QCERR:' + String(err && err.message || err) + ':END';
  }
}
window.addEventListener('load', () => setTimeout(__qcRun, 50));
setTimeout(__qcRun, 6000); // fallback if load stalls — measures whatever has rendered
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

const tmpPath = join(dirname(htmlPath), `.quality_check_tmp_${process.pid}.html`);
writeFileSync(tmpPath, html.replace('</body>', `${MEASURE}</body>`));
let dom;
try {
  dom = execFileSync(chrome, [
    '--headless', '--disable-gpu', '--hide-scrollbars',
    '--virtual-time-budget=8000', '--timeout=25000',
    `--window-size=${pageW},${pageH + 100}`,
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
const errM = dom.match(/<title>QCERR:([^<]*):END<\/title>/);
if (errM) { console.error(`✗ measurement script threw in-page: ${errM[1]}`); process.exit(2); }
const m = dom.match(/<title>QCB64:([A-Za-z0-9+/=]+):END<\/title>/);
if (!m) { console.error('✗ measurement script produced no result — is this a compose.mjs artifact with <body>…</body>?'); process.exit(2); }
const { pages } = JSON.parse(Buffer.from(m[1], 'base64').toString('utf8'));

const CLIP_TOL = 6; // px of grace for hairlines/shadow boxes poking past the edge
const FILL_MIN = 0.45;
const failures = [];
const warnings = [];
if (!pages.length) failures.push('no section.page pages found in the rendered artifact');
for (const p of pages) {
  const where = `p${p.n}${p.label ? ` (${p.label})` : ''}`;
  if (p.clipPx > CLIP_TOL) failures.push(`${where}: content extends ${p.clipPx}px past the page bottom — clipped in print`);
  for (const src of p.brokenImages) {
    // Say WHERE the browser looked — a relative src that's broken is nearly always the
    // artifact having moved relative to the media, and the resolved path proves it instantly.
    let hint = '';
    if (src && !/^(https?:|data:)/i.test(src)) {
      const fsPath = decodeURIComponent(src);
      const abs = isAbsolute(fsPath) ? fsPath : join(dirname(htmlPath), fsPath);
      hint = existsSync(abs) ? ` (file exists at ${abs} — decode/format problem?)` : ` (resolved to ${abs} — not found on disk)`;
    }
    failures.push(`${where}: image failed to load: ${src}${hint}`);
  }
  // Furniture pages (v4's decorative back cover) legitimately carry zero swappable sections
  // and a deliberately sparse composition — clip and image checks above still apply to them.
  if (p.sections === 0 && !p.furniture) failures.push(`${where}: page has no sections`);
  if (p.fill < FILL_MIN && p.sections > 0 && !p.furniture) warnings.push(`${where}: only ${(p.fill * 100).toFixed(0)}% full — reads as unfinished (denser variant, merge with a neighbor, or more content)`);
}

const result = { pass: failures.length === 0, failures, warnings, pages };
if (jsonPath) { mkdirSync(dirname(jsonPath), { recursive: true }); writeFileSync(jsonPath, JSON.stringify(result, null, 2)); }

console.log(`quality check — ${pages.length} page(s):`);
for (const p of pages) {
  const flags = [
    p.clipPx > CLIP_TOL ? `CLIP +${p.clipPx}px` : null,
    p.brokenImages.length ? `${p.brokenImages.length} broken img` : null,
    p.fill < FILL_MIN ? `fill ${(p.fill * 100).toFixed(0)}%` : null,
  ].filter(Boolean).join(' · ');
  console.log(`  p${p.n}${p.label ? ` (${p.label})` : ''}: ${p.sections} section(s) · fill ${(p.fill * 100).toFixed(0)}% · ${p.imageCount} img${flags ? `  ⚠ ${flags}` : '  ✓'}`);
}
for (const w of warnings) console.log(`  ⚠ ${w}`);
for (const f of failures) console.error(`  ✗ ${f}`);
if (jsonPath) console.log(`  wrote ${jsonPath}`);
console.log(result.pass ? `PASS${warnings.length ? ` (${warnings.length} warning(s))` : ''}` : `FAIL: ${failures.length} problem(s)`);
process.exit(result.pass ? 0 : 1);
