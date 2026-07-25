// Section builders — a port of plan_auto.mjs's builders (:214-527) with scored selection.
// Pools are kept verbatim as the ELIGIBILITY layer (they encode content-shape facts: photo
// counts, row counts, kind); the Selector scores within them. Content stays UNTRIMMED here
// (emit trims to the chosen variant's real capacity and reports what was cut), and the
// availability/tenants builders split into "(continued)" sections instead of trimming.
import type { Catalog } from "../catalog";
import { roleCapacity } from "../catalog";
import { KIT_FRONT_HEROES } from "../constants";
import type { ContentBrief } from "../brief/types";
import type { ContentPrep } from "./content";
import type { Selection, Selector } from "./score";
import { KINDS, type BuiltSection, type DataCoverage, type DataJson, type Kind } from "./types";

export const KIND_FLOW: Record<Kind, string[]> = {
  brochure: ["summary", "market", "financial", "tenants", "facts", "amenities", "story", "floor", "availability", "map", "gallery", "contact", "divider"],
  flyer: ["facts", "availability", "amenities", "contact"],
  onepager: ["facts", "contact"],
  leavebehind: ["facts", "availability", "contact"],
};
export const MAX_PAGES: Record<Kind, number> = { brochure: 8, flyer: 2, onepager: 1, leavebehind: 2 };
export const DROP_ORDER = ["gallery", "floor", "story", "divider", "market", "tenants", "financial", "amenities", "map", "summary", "availability", "facts"];

export interface BuildOutput {
  hero: BuiltSection;
  coverExtras: BuiltSection[];
  flow: BuiltSection[];
  skips: [string, string][];
  kitFrontWanted: boolean;
  backWanted: boolean;
  dataCoverage: DataCoverage;
  /** Every image the build consumed, with the section it went to and the evidence for the choice. */
  images: { path: string; section: string; role: string; evidence: string }[];
  /** What the brief asked for and what happened to each request. Null when there was no brief. */
  briefOutcome: { emphasis: string[]; excluded: string[]; honoured: string[]; ignored: string[]; notes: string[] } | null;
}

interface Ctx {
  data: DataJson;
  prep: ContentPrep;
  sel: Selector;
  catalog: Catalog;
  kind: Kind;
  kitFrontWanted: boolean;
  compact: boolean;
  skips: [string, string][];
  coverage: DataCoverage;
  /** select_content's constraints. The planner still owns capacity, packing and variant choice. */
  brief?: ContentBrief | null;
}

function section(
  selection: Selection,
  type: string,
  content: Record<string, unknown>,
  weight: number,
  extra: Partial<BuiltSection> & { why: string },
): BuiltSection {
  return {
    type,
    variant: selection.id,
    content,
    hPx: extra.bleed ? null : selection.hPx,
    weight,
    volumes: selection.volumes,
    ladder: selection.ladder,
    ...extra,
  };
}

/** A fixed (non-scored) pick — mirrors v4's `used.add(id)` paths. */
function fixed(ctx: Ctx, type: string, id: string): Selection {
  ctx.sel.markUsed(type, id);
  return { id, hPx: null, volumes: { items: 0, proseChars: 0 }, ladder: [] };
}

const skip = (ctx: Ctx, type: string, why: string): null => {
  ctx.skips.push([type, why]);
  return null;
};

/** Max capacity of `family` across a pool — the continuation threshold. */
function poolCap(ctx: Ctx, type: string, pool: string[], familyRole: string): number {
  return Math.max(...pool.map((id) => roleCapacity(ctx.catalog, type, id, familyRole)), 0);
}

// ---- hero -----------------------------------------------------------------------------
function buildHero(ctx: Ctx): BuiltSection {
  const { prep, data, kind } = ctx;
  const photo = prep.takePhoto("hero");
  const eyebrow =
    (data.facts || []).find((f) => /property sub type|land use/i.test(f.label))?.value.split(",")[0]!.trim() ||
    KINDS[kind];
  const base = { "copy.eyebrow": eyebrow, "copy.heading": prep.name, "copy.subhead": prep.address };
  const coverKinds = kind === "brochure" || kind === "leavebehind";
  if (photo && ctx.kitFrontWanted) {
    const selection = ctx.sel.select("hero", [...KIT_FRONT_HEROES]);
    const content: Record<string, unknown> = { ...base, "media.photo": photo };
    if (roleCapacity(ctx.catalog, "hero", selection.id, "metric.value") > 0) {
      content["metric.value"] = prep.heroMetrics.map((f) => f.value);
      content["metric.label"] = prep.heroMetrics.map((f) => f.label);
    }
    return section(selection, "hero", content, 0.55, {
      kitFront: true,
      why: `kit front — photo-top cover (${prep.photos[0]})`,
    });
  }
  if (photo && coverKinds) {
    const selection = ctx.sel.select("hero", ["hero-cover", "hero-glass-data", "hero-duotone"]);
    const content = {
      ...base,
      "media.photo": photo,
      "metric.value": prep.heroMetrics.map((f) => f.value),
      "metric.label": prep.heroMetrics.map((f) => f.label),
    };
    return section(selection, "hero", content, 1, { bleed: true, why: `cover photo ${prep.photos[0]}` });
  }
  if (photo) {
    const selection = ctx.sel.select("hero", [
      "hero-split", "hero-band", "hero-editorial", "hero-layered", "hero-diagonal",
      "hero-datacard", "hero-diag-dark", "hero-rift", "hero-inlay", "hero-bracket", "hero-spectrum",
      "hero-panorama", "hero-passport", "hero-underline", "hero-window", "hero-quote", "hero-mirror",
    ]);
    return section(selection, "hero", { ...base, "media.photo": photo }, 0.55, {
      why: `compact photo hero (${kind})`,
    });
  }
  const selection = ctx.sel.select("hero", ["hero-solid", "hero-poster", "hero-band"]);
  return section(
    selection,
    "hero",
    { ...base, "metric.value": prep.heroMetrics.map((f) => f.value), "metric.label": prep.heroMetrics.map((f) => f.label) },
    coverKinds ? 0.7 : 0.55,
    { why: "no photos — typographic hero" },
  );
}

// ---- flow builders ----------------------------------------------------------------------
function buildSummary(ctx: Ctx): BuiltSection | null {
  const { prep } = ctx;
  if (!prep.summaryBody) return skip(ctx, "summary", "no description in data");
  const selection = ctx.sel.select(
    "summary",
    ["summary-executive-card", "summary-kpi-strip", "summary-two-column", "summary-lede", "summary-callout", "summary-sidebar-metrics"],
    { proseChars: prep.summaryBody.length },
  );
  const content = {
    "copy.eyebrow": prep.city || "Overview",
    "copy.heading": "Property Overview",
    "copy.body": prep.summaryBody,
    "metric.value": prep.heroMetrics.map((f) => f.value),
    "metric.label": prep.heroMetrics.map((f) => f.label),
  };
  return section(selection, "summary", content, 0.5 + Math.min(0.3, prep.summaryBody.length / 4000), {
    why: `description, ${prep.summaryBody.length} chars`,
  });
}

function buildFacts(ctx: Ctx): BuiltSection | null {
  const { prep, kind, compact } = ctx;
  if (prep.facts.length < 3) return skip(ctx, "facts", `only ${prep.facts.length} fact(s)`);
  const pool = compact
    ? ["facts-chips", "facts-stack"]
    : kind === "flyer"
      ? ["facts-kpi", "facts-anchor", "facts-iconband", "facts-outline"]
      : ["facts-kpi", "facts-table", "facts-spec", "facts-ledger", "facts-cards", "facts-sidebar", "facts-outline"];
  const selection = ctx.sel.select("facts", pool, { families: { fact: prep.facts.length } });
  const content = {
    "copy.eyebrow": "Property Facts",
    "fact.label": prep.facts.map((f) => f.label),
    "fact.value": prep.facts.map((f) => f.value),
  };
  const cap = roleCapacity(ctx.catalog, "facts", selection.id, "fact.label");
  const shown = Math.min(cap, prep.facts.length);
  if (shown < prep.facts.length) {
    ctx.coverage.trimmed.push({
      section: "facts",
      shown,
      of: prep.facts.length,
      reason: `${selection.id} capacity (facts are prioritized highlights, not ledger rows)`,
    });
  } else ctx.coverage.fullyPlaced.push("facts");
  return section(selection, "facts", content, compact ? 0.3 : 0.45, {
    why: `${shown} of ${prep.facts.length} facts (prioritized, deduped)`,
  });
}

function buildAmenities(ctx: Ctx): BuiltSection | null {
  const { data, compact } = ctx;
  let items = data.amenities || [];
  if (items.length < 3) return skip(ctx, "amenities", `only ${items.length} amenit${items.length === 1 ? "y" : "ies"}`);
  const short = items.filter((s) => s.length <= 60);
  if (short.length >= 4) items = short;
  // A brief's amenityOrder decides which amenities survive the chip capacity — the same content
  // decision as factOrder. Unnamed ones keep their record order behind the named ones.
  const amenityRank = new Map((ctx.brief?.amenityOrder ?? []).map((value, i) => [value.trim().toLowerCase(), i]));
  if (amenityRank.size) {
    items = [...items].sort((a, b) => {
      const ra = amenityRank.get(a.trim().toLowerCase()) ?? Number.MAX_SAFE_INTEGER;
      const rb = amenityRank.get(b.trim().toLowerCase()) ?? Number.MAX_SAFE_INTEGER;
      return ra - rb;
    });
  }
  const selection = ctx.sel.select("amenities", ["amenities-chips", "amenities-badge-wall"], {
    families: { amenity: items.length },
  });
  const content = {
    "copy.eyebrow": "Amenities",
    "copy.heading": "Amenities & Services",
    "amenity.name": items,
    "amenity.body": [],
  };
  const cap = roleCapacity(ctx.catalog, "amenities", selection.id, "amenity.name");
  const shown = Math.min(cap, items.length);
  if (shown < items.length) {
    ctx.coverage.trimmed.push({ section: "amenities", shown, of: items.length, reason: `${selection.id} chip capacity` });
  } else ctx.coverage.fullyPlaced.push("amenities");
  return section(selection, "amenities", content, compact ? 0.35 : 0.45, {
    why: `${shown} of ${items.length} amenities`,
  });
}

function buildStory(ctx: Ctx): BuiltSection | null {
  const { prep } = ctx;
  if (!prep.storyBody) return skip(ctx, "story", "no locationDescription in data");
  const photo = prep.takePhoto("story");
  const selection = ctx.sel.select(
    "story",
    photo
      ? ["story-magazine-deck", "story-centered-image", "story-image-number",
         "story-magazine-deck-a", "story-magazine-deck-b", "story-magazine-deck-c",
         "story-centered-image-a", "story-centered-image-b", "story-centered-image-c",
         "story-cinematic-a", "story-cinematic-b", "story-cinematic-c",
         "story-image-number-a", "story-image-number-b", "story-image-number-c",
         "story-chapter-card", "story-chapter-card-b", "story-chapter-card-c",
         "story-vertical-rail", "story-vertical-rail-b", "story-vertical-rail-c"]
      : ["story-magazine-deck", "story-quote-opener",
         "story-brand-band", "story-brand-band-b", "story-brand-band-c",
         "story-question", "story-question-b", "story-question-c",
         "story-split-manifesto", "story-split-manifesto-b", "story-split-manifesto-c"],
    { proseChars: prep.storyBody.length },
  );
  const content = {
    "copy.eyebrow": prep.city || "Location",
    "copy.heading": "The Location",
    "copy.body": prep.storyBody,
    "media.photo": photo ? [photo] : [],
  };
  return section(selection, "story", content, 0.5 + Math.min(0.3, prep.storyBody.length / 4000), {
    why: `locationDescription, ${prep.storyBody.length} chars`,
  });
}

function buildAvailability(ctx: Ctx): BuiltSection[] | null {
  const { data, kind, compact } = ctx;
  const rows = data.availability || [];
  if (!rows.length) return skip(ctx, "availability", "no suites in data") as null;

  if (compact || kind === "flyer") {
    const shown = rows.slice(0, 6);
    const selection =
      rows.length <= 2
        ? ctx.sel.select("availability", ["availability-price", "availability-cards", "availability-spotlight"], {
            families: { suite: shown.length },
          })
        : fixed(ctx, "availability", "availability-table");
    if (shown.length < rows.length) {
      ctx.coverage.trimmed.push({ section: "availability", shown: shown.length, of: rows.length, reason: `${kind} caps suites at 6` });
    } else ctx.coverage.fullyPlaced.push("availability");
    return [
      section(selection, "availability", availabilityContent(shown, "Available Suites"), Math.min(0.95, 0.25 + shown.length * 0.055), {
        why: `${shown.length} suite(s)${rows.length > shown.length ? ` — trimmed to ${shown.length} of ${rows.length} (${kind})` : ""}`,
      }),
    ];
  }

  if (rows.length <= 2) {
    const selection = ctx.sel.select("availability", ["availability-price", "availability-cards", "availability-spotlight"], {
      families: { suite: rows.length },
    });
    ctx.coverage.fullyPlaced.push("availability");
    return [
      section(selection, "availability", availabilityContent(rows, "Available Suites"), Math.min(0.95, 0.25 + rows.length * 0.055), {
        why: `${rows.length} suite(s)`,
      }),
    ];
  }

  const pool = ["availability-table", "availability-cards", "availability-floors", "availability-status", "availability-ledger", "availability-bars", "availability-timeline"];
  const densePool = ["availability-table", "availability-ledger", "availability-floors", "availability-status", "availability-bars"];
  const maxCap = poolCap(ctx, "availability", pool, "suite.name");

  if (rows.length <= maxCap) {
    const selection = ctx.sel.select("availability", pool, { families: { suite: rows.length } });
    const cap = roleCapacity(ctx.catalog, "availability", selection.id, "suite.name");
    const shown = Math.min(cap, rows.length);
    if (shown < rows.length) {
      ctx.coverage.trimmed.push({ section: "availability", shown, of: rows.length, reason: `${selection.id} capacity` });
    } else ctx.coverage.fullyPlaced.push("availability");
    return [
      section(selection, "availability", availabilityContent(rows, "Available Suites"), Math.min(0.95, 0.25 + shown * 0.055), {
        why: `${shown} suite(s)`,
      }),
    ];
  }

  // Continuation split: more suites than ANY variant holds → two balanced table sections
  // ("(continued)"), pinned adjacent, distinct variants. Over 2×cap, trim loudly.
  const hardMax = maxCap * 2;
  const kept = rows.slice(0, hardMax);
  if (kept.length < rows.length) {
    ctx.coverage.trimmed.push({ section: "availability", shown: kept.length, of: rows.length, reason: `even a two-part split caps at ${hardMax} suites` });
  }
  const firstN = Math.ceil(kept.length / 2);
  const parts = [kept.slice(0, firstN), kept.slice(firstN)];
  ctx.coverage.split.push({ section: "availability", into: 2, rows: kept.length });
  if (kept.length === rows.length) ctx.coverage.fullyPlaced.push("availability");
  return parts.map((part, i) => {
    const selection = ctx.sel.select("availability", densePool, { families: { suite: part.length }, salt: i });
    return section(
      selection,
      "availability",
      availabilityContent(part, i === 0 ? "Available Suites" : "Available Suites (continued)"),
      Math.min(0.95, 0.25 + part.length * 0.055),
      { pin: "availability", why: `${part.length} suite(s) — part ${i + 1} of 2 (${kept.length} total, nothing trimmed${kept.length < rows.length ? " beyond the hard cap" : ""})` },
    );
  });
}

function availabilityContent(rows: { suite: string; area?: string; rent?: string; status?: string }[], heading: string) {
  return {
    "copy.eyebrow": "Availability",
    "copy.heading": heading,
    "suite.name": rows.map((r) => r.suite),
    "suite.area": rows.map((r) => r.area || ""),
    "suite.rent": rows.map((r) => r.rent || ""),
    "suite.status": rows.map((r) => r.status || ""),
  };
}

function buildMap(ctx: Ctx): BuiltSection | null {
  const { data, prep } = ctx;
  if (!data.pois?.length) return skip(ctx, "map", "no pois in data (add data.pois + a map image to enable)");
  if (!prep.mapImg) {
    return skip(
      ctx,
      "map",
      prep.facetOf.size
        ? "pois present but no image the vision lane classified as a map"
        : "pois present but no image matching /map/i (keyless run — nothing looked at the images)",
    );
  }
  const selection = ctx.sel.select("map", ["map-split", "map-list", "map-frame", "map-band", "map-cards"], {
    families: { poi: data.pois.length },
  });
  const content = {
    "copy.eyebrow": prep.city || "Location",
    "copy.heading": "Getting Around",
    "media.map": prep.toSrc(prep.mapImg),
    "poi.place": data.pois.map((p) => p.place),
    "poi.time": data.pois.map((p) => p.time),
  };
  prep.noteImage(prep.mapImg, "map", "map");
  return section(selection, "map", content, 0.6, {
    why: `${data.pois.length} POIs + ${prep.mapImg} (${prep.imageEvidence.map})`,
  });
}

function buildFloor(ctx: Ctx): BuiltSection | null {
  const { prep } = ctx;
  if (!prep.planImg) {
    return skip(
      ctx,
      "floor",
      prep.facetOf.size
        ? "no image the vision lane classified as a floor plan"
        : "no image matching /plan|floor/i (keyless run — nothing looked at the images, so the name is all there is)",
    );
  }
  const selection = ctx.sel.select("floor", ["floor-caption", "floor-frame", "floor-banner"]);
  prep.noteImage(prep.planImg, "floor", "floorplan");
  return section(
    selection,
    "floor",
    { "copy.eyebrow": "Floor Plan", "copy.heading": "Floor Plan", "media.plan": [prep.toSrc(prep.planImg)] },
    0.6,
    { why: `${prep.planImg} (${prep.imageEvidence.floorplan})` },
  );
}

function buildGallery(ctx: Ctx): BuiltSection | null {
  const { prep } = ctx;
  const remaining = prep.photosRemaining();
  if (remaining < 2) return skip(ctx, "gallery", `${remaining} unused photo(s) left after hero/story`);
  const pool =
    remaining === 2 ? ["gallery-showcase", "gallery-cover-caption", "gallery-chevron", "gallery-diagonal", "gallery-inset", "gallery-overlap", "gallery-portal", "gallery-tintsplit", "gallery-wedge"]
    : remaining === 3 ? ["gallery-triptych", "gallery-banner", "gallery-editorial", "gallery-bandtriptych", "gallery-depthtrio", "gallery-facet", "gallery-layered", "gallery-sequence", "gallery-showcase-a", "gallery-spread", "gallery-splitfeature", "gallery-stack-a", "gallery-story", "gallery-triptych-a"]
    : remaining === 4 ? ["gallery-filmstrip", "gallery-collage", "gallery-diaggrid", "gallery-gradientmat", "gallery-progression"]
    : remaining === 5 ? ["gallery-mosaic", "gallery-filmstrip", "gallery-stack", "gallery-bento", "gallery-halfgrid", "gallery-herostrip", "gallery-monopop"]
    : remaining >= 9 ? ["gallery-nine", "gallery-masonry", "gallery-contactsheet", "gallery-grid", "gallery-mosaic-a"]
    : remaining === 8 ? ["gallery-masonry", "gallery-contactsheet", "gallery-grid", "gallery-grid-a", "gallery-mosaic-a"]
    : ["gallery-grid", "gallery-mosaic", "gallery-filmstrip", "gallery-stack", "gallery-duotone", "gallery-filmstrip-a", "gallery-grid-a", "gallery-more", "gallery-mosaic-a", "gallery-mosaictall", "gallery-slash"];
  const selection = ctx.sel.select("gallery", pool, { families: { media: remaining } });
  const shots: string[] = [];
  let p: string | null;
  while ((p = prep.takePhoto("gallery"))) shots.push(p);
  const cap = roleCapacity(ctx.catalog, "gallery", selection.id, "media.photo");
  const shown = Math.min(cap, shots.length);
  if (shown < shots.length) {
    ctx.coverage.trimmed.push({ section: "gallery", shown, of: shots.length, reason: `${selection.id} holds ${cap} photo(s)` });
  } else ctx.coverage.fullyPlaced.push("gallery");
  const content = { "copy.eyebrow": prep.city || "Gallery", "copy.heading": "Property Gallery", "media.photo": shots };
  return section(selection, "gallery", content, 0.55, { why: `${shots.length} photos` });
}

/**
 * The contacts a layout may name.
 *
 * A NAME is what makes a contact placeable — not a phone number. Requiring reachability dropped a
 * record's only listing representative, recorded "no contact in data" (which was false: the person
 * was in the data and absent from the brochure), and the audit then reported a committed field
 * missing from a brochure that had every reason to carry it.
 *
 * Masked contacts are excluded, because naming a person the source deliberately hid is inventing one.
 *
 * ONE definition, used by both the flow's contact section and the kit-front cover strip. It was two,
 * and fixing the flow's copy changed nothing at all on a kit-front cover — which is every brochure.
 */
export function placeableContacts(data: DataJson): NonNullable<DataJson["contacts"]> {
  if (data.contactMasked) return [];
  return (data.contacts || []).filter((c) => (c.name || "").trim());
}

function buildContact(ctx: Ctx): BuiltSection | null {
  const { data, prep, compact } = ctx;
  const usable = placeableContacts(data);
  if (usable.length) {
    const selection =
      usable.length === 1
        ? ctx.sel.select("contact", ["contact-card", "contact-cta", "contact-signature"], { families: { contact: 1 } })
        : ctx.sel.select("contact", ["contact-duo", "contact-grid", "contact-panel", "contact-cards", "contact-splitcta"], {
            families: { contact: usable.length },
          });
    const content = {
      "copy.eyebrow": "Contact",
      "copy.heading": "Leasing Contacts",
      "contact.name": usable.map((c) => c.name),
      "contact.title": usable.map((c) => c.title || ""),
      "contact.phone": usable.map((c) => c.phone || ""),
      "contact.email": usable.map((c) => c.email || ""),
      "cta.label": prep.links[0] ? "View the Full Listing" : null,
      "cta.line": prep.links[0] || null,
    };
    ctx.coverage.fullyPlaced.push("contact");
    const reachable = usable.filter((c) => c.phone || c.email).length;
    return section(selection, "contact", content, compact ? 0.25 : 0.4, {
      why:
        reachable === usable.length
          ? `${usable.length} contact(s) with real phone/email`
          : `${usable.length} named contact(s), ${usable.length - reachable} with no phone or email`,
    });
  }
  // Masked or absent contact: never invent a person — close with the listing link.
  const line = prep.links[0] || null;
  const selection = fixed(ctx, "contact", compact ? "contact-footer" : "contact-cta");
  const content = {
    "copy.heading": "Interested in " + prep.name + "?",
    "cta.label": line ? "View the Full Listing" : "Contact the Listing Team",
    "cta.line": line,
  };
  const why = data.contactMasked
    ? "contact MASKED → link CTA, no invented person"
    : (data.contacts || []).length
      ? `${(data.contacts || []).length} contact row(s) carried no name → link CTA`
      : "no contact in data → link CTA";
  return section(selection, "contact", content, compact ? 0.18 : 0.3, { why });
}

// ---- OM-grade sections (gated on optional canonical fields) ------------------------------
function buildFinancial(ctx: Ctx): BuiltSection | null {
  const f = ctx.data.financials;
  if (!f || (!f.lines?.length && !f.kpis?.length)) {
    return skip(ctx, "financial", "no data.financials (add {heading?, body?, kpis:[{value,label}], lines:[{label,value,note}]})");
  }
  const selection = f.lines?.length
    ? ctx.sel.select("financial", ["financial-rent-roll", "financial-opex", "financial-cap-rate", "financial-noi-bridge"], {
        families: { line: f.lines.length },
      })
    : fixed(ctx, "financial", "financial-pricing");
  const content = {
    "copy.eyebrow": "Financial Summary",
    "copy.heading": f.heading || "Financial Summary",
    "copy.body": f.body || "",
    "metric.value": (f.kpis || []).map((k) => k.value),
    "metric.label": (f.kpis || []).map((k) => k.label),
    "line.label": (f.lines || []).map((l) => l.label),
    "line.value": (f.lines || []).map((l) => l.value),
    "line.note": (f.lines || []).map((l) => l.note || ""),
  };
  return section(selection, "financial", content, 0.55, {
    why: `${(f.lines || []).length} line(s), ${(f.kpis || []).length} KPI(s)`,
  });
}

function buildTenants(ctx: Ctx): BuiltSection[] | null {
  const rows = ctx.data.tenants || [];
  if (rows.length < 2) return skip(ctx, "tenants", `only ${rows.length} tenant(s) (add data.tenants:[{name,area,note}])`) as null;
  const pool = ["tenants-credit-table", "tenants-anchor", "tenants-logo-wall", "tenants-expiry"];
  const maxCap = poolCap(ctx, "tenants", pool, "tenant.name");
  const tenantsContent = (part: typeof rows, heading: string) => ({
    "copy.eyebrow": "Tenancy",
    "copy.heading": heading,
    "tenant.name": part.map((t) => t.name),
    "tenant.area": part.map((t) => t.area || ""),
    "tenant.note": part.map((t) => t.note || ""),
  });
  if (rows.length <= maxCap || ctx.kind !== "brochure") {
    const shown = rows.slice(0, maxCap);
    const selection = ctx.sel.select("tenants", pool, { families: { tenant: shown.length } });
    const cap = roleCapacity(ctx.catalog, "tenants", selection.id, "tenant.name");
    const actualShown = Math.min(cap, shown.length);
    if (actualShown < rows.length) {
      ctx.coverage.trimmed.push({ section: "tenants", shown: actualShown, of: rows.length, reason: `${selection.id} capacity` });
    } else ctx.coverage.fullyPlaced.push("tenants");
    return [
      section(selection, "tenants", tenantsContent(shown, "Tenant Roster"), Math.min(0.9, 0.3 + actualShown * 0.06), {
        why: `${actualShown} tenant(s)${rows.length > actualShown ? ` — trimmed to ${actualShown} of ${rows.length}` : ""}`,
      }),
    ];
  }
  // Continuation split (two parts max, like availability).
  const hardMax = maxCap * 2;
  const kept = rows.slice(0, hardMax);
  if (kept.length < rows.length) {
    ctx.coverage.trimmed.push({ section: "tenants", shown: kept.length, of: rows.length, reason: `even a two-part split caps at ${hardMax} tenants` });
  }
  const firstN = Math.ceil(kept.length / 2);
  const parts = [kept.slice(0, firstN), kept.slice(firstN)];
  ctx.coverage.split.push({ section: "tenants", into: 2, rows: kept.length });
  if (kept.length === rows.length) ctx.coverage.fullyPlaced.push("tenants");
  return parts.map((part, i) => {
    const selection = ctx.sel.select("tenants", pool, { families: { tenant: part.length }, salt: i });
    return section(selection, "tenants", tenantsContent(part, i === 0 ? "Tenant Roster" : "Tenant Roster (continued)"), Math.min(0.9, 0.3 + part.length * 0.06), {
      pin: "tenants",
      why: `${part.length} tenant(s) — part ${i + 1} of 2`,
    });
  });
}

function buildMarket(ctx: Ctx): BuiltSection | null {
  const m = ctx.data.market;
  if (!m || (!m.kpis?.length && !m.comps?.length && !m.highlights?.length)) {
    return skip(ctx, "market", "no data.market (add {heading?, body?, quote?, kpis, comps, highlights})");
  }
  const id = m.comps?.length ? "market-comps" : m.highlights?.length ? "market-employers" : "market-kpi";
  const selection = fixed(ctx, "market", id);
  const content = {
    "copy.eyebrow": "Market",
    "copy.heading": m.heading || "Market Overview",
    "copy.body": m.body || "",
    "copy.quote": m.quote || "",
    "metric.value": (m.kpis || []).map((k) => k.value),
    "metric.label": (m.kpis || []).map((k) => k.label),
    "highlight.title": (m.highlights || []).map((h) => h.title),
    "highlight.body": (m.highlights || []).map((h) => h.body),
    "line.label": (m.comps || []).map((c) => c.label),
    "line.value": (m.comps || []).map((c) => c.value),
    "line.note": (m.comps || []).map((c) => c.note || ""),
  };
  return section(selection, "market", content, 0.55, {
    why: `${(m.kpis || []).length} KPI · ${(m.comps || []).length} comp · ${(m.highlights || []).length} highlight`,
  });
}

function buildDivider(ctx: Ctx): BuiltSection | null {
  const { data, prep } = ctx;
  if (data.contents?.length) {
    const selection = ctx.sel.select("divider", ["divider-toc", "divider-toc-dots"], {
      families: { toc: data.contents.length },
    });
    return section(
      selection,
      "divider",
      {
        "copy.eyebrow": "Contents",
        "copy.heading": "Contents",
        "toc.label": data.contents.map((c) => c.label),
        "toc.page": data.contents.map((c) => c.page || ""),
      },
      0.5,
      { why: `${data.contents.length} contents entries` },
    );
  }
  if (prep.legal) {
    const selection = fixed(ctx, "divider", "divider-legal");
    return section(
      selection,
      "divider",
      { "copy.eyebrow": "Disclaimer", "copy.heading": "Confidentiality & Disclaimer", "legal.text": prep.legal },
      0.5,
      { why: "data.legal → disclaimer page" },
    );
  }
  return skip(ctx, "divider", "no data.contents (TOC) or data.legal (disclaimer)");
}

// ---- assembly -----------------------------------------------------------------------------
export function buildSections(
  data: DataJson,
  prep: ContentPrep,
  sel: Selector,
  catalog: Catalog,
  kind: Kind,
  opts: { kitFrontWanted: boolean; backWanted: boolean; brief?: ContentBrief | null },
): BuildOutput {
  const ctx: Ctx = {
    data,
    prep,
    sel,
    catalog,
    kind,
    kitFrontWanted: opts.kitFrontWanted,
    compact: kind === "onepager" || kind === "leavebehind",
    skips: [],
    coverage: { fullyPlaced: [], split: [], trimmed: [] },
    brief: opts.brief ?? null,
  };
  const brief = opts.brief ?? undefined;
  const honoured: string[] = [];
  const ignored: string[] = [];

  const hero = buildHero(ctx);

  // Kit-front cover companions: a headline fact grid (unless the hero carries its own
  // metric strip) and a one-broker strip — the kit's photo → name → facts → broker anatomy.
  const coverExtras: BuiltSection[] = [];
  if (hero.kitFront) {
    if (!hero.content["metric.value"] && prep.heroMetrics.length >= 3) {
      const selection = ctx.sel.select("facts", ["facts-kpi", "facts-outline", "facts-iconband", "facts-chips"], {
        families: { fact: prep.heroMetrics.length },
      });
      coverExtras.push(
        section(selection, "facts", {
          "fact.label": prep.heroMetrics.map((f) => f.label),
          "fact.value": prep.heroMetrics.map((f) => f.value),
        }, 0.22, { why: `kit front fact grid — ${prep.heroMetrics.length} headline facts` }),
      );
    }
    const usable = placeableContacts(data);
    const stripSelection = fixed(ctx, "contact", "contact-footer");
    const stripContent = usable.length
      ? {
          "contact.name": [usable[0]!.name],
          "contact.title": [usable[0]!.title || ""],
          "contact.phone": [usable[0]!.phone || ""],
          "contact.email": [usable[0]!.email || ""],
          "cta.label": prep.links[0] ? "View the Full Listing" : null,
          "cta.line": prep.links[0] || null,
        }
      : {
          "cta.label": prep.links[0] ? "View the Full Listing" : "Contact the Listing Team",
          "cta.line": prep.links[0] || null,
        };
    coverExtras.push(
      section(stripSelection, "contact", stripContent, 0.16, {
        why: usable.length
          ? `kit front broker strip (${usable[0]!.name})`
          : "kit front broker strip — masked/absent contact → link CTA, no invented person",
      }),
    );
  }

  const BUILDERS: Record<string, (c: Ctx) => BuiltSection | BuiltSection[] | null> = {
    summary: buildSummary, market: buildMarket, financial: buildFinancial, tenants: buildTenants,
    facts: buildFacts, amenities: buildAmenities, story: buildStory,
    floor: buildFloor, availability: buildAvailability, map: buildMap, gallery: buildGallery,
    contact: buildContact, divider: buildDivider,
  };

  // The brief's emphasis reorders THIS kind's flow; it can never introduce a type the kind does not
  // have, because that is a layout decision and the flow is where a kind is defined.
  const flowOrder = (() => {
    const base = KIND_FLOW[kind];
    if (!brief?.emphasis.length) return base;
    const inKind = new Set<string>(base);
    const emphasised = brief.emphasis.filter((t) => inKind.has(t)) as string[];
    for (const t of brief.emphasis) {
      if (inKind.has(t)) honoured.push(`emphasis ${t}`);
      else ignored.push(`emphasis ${t} — not part of a ${kind}`);
    }
    const already = new Set(emphasised);
    return [...emphasised, ...base.filter((t) => !already.has(t))];
  })();

  const excluded = new Set<string>(brief?.exclude ?? []);

  const flow: BuiltSection[] = [];
  for (const t of flowOrder) {
    if (excluded.has(t)) {
      // Excluded by the brief, which is a content decision — but it is stated in the report, so a
      // section missing on purpose never looks like a section missing by accident.
      ctx.skips.push([t, `excluded by the content brief${briefNote(brief, t) ? ` — ${briefNote(brief, t)}` : ""}`]);
      honoured.push(`exclude ${t}`);
      continue;
    }
    if (hero.kitFront && t === "contact") {
      ctx.skips.push(["contact", `kit front — broker strip on the cover${opts.backWanted ? " + back-cover team recap" : ""}`]);
      continue;
    }
    if (hero.kitFront && t === "facts" && (ctx.compact || kind === "flyer")) {
      ctx.skips.push(["facts", "kit front — the cover fact grid carries the headline facts"]);
      continue;
    }
    const built = BUILDERS[t]!(ctx);
    if (built) flow.push(...(Array.isArray(built) ? built : [built]));
  }
  for (const t of Object.keys(BUILDERS).filter((t) => !KIND_FLOW[kind].includes(t))) {
    ctx.skips.push([t, `not part of a ${kind}`]);
  }

  // Authored copy, applied LAST and only to copy.* roles on sections that actually exist. The
  // authoring boundary is enforced downstream by validate_artifact's fabrication check, but the
  // role restriction is enforced here: a brief cannot write a rent figure into a fact slot.
  for (const authored of brief?.copy ?? []) {
    if (!/^copy\./.test(authored.role)) {
      ignored.push(`copy ${authored.section}.${authored.role} — not a copy.* role`);
      continue;
    }
    const targets = [hero, ...coverExtras, ...flow].filter((s) => s.type === authored.section);
    if (!targets.length) {
      ignored.push(`copy ${authored.section}.${authored.role} — no ${authored.section} section was placed`);
      continue;
    }
    for (const section of targets) section.content[authored.role] = authored.text;
    honoured.push(`copy ${authored.section}.${authored.role}`);
  }

  return {
    hero,
    coverExtras,
    flow,
    skips: ctx.skips,
    kitFrontWanted: opts.kitFrontWanted,
    backWanted: opts.backWanted,
    dataCoverage: ctx.coverage,
    images: prep.imagePlacements,
    briefOutcome: brief
      ? { emphasis: brief.emphasis, excluded: [...excluded], honoured, ignored, notes: brief.notes }
      : null,
  };
}

/** The brief's own reason for excluding a type, when it said one. */
function briefNote(brief: ContentBrief | null | undefined, type: string): string | null {
  return brief?.notes.find((note) => note.toLowerCase().includes(type)) ?? null;
}
