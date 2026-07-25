// select_content, and — more importantly — what the deterministic planner DOES with a brief.
//
// The line the plan draws is the thing under test here: the brief decides what the piece is about
// (which facts, which sections lead, what the headings say) and never how it is laid out. So every
// case checks both halves: the constraint was honoured, AND capacity/packing/variant choice were
// still made in code.
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { planSmart } from "../planner/index";
import type { DataJson, PlanContext, PlannerInput } from "../planner/types";
import { EMPTY_BRIEF, type ContentBrief } from "./types";
import { heuristicBrief, recordHolds, selectContent, supportedSections } from "./select";

const RECORD: DataJson & Record<string, unknown> = {
  property: { name: "Brief Fixture Tower", address: "200 Elm Street, Dallas, TX 75201" },
  description:
    "A nine-storey office property with efficient floor plates, a renovated lobby and structured parking, serving professional-services tenants across the corridor.",
  locationDescription:
    "Positioned two blocks from the transit mall with immediate access to the interstate, the property offers commuters exceptional connectivity across the metro.",
  facts: [
    { label: "Total Building Area", value: "214,600 SF" },
    { label: "Year Built", value: "1998" },
    { label: "Parking", value: "3.2 / 1,000 SF" },
    { label: "Tenancy", value: "Multi-Tenant" },
    { label: "Zoning", value: "PD-14" },
    { label: "Building Status", value: "Existing" },
  ],
  amenities: ["Conference centre", "Fitness centre", "Structured parking", "Tenant lounge", "EV charging", "Bike room"],
  availability: [
    { suite: "210", area: "2,480 SF", rent: "$26.50", status: "Available" },
    { suite: "315", area: "3,940 SF", rent: "$26.50", status: "Available" },
    { suite: "400", area: "8,120 SF", rent: "$27.75", status: "Available" },
  ],
  contacts: [{ name: "Marcus Idowu", title: "SVP", phone: "+1 214 555 0182", email: "marcus@example.com" }],
  links: ["example.com/westgate"],
};

const CONTEXT: PlanContext = {
  dsDir: null,
  brand: { tokens: ":root{--tpl-heading:#111116;}", fontFace: "" },
  mappingNotes: [],
  chrome: null,
};

const plan = (brief?: ContentBrief | null) =>
  planSmart({
    data: RECORD,
    context: CONTEXT,
    kind: "brochure",
    front: "auto",
    back: "auto",
    htmlDir: tmpdir(),
    dataPath: `${tmpdir()}/data.json`,
    ...(brief !== undefined ? { brief } : {}),
  } as PlannerInput);

const brief = (over: Partial<ContentBrief>): ContentBrief => ({ ...EMPTY_BRIEF, ...over });
const sectionTypes = (result: ReturnType<typeof plan>) => result.report.placed.map((p) => p.type);
const factLabelsOn = (result: ReturnType<typeof plan>) => {
  const facts = result.plan.pages.flatMap((p) => p.sections).find((s) => s.type === "facts");
  return (facts?.content["fact.label"] as string[] | undefined) ?? [];
};

describe("supportedSections", () => {
  it("offers only what the record can actually support", () => {
    const supported = supportedSections(RECORD);
    expect(supported).toEqual(expect.arrayContaining(["summary", "facts", "amenities", "story", "availability", "contact"]));
    // No images, no pois, no financials → no gallery, map, floor, financial or tenants.
    expect(supported).not.toEqual(expect.arrayContaining(["gallery", "map", "floor", "financial", "tenants"]));
  });
});

describe("heuristicBrief", () => {
  it("commits to the record's spine without pretending to editorial judgement", () => {
    const result = heuristicBrief(RECORD);
    expect(result.emphasis).toEqual([]);
    expect(result.exclude).toEqual([]);
    expect(result.copy).toEqual([]);
    expect(result.notes[0]).toMatch(/no model/);
    // Every suite, every contact, the headline facts.
    expect(result.commitments.filter((c) => c.target === "availability").map((c) => c.key)).toEqual(["210", "315", "400"]);
    expect(result.commitments.some((c) => c.target === "contacts" && c.key === "Marcus Idowu")).toBe(true);
    expect(result.commitments.some((c) => c.target === "property.name")).toBe(true);
  });
});

describe("selectContent", () => {
  it("uses an injected brief and keeps its emphasis", async () => {
    const result = await selectContent(RECORD, {
      choose: async () => brief({ emphasis: ["availability", "facts"], notes: ["the rent roll is the story"] }),
    });
    expect(result.emphasis).toEqual(["availability", "facts"]);
    expect(result.notes).toContain("the rent roll is the story");
  });

  it("drops a commitment the record cannot support, and says how many", async () => {
    const result = await selectContent(RECORD, {
      choose: async () =>
        brief({
          commitments: [
            { target: "facts", key: "Year Built", section: "facts", why: "real" },
            { target: "tenants", key: "Nobody Inc", section: "tenants", why: "invented" },
          ],
        }),
    });
    expect(result.commitments.map((c) => c.key)).toEqual(["Year Built"]);
    expect(result.notes.join(" ")).toMatch(/dropped 1 commitment/);
  });

  it("filters emphasis down to what the record supports", async () => {
    const result = await selectContent(RECORD, { choose: async () => brief({ emphasis: ["gallery", "availability"] }) });
    expect(result.emphasis).toEqual(["availability"]); // no images in this record
  });

  it("falls back to the mechanical brief when the model throws", async () => {
    const result = await selectContent(RECORD, {
      choose: async () => {
        throw new Error("provider down");
      },
    });
    expect(result.notes[0]).toMatch(/no model/);
    expect(result.commitments.length).toBeGreaterThan(0);
  });

  it("keeps the mechanical commitments when the model commits to nothing usable", async () => {
    const result = await selectContent(RECORD, { choose: async () => brief({ commitments: [] }) });
    expect(result.commitments.length).toBeGreaterThan(0);
  });
});

describe("recordHolds", () => {
  it("is true only for values the record actually has", () => {
    expect(recordHolds(RECORD, "facts", "Year Built")).toBe(true);
    expect(recordHolds(RECORD, "facts", "Year Demolished")).toBe(false);
    expect(recordHolds(RECORD, "availability", "210")).toBe(true);
    expect(recordHolds(RECORD, "tenants", null)).toBe(false);
    expect(recordHolds(RECORD, "property.name", null)).toBe(true);
  });
});

describe("the planner honouring a brief", () => {
  it("changes nothing at all without one", () => {
    const withoutBrief = plan();
    const withEmpty = plan(EMPTY_BRIEF);
    expect(JSON.stringify(withEmpty.plan.pages)).toBe(JSON.stringify(withoutBrief.plan.pages));
  });

  it("uses factOrder to decide WHICH facts survive the variant's capacity", () => {
    const before = factLabelsOn(plan());
    // Zoning is last in the record and low in the planner's built-in priority.
    expect(before[0]).not.toBe("Zoning");
    const after = factLabelsOn(plan(brief({ factOrder: ["Zoning", "Tenancy"] })));
    expect(after.slice(0, 2)).toEqual(["Zoning", "Tenancy"]);
    // Capacity is still the planner's: the brief reordered, it did not lengthen.
    expect(after.length).toBe(before.length);
  });

  it("uses amenityOrder the same way", () => {
    const result = plan(brief({ amenityOrder: ["Bike room", "EV charging"] }));
    const amenities = result.plan.pages.flatMap((p) => p.sections).find((s) => s.type === "amenities");
    expect((amenities?.content["amenity.name"] as string[]).slice(0, 2)).toEqual(["Bike room", "EV charging"]);
  });

  it("excludes a section type and says so in the report, so it never looks accidental", () => {
    const result = plan(brief({ exclude: ["amenities"], notes: ["amenities dilute a rent-roll piece"] }));
    expect(sectionTypes(result)).not.toContain("amenities");
    const skip = result.report.skips.find(([type]) => type === "amenities");
    expect(skip?.[1]).toMatch(/excluded by the content brief/);
    expect(skip?.[1]).toMatch(/dilute/);
    expect(result.report.brief?.honoured).toContain("exclude amenities");
  });

  it("reorders the flow for an emphasised type without inventing one the kind lacks", () => {
    const result = plan(brief({ emphasis: ["availability", "market"] }));
    const placed = sectionTypes(result);
    // availability moved ahead of the sections that normally precede it.
    expect(placed.indexOf("availability")).toBeLessThan(placed.indexOf("amenities"));
    // market is part of a brochure's flow but the record cannot support it, so it is simply absent —
    // and the brief's request for it is recorded as honoured (in-kind), not as a placed section.
    expect(placed).not.toContain("market");
    expect(result.report.brief?.emphasis).toEqual(["availability", "market"]);
  });

  it("records an emphasis the kind cannot have as ignored, with the reason", () => {
    const result = planSmart({
      data: RECORD,
      context: CONTEXT,
      kind: "onepager",
      front: "auto",
      back: "auto",
      htmlDir: tmpdir(),
      dataPath: `${tmpdir()}/data.json`,
      brief: brief({ emphasis: ["gallery"] }),
    } as PlannerInput);
    expect(result.report.brief?.ignored.join(" ")).toMatch(/emphasis gallery — not part of a onepager/);
  });

  it("applies authored copy to copy.* roles on sections that exist", () => {
    const result = plan(
      brief({ copy: [{ section: "summary", role: "copy.heading", text: "A nine-storey building on the corridor" }] }),
    );
    const summary = result.plan.pages.flatMap((p) => p.sections).find((s) => s.type === "summary");
    expect(summary?.content["copy.heading"]).toBe("A nine-storey building on the corridor");
    expect(result.report.brief?.honoured).toContain("copy summary.copy.heading");
  });

  it("refuses authored copy for a non-copy role — a brief cannot write a rent into a fact slot", () => {
    const result = plan(brief({ copy: [{ section: "facts", role: "fact.value" as never, text: "$99.00" }] }));
    const facts = result.plan.pages.flatMap((p) => p.sections).find((s) => s.type === "facts");
    expect(facts?.content["fact.value"]).not.toBe("$99.00");
    expect(result.report.brief?.ignored.join(" ")).toMatch(/not a copy\.\* role/);
  });

  it("records the copy it could not place, rather than dropping it silently", () => {
    const result = plan(brief({ copy: [{ section: "market", role: "copy.heading", text: "Market" }] }));
    expect(result.report.brief?.ignored.join(" ")).toMatch(/no market section was placed/);
  });

  it("records the brief INTO plan.json, so a re-run needs no model call", () => {
    const authored = brief({ emphasis: ["availability"], factOrder: ["Zoning"] });
    const result = plan(authored);
    expect(result.plan.brief).toEqual(authored);
    // And a plan with no brief carries no key at all — an unchanged plan stays byte-identical.
    expect(plan().plan.brief).toBeUndefined();
  });

  it("is deterministic: the same brief produces the same plan", () => {
    const authored = brief({ emphasis: ["availability"], factOrder: ["Zoning", "Tenancy"], exclude: ["story"] });
    expect(JSON.stringify(plan(authored).plan)).toBe(JSON.stringify(plan(authored).plan));
  });
});
