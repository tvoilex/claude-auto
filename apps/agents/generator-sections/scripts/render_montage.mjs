// render_montage — visual check that a type's variants render, and that a design system
// restyles them purely via --tpl-* tokens. Renders every variant twice (achromatic default
// tokens | a brand token set) into one self-contained HTML montage, then screenshots it with
// headless Chrome. Usage: node scripts/render_montage.mjs [type ...]   (default: all types)
import { writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import {
  loadLibrary, sampleContentFor, renderSection, DEFAULT_TOKENS, BRAND_TOKENS, LIBRARY_DIR,
} from './lib-core.mjs';
import { readFileSync } from 'node:fs';

const OUT = process.env.MONTAGE_OUT || process.cwd();
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const { sections, contractCss } = loadLibrary();
const sample = JSON.parse(readFileSync(join(LIBRARY_DIR, 'sample-data.json'), 'utf8'));
const want = process.argv.slice(2);
const types = want.length ? sections.filter((s) => want.includes(s.type)) : sections;

const column = (tokens, label, tone) => `
  <div class="col" style="${tone}">
    <div class="col-head">${label}</div>
    <style>${tokens.replace(':root', `.scope-${label.replace(/\\W/g, '')}`)}</style>
    <div class="scope-${label.replace(/\\W/g, '')}">
      ${types
        .flatMap((def) =>
          def.variants.map(
            (v) => `<div class="card">
              <div class="vlabel">${def.type} · ${v.id}</div>
              ${renderSection(def, v.id, `s-${def.type}-${v.id}`, sampleContentFor(def, sample))}
            </div>`,
          ),
        )
        .join('\n')}
    </div>
  </div>`;

const html = `<!doctype html><html><head><meta charset="utf8"><style>
  *{box-sizing:border-box}
  body{margin:0;font-family:ui-sans-serif,system-ui,sans-serif;background:#8a8a90}
  .grid{display:flex;gap:0}
  .col{flex:1;padding:22px;min-width:0}
  .col-head{font:600 13px ui-sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#fff;opacity:.85;margin-bottom:16px}
  .card{background:var(--tpl-page-bg,#fff);margin:0 0 18px;padding:28px 30px;box-shadow:0 2px 10px rgba(0,0,0,.18)}
  .vlabel{font:600 10px ui-monospace,monospace;letter-spacing:.05em;color:#a0a0a8;margin-bottom:14px;text-transform:uppercase}
  ${contractCss}
</style></head><body>
  <div class="grid">
    ${column(DEFAULT_TOKENS, 'Default tokens', 'background:#8a8a90')}
    ${column(BRAND_TOKENS, 'Brand tokens', 'background:#0d2b20')}
  </div>
</body></html>`;

const tag = want.length ? want.join('-') : 'all';
const htmlPath = join(OUT, `montage-${tag}.html`);
const pngPath = join(OUT, `montage-${tag}.png`);
writeFileSync(htmlPath, html);

const child = spawn(
  CHROME,
  ['--headless', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    '--window-size=1440,2200', `--screenshot=${pngPath}`, `file://${htmlPath}`],
  { stdio: 'ignore', detached: false },
);
child.on('exit', (code) => {
  console.log(`montage html: ${htmlPath}`);
  console.log(`montage png : ${pngPath} (chrome exit ${code})`);
});
