// pipeline "<data hint|folder|data.json>" "<ds hint|path>" [--kind brochure|flyer|onepager|leavebehind]
//          [--out <dir>] [--plan <plan.json>] [--seed <n>] [--budget <seconds>] [--no-pngs]
//
// THE run. One command chains every stage of a v3 compose — each stage is its own script,
// this file only orchestrates, times, and reports:
//   normalize → plan_auto → compose → verify_artifact → quality_check (+ bounded auto-repair
//   via plan_repair, max 3 rounds) → render_check per-page PNGs.
// Everything lands in --out: data.json, plan.json, brochure.html, quality.json,
// check-p*.png, and pipeline.json (the timing/status report, machine-readable). Default (no
// --out): a per-run folder under the repo's shared artifacts/ dir, named `<record>--<ds>`.
//
// The pipeline self-enforces a wall-clock budget (default 120s). It should finish in well
// under 20s on a warm machine — if it ever reports over budget, that's a defect to fix in
// the scripts, not a reason to babysit stages by hand.
//
// --plan resumes from an edited plan (skips normalize/plan_auto): the one-fix loop is
//   edit <out>/plan.json → re-run with --plan <out>/plan.json → same checks, same report.
import { existsSync, readFileSync, writeFileSync, mkdirSync, copyFileSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve, join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveDataDir, resolveDsDir, REPO_ROOT } from './lib-intake.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const t0 = Date.now();

// ---- args ------------------------------------------------------------------------
const argv = process.argv.slice(2);
const flag = (name, hasValue = true) => {
  const i = argv.indexOf(name);
  if (i < 0) return undefined;
  const v = hasValue ? argv[i + 1] : true;
  argv.splice(i, hasValue ? 2 : 1);
  return v;
};
const kind = flag('--kind') || 'auto';
const planArg = flag('--plan');
const outFlag = flag('--out');
const seedArg = flag('--seed');
const frontArg = flag('--front');
const backArg = flag('--back');
const budgetS = Number(flag('--budget') || 120);
const noPngs = !!flag('--no-pngs', false);
const [dataArg, dsArg] = argv;
if (!planArg && (!dataArg || !dsArg)) {
  console.error('usage: node scripts/pipeline.mjs "<data hint|folder|data.json>" "<ds hint|path>" [--kind …] [--out dir] [--seed n] [--front kit|bleed|auto] [--back on|off|auto] [--budget 120] [--no-pngs]');
  console.error('       node scripts/pipeline.mjs --plan <out>/plan.json [--out dir]   (resume from an edited plan — no data/ds args needed; --out defaults to the plan\'s directory)');
  process.exit(2);
}

const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'x';

// Default --out: a folder under the repo's shared artifacts/ dir (gitignored, persists across
// tools — apps/api's generate-html tool uses the same directory), named `<record>--<ds>` so
// different data/DS combos never collide; `-v2`, `-v3`… appended if that name is already
// taken so a repeat run never silently overwrites a kept artifact.
function defaultOutDir() {
  const recordSlug = slugify((() => {
    const direct = resolve(dataArg);
    if (existsSync(direct) && statSync(direct).isFile()) return basename(direct).replace(/\.json$/i, '');
    try { return basename(resolveDataDir(dataArg)); } catch { return dataArg; }
  })());
  const dsSlug = slugify((() => {
    try { return basename(resolveDsDir(dsArg)); } catch { return dsArg; }
  })());
  const base = join(REPO_ROOT, 'artifacts', `${recordSlug}--${dsSlug}`);
  let dir = base;
  for (let v = 2; existsSync(dir); v += 1) dir = `${base}-v${v}`;
  return dir;
}

// On --plan resume, --out defaults to the PLAN's directory, not artifacts/<record>--<ds>: plan
// media srcs are relative to the artifact's location, so composing the same plan into a
// different directory silently breaks every image (compose.mjs also fail-fasts on that with
// resolved paths).
const outDir = resolve(outFlag || (planArg ? dirname(resolve(planArg)) : defaultOutDir()));
mkdirSync(outDir, { recursive: true });

const dataJson = join(outDir, 'data.json');
const planJson = join(outDir, 'plan.json');
const htmlOut = join(outDir, 'brochure.html');
const qualityJson = join(outDir, 'quality.json');

// ---- stage runner -------------------------------------------------------------------
const stages = [];
function run(name, script, args, { allowFail = false } = {}) {
  const s0 = Date.now();
  const r = spawnSync(process.execPath, [join(HERE, script), ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const secs = (Date.now() - s0) / 1000;
  const out = `${r.stdout || ''}${r.stderr || ''}`.trimEnd();
  if (out) console.log(out.split('\n').map((l) => `  ${l}`).join('\n'));
  const ok = r.status === 0;
  stages.push({ name, script, secs: +secs.toFixed(2), ok, exit: r.status });
  console.log(`  ── ${name}: ${ok ? '✓' : `✗ (exit ${r.status})`} in ${secs.toFixed(1)}s\n`);
  if (!ok && !allowFail) {
    finalReport(false, `${name} failed — see its output above`);
    process.exit(1);
  }
  return r;
}

function finalReport(pass, note = null) {
  const total = (Date.now() - t0) / 1000;
  const overBudget = total > budgetS;
  console.log('══ pipeline report ═══════════════════════════════════════');
  for (const s of stages) console.log(`  ${s.name.padEnd(12)} ${String(s.secs.toFixed(1) + 's').padStart(7)}  ${s.ok ? '✓' : '✗'}`);
  console.log(`  ${'TOTAL'.padEnd(12)} ${String(total.toFixed(1) + 's').padStart(7)}  budget ${budgetS}s ${overBudget ? '✗ OVER BUDGET — this is a pipeline defect, report it' : '✓'}`);
  console.log(`  result: ${pass ? 'PASS' : 'FAIL'}${note ? ` — ${note}` : ''}`);
  console.log(`  artifact: ${htmlOut}`);
  console.log(`  next: open the PNGs for a quick look · to adjust copy/variants edit ${planJson} and re-run with --plan ${planJson}`);
  writeFileSync(join(outDir, 'pipeline.json'), JSON.stringify({
    pass, note, totalSeconds: +total.toFixed(2), budgetSeconds: budgetS, overBudget,
    stages, out: { data: dataJson, plan: planJson, html: htmlOut, quality: qualityJson },
  }, null, 2));
}

// ---- the chain --------------------------------------------------------------------------
if (planArg) {
  const src = resolve(planArg);
  if (!existsSync(src)) { console.error(`✗ --plan not found: ${src}`); process.exit(2); }
  if (src !== planJson) copyFileSync(src, planJson);
  console.log(`resuming from plan: ${src}\n`);
} else {
  run('normalize', 'normalize.mjs', [dataArg, '-o', dataJson]);
  run('plan', 'plan_auto.mjs', [dataJson, '--ds', dsArg, '--kind', kind, '-o', planJson, '--html-dir', outDir,
    ...(seedArg !== undefined ? ['--seed', seedArg] : []),
    ...(frontArg ? ['--front', frontArg] : []),
    ...(backArg ? ['--back', backArg] : [])]);
}

run('compose', 'compose.mjs', [planJson, htmlOut]);
run('verify', 'verify_artifact.mjs', [htmlOut]);

// Quality gate with bounded auto-repair: mechanical fixes only (move / downshift variant /
// trim arrays / trailing-sentence prose cut), three rounds max — if the gate still fails,
// the report says exactly what's wrong and the fix is a plan edit.
let quality = run('quality', 'quality_check.mjs', [htmlOut, '--json', qualityJson], { allowFail: true });
let repairs = 0;
while (quality.status !== 0 && quality.status !== 2 && repairs < 3) {
  repairs += 1;
  const rep = run(`repair ${repairs}`, 'plan_repair.mjs', [planJson, qualityJson], { allowFail: true });
  if (rep.status !== 0) break; // nothing mechanically repairable — a human plan edit is needed
  run('compose', 'compose.mjs', [planJson, htmlOut]);
  run('verify', 'verify_artifact.mjs', [htmlOut]);
  quality = run('quality', 'quality_check.mjs', [htmlOut, '--json', qualityJson], { allowFail: true });
}

// Compact pass: when the gate passes but leaves airy pages, try ONE measured merge round —
// plan_repair --compact only fuses adjacent pages whose gate-measured fills prove they share
// a sheet. If the re-check somehow regresses, the passing plan is put back verbatim, so this
// pass can only improve the artifact, never break it.
if (quality.status === 0) {
  let q = null;
  try { q = JSON.parse(readFileSync(qualityJson, 'utf8')); } catch { /* no quality.json — skip */ }
  if (q && (q.pages || []).some((p) => p.fill < 0.45) && (q.pages || []).length > 1) {
    const planBefore = readFileSync(planJson, 'utf8');
    const compact = run('compact', 'plan_repair.mjs', [planJson, qualityJson, '--compact'], { allowFail: true });
    if (compact.status === 3) stages[stages.length - 1].ok = true; // "nothing to compact" is a no-op, not a defect
    if (compact.status === 0) {
      run('compose', 'compose.mjs', [planJson, htmlOut]);
      run('verify', 'verify_artifact.mjs', [htmlOut]);
      quality = run('quality', 'quality_check.mjs', [htmlOut, '--json', qualityJson], { allowFail: true });
      if (quality.status !== 0) {
        console.log('  compact round regressed the gate — reverting to the passing plan\n');
        writeFileSync(planJson, planBefore);
        run('compose', 'compose.mjs', [planJson, htmlOut]);
        run('verify', 'verify_artifact.mjs', [htmlOut]);
        quality = run('quality', 'quality_check.mjs', [htmlOut, '--json', qualityJson], { allowFail: true });
      }
    }
  }
}

if (!noPngs) run('pngs', 'render_check.mjs', [htmlOut, join(outDir, 'check')], { allowFail: true });

const pass = quality.status === 0;
finalReport(pass, pass ? (repairs ? `clean after ${repairs} auto-repair round(s)` : null)
  : 'quality gate failed after auto-repair — edit the plan (see quality.json) and re-run with --plan');
process.exit(pass ? 0 : 1);
