// Contract + continuation tests: planSmart's output must satisfy every invariant
// compose.mjs enforces (it throws or silently drops otherwise).
import { describe, expect, it } from "vitest";
import { tmpdir } from "node:os";
import { loadCatalog, roleCapacity } from "../catalog";
import { BLEED_CAPABLE, KIT_FRONT_HEROES } from "../constants";
import { planSmart } from "./index";
import type { DataJson, PlanContext, PlannerInput } from "./types";

const catalog = loadCatalog();

const FIXTURE: DataJson = {
  property: { name: "Contract Fixture Tower", address: "100 Main Street, Dallas, TX 75201" },
  description:
    "A trophy-quality office property anchoring the central business district with efficient floor plates and modern systems. Recent renovations delivered a new lobby and conference facilities.",
  locationDescription:
    "Situated steps from the light-rail station with immediate access to Interstate 35, the property offers commuters exceptional connectivity across the metro area.",
  facts: [
    { label: "Total Building Area", value: "128,400 SF" },
    { label: "Year Built", value: "1998" },
    { label: "Parking Ratio", value: "4.0/1,000" },
    { label: "Floors", value: "6" },
    { label: "Tenancy", value: "Multi-Tenant" },
    { label: "Zoning", value: "CO-2" },
    { label: "Building Status", value: "Existing" },
  ],
  amenities: ["Conference Center", "Fitness Facility", "On-Site Deli", "Tenant Lounge", "EV Charging"],
  availability: Array.from({ length: 15 }, (_, i) => ({
    suite: `Suite ${100 + i * 10}`,
    area: `${2400 + i * 300} SF`,
    rent: "$24.50 PSF",
    status: "Available",
  })),
  contacts: [{ name: "Jordan Reyes", title: "SVP", phone: "+1 214 555 0100", email: "jordan@example.com" }],
  links: ["example.com/listing"],
  legal: "Information contained herein has been obtained from sources deemed reliable. No warranty is made.",
};

const NEUTRAL_CONTEXT: PlanContext = {
  dsDir: null,
  brand: { tokens: ":root{--tpl-heading:#111116;}", fontFace: "" },
  mappingNotes: [],
  chrome: null,
};

const input = (overrides: Partial<PlannerInput> = {}): PlannerInput => ({
  data: FIXTURE,
  context: NEUTRAL_CONTEXT,
  kind: "brochure",
  front: "auto",
  back: "auto",
  htmlDir: tmpdir(),
  dataPath: `${tmpdir()}/data.json`,
  ...overrides,
});

describe("planSmart contract", () => {
  const { plan, report } = planSmart(input());

  it("pre-trims every many role to the variant's real capacity, one roles stay scalar", () => {
    for (const page of plan.pages) {
      for (const sec of page.sections) {
        const def = catalog.byType[sec.type]!;
        expect(def).toBeTruthy();
        expect(def.variants.some((v) => v.id === sec.variant)).toBe(true);
        for (const [role, value] of Object.entries(sec.content)) {
          const cap = roleCapacity(catalog, sec.type, sec.variant, role);
          expect(cap, `${sec.type}/${sec.variant} kept role ${role} with no slot`).toBeGreaterThan(0);
          const slot = def.slots.find((s) => s.role === role);
          if (slot?.cardinality === "many") {
            expect(Array.isArray(value), `${role} must be an array`).toBe(true);
            expect((value as unknown[]).length).toBeLessThanOrEqual(cap);
          } else if (slot) {
            expect(Array.isArray(value), `${role} must be scalar`).toBe(false);
          }
        }
      }
    }
  });

  it("puts bleed sections alone on BLEED_CAPABLE variants only", () => {
    for (const page of plan.pages) {
      const bleeds = page.sections.filter((s) => s.bleed);
      if (bleeds.length) {
        expect(page.sections).toHaveLength(1);
        expect(BLEED_CAPABLE.has(`${bleeds[0]!.type}/${bleeds[0]!.variant}`)).toBe(true);
      }
    }
  });

  it("never uses a variant twice", () => {
    const all = plan.pages.flatMap((p) => p.sections.map((s) => s.variant));
    expect(new Set(all).size).toBe(all.length);
  });

  it("splits 15 suites into two adjacent availability sections instead of trimming", () => {
    expect(report.dataCoverage.split).toEqual([{ section: "availability", into: 2, rows: 15 }]);
    const flat = plan.pages.flatMap((p, pi) => p.sections.map((s) => ({ ...s, pi })));
    const availability = flat.filter((s) => s.type === "availability");
    expect(availability).toHaveLength(2);
    const [a, b] = availability;
    expect((a!.content["suite.name"] as string[]).length + (b!.content["suite.name"] as string[]).length).toBe(15);
    expect([8, 7]).toContain((a!.content["suite.name"] as string[]).length);
    expect(a!.variant).not.toBe(b!.variant);
    expect(String(b!.content["copy.heading"])).toContain("(continued)");
    expect(Math.abs(a!.pi - b!.pi)).toBeLessThanOrEqual(1); // same or consecutive pages
  });

  it("is deterministic: same inputs → identical plan JSON", () => {
    const again = planSmart(input());
    expect(JSON.stringify(again.plan)).toBe(JSON.stringify(plan));
  });

  it("varies with the seed", () => {
    const other = planSmart(input({ seed: report.seed + 1 }));
    expect(JSON.stringify(other.plan)).not.toBe(JSON.stringify(plan));
  });
});

describe("images are routed by what they ARE, not by what they are called", () => {
  // The case this exists for: a CRM or a camera names a floor plan "hsjoah12673.png". Vision
  // classifies it correctly, and until the planner read that classification the Floor Plan section
  // was skipped and the blueprint went into the photo pool — where it could become the cover.
  const opaque: DataJson = {
    ...FIXTURE,
    baseDir: tmpdir(),
    images: ["hsjoah12673.png", "zxq0091.jpg", "kkk772.jpg", "aa11bb.png"],
    imageFacets: [
      { path: "hsjoah12673.png", suitability: ["floorplan"], alt: "Floor plan of level 12", slug: "level-12-floor-plan", seen: true, cropSafe: false, orientation: "landscape" },
      { path: "zxq0091.jpg", suitability: ["hero", "gallery"], alt: "Glass tower from the plaza", slug: "glass-tower-from-the-plaza", seen: true, cropSafe: true, orientation: "landscape" },
      { path: "kkk772.jpg", suitability: ["gallery"], alt: "The lobby", slug: "the-lobby", seen: true, cropSafe: false, orientation: "landscape" },
      { path: "aa11bb.png", suitability: ["logo"], alt: "The brand mark", slug: "brand-mark", seen: true, cropSafe: false, orientation: "square" },
    ],
    imageRoles: { hero: ["zxq0091.jpg"], gallery: ["zxq0091.jpg", "kkk772.jpg"], floorplan: ["hsjoah12673.png"], logo: ["aa11bb.png"] },
  };

  const placed = (data: DataJson) => {
    const { plan, report } = planSmart(input({ data }));
    const sections = plan.pages.flatMap((page) => page.sections);
    return { plan, report, sections, of: (type: string) => sections.filter((s) => s.type === type) };
  };

  it("puts an opaquely-named floor plan in the Floor Plan section", () => {
    const { of, report } = placed(opaque);
    const floor = of("floor");
    expect(floor).toHaveLength(1);
    expect(JSON.stringify(floor[0]!.content)).toContain("hsjoah12673.png");
    // And the report says WHY it went there, so a reader can tell knowledge from a guess.
    expect(report.images.find((i) => i.path === "hsjoah12673.png")).toMatchObject({ section: "floor", evidence: "vision: floorplan" });
  });

  it("never lets a logo become a photograph", () => {
    const { sections } = placed(opaque);
    expect(JSON.stringify(sections.filter((s) => s.type !== "floor").map((s) => s.content))).not.toContain("aa11bb.png");
  });

  it("prefers the crop-safe shot for the cover", () => {
    const { of } = placed(opaque);
    expect(JSON.stringify(of("hero")[0]!.content)).toContain("zxq0091.jpg");
  });

  it("writes alt text for every placed image, from what vision saw", () => {
    const { plan } = placed(opaque);
    expect(plan.alt).toBeTruthy();
    expect(Object.values(plan.alt!)).toContain("Floor plan of level 12");
    expect(Object.values(plan.alt!)).toContain("Glass tower from the plaza");
  });

  it("falls back to the filename when nothing looked at the images", () => {
    // A keyless run has no facets at all: the name is the only signal that exists, and the report
    // must say so rather than implying a vision call happened.
    const keyless: DataJson = { ...FIXTURE, baseDir: tmpdir(), images: ["site-map.png", "floor-plan-3.png", "shot.jpg", "shot-2.jpg"], pois: [{ place: "Union Station", time: "6 min" }] };
    const { of, report } = placed(keyless);
    expect(JSON.stringify(of("floor")[0]!.content)).toContain("floor-plan-3.png");
    expect(JSON.stringify(of("map")[0]!.content)).toContain("site-map.png");
    expect(report.images.find((i) => i.path === "floor-plan-3.png")!.evidence).toMatch(/filename/);
    expect(report.placed.find((p) => p.type === "floor")!.why).toContain("the filename");
  });

  it("says which kind of evidence was missing when there is no floor plan at all", () => {
    const noPlan: DataJson = { ...FIXTURE, baseDir: tmpdir(), images: ["zxq0091.jpg"], imageFacets: [{ path: "zxq0091.jpg", suitability: ["hero"], seen: true }], imageRoles: { hero: ["zxq0091.jpg"] } };
    const { report } = placed(noPlan);
    expect(report.skips.find(([type]) => type === "floor")![1]).toBe("no image the vision lane classified as a floor plan");
    const bare: DataJson = { ...FIXTURE, baseDir: tmpdir(), images: ["zxq0091.jpg"] };
    expect(placed(bare).report.skips.find(([type]) => type === "floor")![1]).toMatch(/keyless run/);
  });
});

describe("planSmart kit front", () => {
  const kitContext: PlanContext = {
    ...NEUTRAL_CONTEXT,
    chrome: {
      brand: "TestBrand",
      footerMarkSvg: "<svg/>",
      headLogoSvg: "<svg/>",
      coverLogoSvg: "<svg/>",
      disclaimer: "Deemed reliable.",
      pageNumbers: true,
      hasKit: true,
    },
  };
  const withPhotos: DataJson = { ...FIXTURE, images: ["a.jpg", "b.jpg", "c.jpg"], baseDir: tmpdir() };
  const { plan, report } = planSmart(input({ data: withPhotos, context: kitContext }));

  // A live run's record held one listing representative with a name and a title but no phone and no
  // email. Both the flow's contact section and the cover's broker strip required reachability, so the
  // person was silently absent from a brochure whose data named them — and the plan recorded "no
  // contact in data", which sent the reader looking for a missing field that was right there.
  const nameOnly: DataJson = { ...withPhotos, contacts: [{ name: "Regus US Admin", title: "Listing Representative" }] };

  it("names a contact that has no phone or email — on the cover strip, which is what a kit front shows", () => {
    const { plan } = planSmart(input({ data: nameOnly, context: kitContext }));
    const names = plan.pages
      .flatMap((page) => page.sections)
      .filter((section) => section.type === "contact")
      .flatMap((section) => (section.content["contact.name"] as string[] | undefined) ?? []);
    expect(names).toContain("Regus US Admin");
  });

  it("still refuses to name a MASKED contact — the source hid them on purpose", () => {
    const masked: DataJson = { ...nameOnly, contactMasked: true };
    const { plan } = planSmart(input({ data: masked, context: kitContext }));
    const contactSections = plan.pages.flatMap((page) => page.sections).filter((section) => section.type === "contact");
    expect(contactSections.length).toBeGreaterThan(0);
    for (const section of contactSections) expect(section.content["contact.name"]).toBeUndefined();
  });

  it("uses a photo-top hero from the kit pool and synthesizes chrome front/back", () => {
    const cover = plan.pages[0]!;
    expect(cover.label).toBe("Cover");
    const hero = cover.sections[0]!;
    expect(hero.type).toBe("hero");
    expect([...KIT_FRONT_HEROES]).toContain(hero.variant);
    expect(plan.chrome?.front?.kicker).toBe("For Lease");
    expect(plan.chrome?.back?.name).toBe("Contract Fixture Tower");
    expect(report.kitFront).toBe(true);
  });
});
