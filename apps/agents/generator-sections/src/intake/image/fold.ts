// The image lane's fold: collapse near-identical frames and rank what is left per role.
//
// Different job from the text fold. There are no cross-file "conflicts" between photographs — two
// shots of the same lobby are not a disagreement, they are a duplicate. So this dedupes on the
// signature the vision call produced and then ORDERS the survivors for each role a layout can ask
// for, which is what lets variant choice prefer a crop-safe landscape shot for a bleed hero.
import type { ImageFacet } from "../types";

export interface ImageFoldResult {
  facets: ImageFacet[];
  /** Role → paths, best first. The planner's image handling reads this order. */
  ranked: Record<string, string[]>;
  dropped: { path: string; because: string }[];
}

/** Roles a brochure asks for, in the order the planner consumes them. */
const ROLES = ["hero", "gallery", "map", "floorplan", "logo", "portrait"] as const;

export function foldImages(facets: ImageFacet[]): ImageFoldResult {
  const dropped: { path: string; because: string }[] = [];
  const kept: ImageFacet[] = [];
  const seen = new Map<string, ImageFacet>();

  for (const facet of facets) {
    if (facet.suitability.includes("unusable")) {
      dropped.push({ path: facet.path, because: "the shot is unusable (blurred, broken or not of the property)" });
      continue;
    }
    const key = facet.dedupeKey.trim().toLowerCase();
    const existing = seen.get(key);
    if (!existing) {
      seen.set(key, facet);
      kept.push(facet);
      continue;
    }
    // Keep the better of the two near-identical frames: crop-safety first (it unlocks a bleed
    // cover), then confidence.
    const better = (a: ImageFacet, b: ImageFacet) => (a.cropSafe !== b.cropSafe ? a.cropSafe : a.confidence >= b.confidence);
    if (better(facet, existing)) {
      kept[kept.indexOf(existing)] = facet;
      seen.set(key, facet);
      dropped.push({ path: existing.path, because: `near-identical to ${facet.path}` });
    } else {
      dropped.push({ path: facet.path, because: `near-identical to ${existing.path}` });
    }
  }

  const ranked: Record<string, string[]> = {};
  for (const role of ROLES) {
    const candidates = kept.filter((f) => f.suitability.includes(role));
    candidates.sort((a, b) => {
      // A hero wants crop-safe and landscape; every other role just wants the confident one.
      if (role === "hero") {
        if (a.cropSafe !== b.cropSafe) return a.cropSafe ? -1 : 1;
        const land = (f: ImageFacet) => (f.orientation === "landscape" ? 0 : 1);
        if (land(a) !== land(b)) return land(a) - land(b);
      }
      return b.confidence - a.confidence;
    });
    if (candidates.length) ranked[role] = candidates.map((f) => f.path);
  }

  return { facets: kept, ranked, dropped };
}
