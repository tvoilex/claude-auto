// Intake's tests. The readers and the deterministic extractor get the most attention, because they
// are what a keyless run actually uses and because the failure modes are silent: a rent that lost
// its "$", a paragraph that never formed, a contact whose name was one line away from its email.
//
// The committed fixture pile (fixtures/pile) is the integration case — a markdown summary, a rent
// roll, a real one-page PDF, a .docx, two photographs, a file that lies about being a PDF, and an
// archive that must be skipped. It runs with no API key and no network.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { PKG_DIR } from "../config";
import { RunLog, withRunLog } from "../log";
import { runIntake } from "./graph";
import { foldImages } from "./image/fold";
import { heuristicFacet } from "./image/vision";
import { buildDossier, mergeRecord, resolveIdentity } from "./reconcile";
import { scanSources, scopeOf } from "./scan";
import { classifyHeader, extractFragments, reflowParagraphs, titleCandidate } from "./text/extract";
import { foldText } from "./text/fold";
import { SourceError, parseDelimitedText, parseSource } from "./text/parse";
import { runTextWorker } from "./text/worker";
import { heuristicTriage, triageSources } from "./triage";
import type { FieldFragment, ImageFacet, SourceFile } from "./types";

const PILE = join(PKG_DIR, "fixtures/pile");
const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const tmp = () => {
  const dir = mkdtempSync(join(tmpdir(), "intake-"));
  dirs.push(dir);
  return dir;
};

const fileAt = (dir: string, name: string, content: string | Buffer): SourceFile => {
  const path = join(dir, name);
  writeFileSync(path, content);
  return {
    sourceId: name,
    name,
    path,
    ext: name.split(".").pop()!.toLowerCase(),
    bytes: Buffer.byteLength(content as string),
    head: typeof content === "string" ? content.slice(0, 600) : null,
    sha256: `test-${name}`,
  };
};

const pileFile = (name: string): SourceFile => ({
  sourceId: name,
  name: name.split("/").pop()!,
  path: join(PILE, name),
  ext: name.split(".").pop()!.toLowerCase(),
  bytes: 0,
  head: null,
  sha256: `pile-${name}`,
});

// ---------------------------------------------------------------------------------- readers
describe("parseDelimitedText", () => {
  it("keeps a quoted comma inside a cell", () => {
    expect(parseDelimitedText('Suite,Area\n210,"2,480 SF"\n', ",")).toEqual([
      ["Suite", "Area"],
      ["210", "2,480 SF"],
    ]);
  });

  it("handles doubled quotes and CRLF", () => {
    expect(parseDelimitedText('a,"say ""hi"""\r\nb,c\r\n', ",")).toEqual([
      ["a", 'say "hi"'],
      ["b", "c"],
    ]);
  });
});

describe("parseSource", () => {
  it("reads a CSV without retyping its values — the record's one promise", async () => {
    const parsed = await parseSource(pileFile("rent-roll.csv"));
    const rows = parsed.tables[0]!.rows;
    expect(rows[1]).toContain("$26.50"); // NOT 26.5: SheetJS would have made it a number
    expect(rows[1]).toContain("2,480 SF");
  });

  it("reads a real PDF's text layer with its page count", async () => {
    const parsed = await parseSource(pileFile("market-overview.pdf"));
    expect(parsed.pages).toEqual({ read: 1, total: 1 });
    expect(parsed.text).toContain("412,000 SF");
  });

  it("reads a .docx", async () => {
    const parsed = await parseSource(pileFile("tenant-roster.docx"));
    expect(parsed.text).toContain("Meridian Analytics");
  });

  it("reports a file that lies about being a PDF as CORRUPT, not as empty", async () => {
    await expect(parseSource(pileFile("scan-of-flyer.pdf"))).rejects.toMatchObject({ code: "CORRUPT" });
  });

  it("reports an empty file as EMPTY", async () => {
    const dir = tmp();
    await expect(parseSource(fileAt(dir, "blank.txt", "   \n"))).rejects.toMatchObject({ code: "EMPTY" });
  });

  it("reports an out-of-scope format as UNSUPPORTED_FORMAT", async () => {
    const dir = tmp();
    await expect(parseSource(fileAt(dir, "deck.pptx", "x"))).rejects.toMatchObject({ code: "UNSUPPORTED_FORMAT" });
  });

  it("reports malformed JSON as CORRUPT", async () => {
    const dir = tmp();
    await expect(parseSource(fileAt(dir, "record.json", "{ nope"))).rejects.toBeInstanceOf(SourceError);
  });
});

// -------------------------------------------------------------------------------- extractor
describe("classifyHeader", () => {
  it("recognises a rent roll from its columns", () => {
    const hit = classifyHeader(["Suite", "Floor", "Available Area (RSF)", "Asking Rent", "Status", "Use"]);
    expect(hit?.target).toBe("availability");
    expect(Object.values(hit!.columns)).toEqual(expect.arrayContaining(["suite", "area", "rent", "status"]));
  });

  it("recognises a tenant roster", () => {
    expect(classifyHeader(["Tenant", "Occupied SF", "Lease End"])?.target).toBe("tenants");
  });

  it("refuses to guess from a single matching column", () => {
    expect(classifyHeader(["Suite", "Notes about the space"])).toBeNull();
  });
});

describe("reflowParagraphs", () => {
  it("rejoins hard-wrapped PDF lines into one paragraph", () => {
    const lines = [
      "The Westgate submarket absorbed 412,000 SF over the trailing twelve months,",
      "with Class A asking rents rising to $29.40 per square foot on a full-service basis.",
      "Vacancy compressed to 11.4% as two speculative deliveries stabilised ahead of",
      "schedule.",
    ];
    const paragraphs = reflowParagraphs(lines);
    expect(paragraphs).toHaveLength(1);
    expect(paragraphs[0]!.text).toMatch(/^The Westgate submarket.*schedule\.$/);
  });

  it("does not swallow the document's title into the prose below it", () => {
    const paragraphs = reflowParagraphs(["Westgate Commons — Market Overview", "The submarket absorbed a great deal of space this year and then some more."]);
    expect(paragraphs.every((p) => !p.text.startsWith("Westgate Commons —"))).toBe(true);
  });

  it("breaks at a label/value row", () => {
    expect(reflowParagraphs(["Some prose here that runs on", "Year Built: 1998", "More prose"]).length).toBe(2);
  });
});

describe("titleCandidate", () => {
  it("strips the document type from a title", () => {
    expect(titleCandidate(["# Westgate Commons — Property Summary"])).toBe("Westgate Commons");
    expect(titleCandidate(["Westgate Commons — Market Overview"])).toBe("Westgate Commons");
    expect(titleCandidate(["Westgate Commons - Rent Roll"])).toBe("Westgate Commons");
  });

  it("returns the line unchanged when it is just a name", () => {
    expect(titleCandidate(["Westgate Commons"])).toBe("Westgate Commons");
  });

  it("skips a label/value first line", () => {
    expect(titleCandidate(["Year Built: 1998", "Westgate Commons"])).toBe("Westgate Commons");
  });
});

describe("extractFragments", () => {
  const of = async (name: string) => {
    const file = pileFile(name);
    return extractFragments(file, await parseSource(file));
  };
  const byTarget = (fragments: FieldFragment[], target: string) => fragments.filter((f) => f.target === target);

  it("turns a rent roll into one availability fragment per suite, verbatim", async () => {
    const fragments = await of("rent-roll.csv");
    const rows = byTarget(fragments, "availability");
    expect(rows).toHaveLength(8);
    expect(rows[0]!.values).toMatchObject({ suite: "210", area: "2,480 SF", rent: "$26.50", status: "Available" });
    expect(rows[0]!.locator).toMatch(/row 2$/);
  });

  it("does NOT mine a spreadsheet's flattened text as prose", async () => {
    // A table also carries a text view (useful for stray labelled figures). Treating it as prose
    // produced a property named "Suite Floor Available Area (RSF) Asking Rent Status Use".
    const fragments = await of("rent-roll.csv");
    expect(byTarget(fragments, "property.name")).toHaveLength(0);
    expect(byTarget(fragments, "description")).toHaveLength(0);
  });

  it("reads labelled facts, bulleted amenities and a windowed contact from prose", async () => {
    const fragments = await of("property-summary.md");
    expect(byTarget(fragments, "facts").map((f) => f.values.label)).toEqual(
      expect.arrayContaining(["Total Building Area", "Year Built", "Parking", "Tenancy"]),
    );
    expect(byTarget(fragments, "amenities")).toHaveLength(6);
    // The name, title, phone and email arrive on four consecutive lines.
    expect(byTarget(fragments, "contacts")[0]!.values).toMatchObject({
      name: "Marcus Idowu",
      title: "Senior Vice President",
      phone: "+1 214 555 0182",
      email: "marcus.idowu@example.com",
    });
    expect(byTarget(fragments, "links")[0]!.values.value).toMatch(/^https:/);
  });

  it("files the location paragraph as locationDescription and the building one as description", async () => {
    const fragments = await of("property-summary.md");
    expect(byTarget(fragments, "description")[0]!.values.value).toMatch(/^Westgate Commons is a nine-storey/);
    // "repositioned in 2021" must not count as a location signal.
    expect(byTarget(fragments, "locationDescription")[0]!.values.value).toMatch(/^Positioned at the intersection/);
  });

  it("reads space-separated label/figure rows out of a PDF, where there are no colons", async () => {
    const fragments = await of("market-overview.pdf");
    const facts = byTarget(fragments, "facts");
    expect(facts.map((f) => `${f.values.label}=${f.values.value}`)).toEqual(
      expect.arrayContaining(["Submarket Vacancy=11.4%", "Class A Asking Rent=$29.40 PSF", "Trailing 12-Month Absorption=412,000 SF"]),
    );
  });

  it("keeps a multi-figure row in extras rather than dropping it", async () => {
    const extras = byTarget(await of("market-overview.pdf"), "extras");
    expect(extras.map((f) => f.values.label)).toEqual(expect.arrayContaining(["Parkway Center", "Northgate III"]));
    expect(extras[0]!.values.value).toContain("$41,200,000");
  });

  it("passes a canonical data.json through as itself rather than guessing at it", () => {
    const dir = tmp();
    const record = {
      property: { name: "Canonical Court", address: "1 Main St" },
      facts: [{ label: "Year Built", value: "2001" }],
      amenities: ["Gym"],
      availability: [{ suite: "100", area: "1,000 SF" }],
    };
    const file = fileAt(dir, "data.json", JSON.stringify(record));
    const fragments = extractFragments(file, { shape: "record", text: "", tables: [], pages: null, partial: false, warnings: [] }, { canonical: record });
    expect(fragments.find((f) => f.target === "property.name")!.values.value).toBe("Canonical Court");
    expect(fragments.filter((f) => f.target === "availability")).toHaveLength(1);
    expect(fragments.every((f) => f.confidence >= 0.9)).toBe(true);
  });
});

// ------------------------------------------------------------------------------------ folds
describe("foldText", () => {
  const frag = (over: Partial<FieldFragment>): FieldFragment => ({
    target: "facts",
    key: "Year Built",
    values: { label: "Year Built", value: "1998" },
    unit: null,
    group: null,
    sourceId: "a.md",
    locator: null,
    confidence: 0.7,
    ...over,
  });

  it("raises confidence when two sources agree", () => {
    const { fragments, conflicts } = foldText([frag({}), frag({ sourceId: "b.pdf" })]);
    expect(fragments).toHaveLength(1);
    expect(fragments[0]!.confidence).toBeGreaterThan(0.7);
    expect(conflicts).toHaveLength(0);
  });

  it("flags a cross-file disagreement WITH provenance and keeps both claims", () => {
    const { fragments, conflicts } = foldText([
      frag({ values: { label: "Total Building Area", value: "12,582 SF" }, key: "Total Building Area", sourceId: "rentroll.xlsx", confidence: 0.85 }),
      frag({ values: { label: "Total Building Area", value: "14,000 SF" }, key: "Total Building Area", sourceId: "flyer.pdf", confidence: 0.6 }),
    ]);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]!.claims.map((c) => c.sourceId).sort()).toEqual(["flyer.pdf", "rentroll.xlsx"]);
    // Both survive: the fold flags, reconcile decides.
    expect(fragments).toHaveLength(2);
  });

  it("counts each source's contribution", () => {
    const { contributions } = foldText([frag({}), frag({ key: "Floors", values: { label: "Floors", value: "9" } }), frag({ sourceId: "b.pdf", key: "Parking", values: { label: "Parking", value: "3.2" } })]);
    expect(contributions).toEqual({ "a.md": 2, "b.pdf": 1 });
  });
});

describe("foldImages", () => {
  const facet = (over: Partial<ImageFacet>): ImageFacet => ({
    path: "images/a.webp",
    sourceId: "images/a.webp",
    subject: "tower",
    slug: "tower",
    seen: true,
    orientation: "landscape",
    cropSafe: true,
    suitability: ["hero", "gallery"],
    alt: "a tower",
    dedupeKey: "tower-front",
    confidence: 0.8,
    ...over,
  });

  it("collapses near-identical frames, keeping the crop-safe one", () => {
    const { facets, dropped } = foldImages([
      facet({ path: "a.webp", cropSafe: false }),
      facet({ path: "b.webp", cropSafe: true }),
    ]);
    expect(facets.map((f) => f.path)).toEqual(["b.webp"]);
    expect(dropped[0]!.because).toMatch(/near-identical/);
  });

  it("drops an unusable shot", () => {
    const { facets, dropped } = foldImages([facet({ path: "blur.webp", suitability: ["unusable"], dedupeKey: "blur" })]);
    expect(facets).toHaveLength(0);
    expect(dropped[0]!.because).toMatch(/unusable/);
  });

  it("ranks heroes by crop-safety then orientation — a bleed cover crops hard", () => {
    const { ranked } = foldImages([
      facet({ path: "portrait.webp", orientation: "portrait", cropSafe: true, dedupeKey: "p" }),
      facet({ path: "unsafe.webp", cropSafe: false, dedupeKey: "u" }),
      facet({ path: "best.webp", cropSafe: true, dedupeKey: "b" }),
    ]);
    expect(ranked.hero![0]).toBe("best.webp");
    expect(ranked.hero!.at(-1)).toBe("unsafe.webp");
  });

  it("never claims crop-safety for an image nobody looked at", () => {
    const facetFromName = heuristicFacet({ ...pileFile("images/lobby.webp"), sha256: "abc123def456" });
    expect(facetFromName.cropSafe).toBe(false);
    expect(facetFromName.confidence).toBeLessThan(0.5);
  });

  it("routes a map and a floor plan by filename when there is no vision call", () => {
    expect(heuristicFacet({ ...pileFile("site-map.webp"), name: "site-map.webp" }).suitability).toEqual(["map"]);
    expect(heuristicFacet({ ...pileFile("floor-2.png"), name: "floor-2.png" }).suitability).toEqual(["floorplan"]);
  });
});

// ----------------------------------------------------------------------------------- triage
describe("triage", () => {
  const manifest = (names: string[]): SourceFile[] =>
    names.map((name) => ({
      sourceId: name,
      name,
      path: `/tmp/${name}`,
      ext: name.split(".").pop()!.toLowerCase(),
      bytes: 1000,
      head: null,
      sha256: name,
    }));

  it("routes by extension and names, without opening anything", () => {
    const routed = heuristicTriage(manifest(["rent_roll_2026.xlsx", "hero.webp", "financials-t12.pdf", "brand-style-guide.pdf", "archive.zip"]));
    expect(routed.map((r) => `${r.sourceId}:${r.role}/${r.lane}`)).toEqual([
      "rent_roll_2026.xlsx:rentroll/text",
      "hero.webp:image/image",
      "financials-t12.pdf:financials/text",
      "brand-style-guide.pdf:brand/text",
      "archive.zip:noise/skip",
    ]);
  });

  it("states WHY each file went where it did", () => {
    expect(heuristicTriage(manifest(["archive.zip"]))[0]!.why).toMatch(/archives are not expanded/);
  });

  it("overrides a model that puts an image in the text lane — the format decides the lane", async () => {
    const routed = await triageSources(manifest(["photo.webp"]), {
      classify: async () => [{ sourceId: "photo.webp", role: "record", lane: "text", why: "model got it wrong" }],
    });
    expect(routed[0]!.lane).toBe("image");
    expect(routed[0]!.role).toBe("record"); // the ROLE is the model's to refine
  });

  it("honours a model's decision to skip a file", async () => {
    const routed = await triageSources(manifest(["screenshot.png"]), {
      classify: async () => [{ sourceId: "screenshot.png", role: "noise", lane: "skip", why: "a desktop screenshot" }],
    });
    expect(routed[0]!.lane).toBe("skip");
  });

  it("falls back to the heuristic when the model throws", async () => {
    const routed = await triageSources(manifest(["rent_roll.csv"]), {
      classify: async () => {
        throw new Error("provider down");
      },
    });
    expect(routed[0]!.role).toBe("rentroll");
  });
});

describe("scopeOf", () => {
  it("states a reason for every out-of-scope format", () => {
    expect(scopeOf("zip")).toMatchObject({ inScope: false, lane: "skip" });
    expect(scopeOf("zip").reason).toMatch(/zip bomb/);
    expect(scopeOf("heic").reason).toMatch(/decoder/);
    expect(scopeOf("doc").reason).toMatch(/pre-2007/);
  });
});

// -------------------------------------------------------------------------------- reconcile
describe("resolveIdentity", () => {
  const nameFrag = (value: string, sourceId: string, confidence = 0.6): FieldFragment => ({
    target: "property.name",
    key: null,
    values: { value },
    unit: null,
    group: null,
    sourceId,
    locator: "title",
    confidence,
  });

  it("takes the dominant cluster when sources agree", () => {
    const identity = resolveIdentity([nameFrag("Westgate Commons", "a.md"), nameFrag("Westgate Commons", "b.pdf")]);
    expect(identity.name).toBe("Westgate Commons");
    expect(identity.flagged).toHaveLength(0);
  });

  it("flags a file about a DIFFERENT asset instead of merging it in silently", () => {
    const identity = resolveIdentity([
      nameFrag("Westgate Commons", "a.md"),
      nameFrag("Westgate Commons", "b.pdf"),
      nameFrag("Northgate Industrial Park", "stray.pdf"),
    ]);
    expect(identity.name).toBe("Westgate Commons");
    expect(identity.flagged).toEqual([{ sourceId: "stray.pdf", why: expect.stringContaining("Northgate Industrial Park") }]);
    expect(identity.cluster).not.toContain("stray.pdf");
  });

  it("leaves the name empty rather than inventing one, so the schema gate can name the field", () => {
    expect(resolveIdentity([]).name).toBe("");
  });
});

describe("mergeRecord", () => {
  const frag = (target: FieldFragment["target"], values: Record<string, string>, over: Partial<FieldFragment> = {}): FieldFragment => ({
    target,
    key: values.label ?? values.suite ?? values.name ?? values.value ?? null,
    values,
    unit: null,
    group: null,
    sourceId: "a.md",
    locator: null,
    confidence: 0.7,
    ...over,
  });
  const identity = { name: "Westgate Commons", address: null, cluster: ["a.md"], flagged: [] };

  it("combines a row's columns across sources instead of picking one", () => {
    const { record } = mergeRecord(
      [
        frag("availability", { suite: "210", area: "2,480 SF" }),
        frag("availability", { suite: "210", rent: "$26.50", status: "Available" }, { sourceId: "b.csv" }),
      ],
      [],
      identity,
      [],
    );
    expect((record.availability as Record<string, string>[])[0]).toMatchObject({
      suite: "210",
      area: "2,480 SF",
      rent: "$26.50",
      status: "Available",
    });
  });

  it("computes a total available area and records it as an assumption, not a fact from nowhere", () => {
    const { record, assumptions } = mergeRecord(
      [frag("availability", { suite: "1", area: "1,000 SF" }), frag("availability", { suite: "2", area: "2,500 SF" })],
      [],
      identity,
      [],
    );
    expect((record.facts as { label: string; value: string }[]).find((f) => f.label === "Total Available Area")?.value).toBe("3,500 SF");
    expect(assumptions[0]!.because).toMatch(/summed the 2 suite areas/);
  });

  it("keeps everything with no typed home in extras", () => {
    const { record } = mergeRecord([frag("extras", { label: "Zoning", value: "PD-14" }, { group: "Entitlements" })], [], identity, []);
    expect(record.extras).toEqual([{ group: "Entitlements", label: "Zoning", value: "PD-14" }]);
  });

  it("dedupes near-identical amenity phrasings", () => {
    const { record } = mergeRecord(
      [frag("amenities", { value: "Fitness centre" }), frag("amenities", { value: "fitness centre" }), frag("amenities", { value: "Conference rooms" })],
      [],
      identity,
      [],
    );
    expect(record.amenities).toEqual(["Fitness centre", "Conference rooms"]);
  });

  it("writes provenance for every field it placed", () => {
    const { provenance } = mergeRecord([frag("facts", { label: "Year Built", value: "1998" })], [], identity, []);
    expect(provenance["facts[0]"]).toMatchObject({ sourceId: "a.md", authored: false });
  });

  it("records an assumption whose `chose` is what the record actually holds", () => {
    // The merge keeps the LONGEST description; an assumption that named the highest-confidence
    // claim instead would disagree with the record it is supposed to explain.
    const long = "A".repeat(300);
    const short = "B".repeat(80);
    const { record, assumptions } = mergeRecord(
      [frag("description", { value: short }, { confidence: 0.9 }), frag("description", { value: long }, { sourceId: "b.pdf", confidence: 0.5 })],
      [],
      identity,
      [{ target: "description", key: null, claims: [
        { value: short, sourceId: "a.md", confidence: 0.9, partial: false, locator: null },
        { value: long, sourceId: "b.pdf", confidence: 0.5, partial: false, locator: null },
      ] }],
    );
    expect(record.description).toBe(long);
    expect(assumptions.find((a) => a.about === "description")!.chose.startsWith("A")).toBe(true);
  });

  it("excludes a flagged source's fragments from the record entirely", () => {
    const { record } = mergeRecord(
      [frag("facts", { label: "Year Built", value: "1998" }), frag("facts", { label: "Owner", value: "Someone Else" }, { sourceId: "stray.pdf" })],
      [],
      { ...identity, flagged: [{ sourceId: "stray.pdf", why: "different asset" }] },
      [],
    );
    expect((record.facts as { label: string }[]).map((f) => f.label)).toEqual(["Year Built"]);
  });
});

describe("buildDossier", () => {
  it("reports each source's lane, role, partial flag and contribution count", () => {
    const { dossier } = buildDossier({
      fragments: [
        {
          target: "property.name",
          key: null,
          values: { value: "Westgate Commons" },
          unit: null,
          group: null,
          sourceId: "a.md",
          locator: "title",
          confidence: 0.6,
        },
      ],
      facets: [],
      conflicts: [],
      skipped: [{ sourceId: "bad.pdf", code: "CORRUPT", reason: "not a pdf", attempts: 1 }],
      triaged: [
        { sourceId: "a.md", role: "record", lane: "text", why: "x" },
        { sourceId: "bad.pdf", role: "record", lane: "text", why: "x" },
        { sourceId: "z.zip", role: "noise", lane: "skip", why: "archive" },
      ],
      contributions: { "a.md": 1 },
      partialSources: new Set(["a.md"]),
    });
    expect(dossier.sources).toEqual([
      { sourceId: "a.md", role: "record", lane: "text", partial: true, fragments: 1 },
      { sourceId: "bad.pdf", role: "record", lane: "text", partial: false, fragments: 0 },
    ]);
    expect(dossier.skipped[0]!.code).toBe("CORRUPT");
  });
});

// -------------------------------------------------------------------------------- the worker
describe("a record that arrived wearing the wrong extension", () => {
  // A live run dropped a CRM export saved as "property copy.txt". Nothing recognised it, the text
  // lane mined its JSON as prose, and the brochure's property name became `"attributes": {`.
  const RAW = JSON.stringify({
    attributes: { type: "Property__c", url: "/services/data/v59.0/sobjects/Property__c/a0X" },
    Name: "Westgate Commons",
    Building_Size__c: 214_600,
  });

  it("is read as JSON, because the extension is a claim and the content is a fact", async () => {
    const dir = tmp();
    const parsed = await parseSource(fileAt(dir, "property copy.txt", RAW));
    expect(parsed.json).toMatchObject({ Name: "Westgate Commons" });
    expect(parsed.warnings.join(" ")).toMatch(/read as JSON/);
  });

  it("still reads prose that merely starts with a brace", async () => {
    const dir = tmp();
    const parsed = await parseSource(fileAt(dir, "notes.txt", "{not json at all — just a note that opens oddly}"));
    expect(parsed.json).toBeFalsy();
    expect(parsed.text).toMatch(/just a note/);
  });

  it("is distilled by normalize.mjs rather than mined for facts", async () => {
    const dir = tmp();
    const result = await runTextWorker(fileAt(dir, "property copy.txt", RAW), undefined, {
      distil: async () => ({ property: { name: "Westgate Commons" }, facts: [{ label: "Building Size", value: "214,600 SF" }] }),
    });
    expect(result.isError).toBe(false);
    if (result.isError) return;
    const fragments = result.fragments as FieldFragment[];
    expect(fragments.map((f) => f.target)).toContain("property.name");
    // The name is the distilled one — not a JSON key, and not anything the prose miner invented.
    expect(fragments.find((f) => f.target === "property.name")?.values.value).toBe("Westgate Commons");
    expect(result.warnings.join(" ")).toMatch(/distilled by normalize\.mjs/);
  });

  it("is skipped with a reason when it cannot be distilled — never read as prose instead", async () => {
    const dir = tmp();
    const result = await runTextWorker(fileAt(dir, "property copy.txt", RAW), undefined, { distil: async () => null });
    expect(result).toMatchObject({ isError: true, code: "CORRUPT", isRepeatable: false });
  });
});

describe("runTextWorker", () => {
  it("returns an isError envelope for a source that will never read", async () => {
    const result = await runTextWorker(pileFile("scan-of-flyer.pdf"), undefined, {});
    expect(result).toMatchObject({ isError: true, code: "CORRUPT", isRepeatable: false });
  });

  it("keeps the mechanical extraction when the structurer fails — a readable file is not a skip", async () => {
    const result = await runTextWorker(pileFile("rent-roll.csv"), undefined, {
      structure: async () => {
        throw new Error("provider exploded");
      },
    });
    expect(result.isError).toBe(false);
    if (!result.isError) {
      expect(result.fragments.length).toBeGreaterThan(0);
      expect(result.warnings.join(" ")).toMatch(/mechanical extractor/);
    }
  });

  it("re-stamps the sourceId, so a worker cannot attribute its findings to another file", async () => {
    const result = await runTextWorker(pileFile("property-summary.md"), undefined, {
      structure: async () => [
        {
          target: "facts",
          key: "Year Built",
          values: { label: "Year Built", value: "1998" },
          unit: null,
          group: null,
          sourceId: "SOMEONE-ELSES-FILE.pdf",
          locator: null,
          confidence: 0.9,
        },
      ],
    });
    expect(result.isError).toBe(false);
    if (!result.isError) expect(result.fragments.every((f) => (f as FieldFragment).sourceId === "property-summary.md")).toBe(true);
  });
});

// --------------------------------------------------------------------------- the whole pile
describe("the fixture pile, end to end and keyless", () => {
  it("scans, triages, reads and reconciles a mixed drop into one canonical record", async () => {
    const log = new RunLog("test-intake");
    const result = await withRunLog(log, () => runIntake(PILE, { retry: { maxAttempts: 1, initialInterval: 1 } }));
    const record = result.dossier.record as Record<string, any>;

    // Identity is DERIVED: three documents' titles agree on it.
    expect(result.dossier.identity.name).toBe("Westgate Commons");

    // Every family the pile can support, from four different file formats.
    expect(record.availability).toHaveLength(8);
    expect(record.availability[0]).toMatchObject({ suite: "210", area: "2,480 SF", rent: "$26.50" });
    expect(record.amenities).toHaveLength(6);
    expect(record.contacts[0]).toMatchObject({ name: "Marcus Idowu", email: "marcus.idowu@example.com" });
    expect(record.facts.map((f: { label: string }) => f.label)).toEqual(expect.arrayContaining(["Total Building Area", "Submarket Vacancy"]));
    expect(record.description).toMatch(/nine-storey office building/);
    expect(record.locationDescription).toMatch(/Positioned at the intersection/);
    expect(record.images).toEqual(["images/exterior-plaza.webp", "images/lobby.webp"]);
    expect(record.extras.length).toBeGreaterThan(0);

    // The corrupt file is skipped with its code; the archive is skipped with a stated reason.
    expect(result.skipped.find((s) => s.sourceId === "scan-of-flyer.pdf")).toMatchObject({ code: "CORRUPT" });
    expect(result.skipped.find((s) => s.sourceId === "notes.zip")?.reason).toMatch(/archives are not expanded/);

    // A computed total is an assumption, stated.
    expect(result.assumptions.some((a) => a.about === "total available area")).toBe(true);

    // Provenance covers what was placed.
    expect(Object.keys(result.dossier.provenance).length).toBeGreaterThan(20);
  }, 120_000);

  it("re-reads nothing it does not have to: the manifest hashes content", () => {
    const first = scanSources(PILE);
    const second = scanSources(PILE);
    expect(first.sources.map((s) => s.sha256)).toEqual(second.sources.map((s) => s.sha256));
    expect(new Set(first.sources.map((s) => s.sha256)).size).toBe(first.sources.length);
  });
});
