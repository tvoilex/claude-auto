/** Mirrors compose.mjs's BLEED_CAPABLE set — a bleed section must be alone on its page and
 * fills the whole physical sheet (no height model applies; it IS the page). */
export const BLEED_CAPABLE = new Set([
  "hero/hero-cover",
  "hero/hero-glass-data",
  "hero/hero-duotone",
  "map/map-full",
  "story/story-cinematic",
]);

/** Kit-front photo-TOP hero pool — compose.mjs's .page.kit-cover CSS couples to exactly
 * these (their media boxes drop aspect-ratio and grow to the kit's ~55% photo proportion). */
export const KIT_FRONT_HEROES = ["hero-stat", "hero-spotlight", "hero-band"] as const;
