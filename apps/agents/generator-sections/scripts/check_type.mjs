// check_type <type> — isolated verify + render for ONE section type. Loads only
// library/sections/<type>/ (never other types), so many authors can work in parallel
// without racing on the shared catalog. Prints PASS/FAIL and writes a montage PNG.
// Usage: node scripts/check_type.mjs facts
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import {
  loadSection, SECTIONS_DIR, SKILL_DIR, LIBRARY_DIR,
  sampleContentFor, renderSection, DEFAULT_TOKENS, BRAND_TOKENS,
} from './lib-core.mjs';

const type = process.argv[2];
if (!type) { console.error('usage: node scripts/check_type.mjs <type>'); process.exit(2); }

const requireFromWeb = createRequire(join(SKILL_DIR, '../../../apps/web/package.json'));
const { JSDOM } = requireFromWeb('jsdom');
const parse = (html) => new JSDOM(`<!doctype html><body>${html}</body>`).window.document.body;

const { def } = loadSection(type);
const cssPath = join(SECTIONS_DIR, type, 'styles.css');
const css = existsSync(cssPath) ? readFileSync(cssPath, 'utf8') : '';
const roleKind = Object.fromEntries(def.slots.map((s) => [s.role, s.kind]));
const declared = new Set(def.slots.map((s) => s.role));
const required = def.slots.filter((s) => s.required).map((s) => s.role);

let fails = 0;
const fail = (m) => { console.error(`  ✗ ${m}`); fails += 1; };

if (def.variants.length < 2) fail(`only ${def.variants.length} variant(s); need >=2`);
if (!def.variants.some((v) => v.id === def.defaultVariant)) fail(`defaultVariant "${def.defaultVariant}" not a real variant`);
if (!css.includes(`[data-component="${type}"]`)) fail(`styles.css must scope rules to [data-component="${type}"]`);

for (const v of def.variants) {
  const markers = [...parse(v.template).querySelectorAll('[data-slot-role]')];
  const counts = {};
  for (const el of markers) {
    const role = el.getAttribute('data-slot-role');
    const kind = el.getAttribute('data-kind');
    counts[role] = (counts[role] || 0) + 1;
    if (!declared.has(role)) fail(`${v.id}: role "${role}" not declared in slots`);
    if (kind !== roleKind[role]) fail(`${v.id}: "${role}" data-kind="${kind}" != declared "${roleKind[role]}"`);
  }
  for (const r of required) if (!counts[r]) fail(`${v.id}: required role "${r}" missing`);
  if (!v.preview.includes('<svg')) fail(`${v.id}: missing preview .svg`);
  if (!/data-slot-role/.test(v.template)) fail(`${v.id}: template has no slot markers`);
}

const sample = JSON.parse(readFileSync(join(LIBRARY_DIR, 'sample-data.json'), 'utf8'));
const OUT = process.env.MONTAGE_OUT || tmpdir();
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const col = (tokens, label, tone) => `<div class="col" style="${tone}"><div class="ch">${label}</div>
  <style>${tokens.replace(':root', `.sc${label.replace(/\\W/g, '')}`)}</style>
  <div class="sc${label.replace(/\\W/g, '')}">${def.variants
    .map((v) => `<div class="card"><div class="vl">${type} · ${v.id}</div>${renderSection(def, v.id, `s-${v.id}`, sampleContentFor(def, sample))}</div>`)
    .join('')}</div></div>`;
const html = `<!doctype html><meta charset=utf8><style>*{box-sizing:border-box}body{margin:0;font-family:ui-sans-serif,system-ui,sans-serif}
  .grid{display:flex}.col{flex:1;padding:22px;min-width:0}.ch{font:600 12px ui-sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#fff;opacity:.85;margin-bottom:14px}
  .card{background:var(--tpl-page-bg,#fff);margin:0 0 18px;padding:28px 30px;box-shadow:0 2px 10px rgba(0,0,0,.18)}
  .vl{font:600 10px ui-monospace,monospace;color:#a0a0a8;margin-bottom:14px;text-transform:uppercase}
  ${css}</style><div class="grid">${col(DEFAULT_TOKENS, 'Default', 'background:#8a8a90')}${col(BRAND_TOKENS, 'Brand', 'background:#0d2b20')}</div>`;
const htmlPath = join(OUT, `montage-${type}.html`);
const pngPath = join(OUT, `montage-${type}.png`);
writeFileSync(htmlPath, html);
spawn(CHROME, ['--headless', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
  '--virtual-time-budget=6000', '--window-size=1440,2400', `--screenshot=${pngPath}`, `file://${htmlPath}`],
  { stdio: 'ignore' }).on('exit', () => {
  console.log(fails ? `\nFAIL: ${fails} problem(s) in "${type}".` : `\nPASS: "${type}" — ${def.variants.length} variants, invariants OK.`);
  console.log(`montage: ${pngPath}`);
  if (fails) process.exitCode = 1;
});
