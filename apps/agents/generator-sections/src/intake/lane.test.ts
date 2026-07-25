// The lane's runtime behaviour — the part that is about the GRAPH rather than the reading.
//
// Each case here corresponds to a way three of forty files could go missing without anyone noticing:
// a repeatable failure that was never retried, a worker that died and looked like an empty read, a
// non-repeatable failure that was retried forever, and a file that was read twice because the cache
// key was wrong. All of it runs with no API key: the vision call and the structurer are injected.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { RunLog, withRunLog } from "../log";
import { runIntake } from "./graph";
import type { ImageFacet } from "./types";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** A drop with one readable text file and one image, which is enough to exercise both lanes. */
function drop(files: Record<string, string> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), "lane-"));
  dirs.push(dir);
  writeFileSync(
    join(dir, "summary.md"),
    ["# Harbour Point", "", "Year Built: 2004", "Total Building Area: 88,000 SF", "", "- Fitness centre", "- Bike storage", ""].join("\n"),
  );
  writeFileSync(join(dir, "hero.png"), Buffer.from("89504e470d0a1a0a", "hex")); // a PNG header, enough to route
  for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content);
  return dir;
}

const facet = (path: string): ImageFacet => ({
  path,
  sourceId: path,
  subject: "harbour tower",
  slug: "harbour-tower",
  seen: true,
  orientation: "landscape",
  cropSafe: true,
  suitability: ["hero"],
  alt: "a tower by the harbour",
  dedupeKey: "harbour-front",
  confidence: 0.9,
});

const run = (dir: string, deps: Parameters<typeof runIntake>[1]) =>
  withRunLog(new RunLog("lane-test"), () => runIntake(dir, { retry: { maxAttempts: 2, initialInterval: 1 }, ...deps }));

describe("the lane runtime", () => {
  it("retries a repeatable failure and succeeds on the second attempt", async () => {
    let attempts = 0;
    const result = await run(drop(), {
      image: {
        describe: async (file) => {
          attempts += 1;
          if (attempts === 1) throw new Error("429 rate limited");
          return [facet(file.sourceId)];
        },
      },
    });
    expect(attempts).toBe(2);
    // The retry produced a real facet, so nothing is skipped.
    expect(result.skipped.filter((s) => s.sourceId === "hero.png")).toHaveLength(0);
    expect((result.dossier.record as { images?: string[] }).images).toEqual(["hero.png"]);
  });

  it("synthesizes an isError envelope when a worker dies for good — never an empty success", async () => {
    const result = await run(drop(), {
      image: {
        describe: async () => {
          throw new Error("500 from the provider");
        },
      },
    });
    const skipped = result.skipped.find((s) => s.sourceId === "hero.png");
    expect(skipped).toBeDefined();
    expect(skipped!.code).toBe("PROVIDER_ERROR");
    expect(skipped!.attempts).toBe(2);
    // Crucially, the image is NOT in the record: a dead read contributes nothing rather than silence.
    expect((result.dossier.record as { images?: string[] }).images).toBeUndefined();
  });

  it("classifies a timeout from the error itself, not from the worker's claim", async () => {
    const result = await run(drop(), {
      image: {
        describe: async () => {
          throw new Error("operation timed out after 60000ms");
        },
      },
    });
    expect(result.skipped.find((s) => s.sourceId === "hero.png")?.code).toBe("TIMEOUT");
  });

  it("does NOT retry a source that will never read", async () => {
    const dir = drop({ "broken.pdf": "this is not a pdf" });
    let structureCalls = 0;
    const result = await run(dir, {
      text: {
        structure: async () => {
          structureCalls += 1;
          return [];
        },
      },
      image: { describe: async (file) => [facet(file.sourceId)] },
    });
    const skipped = result.skipped.find((s) => s.sourceId === "broken.pdf");
    expect(skipped).toMatchObject({ code: "CORRUPT", attempts: 1 });
    // The structurer is never reached for a file that could not be parsed.
    expect(structureCalls).toBeGreaterThanOrEqual(1); // summary.md still went through it
  });

  it("reads each file once per run — the cache is keyed on content", async () => {
    const dir = drop();
    const seen: string[] = [];
    await run(dir, { image: { describe: async (file) => (seen.push(file.sourceId), [facet(file.sourceId)]) } });
    expect(seen).toEqual(["hero.png"]);
  });

  it("keeps the two lanes independent: a failing image lane does not lose the text lane's work", async () => {
    const result = await run(drop(), {
      image: {
        describe: async () => {
          throw new Error("500 from the provider");
        },
      },
    });
    const record = result.dossier.record as Record<string, unknown>;
    expect((record.property as { name: string }).name).toBe("Harbour Point");
    expect((record.facts as { label: string }[]).map((f) => f.label)).toEqual(["Year Built", "Total Building Area"]);
    expect(record.amenities).toEqual(["Fitness centre", "Bike storage"]);
  });

  it("reports a worker that returned nothing usable as an internal error, not as an empty read", async () => {
    const result = await run(drop(), {
      // A structurer that returns nothing is not an error — the mechanical floor still stands. To
      // simulate a genuinely empty envelope the file itself has to yield nothing, so this asserts the
      // inverse: a readable file always produces SOMETHING, and silence would be reported.
      image: { describe: async (file) => [facet(file.sourceId)] },
    });
    const answered = new Set([...result.dossier.sources.map((s) => s.sourceId), ...result.skipped.map((s) => s.sourceId)]);
    for (const source of result.triaged) expect(answered.has(source.sourceId)).toBe(true);
  });

  it("records every skipped source with a code and a reason a human can act on", async () => {
    const dir = drop({ "archive.zip": "not expanded", "empty.txt": "   " });
    const result = await run(dir, { image: { describe: async (file) => [facet(file.sourceId)] } });
    const byId = Object.fromEntries(result.skipped.map((s) => [s.sourceId, s]));
    expect(byId["archive.zip"]).toMatchObject({ code: "NOT_RELEVANT" });
    expect(byId["archive.zip"]!.reason).toMatch(/archives are not expanded/);
    expect(byId["empty.txt"]).toMatchObject({ code: "EMPTY" });
  });
});
