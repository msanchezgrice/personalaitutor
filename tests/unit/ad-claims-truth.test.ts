import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
// eslint-disable-next-line import/no-relative-packages -- matches existing test convention
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { AD_LANDINGS } from "@/lib/ad-landings";
import { adCreativeElement } from "@/lib/ad-creatives";

/**
 * What Meta may already be serving: the Model Lab ad images (/api/og/ad/[id])
 * and the copy in lib/ad-landings.ts. The live offer is $99 one-time for 90
 * days (no trial); the monthly plan has the 7-day trial. Model Lab models are
 * never shown to hiring managers or visitors as a runnable model.
 */

const MODEL_LAB_IDS = ["interview", "base_vs_yours", "marketers", "not_obsolete", "three_steps"];

function creativeText(id: string) {
  const landing = AD_LANDINGS.find((item) => item.id === id);
  expect(landing, id).toBeTruthy();
  const element = adCreativeElement(landing!);
  expect(element, id).toBeTruthy();
  return renderToStaticMarkup(element!);
}

describe("Model Lab ad images", () => {
  test.each(MODEL_LAB_IDS)("%s carries the live price, not the old trial or annual plan", (id) => {
    const html = creativeText(id);
    expect(html.includes("data:image/jpeg;base64,")).toBe(true);
    expect(html).not.toMatch(/\$299/);
    expect(html).not.toMatch(/free trial/i);
    expect(html).not.toMatch(/Career Builder/);
    expect(html).toContain("$99 once for 90 days");
  });

  test("no button offers a trial", () => {
    for (const id of MODEL_LAB_IDS) expect(creativeText(id)).not.toMatch(/Start 7-day/);
    expect(creativeText("base_vs_yours")).toContain("Get the 90-Day Career Switch");
    expect(creativeText("three_steps")).toContain("Get the 90-Day Career Switch");
  });
});

describe("Model Lab ad copy", () => {
  const modelLab = AD_LANDINGS.filter((landing) => MODEL_LAB_IDS.includes(landing.id));
  const body = JSON.stringify(modelLab);

  test("never says hiring managers see the fine-tuned model", () => {
    expect(body).not.toMatch(/show hiring managers/i);
    expect(body).not.toMatch(/hiring manager can read/i);
  });

  test("never says the free map picks a model or names an 'AI-era' title", () => {
    expect(body).not.toMatch(/picks the model/i);
    expect(body).not.toMatch(/model (is )?worth building/i);
    expect(body).not.toMatch(/AI-era/);
  });

  test("Meta descriptions fit the 30-character field", () => {
    for (const landing of AD_LANDINGS) {
      if (landing.ad.description) expect(landing.ad.description.length, landing.id).toBeLessThanOrEqual(30);
    }
  });
});

describe("public agent guide", () => {
  const agents = readFileSync(path.resolve(__dirname, "../../apps/web/public/agents.md"), "utf8");

  test("the map result has three alternates", () => {
    expect(agents).not.toMatch(/two alternates/);
    expect(agents).toMatch(/three alternates/);
  });

  test("public proof pages are not said to show skill translations or a previous title", () => {
    const routeLine = agents.split("\n").find((line) => line.startsWith("- `/u/{handle}`"));
    expect(routeLine).toBeTruthy();
    expect(routeLine).not.toMatch(/skill translations/);
    expect(routeLine).toMatch(/never the person's previous title/);
  });

  test("the counting rules stay intact", () => {
    expect(agents).toContain('Do not call a count "open jobs", "demand" or "hiring"');
    expect(agents).toContain("do not add counts from different titles together");
    expect(agents).toContain("do not present a trend unless two dated counts are shown");
  });
});
