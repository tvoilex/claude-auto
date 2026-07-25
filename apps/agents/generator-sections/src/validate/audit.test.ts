// The validator's own tests, written against HAND-BUILT broken artifacts.
//
// This is the component whose bugs are invisible: a validator that silently stops noticing
// misplacement looks exactly like a validator with nothing to report. So every finding kind gets a
// deliberately broken artifact that must produce it, and — just as important — the legitimate
// lookalikes must NOT produce it (a derived rollup is not fabrication, a furniture page is not an
// empty page, a normal section gap is not a blank run).
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { ContentBrief } from "../brief/types";
import { validateArtifact } from "./audit";
import { fillVariance, scoreFindings } from "./findings";
import { readFillMin } from "./whitespace";
import type { Finding } from "./types";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------- fixture builder
interface SectionSpec {
  type: string;
  variant: string;
  /** role → value(s), exactly as a plan carries them. */
  content: Record<string, unknown>;
  bleed?: boolean;
}
interface PageSpec {
  label?: string;
  furniture?: string;
  sections: SectionSpec[];
  /** quality.json numbers for this page. */
  fill?: number;
  clipPx?: number;
  brokenImages?: string[];
  /** measure_sections boxes: [top, bottom] per section, page-relative px. */
  boxes?: [number, number][];
}

const RECORD = {
  property: { name: "Spaces The Colonnade", address: "Dallas Parkway, 12th Floor, Addison, TX 75001" },
  description: "A twelve-storey office building with structured parking and a renovated lobby.",
  facts: [
    { label: "Total Building Area", value: "312,000 SF" },
    { label: "Year Built", value: "1985" },
    { label: "Parking", value: "3.5 / 1,000 SF" },
  ],
  amenities: ["Conference centre", "Fitness centre", "Structured parking"],
  availability: [
    { suite: "1200", area: "2,430 SF", rent: "$28.00", status: "Available" },
    { suite: "1450", area: "5,120 SF", rent: "$29.50", status: "Available" },
    { suite: "0900", area: "1,880 SF", rent: "$27.00", status: "Available" },
  ],
  contacts: [{ name: "Dana Reyes", title: "Vice President", phone: "+1 214 555 0134", email: "dana.reyes@example.com" }],
};

/** Render the artifact the way compose.mjs does: slot markers become data-role/data-kind. */
function renderArtifact(pages: PageSpec[]): string {
  const sections = (page: PageSpec) =>
    page.sections
      .map((section) => {
        const slots = Object.entries(section.content)
          .flatMap(([role, raw]) => (Array.isArray(raw) ? raw.map((v) => [role, v] as const) : [[role, raw] as const]))
          .filter(([, value]) => value != null && value !== "")
          .map(([role, value], i) =>
            role.startsWith("media.")
              ? `<img data-slot="s-${i}" data-role="${role}" data-kind="image" src="${String(value)}">`
              : `<span data-slot="s-${i}" data-role="${role}" data-kind="text">${String(value)}</span>`,
          )
          .join("\n    ");
        return `  <section class="sec-${section.type}" data-section data-component="${section.type}" data-variant="${section.variant}"${section.bleed ? " data-bleed" : ""}>
    ${slots}
  </section>`;
      })
      .join("\n");
  const body = pages
    .map(
      (page, i) =>
        `<section class="page" data-page data-page-id="p${i + 1}" data-mode="flex"${page.label ? ` data-label="${page.label}"` : ""}${page.furniture ? ` data-furniture="${page.furniture}"` : ""}>
${sections(page)}
</section>`,
    )
    .join("\n");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>t</title>
<style data-composer="brand">@page{ size:8.5in 11in; margin:0; }</style></head>
<body><article data-doc data-repr-version="artifact-1">
${body}
</article></body></html>`;
}

function fixture(pages: PageSpec[], opts: { record?: Record<string, unknown>; brief?: ContentBrief | null } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "validate-"));
  dirs.push(dir);
  writeFileSync(join(dir, "brochure.html"), renderArtifact(pages));
  writeFileSync(
    join(dir, "plan.json"),
    JSON.stringify({
      title: "t",
      page: { width: "8.5in", height: "11in" },
      pages: pages.map((p) => ({ ...(p.label ? { label: p.label } : {}), sections: p.sections })),
    }),
  );
  writeFileSync(join(dir, "data.json"), JSON.stringify(opts.record ?? RECORD));
  writeFileSync(
    join(dir, "quality.json"),
    JSON.stringify({
      pass: true,
      failures: [],
      warnings: [],
      pages: pages.map((p, i) => ({
        n: i + 1,
        label: p.label ?? null,
        furniture: p.furniture ?? null,
        sections: p.sections.length,
        clipPx: p.clipPx ?? 0,
        fill: p.fill ?? 0.8,
        brokenImages: p.brokenImages ?? [],
        imageCount: 0,
      })),
    }),
  );
  const withBoxes = pages.filter((p) => p.boxes);
  if (withBoxes.length) {
    writeFileSync(
      join(dir, "sections.json"),
      JSON.stringify({
        pageWpx: 816,
        pageHpx: 1056,
        pages: pages.map((p, i) => ({
          n: i + 1,
          label: p.label ?? null,
          furniture: p.furniture ?? null,
          rectPx: 1056,
          padTopPx: 57.6,
          padBottomPx: 57.6,
          contentBottomPx: 900,
          sections: (p.boxes ?? []).map(([topPx, bottomPx], j) => ({
            i: j,
            type: p.sections[j]?.type ?? "unknown",
            variant: p.sections[j]?.variant ?? "unknown",
            hPx: bottomPx - topPx,
            topPx,
            bottomPx,
          })),
        })),
      }),
    );
  }
  return dir;
}

const run = (dir: string, brief?: ContentBrief | null) => validateArtifact({ artifactDir: dir, brief, measure: false });
const kinds = (findings: Finding[]) => findings.map((f) => f.kind);
const briefWith = (commitments: ContentBrief["commitments"], copy: ContentBrief["copy"] = []): ContentBrief => ({
  emphasis: [],
  exclude: [],
  factOrder: [],
  amenityOrder: [],
  copy,
  commitments,
  notes: [],
});

// A page that is fine in every way — the control for every test below.
const HEALTHY_PAGE: PageSpec = {
  sections: [
    {
      type: "facts",
      variant: "facts-table",
      content: {
        "copy.heading": "Property Facts",
        "fact.label": ["Total Building Area", "Year Built", "Parking"],
        "fact.value": ["312,000 SF", "1985", "3.5 / 1,000 SF"],
      },
    },
  ],
  fill: 0.82,
  boxes: [[60, 900]],
};

describe("placement", () => {
  it("passes a committed fact that landed in a facts section", async () => {
    const report = await run(
      fixture([HEALTHY_PAGE]),
      briefWith([{ target: "facts", key: "Total Building Area", section: "facts", why: "headline size" }]),
    );
    expect(report.pass).toBe(true);
    expect(report.commitments).toMatchObject({ total: 1, placed: 1, misplaced: 0, missing: 0 });
  });

  it("flags a rent figure that landed in an amenities section", async () => {
    const dir = fixture([
      {
        sections: [
          {
            type: "amenities",
            variant: "amenities-chips",
            content: { "copy.heading": "Amenities", "amenity.name": ["Conference centre", "$28.00"] },
          },
        ],
        fill: 0.7,
        boxes: [[60, 700]],
      },
    ]);
    const report = await run(dir, briefWith([{ target: "availability", key: "1200", section: "availability", why: "the lead suite" }]));
    expect(kinds(report.findings)).toContain("MISPLACED");
    const finding = report.findings.find((f) => f.kind === "MISPLACED")!;
    expect(finding.severity).toBe("hard");
    expect(finding.sectionType).toBe("amenities");
    expect(finding.detail).toMatch(/reads as something it is not/);
    expect(report.pass).toBe(false);
  });

  it("flags a committed field that appears nowhere in the artifact", async () => {
    const report = await run(
      fixture([HEALTHY_PAGE]),
      briefWith([{ target: "contacts", key: "Dana Reyes", section: "contact", why: "the only broker" }]),
    );
    const finding = report.findings.find((f) => f.kind === "MISSING")!;
    expect(finding.severity).toBe("hard");
    expect(finding.detail).toMatch(/appears nowhere in the artifact/);
    expect(report.commitments.missing).toBe(1);
  });

  it("warns when the brief committed to something the record does not hold", async () => {
    const report = await run(
      fixture([HEALTHY_PAGE]),
      briefWith([{ target: "tenants", key: "Nonexistent Tenant", section: "tenants", why: "invented" }]),
    );
    const finding = report.findings.find((f) => f.kind === "MISSING")!;
    expect(finding.severity).toBe("warn");
    expect(finding.detail).toMatch(/the record holds no such value/);
  });

  it("accepts a fact restated in authored copy — copy is always an acceptable home", async () => {
    const dir = fixture([
      {
        sections: [
          {
            type: "summary",
            variant: "summary-lede",
            content: { "copy.heading": "312,000 SF in the heart of Addison", "copy.body": RECORD.description },
          },
        ],
        fill: 0.8,
        boxes: [[60, 800]],
      },
    ]);
    const report = await run(dir, briefWith([{ target: "facts", key: "Total Building Area", section: "summary", why: "the headline" }]));
    expect(kinds(report.findings)).not.toContain("MISPLACED");
    expect(report.commitments.placed).toBe(1);
  });

  it("derives commitments from the plan when there is no brief", async () => {
    const report = await run(fixture([HEALTHY_PAGE]));
    expect(report.commitments.total).toBeGreaterThan(0);
    expect(report.commitments.placed).toBe(report.commitments.total);
  });
});

describe("geometry", () => {
  it("fails a clipped page", async () => {
    const report = await run(fixture([{ ...HEALTHY_PAGE, clipPx: 42 }]));
    const finding = report.findings.find((f) => f.kind === "CLIPPED")!;
    expect(finding.severity).toBe("hard");
    expect(finding.detail).toMatch(/42px past the page bottom/);
  });

  it("does not fail a clip within the tolerance the gate itself allows", async () => {
    const report = await run(fixture([{ ...HEALTHY_PAGE, clipPx: 4 }]));
    expect(kinds(report.findings)).not.toContain("CLIPPED");
  });

  it("warns on a page under the gate's own fill floor, and reads that floor from the gate", async () => {
    const report = await run(fixture([{ ...HEALTHY_PAGE, fill: 0.3 }]));
    const finding = report.findings.find((f) => f.kind === "UNDERFILLED")!;
    expect(finding.severity).toBe("warn");
    expect(report.thresholds.fillMin).toBe(readFillMin().value);
    expect(report.thresholds.fillMinSource).toBe("quality_check.mjs FILL_MIN");
  });

  it("catches a contiguous blank band on a page whose fill ratio passes", async () => {
    // 70% full, and a 300px hole in the middle: the exact case a ratio cannot see.
    const dir = fixture([
      {
        sections: [
          { type: "facts", variant: "facts-table", content: { "fact.label": ["Year Built"], "fact.value": ["1985"] } },
          { type: "amenities", variant: "amenities-chips", content: { "amenity.name": ["Fitness centre"] } },
        ],
        fill: 0.7,
        boxes: [
          [60, 300],
          [620, 900],
        ],
      },
    ]);
    const report = await run(dir);
    const finding = report.findings.find((f) => f.kind === "BLANK_RUN")!;
    expect(finding.severity).toBe("hard");
    expect(finding.detail).toMatch(/blank band between facts and amenities/);
    expect(finding.measured?.gapPx).toBe(320);
    expect(report.pass).toBe(false);
  });

  it("treats a normal inter-section gap as rhythm, not a hole", async () => {
    const dir = fixture([
      {
        sections: [
          { type: "facts", variant: "facts-table", content: { "fact.label": ["Year Built"], "fact.value": ["1985"] } },
          { type: "amenities", variant: "amenities-chips", content: { "amenity.name": ["Fitness centre"] } },
        ],
        fill: 0.85,
        boxes: [
          [60, 480],
          [514, 900], // the page's own 34px flex gap
        ],
      },
    ]);
    const report = await run(dir);
    expect(kinds(report.findings)).not.toContain("BLANK_RUN");
  });

  it("warns about a large empty tail below the last section", async () => {
    const dir = fixture([{ ...HEALTHY_PAGE, boxes: [[60, 500]] }]);
    const report = await run(dir);
    const finding = report.findings.find((f) => f.kind === "BLANK_RUN")!;
    expect(finding.severity).toBe("warn");
    expect(finding.detail).toMatch(/of empty page below the last section/);
  });

  it("fails an orphaned heading — a section showing nothing but its title", async () => {
    const dir = fixture([
      {
        sections: [{ type: "amenities", variant: "amenities-chips", content: { "copy.heading": "Amenities & Services", "amenity.name": [] } }],
        fill: 0.5,
        boxes: [[60, 200]],
      },
    ]);
    const report = await run(dir);
    const finding = report.findings.find((f) => f.kind === "ORPHAN_HEAD")!;
    expect(finding.severity).toBe("hard");
    expect(finding.detail).toMatch(/shows only its heading/);
  });

  it("fails a broken image", async () => {
    const report = await run(fixture([{ ...HEALTHY_PAGE, brokenImages: ["images/missing.webp"] }]));
    expect(report.findings.find((f) => f.kind === "BROKEN_IMAGE")?.severity).toBe("hard");
  });

  it("exempts a furniture page from the empty-page and fill rules", async () => {
    const dir = fixture([HEALTHY_PAGE, { furniture: "back-cover", label: "Back Cover", sections: [], fill: 1 }]);
    const report = await run(dir);
    expect(kinds(report.findings)).not.toContain("EMPTY_PAGE");
    expect(report.pass).toBe(true);
  });

  it("fails a content page with no sections at all", async () => {
    const dir = fixture([HEALTHY_PAGE, { sections: [], fill: 0.1 }]);
    const report = await run(dir);
    expect(report.findings.find((f) => f.kind === "EMPTY_PAGE")?.severity).toBe("hard");
  });
});

describe("fabrication", () => {
  const authored = (text: string) =>
    fixture([
      {
        sections: [{ type: "summary", variant: "summary-lede", content: { "copy.heading": "Property Overview", "copy.body": text } }],
        fill: 0.8,
        boxes: [[60, 800]],
      },
    ]);

  it("fails authored copy that states a figure the record does not hold", async () => {
    const report = await run(authored("The building offers 480,000 SF across a renovated campus."));
    const finding = report.findings.find((f) => f.kind === "FABRICATION")!;
    expect(finding.severity).toBe("hard");
    expect(finding.detail).toMatch(/480,000/);
    expect(report.pass).toBe(false);
  });

  it("allows authored copy that restates a figure the record DOES hold", async () => {
    const report = await run(authored("At 312,000 SF, the building anchors the Addison corridor."));
    expect(kinds(report.findings)).not.toContain("FABRICATION");
  });

  it("allows a derived rollup — three suites is a fact about the record", async () => {
    const digits = await run(authored("3 suites are available today."));
    expect(kinds(digits.findings)).not.toContain("FABRICATION");
    const words = await run(authored("Three suites are available today."));
    expect(kinds(words.findings)).not.toContain("FABRICATION");
  });

  it("allows a computed column total", async () => {
    // 2,430 + 5,120 + 1,880 = 9,430 SF — nowhere in the record, but it follows from it.
    const report = await run(authored("9,430 SF is available in total."));
    expect(kinds(report.findings)).not.toContain("FABRICATION");
  });

  it("fails an invented year", async () => {
    const report = await run(authored("Delivered in 2019 after a full repositioning."));
    expect(report.findings.some((f) => f.kind === "FABRICATION" && f.severity === "hard")).toBe(true);
  });

  it("fails an invented money figure", async () => {
    const report = await run(authored("Asking rents start at $41.00 per square foot."));
    expect(report.findings.some((f) => f.kind === "FABRICATION" && f.severity === "hard")).toBe(true);
  });

  it("warns — not fails — on an unfamiliar proper noun, because the detection is noisy", async () => {
    const report = await run(authored("Moments from the Galleria and Belt Line retail."));
    const findings = report.findings.filter((f) => f.kind === "FABRICATION");
    expect(findings.length).toBeGreaterThan(0);
    expect(findings.every((f) => f.severity === "warn")).toBe(true);
  });

  it("ignores the record's own prose placed verbatim — that is not authored", async () => {
    const report = await run(authored(RECORD.description));
    expect(kinds(report.findings)).not.toContain("FABRICATION");
  });

  it("never treats a non-copy role as authored — those must match the record verbatim anyway", async () => {
    const dir = fixture([
      {
        sections: [
          { type: "facts", variant: "facts-table", content: { "fact.label": ["Total Building Area"], "fact.value": ["312,000 SF"] } },
        ],
        fill: 0.8,
        boxes: [[60, 800]],
      },
    ]);
    const report = await run(dir);
    expect(kinds(report.findings)).not.toContain("FABRICATION");
  });
});

describe("the score", () => {
  const finding = (kind: Finding["kind"], severity: Finding["severity"]): Finding => ({
    kind,
    severity,
    page: 1,
    sectionIndex: null,
    sectionType: null,
    variant: null,
    detail: "x",
    fix: "none",
  });

  it("makes one hard failure outweigh any number of warnings", () => {
    const oneHard = scoreFindings([finding("CLIPPED", "hard")], []);
    const manyWarnings = scoreFindings(Array.from({ length: 20 }, () => finding("UNDERFILLED", "warn")), []);
    expect(oneHard).toBeGreaterThan(manyWarnings);
  });

  it("weights an invented fact above a clipped page", () => {
    expect(scoreFindings([finding("FABRICATION", "hard")], [])).toBeGreaterThan(scoreFindings([finding("CLIPPED", "hard")], []));
  });

  it("breaks ties on fill variance, so evenly filled pages win", () => {
    const even = scoreFindings([], [0.8, 0.8, 0.8]);
    const lumpy = scoreFindings([], [1, 0.4, 1]);
    expect(lumpy).toBeGreaterThan(even);
    expect(fillVariance([0.8, 0.8, 0.8])).toBe(0);
  });

  it("scores a clean artifact at zero", () => {
    expect(scoreFindings([], [0.8, 0.8])).toBe(0);
  });
});

describe("robustness", () => {
  it("reports a hard finding rather than throwing when the artifact is missing", async () => {
    const dir = mkdtempSync(join(tmpdir(), "validate-empty-"));
    dirs.push(dir);
    const report = await validateArtifact({ artifactDir: dir, measure: false });
    expect(report.pass).toBe(false);
    expect(report.findings[0]!.detail).toMatch(/cannot audit this run/);
  });
});
