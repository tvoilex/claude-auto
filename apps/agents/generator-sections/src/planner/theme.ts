// Document theme: a coherent visual stance the scorer nudges every pick toward. Derived
// from the DS (dark-token luminance, kit presence) + the seed — deterministic, and two
// properties on the same DS can still land different structure preferences.
import type { Kind, PlanContext, Theme } from "./types";

const fnv1a = (s: string): number => {
  let h = 0x811c9dc5;
  for (const c of s) {
    h ^= c.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
};

/** Relative luminance of the DS's --tpl-dark token (crude hex parse — the tokens string is
 * machine-written by lib-ds-map). Dark, saturated brands carry dark sections better. */
function darkTokenLuminance(tokens: string): number {
  const m = tokens.match(/--tpl-dark:\s*#([0-9a-f]{6})/i);
  if (!m) return 0.1;
  const hex = m[1]!;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

const STRUCTURE_PAIRS: string[][] = [
  ["rule-led", "grid"],
  ["card-led", "grid"],
  ["rule-led", "card-led"],
];

export function pickTheme(context: PlanContext, kind: Kind, seed: number): Theme {
  const luminance = darkTokenLuminance(context.brand.tokens);
  // Compact kinds have no room for dark fields; brochures with a proper dark brand token
  // budget one dark section beyond the cover.
  const compact = kind === "onepager" || kind === "leavebehind";
  const darkBudget = compact || kind === "flyer" ? 0 : luminance < 0.25 ? 1 : 0;
  const tone = darkBudget > 0 ? "dark-accented" : "light";
  const structures = STRUCTURE_PAIRS[seed % STRUCTURE_PAIRS.length]!;
  return {
    tone,
    structures,
    darkBudget,
    note: `${tone} theme, ${structures.join(" + ")} structures preferred, dark budget ${darkBudget}`,
  };
}

export { fnv1a };
