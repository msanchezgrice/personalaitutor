import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

const root = process.cwd();
const page = readFileSync(path.resolve(root, "apps/web/app/train-your-own-model/page.tsx"), "utf8");
const proxy = readFileSync(path.resolve(root, "apps/web/proxy.ts"), "utf8");
const sitemap = readFileSync(path.resolve(root, "apps/web/app/sitemap.ts"), "utf8");
const tracking = readFileSync(path.resolve(root, "apps/web/components/home-page-tracking.tsx"), "utf8");

describe("train-your-own-model landing variant", () => {
  test("logs its own landing variant for the split test", () => {
    expect(page).toContain('variant="train_model_technical"');
    expect(page).toContain('location="train_your_own_model"');
    expect(tracking).toContain("landing_variant: variant");
  });

  test("keeps job discovery and model training distinct", () => {
    expect(page).not.toMatch(/picks the model|model worth building|AI-era title/i);
    expect(page).toContain("four job titles");
  });

  test("is public, noindexed and out of the sitemap", () => {
    expect(proxy).toContain('"/train-your-own-model"');
    expect(page).toContain("robots: { index: false, follow: true }");
    expect(sitemap).not.toContain("train-your-own-model");
  });

  test("leads with 90-Day Career Switch ($99 one-time) with zero Model Lab / $299 jargon", () => {
    expect(page).toContain("90-Day Career Switch · $99 one-time");
    expect(page).toContain("CAREER_MAP_OFFER_CTA");
    expect(page).not.toContain("90-Day Access");
    expect(page).not.toContain("voice model");
    expect(page).not.toContain("$299");
    expect(page).not.toContain("Not inside the app yet.");
    expect(page).not.toContain("when it opens");
    expect(page).toContain("Illustrative example, not a real training run.");
    expect(page).not.toMatch(/\[(OPEN MODEL|MIN|N\])/);
  });

  test("every main call to action goes to the trial, with the free map as the second choice", () => {
    const ctas = [...page.matchAll(/data-testid="(cta-train-model-[a-z]+)"/g)].map((match) => match[1]);
    expect(ctas.sort()).toEqual(["cta-train-model-footer", "cta-train-model-hero", "cta-train-model-pricing"]);
    expect(page).toContain('const MAP_HREF = "/map?from=model_lab"');
    expect(page).toContain("Or map my career, free");
  });
});
