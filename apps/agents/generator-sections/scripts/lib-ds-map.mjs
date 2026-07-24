// lib-ds-map — deterministic design-system -> --tpl-* token mapping. A built DS package
// (design-system-from-pdf's output) exposes a semantic role layer on top of its raw brand
// swatches: --fg-1/2/3/inverse, --bg-1/2/3/dark/brand, --accent-primary/secondary/rule,
// --border-subtle/strong. That layer already answers "which color is body ink, which is
// the brand's dominant surface, which is the spark accent" — this module resolves it into
// the --tpl-* skeleton compose.mjs's brand.tokens expects, so filling the brand block stops
// being a per-run by-hand lookup against a heuristics table (SKILL.md used to ask an agent
// to eyeball hex codes and guess; two historical runs against the same JLL system picked
// different heading colors for exactly that reason).
//
// Where the DS's own structure genuinely underdetermines the answer (a missing token, a
// plausible alternate heading), computeMapping() still emits a value — never a blank
// skeleton — but records a short note so it can be sanity-checked, not re-derived.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Used only when a DS is missing a semantic role token outright (a "thin" package — see
// references/reading-a-design-system.md §4). Matches lib-core.mjs's DEFAULT_TOKENS so a
// thin DS degrades to the same neutral baseline the compose pipeline already falls back to.
const FALLBACK = {
  ink: '#1c1c22', muted: '#6b6b76', surface: '#f4f4f5', surface2: '#ececee',
  line: '#dcdce0', dark: '#17171b', white: '#ffffff', radius: '0px',
  fontBody: 'ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif',
};

function loadTokenMap(dsDir) {
  const manifest = JSON.parse(readFileSync(join(dsDir, '_ds_manifest.json'), 'utf8'));
  const map = new Map();
  for (const t of manifest.tokens || []) {
    if (t?.name) map.set(t.name, t.value);
  }
  return map;
}

function resolveVar(map, raw, depth = 0) {
  if (raw == null || depth > 8) return raw;
  const m = /^var\(\s*(--[\w-]+)\s*(?:,\s*(.+))?\)$/.exec(String(raw).trim());
  if (!m) return raw;
  const [, name, fallback] = m;
  if (map.has(name)) return resolveVar(map, map.get(name), depth + 1);
  return fallback ? fallback.trim() : raw;
}

function parseColor(value) {
  if (typeof value !== 'string') return null;
  const v = value.trim();
  let m = /^#([0-9a-f]{6})$/i.exec(v);
  if (m) { const n = m[1]; return [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255); }
  m = /^#([0-9a-f]{3})$/i.exec(v);
  if (m) return [...m[1]].map((c) => parseInt(c + c, 16) / 255);
  m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(v);
  if (m) return [1, 2, 3].map((i) => Number(m[i]) / 255);
  return null;
}

function relLuminance([r, g, b]) {
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

const contrast = (l1, l2) => { const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1]; return (hi + 0.05) / (lo + 0.05); };

function rgbToHsl([r, g, b]) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: h * 60, s, l };
}

const hueDist = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

// Which of two ink candidates actually reads on this background — the same eyeball check a
// designer runs, done as a WCAG contrast ratio instead of a fixed "light accent -> dark ink"
// cutoff (a cutoff picks the wrong ink right around common brand-accent luminances).
function pickInk(bgResolved, darkResolved, whiteResolved) {
  const bg = parseColor(bgResolved);
  if (!bg) return { value: whiteResolved, reason: 'unparseable background — defaulted to white' };
  const bgLum = relLuminance(bg);
  const dark = parseColor(darkResolved);
  const cWhite = contrast(1, bgLum);
  const cDark = dark ? contrast(relLuminance(dark), bgLum) : 0;
  return cDark > cWhite
    ? { value: darkResolved, reason: `dark ink wins, ${cDark.toFixed(1)}:1 vs ${cWhite.toFixed(1)}:1 for white` }
    : { value: whiteResolved, reason: `white wins, ${cWhite.toFixed(1)}:1 contrast` };
}

export function computeMapping(dsDir) {
  const map = loadTokenMap(dsDir);
  const notes = [];
  const resolve = (name) => (map.has(name) ? resolveVar(map, map.get(name)) : null);
  const get = (name, fallback) => {
    const v = resolve(name);
    if (v != null) return v;
    notes.push(`no ${name} on this DS — used a neutral default (${fallback}); thin package, see references/reading-a-design-system.md §4.`);
    return fallback;
  };

  // ---- neutrals -------------------------------------------------------------------
  const ink = get('--fg-1', FALLBACK.ink);
  const mutedSrc = map.has('--fg-2') ? '--fg-2' : (map.has('--fg-3') ? '--fg-3 (no --fg-2)' : 'fallback');
  const muted = resolve('--fg-2') ?? resolve('--fg-3') ?? FALLBACK.muted;
  const white = get('--fg-inverse', FALLBACK.white);
  const surface = get('--bg-2', FALLBACK.surface);
  const pageBg = get('--bg-1', FALLBACK.white);
  const dark = get('--bg-dark', FALLBACK.dark);
  const line = get('--border-subtle', FALLBACK.line);

  // surface-2: default to --bg-3, but prefer any other --bg-* tint that's a closer hue
  // match to bg-2 and reads as "neutral" (low saturation) — a DS's own second tint (a warm
  // cream-soft beside a cream bg-2) stays tonally coherent where a generically cooler/
  // greyer bg-3 (same slot name, different hue family) would clash.
  let surface2 = resolve('--bg-3') ?? surface;
  let surface2Source = map.has('--bg-3') ? '--bg-3' : 'bg-2 (no --bg-3)';
  const surfaceRgb = parseColor(surface);
  if (surfaceRgb) {
    const base = rgbToHsl(surfaceRgb);
    if (base.s > 0.05) {
      const surface2Rgb = parseColor(surface2);
      let bestDist = surface2Rgb ? hueDist(base.h, rgbToHsl(surface2Rgb).h) : Infinity;
      for (const [name, raw] of map) {
        if (!name.startsWith('--bg-') || ['--bg-1', '--bg-2', '--bg-3', '--bg-dark', '--bg-brand'].includes(name)) continue;
        const resolved = resolveVar(map, raw);
        const rgb = parseColor(resolved);
        if (!rgb) continue;
        const hsl = rgbToHsl(rgb);
        if (hsl.s > 0.4) continue; // too saturated to read as a neutral tint (likely a signature color reused as a bg)
        const dist = hueDist(base.h, hsl.h);
        if (dist < bestDist) { bestDist = dist; surface2 = resolved; surface2Source = name; }
      }
    }
  }

  // ---- heading + accent -------------------------------------------------------------
  const hasBrand = map.has('--bg-brand');
  const heading = hasBrand ? get('--bg-brand', ink) : ink;
  const headingSource = hasBrand ? '--bg-brand' : '--fg-1 (no --bg-brand on this DS)';
  if (hasBrand) {
    const altInk = resolve('--fg-1');
    if (altInk && altInk !== heading) {
      notes.push(`--tpl-heading defaulted to --bg-brand (${heading}); this DS's --fg-1 ink (${altInk}) is a valid quieter alternative if ${heading} reads too loud for this piece.`);
    }
  }

  // Prefer a genuinely distinct secondary/rule accent over the primary when the primary
  // just duplicates the heading color (a brand's "primary" accent is often its one hero
  // color, already spoken for by --tpl-heading) — validated against every DS in this repo's
  // library, including one (no --bg-brand) where --accent-primary alone would have been the
  // heading's own hue family and the real "spark" only shows up as --accent-secondary.
  const ACCENT_PRIORITY = ['--accent-secondary', '--accent-primary', '--accent-rule'];
  let accent = heading;
  let accentSource = `${headingSource} (reused — single-color brand)`;
  for (const name of ACCENT_PRIORITY) {
    if (!map.has(name)) continue;
    const resolved = resolveVar(map, map.get(name));
    if (resolved !== heading) { accent = resolved; accentSource = name; break; }
  }

  // A second, supporting accent for the two-accent layouts imported July 2026 (accent leads,
  // accent-2 supports). Next distinct color in the same priority order; a brand without one
  // mirrors --tpl-accent so single-accent systems stay single-accent.
  let accent2 = accent;
  let accent2Source = `${accentSource} (reused — no distinct secondary accent)`;
  for (const name of ACCENT_PRIORITY) {
    if (!map.has(name)) continue;
    const resolved = resolveVar(map, map.get(name));
    if (resolved !== heading && resolved !== accent) { accent2 = resolved; accent2Source = name; break; }
  }

  const accentInk = pickInk(accent, ink, white);
  const accent2Ink = pickInk(accent2, ink, white);
  const darkInk = pickInk(dark, ink, white);

  // ---- radius ---------------------------------------------------------------------
  let radius = resolve('--radius-0');
  if (radius == null) { radius = FALLBACK.radius; notes.push(`no --radius-0 on this DS — defaulted to ${FALLBACK.radius}.`); }
  else if (/^0$/.test(String(radius).trim())) radius = '0px';

  // ---- fonts ------------------------------------------------------------------------
  const fontBody = get('--font-body', FALLBACK.fontBody);
  const fontDisplay = resolve('--font-display') ?? fontBody;
  const fontMono = resolve('--font-mono') ?? fontBody;

  const tokens = {
    '--tpl-heading': heading, '--tpl-accent': accent, '--tpl-accent-ink': accentInk.value,
    '--tpl-accent-2': accent2, '--tpl-accent-2-ink': accent2Ink.value,
    '--tpl-ink': ink, '--tpl-muted': muted,
    '--tpl-surface': surface, '--tpl-surface-2': surface2, '--tpl-line': line,
    '--tpl-dark': dark, '--tpl-dark-ink': darkInk.value, '--tpl-page-bg': pageBg,
    '--tpl-radius': radius, '--tpl-space': '24px',
    '--tpl-font-body': fontBody, '--tpl-font-display': fontDisplay, '--tpl-font-mono': fontMono,
  };
  const sources = {
    '--tpl-heading': headingSource, '--tpl-accent': accentSource, '--tpl-accent-ink': accentInk.reason,
    '--tpl-accent-2': accent2Source, '--tpl-accent-2-ink': accent2Ink.reason,
    '--tpl-ink': '--fg-1', '--tpl-muted': mutedSrc,
    '--tpl-surface': '--bg-2', '--tpl-surface-2': surface2Source, '--tpl-line': '--border-subtle',
    '--tpl-dark': '--bg-dark', '--tpl-dark-ink': darkInk.reason, '--tpl-page-bg': '--bg-1',
    '--tpl-radius': '--radius-0', '--tpl-space': 'fixed layout constant (not brand-derived)',
    '--tpl-font-body': '--font-body', '--tpl-font-display': map.has('--font-display') ? '--font-display' : '--font-body (no --font-display)',
    '--tpl-font-mono': map.has('--font-mono') ? '--font-mono' : '--font-body (no --font-mono)',
  };
  const css = ':root{' + Object.entries(tokens).map(([k, v]) => `${k}:${v};`).join('') + '}';
  return { tokens, sources, notes, css };
}

export function printMapping(dsDir) {
  const { tokens, sources, notes, css } = computeMapping(dsDir);
  console.log(`\n==== --tpl-* MAPPING — ${dsDir} ====`);
  for (const [k, v] of Object.entries(tokens)) {
    console.log(`  ${k.padEnd(20)} ${String(v).padEnd(58)} <- ${sources[k]}`);
  }
  console.log('\nbrand.tokens (paste into plan.json verbatim):');
  console.log(`  ${css}`);
  if (notes.length) {
    console.log('\nreview before using (not silent guesses — the DS underdetermined these):');
    for (const n of notes) console.log(`  - ${n}`);
  }
}
