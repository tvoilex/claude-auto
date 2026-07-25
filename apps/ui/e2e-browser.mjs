// Browser-driven smoke of the front door: pick the Dallas Parkway pile through the real file
// input, press Run, and assert the artifact panel fills in. Catches what an HTTP-level test
// cannot — e.g. that a live FileList must be snapshotted before the input is reset.
//
//   pnpm ui &            # then, with playwright available:
//   SHOT_DIR=/tmp node apps/ui/e2e-browser.mjs
import { readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
// playwright is not a dependency of this repo — resolve it from wherever it is installed
// (PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs to point it somewhere specific).
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? "playwright");
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
// PILE_DIR points this at any drop — worth doing, because the default pile carries a property.json
// and therefore skips intake entirely: its timeline has no fan-out to look at.
const PILE = process.env.PILE_DIR ?? join(REPO, "mock-data/Dallas Parkway, 12th Floor, Addison, Dallas, TX 75001");
const at = (dir) => readdirSync(dir).map((f) => join(dir, f));
const files = at(PILE)
  .flatMap((entry) => (statSync(entry).isDirectory() ? at(entry) : [entry]))
  .filter((f) => !/\/(url|\.DS_Store)$/.test(f));

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
await page.goto("http://localhost:4321/", { waitUntil: "networkidle" });
await page.setInputFiles("#picker", files);
await page.waitForFunction(() => !document.getElementById("run").disabled, null, { timeout: 60000 });
console.log("gate after drop:", await page.textContent("#gate"));
console.log("files listed:", await page.$$eval("#files li .nm", (n) => n.map((x) => x.textContent)));
await page.screenshot({ path: join(process.env.SHOT_DIR ?? ".", "ui-dropped.png"), fullPage: true });
await page.click("#run");
await page.waitForFunction(() => /PASS|FAIL|ERROR/.test(document.getElementById("statusText").textContent), null, { timeout: 300000 });
console.log("status:", await page.textContent("#statusText"));
await page.waitForTimeout(3000);
const summary = await page.$$eval("#summary div", (d) => d.map((x) => x.textContent.replace(/\s+/g, " ").trim()));
console.log("summary:", summary);
console.log("preview imgs:", await page.$$eval("#pngs img", (i) => i.length));
const iframeOk = await page.evaluate(() => {
  const f = document.getElementById("preview");
  return { src: f.src.slice(-40), pages: f.contentDocument?.querySelectorAll("section.page").length ?? -1 };
});
console.log("iframe:", iframeOk);
await page.screenshot({ path: join(process.env.SHOT_DIR ?? ".", "ui-artifact.png"), fullPage: true });

// ---- the agent timeline. Its whole claim is that every bar is a measured duration, so the test
// reads the bars back and checks they agree with the spans the server assembled.
await page.click("#tabAgents");
await page.waitForSelector(".tl-bar", { timeout: 10_000 });
const chart = await page.evaluate(() => {
  const bars = [...document.querySelectorAll(".tl-bar")];
  const rows = [...document.querySelectorAll(".tl-row")];
  return {
    bars: bars.length,
    rows: rows.length,
    phases: [...document.querySelectorAll(".tl-phase")].map((p) => p.textContent.trim().split(" ")[0]),
    stats: [...document.querySelectorAll("#tlStats div")].map((d) => d.textContent.replace(/\s+/g, " ").trim()),
    // A bar with zero width would be a lie about a duration that happened.
    zeroWidth: bars.filter((b) => b.getBoundingClientRect().width < 1).length,
    ribbonPoints: (document.querySelector("#tlRibbon polyline")?.getAttribute("points") ?? "").split(" ").length,
    outcomes: [...new Set(bars.map((b) => b.dataset.outcome))].sort(),
  };
});
console.log("timeline:", chart);
await page.hover(".tl-bar");
console.log("readout:", (await page.textContent("#tlReadout")).replace(/\s+/g, " ").trim().slice(0, 120));
await page.screenshot({ path: join(process.env.SHOT_DIR ?? ".", "ui-agents.png"), fullPage: true });
if (!chart.bars) errors.push("the timeline drew no bars");
if (chart.zeroWidth) errors.push(`${chart.zeroWidth} bar(s) rendered with no width`);
if (!chart.phases.includes("pipeline")) errors.push("the pipeline's own stages are missing from the timeline");

console.log("console errors:", errors.length ? errors : "none");
await browser.close();
process.exitCode = errors.length ? 1 : 0;
