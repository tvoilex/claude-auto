// Geometry findings: the defects a fill RATIO cannot see.
//
// quality_check.mjs already fails a page under its own fill floor, and this reads THAT number
// rather than inventing a second one (see fillMin below) — a gate with two disagreeing
// definitions of "too empty" is worse than one. The job here is the different defect: a
// CONTIGUOUS hole. A 70%-full page with a four-inch gap in the middle passes the ratio and still
// looks broken, and an orphaned heading — a heading whose section holds nothing else on the page
// — reads as an authoring mistake at any fill.
import { readFileSync } from "node:fs";
import { QUALITY_CHECK_MJS } from "../config";
import { GAP_PX } from "../geometry";
import type { ArtifactPage } from "./artifact";
import type { Finding } from "./types";

/** measure_sections.mjs output. */
export interface SectionsJson {
  pageWpx: number;
  pageHpx: number;
  pages: {
    n: number;
    label: string | null;
    furniture: string | null;
    rectPx: number;
    padTopPx: number;
    padBottomPx: number;
    contentBottomPx: number;
    sections: { i: number; type: string; variant: string; hPx: number; topPx: number; bottomPx: number; leafBottomPx?: number }[];
  }[];
}

export interface QualityJson {
  pass: boolean;
  failures: string[];
  warnings: string[];
  pages: { n: number; label: string | null; furniture: string | null; sections: number; clipPx: number; fill: number; brokenImages: string[]; imageCount: number }[];
}

/**
 * The fill floor, read out of quality_check.mjs itself.
 *
 * The plan is explicit that validate_artifact must not invent a second "page too empty" number.
 * quality.json does not carry the constant, so this parses the one declaration in the script that
 * owns it. Parsing beats duplicating: if somebody retunes the gate, this follows, and if the
 * declaration ever moves the fallback is the value it had when this was written — with the source
 * recorded in the report either way, so a reader can tell which happened.
 */
export function readFillMin(): { value: number; source: string } {
  try {
    const src = readFileSync(QUALITY_CHECK_MJS, "utf8");
    const match = src.match(/const\s+FILL_MIN\s*=\s*([0-9.]+)\s*;/);
    if (match) return { value: Number(match[1]), source: "quality_check.mjs FILL_MIN" };
  } catch {
    /* fall through to the pinned default */
  }
  return { value: 0.45, source: "fallback (quality_check.mjs FILL_MIN not found)" };
}

/** Clip tolerance, same provenance: hairlines and shadow boxes poke a few px past the edge. */
export function readClipTol(): number {
  try {
    const src = readFileSync(QUALITY_CHECK_MJS, "utf8");
    const match = src.match(/const\s+CLIP_TOL\s*=\s*(\d+)\s*;/);
    if (match) return Number(match[1]);
  } catch {
    /* fall through */
  }
  return 6;
}

/**
 * How big a vertical gap has to be before it reads as a hole rather than rhythm.
 *
 * The page's own flex gap between sections is GAP_PX (34px), so anything near that is the design
 * working. 2.25in ≈ 216px is roughly six times that: unmistakably a hole on a letter page, while
 * still well under the four-inch case the plan calls out. Derived from GAP_PX so it tracks a
 * layout change instead of silently drifting from it.
 */
export const BLANK_RUN_PX = Math.round(GAP_PX * 6.35); // 216

export interface GeometryInput {
  quality: QualityJson;
  sections: SectionsJson | null;
  pages: ArtifactPage[];
}

export function auditGeometry({ quality, sections, pages }: GeometryInput): { findings: Finding[]; fills: number[] } {
  const findings: Finding[] = [];
  const { value: fillMin } = readFillMin();
  const clipTol = readClipTol();
  const fills: number[] = [];

  for (const page of quality.pages) {
    const where = `p${page.n}${page.label ? ` (${page.label})` : ""}`;
    const isFurniture = Boolean(page.furniture);
    if (!isFurniture && page.sections > 0) fills.push(+page.fill.toFixed(2));

    if (page.clipPx > clipTol) {
      findings.push({
        kind: "CLIPPED",
        severity: "hard",
        page: page.n,
        sectionIndex: null,
        sectionType: null,
        variant: null,
        detail: `${where}: content extends ${page.clipPx}px past the page bottom — invisible in print`,
        fix: "swap-variant",
        measured: { clipPx: page.clipPx, tolPx: clipTol },
      });
    }
    for (const src of page.brokenImages) {
      findings.push({
        kind: "BROKEN_IMAGE",
        severity: "hard",
        page: page.n,
        sectionIndex: null,
        sectionType: null,
        variant: null,
        detail: `${where}: image failed to load: ${src}`,
        fix: "none",
      });
    }
    if (page.sections === 0 && !isFurniture) {
      findings.push({
        kind: "EMPTY_PAGE",
        severity: "hard",
        page: page.n,
        sectionIndex: null,
        sectionType: null,
        variant: null,
        detail: `${where}: page has no sections`,
        fix: "move-section",
      });
    }
    if (page.sections > 0 && !isFurniture && page.fill < fillMin) {
      findings.push({
        kind: "UNDERFILLED",
        severity: "warn",
        page: page.n,
        sectionIndex: null,
        sectionType: null,
        variant: null,
        detail: `${where}: only ${(page.fill * 100).toFixed(0)}% full (floor ${(fillMin * 100).toFixed(0)}%) — reads as unfinished`,
        fix: "grow-section",
        measured: { fill: +page.fill.toFixed(3), fillMin },
      });
    }
  }

  // Contiguous blank runs need real geometry, which only measure_sections provides.
  if (sections) {
    for (const page of sections.pages) {
      if (page.furniture || !page.sections.length) continue;
      const where = `p${page.n}${page.label ? ` (${page.label})` : ""}`;
      const usableBottom = page.rectPx - page.padBottomPx;
      const ordered = [...page.sections].sort((a, b) => a.topPx - b.topPx);

      // Between consecutive sections.
      for (let i = 1; i < ordered.length; i += 1) {
        const gap = ordered[i]!.topPx - ordered[i - 1]!.bottomPx;
        if (gap > BLANK_RUN_PX) {
          findings.push({
            kind: "BLANK_RUN",
            severity: "hard",
            page: page.n,
            sectionIndex: ordered[i]!.i,
            sectionType: ordered[i]!.type,
            variant: ordered[i]!.variant,
            detail: `${where}: a ${Math.round(gap)}px (${(gap / 96).toFixed(1)}in) blank band between ${ordered[i - 1]!.type} and ${ordered[i]!.type} — the page reads as broken even where the fill ratio passes`,
            fix: "grow-section",
            measured: { gapPx: Math.round(gap), thresholdPx: BLANK_RUN_PX },
          });
        }
      }
      // Inside a section: the gap between its box and its deepest CONTENT leaf. Non-zero only for a
      // grown section, which is precisely the case a fill ratio and a box-gap scan both call full.
      for (const section of ordered) {
        if (section.leafBottomPx == null) continue;
        const inside = section.bottomPx - section.leafBottomPx;
        if (inside > BLANK_RUN_PX) {
          findings.push({
            kind: "BLANK_RUN",
            severity: "warn",
            page: page.n,
            sectionIndex: section.i,
            sectionType: section.type,
            variant: section.variant,
            detail: `${where}: the ${section.type} section's box runs ${Math.round(inside)}px (${(inside / 96).toFixed(1)}in) past its own content — it fills the page's height without filling the page`,
            fix: "swap-variant",
            measured: { insidePx: Math.round(inside), thresholdPx: BLANK_RUN_PX },
          });
        }
      }

      // Below the last section, down to where content may legitimately reach. Measured from the
      // deepest leaf when we have it, so a grown final section cannot hide the tail either.
      const last = ordered[ordered.length - 1]!;
      const tail = usableBottom - Math.min(last.bottomPx, last.leafBottomPx ?? last.bottomPx);
      if (tail > BLANK_RUN_PX) {
        findings.push({
          kind: "BLANK_RUN",
          severity: "warn",
          page: page.n,
          sectionIndex: last.i,
          sectionType: last.type,
          variant: last.variant,
          detail: `${where}: ${Math.round(tail)}px (${(tail / 96).toFixed(1)}in) of empty page below the last section (${last.type})`,
          fix: "grow-section",
          measured: { tailPx: Math.round(tail), thresholdPx: BLANK_RUN_PX },
        });
      }
    }
  }

  // Orphaned headings: a section that placed a heading and nothing else. The markers make this
  // exact rather than a squint — headings are counted separately from other filled slots.
  for (const page of pages) {
    if (page.furniture) continue;
    for (const section of page.sections) {
      if (section.headings.length && section.valueCount === section.headings.length) {
        findings.push({
          kind: "ORPHAN_HEAD",
          severity: "hard",
          page: page.page,
          sectionIndex: section.sectionIndex,
          sectionType: section.type,
          variant: section.variant,
          detail: `p${page.page}: the ${section.type} section shows only its heading ("${section.headings[0]}") — nothing was filled under it`,
          fix: "drop-lowvalue",
        });
      }
    }
  }

  return { findings, fills };
}
