// Synthetic content for calibration renders — a volume-parameterized port of lib-core.mjs's
// ROLE_SAMPLE idea, self-contained so tests can fabricate exact volumes. All values are
// deterministic; images are data-URI SVG placeholders (compose.mjs's media existence check
// skips data:, and naturalWidth stays > 0 for the quality gate).
import type { SectionDef, Variant } from "../catalog";
import { variantRoles } from "../catalog";

/** 1600×1000 neutral placeholder — realistic landscape intrinsic ratio for photo boxes. */
export const PLACEHOLDER_IMG =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1600' height='1000'%3E%3Crect width='1600' height='1000' fill='%23c9ccd1'/%3E%3C/svg%3E";

/** Deterministic prose of ~`chars` characters, ending on a sentence boundary. */
export function prose(chars: number): string {
  const bank =
    "The property anchors a established commercial corridor with direct arterial access. " +
    "Recent capital improvements include modernized systems and refreshed common areas. " +
    "Tenants benefit from abundant surface parking and flexible suite configurations. " +
    "The surrounding trade area supports a deep daytime employment base and steady demand. ";
  let out = "";
  while (out.length < chars) out += bank;
  const cut = out.slice(0, chars);
  const lastStop = cut.lastIndexOf(". ");
  return lastStop > chars * 0.6 ? cut.slice(0, lastStop + 1) : cut.trimEnd();
}

const many = (n: number, fn: (i: number) => string) => Array.from({ length: n }, (_, i) => fn(i));

/** Per-role generators. `n` = item count for many-roles; `proseChars` sizes body/quote text. */
function roleValue(role: string, kind: string, n: number, proseChars: number): unknown {
  if (kind === "image") return PLACEHOLDER_IMG;
  switch (role) {
    case "copy.eyebrow":
      return "Property Overview";
    case "copy.heading":
      return "Calibration Sample Property";
    case "copy.subhead":
      return "2400 Commerce Street, Dallas, TX 75201";
    case "copy.body":
      return prose(proseChars);
    case "copy.quote":
      return prose(Math.min(proseChars, 220));
    case "copy.byline":
      return "Jordan Reyes, Senior Vice President";
    case "cta.label":
      return "View the Full Listing";
    case "cta.line":
      return "example.com/listings/calibration-sample";
    case "legal.text":
      return prose(420);
    case "brand.logo":
      return null;
    case "media.caption":
      return "Building exterior along the main frontage";
  }
  const family = role.split(".")[0]!;
  const field = role.split(".")[1]!;
  const GEN: Record<string, Record<string, (i: number) => string>> = {
    fact: { label: (i) => ["Total Building Area", "Year Built", "Parking Ratio", "Floors", "Tenancy", "Zoning", "Building Status", "Land Use", "Max Contiguous", "Available Direct", "Property Sub Type", "Average Rent"][i % 12]!, value: (i) => ["128,400 SF", "1998", "4.0 / 1,000 SF", "6", "Multi-Tenant", "CO-2", "Existing", "Office", "24,600 SF", "39,879 SF", "Office Building", "$24.50 PSF"][i % 12]! },
    metric: { value: (i) => ["128,400 SF", "1998", "4.0/1000", "98%"][i % 4]!, label: (i) => ["Total Area", "Year Built", "Parking", "Leased"][i % 4]! },
    highlight: { title: (i) => `Corridor Advantage ${i + 1}`, body: () => "Direct access to the regional employment core within minutes." },
    amenity: { name: (i) => ["Conference Center", "Fitness Facility", "Structured Parking", "On-Site Deli", "Tenant Lounge", "EV Charging", "Bike Storage", "Outdoor Terrace", "24/7 Security", "Property Management", "Shuttle Service", "Rooftop Deck"][i % 12]!, body: () => "Available to all tenants." },
    step: { title: (i) => `Step ${i + 1}`, body: () => "A short description of this stage of the process." },
    milestone: { year: (i) => String(1996 + i * 4), label: (i) => `Milestone ${i + 1}`, body: () => "Capital improvement completed." },
    poi: { place: (i) => ["Downtown Core", "International Airport", "Rail Station", "Retail District", "University Campus", "Medical Center", "Convention Center", "Interstate Ramp"][i % 8]!, time: (i) => `${4 + i * 3} min` },
    suite: { name: (i) => `Suite ${100 + i * 10}`, area: (i) => `${(2400 + i * 850).toLocaleString("en-US")} SF`, rent: () => "$24.50 PSF", status: (i) => (i % 3 === 0 ? "Available Now" : i % 3 === 1 ? "30 Days" : "Q3 2026") },
    line: { label: (i) => ["Base Rental Income", "Operating Expenses", "Net Operating Income", "Real Estate Taxes", "Insurance", "Utilities", "Management Fee", "Reserves"][i % 8]!, value: (i) => `$${(184 + i * 61).toLocaleString("en-US")},000`, note: (i) => ["$14.20 PSF", "3.1% of EGI", "5.9% cap", "$2.84 PSF", "$0.31 PSF", "$1.92 PSF", "3.0% of EGI", "$0.10 PSF"][i % 8]! },
    tenant: { name: (i) => ["Meridian Health Partners", "Crestline Financial", "Atlas Logistics Group", "Northgate Legal", "Vector Design Co", "Summit Analytics"][i % 6]!, area: (i) => `${(6200 + i * 1400).toLocaleString("en-US")} SF`, note: () => "Through 2029" },
    toc: { label: (i) => ["Executive Summary", "Property Overview", "Financial Analysis", "Market Overview", "Tenancy", "Location", "Gallery", "Contacts"][i % 8]!, page: (i) => String(i + 2) },
    contact: { name: (i) => ["Jordan Reyes", "Casey Morgan", "Riley Bennett", "Avery Collins"][i % 4]!, title: (i) => ["Senior Vice President", "Vice President", "Associate", "Director"][i % 4]!, phone: (i) => `+1 214 555 01${String(10 + i)}`, email: (i) => ["jordan.reyes", "casey.morgan", "riley.bennett", "avery.collins"][i % 4]! + "@example.com" },
  };
  const gen = GEN[family]?.[field];
  if (!gen) return `Sample ${field}`;
  return many(n, gen);
}

export interface SynthVolumes {
  /** Item count applied to every many-role family present in the variant. */
  items: number;
  proseChars: number;
}

/** Build a content object for one variant at the given volumes, honoring slot cardinality
 * (many → array of `items`, one → scalar) exactly as lib-core's instantiate expects. */
export function synthContent(def: SectionDef, variant: Variant, volumes: SynthVolumes): Record<string, unknown> {
  const cardOf = Object.fromEntries(def.slots.map((s) => [s.role, s.cardinality]));
  const kindOf = Object.fromEntries(def.slots.map((s) => [s.role, s.kind]));
  const content: Record<string, unknown> = {};
  for (const role of variantRoles(variant)) {
    const kind = kindOf[role] ?? "text";
    const cardinality = cardOf[role] ?? "one";
    // compose.mjs's media fail-fast treats EVERY media.* content value as a path — text-kind
    // media roles (media.caption) are editor-only and the real builders never fill them.
    if (role.startsWith("media.") && kind !== "image") continue;
    if (cardinality === "many") {
      if (kind === "image") {
        content[role] = many(volumes.items, () => PLACEHOLDER_IMG);
      } else {
        const value = roleValue(role, kind, volumes.items, volumes.proseChars);
        content[role] = Array.isArray(value) ? value.slice(0, volumes.items) : many(volumes.items, () => String(value));
      }
    } else {
      const value = roleValue(role, kind, 1, volumes.proseChars);
      const scalar = Array.isArray(value) ? value[0] : value;
      if (scalar != null) content[role] = scalar;
    }
  }
  return content;
}
