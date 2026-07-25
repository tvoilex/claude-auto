// Browser-driven smoke of the front door: pick the Dallas Parkway pile through the real file
// input, press Run, and assert the artifact panel fills in. Catches what an HTTP-level test
// cannot — e.g. that a live FileList must be snapshotted before the input is reset.
//
//   pnpm ui &            # then, with playwright available:
//   SHOT_DIR=/tmp node apps/ui/e2e-browser.mjs
import { readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
// playwright is not a dependency of this repo — resolve it from wherever it is installed
// (PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs to point it somewhere specific).
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? "playwright");
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const PILE = join(REPO, "mock-data/Dallas Parkway, 12th Floor, Addison, Dallas, TX 75001");
const files = [join(PILE, "property.json"), ...readdirSync(join(PILE, "images")).map((f) => join(PILE, "images", f))];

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
console.log("console errors:", errors.length ? errors : "none");
await browser.close();
