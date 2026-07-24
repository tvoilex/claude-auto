// lib-assets — deterministic design-system ASSET + ui_kit resolver, the asset/chrome twin of
// lib-ds-map's token mapping. A built DS package ships an `assets/` dir (brand logo + a reverse
// variant for dark grounds + a compact mark: cropped-c / pin / worldmark / wordmark) and one or
// more `ui_kits/<kind>/` document templates (a brochure kit is a React/JSX prototype — a design
// REFERENCE, not something to execute at compose time). Parsing/running the JSX would be slow,
// fragile, and CDN-dependent, so instead we distill the package into a small, machine-usable
// brand-CHROME profile: the logo/mark markup to place, whether a brochure kit exists, and a foot
// disclaimer line. compose.mjs layers that as page furniture (running footer + cover wordmark)
// around the swappable section content — the ui_kit's identity without its markup.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, basename } from 'node:path';

/** Read one SVG file into inline-able markup: drop the XML prolog/comments and strip the root
 *  width/height so CSS sizes it (viewBox stays, so it scales). Inlining the MARKUP (not a
 *  data: <img>) lets text-based brand logos render with the artifact's @font-face brand font —
 *  a data-URI <img> renders the SVG in isolation where that font isn't available. */
function readSvg(absPath) {
  let s = readFileSync(absPath, 'utf8').trim();
  s = s.replace(/<\?xml[\s\S]*?\?>/g, '').replace(/<!--[\s\S]*?-->/g, '').trim();
  const i = s.indexOf('<svg');
  if (i < 0) return null;
  s = s.slice(i).trim();
  // strip width/height on the ROOT tag only (first <svg …>)
  s = s.replace(/^<svg([^>]*)>/, (m, attrs) => `<svg${attrs.replace(/\s(width|height)="[^"]*"/g, '')}>`);
  return s;
}

const isSvg = (f) => /\.svg$/i.test(f);
const isRaster = (f) => /\.(png|jpe?g|webp|avif)$/i.test(f);
const isReverse = (f) => /reverse|reversed|-rev\b|inverse|-white\b|-light\b/i.test(f);
const MARK_RE = /worldmark|monogram|-mark\b|\bmark\b|-pin\b|\bpin\b|cropped|icon|symbol|glyph/i;

/** Pick the best file from a candidate list by a ranked list of preference predicates
 *  (earlier = better), then shortest name as the tiebreaker. */
function pickBest(files, preds) {
  const scored = files.map((f) => {
    let rank = preds.length;
    for (let i = 0; i < preds.length; i += 1) if (preds[i](f)) { rank = i; break; }
    return { f, rank, len: f.length };
  }).sort((a, b) => a.rank - b.rank || a.len - b.len);
  return scored.length ? scored[0].f : null;
}

/** Brand display name: manifest.namespace (upper) if short, else the DS folder minus
 *  "Design System". "CBRE Design System" → "CBRE"; "Savills Design System" → "Savills". */
function brandName(dsDir, manifest) {
  const folder = basename(dsDir).replace(/design system/i, '').trim();
  const ns = typeof manifest.namespace === 'string' ? manifest.namespace.trim() : '';
  if (folder) return folder;
  return ns ? ns.toUpperCase() : 'Brand';
}

/** Resolve a DS package's brand assets into inline SVG markup (+ any brand hero raster path).
 *  Returns null-valued fields when a variant is absent — callers fall back gracefully. */
export function resolveBrandAssets(dsDir) {
  const manifest = (() => {
    try { return JSON.parse(readFileSync(join(dsDir, '_ds_manifest.json'), 'utf8')); }
    catch { return {}; }
  })();
  const ns = (typeof manifest.namespace === 'string' ? manifest.namespace : '').toLowerCase();
  const assetsDir = join(dsDir, 'assets');
  const out = { brand: brandName(dsDir, manifest), logo: null, logoReverse: null, mark: null, markReverse: null, heroImage: null };
  if (!existsSync(assetsDir)) return out;
  const files = readdirSync(assetsDir).filter((f) => !f.startsWith('.'));
  const svgs = files.filter(isSvg);
  const nsHit = (f) => (ns ? f.toLowerCase().startsWith(ns) : false);

  // Primary logo: a non-reverse "*logo*" SVG; prefer one matching the DS namespace.
  const logos = svgs.filter((f) => /logo/i.test(f) && !isReverse(f) && !MARK_RE.test(f));
  const logoFile = pickBest(logos, [nsHit, () => true]) || pickBest(svgs.filter((f) => !isReverse(f) && !MARK_RE.test(f)), [nsHit, () => true]);
  // Reverse (light) logo for dark grounds / photo covers.
  const logoRevFile = pickBest(svgs.filter((f) => /logo/i.test(f) && isReverse(f)), [nsHit, () => true])
    || pickBest(svgs.filter((f) => isReverse(f) && !MARK_RE.test(f)), [nsHit, () => true]);
  // Compact brand mark (footer): worldmark / pin / monogram / cropped, non-reverse.
  const markFile = pickBest(svgs.filter((f) => MARK_RE.test(f) && !isReverse(f)), [nsHit, () => true]) || logoFile;
  const markRevFile = pickBest(svgs.filter((f) => MARK_RE.test(f) && isReverse(f)), [nsHit, () => true]) || logoRevFile;

  const read = (f) => (f ? readSvg(join(assetsDir, f)) : null);
  out.logo = read(logoFile);
  out.logoReverse = read(logoRevFile);
  out.mark = read(markFile);
  out.markReverse = read(markRevFile);

  // Brand imagery (rare): a raster in assets/ usable as a cover fallback when the record has
  // no photos. Returned as an absolute path; the caller decides whether/how to embed it.
  const raster = files.filter(isRaster).map((f) => join(assetsDir, f))[0] || null;
  out.heroImage = raster;
  return out;
}

/** True if this DS ships a brochure ui_kit (a document-template reference for the brochure form). */
export function hasBrochureKit(dsDir) {
  return existsSync(join(dsDir, 'ui_kits', 'brochure'));
}

const DEFAULT_DISCLAIMER = 'Information contained herein has been obtained from sources deemed reliable but is not guaranteed.';

/** Distill the DS package into the brand-chrome profile compose.mjs layers onto the artifact.
 *  Returns null when there's no usable logo/mark (so composition is unchanged for asset-less
 *  or absent design systems). opts.legal → the record's disclaimer (its first sentence becomes
 *  the foot line); opts.kind → document kind (a chrome-less kind like a bare one-pager may opt
 *  out later). The brochure ui_kit's convention (a reliability line at every page foot + a
 *  reversed wordmark on the cover) is honored when the kit is present. */
export function resolveBrandChrome(dsDir, opts = {}) {
  const assets = resolveBrandAssets(dsDir);
  const footerMark = assets.mark || assets.logo;
  if (!footerMark && !assets.logoReverse) return null; // no assets to place — no chrome
  const kit = hasBrochureKit(dsDir);
  // Foot disclaimer: only when the brochure kit's "disclaimer at every foot" convention applies.
  // Prefer the record's own legal text (first sentence, trimmed) over the generic reliability line.
  let disclaimer = null;
  if (kit) {
    const legal = (opts.legal || '').trim();
    const firstSentence = legal ? (legal.match(/^.*?[.!?](?=\s|$)/)?.[0] || legal).trim() : '';
    disclaimer = (firstSentence || DEFAULT_DISCLAIMER);
    if (disclaimer.length > 160) disclaimer = disclaimer.slice(0, 157).trimEnd() + '…';
  }
  return {
    brand: assets.brand,
    footerMarkSvg: footerMark || null,   // dark mark, for the light-page running foot
    headLogoSvg: assets.logo || footerMark || null, // full dark logo, for the kit-front cover header
    coverLogoSvg: assets.logoReverse || assets.markReverse || null, // reversed wordmark, for the photo cover / dark back cover
    disclaimer,                          // foot line (null → foot shows brand + page number only)
    pageNumbers: true,
    hasKit: kit,
  };
}
