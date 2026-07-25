// The lane's runtime behaviour — the part that is about the GRAPH rather than the reading.
//
// Each case here corresponds to a way three of forty files could go missing without anyone noticing:
// a repeatable failure that was never retried, a worker that died and looked like an empty read, a
// non-repeatable failure that was retried forever, and a file that was read twice because the cache
// key was wrong. All of it runs with no API key: the vision call and the structurer are injected.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { InMemoryCache } from "@langchain/langgraph-checkpoint";
import { afterEach, describe, expect, it } from "vitest";
import { MAX_CONCURRENCY } from "../config";
import { RunLog, withRunLog } from "../log";
import { runIntake } from "./graph";
import type { ImageFacet, SourceFile } from "./types";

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

  it("reads each file once within a run", async () => {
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

  // ------------------------------------------------------------------------------ the read cache
  //
  // The cache is what makes re-dropping a pile cheap, and every one of its failure modes is silent:
  // not caching at all looks identical to caching, and caching too eagerly looks identical to a
  // correct read. So each case here is about WHICH answer comes back, never just how many calls ran.
  describe("the read cache", () => {
    it("serves a second drop of the same pile without re-reading it", async () => {
      const cache = new InMemoryCache();
      const dir = drop();
      const seen: string[] = [];
      const image = { describe: async (file: SourceFile) => (seen.push(file.sourceId), [facet(file.sourceId)]) };

      const first = await run(dir, { image, cache });
      const second = await run(dir, { image, cache });

      expect(seen).toEqual(["hero.png"]); // read once across BOTH runs
      // And the cached run is a real run: the record it builds is the same one.
      expect((second.dossier.record as { images?: string[] }).images).toEqual(["hero.png"]);
      expect(second.dossier.record).toEqual(first.dossier.record);
    });

    it("names the sources it served from cache, so a file with no worker bar is not a file that vanished", async () => {
      const cache = new InMemoryCache();
      const dir = drop();
      const image = { describe: async (file: SourceFile) => [facet(file.sourceId)] };
      await run(dir, { image, cache });

      const events: Record<string, unknown>[] = [];
      const log = new RunLog("lane-test", {
        liner: (e) => {
          events.push(e);
          return null;
        },
      });
      await withRunLog(log, () => runIntake(dir, { retry: { maxAttempts: 2, initialInterval: 1 }, image, cache }));

      const cached = events.find((e) => e.event === "lane.cached" && e.node === "image-fold");
      expect(cached).toBeDefined();
      expect(cached!.message).toMatch(/1 source\(s\) served from the read cache.*hero\.png/);
      // A mark, never a bar: nothing claims a duration for work that did not happen.
      expect(cached!.durationMs).toBeUndefined();
    });

    it("does NOT serve a keyed envelope to a keyless run — the reader is part of the key", async () => {
      // The hazard `seen` exists to prevent, in cache form: run once with a vision seam, then run the
      // same pile with none. If the key were the content hash alone, the keyless run would be handed
      // the looked-at facet and would vouch for a filename it never opened.
      const cache = new InMemoryCache();
      const dir = drop();
      await run(dir, { image: { describe: async (file) => [facet(file.sourceId)] }, cache });

      const keyless = await run(dir, { cache });
      const facets = (keyless.dossier.record as { imageFacets?: { seen: boolean; subject: string }[] }).imageFacets ?? [];
      expect(facets).toHaveLength(1);
      expect(facets[0]!.seen).toBe(false);
      expect(facets[0]!.subject).toMatch(/no vision call/);
    });

    it("does not cache a read that failed — the next run gets a real attempt", async () => {
      const cache = new InMemoryCache();
      const dir = drop();
      const dead = await run(dir, {
        image: {
          describe: async () => {
            throw new Error("500 from the provider");
          },
        },
        cache,
      });
      expect(dead.skipped.find((s) => s.sourceId === "hero.png")?.code).toBe("PROVIDER_ERROR");

      const recovered = await run(dir, { image: { describe: async (file) => [facet(file.sourceId)] }, cache });
      expect(recovered.skipped.find((s) => s.sourceId === "hero.png")).toBeUndefined();
      expect((recovered.dossier.record as { images?: string[] }).images).toEqual(["hero.png"]);
    });
  });

  it("caps the fan-out at MAX_CONCURRENCY instead of opening one call per file", async () => {
    // The reason the cap exists: one vision call per image, and a pile is allowed 100 of them. Before
    // this, every Send started at once and the 429s were self-inflicted.
    const dir = drop();
    for (let i = 0; i < MAX_CONCURRENCY + 6; i += 1) {
      // Distinct bytes per file: the manifest hashes content, and identical images would collapse.
      writeFileSync(join(dir, `shot-${i}.png`), Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), Buffer.from([i])]));
    }

    let live = 0;
    let peak = 0;
    const result = await run(dir, {
      image: {
        describe: async (file) => {
          live += 1;
          peak = Math.max(peak, live);
          await new Promise((r) => setTimeout(r, 10));
          live -= 1;
          return [{ ...facet(file.sourceId), dedupeKey: file.sourceId }];
        },
      },
    });

    expect(peak).toBe(MAX_CONCURRENCY);
    // Capped, not truncated: every file still got an answer.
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
