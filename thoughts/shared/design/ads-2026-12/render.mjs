// Renders every spec in specs/ onto its base image and writes the result to
// apps/web/public/ads/2026-12/<name>.png at the base image's pixel size.
// Usage (from the repo root): node thoughts/shared/design/ads-2026-12/render.mjs [name ...]
// Needs Google Chrome (Playwright "chrome" channel) and network access for Google Fonts.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(here, "../../../../apps/web/public/ads/2026-12");
const names = process.argv.slice(2).length ? process.argv.slice(2) : readdirSync(path.join(here, "specs")).filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, ""));

const browser = await chromium.launch({ channel: "chrome" });
let failed = false;
for (const name of names) {
  const spec = JSON.parse(readFileSync(path.join(here, "specs", `${name}.json`), "utf8"));
  const base = readFileSync(path.join(here, "base", spec.base));
  const page = await browser.newPage({ viewport: { width: spec.width, height: spec.height }, deviceScaleFactor: 1 });
  await page.goto(`file://${path.join(here, "patch.html")}`, { waitUntil: "networkidle" });
  const report = await page.evaluate(([s, url]) => window.renderAd(s, url), [spec, `data:image/png;base64,${base.toString("base64")}`]);
  for (const line of report) {
    const over = (line.maxRight !== null && line.inkRight > line.maxRight) || (line.minLeft !== null && line.inkLeft < line.minLeft);
    if (over) failed = true;
    console.log(`${name}: ${over ? "OVERFLOW " : ""}${JSON.stringify(line)}`);
  }
  const png = await page.locator("#ad").screenshot({ type: "png" });
  writeFileSync(path.join(outDir, `${name}.png`), png);
  await page.close();
}
await browser.close();
if (failed) process.exit(1);
