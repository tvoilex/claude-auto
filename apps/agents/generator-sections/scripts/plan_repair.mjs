// plan_repair <plan.json> <quality.json> [-o plan.json] [--compact] — bounded, mechanical
// fix pass the pipeline runs around the quality gate.
//
// Default (clip-repair) mode, applied per failing page, one move per round:
//   • any section on the page has a DOWNSHIFT ladder entry → swap it IN PLACE to a
//     measured-shorter same-type variant (a photo beside copy is bounded by the copy
//     column; a filmstrip/triptych row is one photo tall — the ladders encode geometry
//     facts, not taste), re-trimming every `many` role to the new variant's real slot
//     capacity. In place, because it preserves the page's pairing — moving a section off
//     instead strands it on an airy page;
//   • else page has 2+ sections → move its LAST section onto a fresh page right after;
//   • else trim the section's `many` arrays by a third (keeping ≥2 entries);
//   • last resort: drop TRAILING SENTENCES from a long `one`-cardinality body, sized to the
//     measured overflow — a verbatim-subset cut (never a rewrite, never mid-sentence),
//     loudly reported so the plan author can restore prose by choosing a roomier variant.
//
// --compact mode (pipeline runs it ONCE after the gate passes with fill warnings): merge
// adjacent pages when the gate's own measured fills prove they share a sheet comfortably
// (sum ≤ 0.88, at least one under the 0.45 warning line, neither clipped, no bleed, never
// the cover). Purely measured — no height guessing, so no clip risk.
//
// Exits 0 when it changed the plan, 3 when it found nothing to do.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadLibrary } from './lib-core.mjs';

const argv = process.argv.slice(2);
const oIdx = argv.indexOf('-o');
const outPath = oIdx >= 0 ? resolve(argv[oIdx + 1]) : null;
if (oIdx >= 0) argv.splice(oIdx, 2);
const cIdx = argv.indexOf('--compact');
const compactMode = cIdx >= 0;
if (cIdx >= 0) argv.splice(cIdx, 1);
const [planArg, qualityArg] = argv;
if (!planArg || !qualityArg) {
  console.error('usage: node scripts/plan_repair.mjs <plan.json> <quality.json> [-o plan.json] [--compact]');
  process.exit(2);
}
const planPath = resolve(planArg);
const plan = JSON.parse(readFileSync(planPath, 'utf8'));
const quality = JSON.parse(readFileSync(qualityArg, 'utf8'));

const CLIP_TOL = 6;
const FILL_MIN = 0.45;

if (compactMode) {
  // Merge adjacent airy pages, walking from the back so splices don't shift the indices
  // still ahead of us; skip past a merged pair so each page merges at most once per pass.
  const qp = quality.pages || [];
  const hasBleed = (i) => (plan.pages[i]?.sections || []).some((s) => s.bleed);
  let merged = 0;
  for (let i = qp.length - 2; i >= 0; i--) {
    const a = qp[i];
    const b = qp[i + 1];
    if (!plan.pages[i] || !plan.pages[i + 1]) continue;
    if (plan.pages[i].label === 'Cover' || hasBleed(i) || hasBleed(i + 1)) continue;
    if (a.clipPx > CLIP_TOL || b.clipPx > CLIP_TOL) continue;
    if (a.fill >= FILL_MIN && b.fill >= FILL_MIN) continue;
    if (a.fill + b.fill > 0.88) continue;
    const movedTypes = plan.pages[i + 1].sections.map((s) => `${s.type}/${s.variant}`).join(' + ');
    plan.pages[i].sections.push(...plan.pages[i + 1].sections);
    plan.pages.splice(i + 1, 1);
    console.log(`p${a.n}+p${b.n}: measured fills ${(a.fill * 100).toFixed(0)}%+${(b.fill * 100).toFixed(0)}% share a sheet — merged ${movedTypes} up`);
    merged += 1;
    i -= 1;
  }
  if (!merged) { console.log('nothing to compact: no adjacent under-filled page pair fits together within the measured cap.'); process.exit(3); }
  writeFileSync(outPath || planPath, JSON.stringify(plan, null, 2));
  console.log(`wrote ${outPath || planPath}`);
  process.exit(0);
}

const clipped = (quality.pages || []).filter((p) => p.clipPx > CLIP_TOL);
if (!clipped.length) {
  console.log('nothing to repair: quality.json reports no clipped pages (broken images are path problems — compose.mjs prints the resolved paths).');
  process.exit(3);
}

// Library gives each variant's REAL per-role slot capacity, so a downshift re-trims content
// to what the new variant can actually hold (same mechanism as plan_auto's trimContent).
const { sections: defs } = loadLibrary();
const defByType = Object.fromEntries(defs.map((d) => [d.type, d]));
const variantOf = (type, id) => defByType[type]?.variants.find((v) => v.id === id);
const roleCount = (type, variantId, role) => {
  const v = variantOf(type, variantId);
  return v ? (v.template.match(new RegExp(`data-slot-role="${role.replace('.', '\\.')}"`, 'g')) || []).length : 0;
};
function retrim(type, variantId, content) {
  const out = {};
  for (const [role, value] of Object.entries(content || {})) {
    if (value == null || value === '' || (Array.isArray(value) && !value.length)) continue;
    const cap = roleCount(type, variantId, role);
    if (cap === 0) continue;
    out[role] = Array.isArray(value) ? value.slice(0, cap) : value;
  }
  return out;
}

// Downshift ladders — shorter same-type compositions, ordered. Geometry facts observed under
// the gate: stacked/centered media grows with the photo's natural height, side-by-side is
// bounded by the copy column; gallery rungs descend in photo capacity so the first rung whose
// capacity ≤ the photos on hand wins (a grid with pruned cells renders holes — avoid).
const DOWNSHIFT = {
  story: ['story-image-number'],
  gallery: ['gallery-filmstrip', 'gallery-triptych', 'gallery-showcase'],
};
const variantsInPlan = new Set();
for (const pg of plan.pages) for (const s of pg.sections) variantsInPlan.add(s.variant);

function downshift(sec) {
  const ladder = DOWNSHIFT[sec.type] || [];
  for (const rung of ladder) {
    if (rung === sec.variant || variantsInPlan.has(rung)) continue; // keep the no-variant-reuse rule
    if (!variantOf(sec.type, rung)) continue;
    if (sec.type === 'gallery') {
      const photos = (sec.content?.['media.photo'] || []).length;
      if (roleCount('gallery', rung, 'media.photo') > photos) continue; // would render holes
    }
    const from = sec.variant;
    sec.variant = rung;
    sec.content = retrim(sec.type, rung, sec.content);
    variantsInPlan.add(rung);
    return from;
  }
  return null;
}

// Verbatim-subset prose trim: drop whole trailing sentences from the longest long body,
// sized to the measured overflow (~28px per wrapped line of ~85 chars, padded 20%).
const SENT_SPLIT = /(?<=[.!?]["'”’)]?)\s+(?=["'“‘(]?[A-Z0-9])/;
function trimProse(sec, clipPx) {
  const candidates = Object.entries(sec.content || {})
    .filter(([role, v]) => /\.(body|quote)$/.test(role) && typeof v === 'string' && v.length >= 300)
    .sort((a, b) => b[1].length - a[1].length);
  if (!candidates.length) return null;
  const [role, text] = candidates[0];
  const sentences = text.split(SENT_SPLIT);
  const target = Math.ceil(clipPx / 28) * 85 * 1.2;
  let droppedChars = 0;
  let keep = sentences.length;
  while (keep > 2 && droppedChars < target) {
    keep -= 1;
    droppedChars += sentences[keep].length + 1;
  }
  if (keep === sentences.length) return null;
  const kept = sentences.slice(0, keep).join(' ');
  if (kept.length < 150) return null;
  sec.content[role] = kept;
  return { role, sentences: sentences.length - keep, chars: droppedChars };
}

let changed = false;
// Walk from the back so inserting pages doesn't shift indices we still need.
for (const { n, clipPx } of [...clipped].sort((a, b) => b.n - a.n)) {
  const page = plan.pages[n - 1];
  if (!page) continue;
  // First choice on ANY clipped page: downshift a ladder section in place — it keeps the
  // page's pairing, where moving a section off strands it alone on an airy page.
  let shifted = null;
  for (const s of page.sections) {
    const from = downshift(s);
    if (from) { shifted = { sec: s, from }; break; }
  }
  if (shifted) {
    console.log(`p${n}: clipped — downshifted ${shifted.sec.type}/${shifted.from} → ${shifted.sec.variant} in place (shorter same-type composition, content re-trimmed to its slots)`);
    changed = true;
    continue;
  }
  if (page.sections.length > 1) {
    const moved = page.sections.pop();
    plan.pages.splice(n, 0, { sections: [moved] });
    console.log(`p${n}: clipped — moved ${moved.type}/${moved.variant} to its own new page`);
    changed = true;
    continue;
  }
  const sec = page.sections[0];
  if (!sec) continue;
  let trimmed = 0;
  for (const [role, value] of Object.entries(sec.content || {})) {
    if (Array.isArray(value) && value.length > 2) {
      const keep = Math.max(2, Math.floor((value.length * 2) / 3));
      if (keep < value.length) { sec.content[role] = value.slice(0, keep); trimmed += value.length - keep; }
    }
  }
  if (trimmed) {
    console.log(`p${n}: clipped single ${sec.type}/${sec.variant} — trimmed ${trimmed} repeat entr${trimmed === 1 ? 'y' : 'ies'} across its many-roles`);
    changed = true;
    continue;
  }
  const cut = trimProse(sec, clipPx);
  if (cut) {
    console.log(`p${n}: clipped single ${sec.type}/${sec.variant} — dropped ${cut.sentences} trailing sentence(s) (~${cut.chars} chars) from ${cut.role} to fit the measured ${clipPx}px overflow (verbatim subset — restore by picking a roomier variant in the plan)`);
    changed = true;
  } else {
    console.log(`p${n}: clipped single ${sec.type}/${sec.variant} has nothing mechanically trimmable — needs a plan edit`);
  }
}

if (!changed) { console.error('✗ no mechanical repair applied — edit the plan by hand (shorter body, denser variant, drop a section).'); process.exit(3); }
writeFileSync(outPath || planPath, JSON.stringify(plan, null, 2));
console.log(`wrote ${outPath || planPath}`);
