import { afterEach, describe, expect, test, vi } from "vitest";
import { getLearnArticleBySlug, getLearnArticles, showDraftLearnArticles } from "@/lib/learn-content";
import { trainModelGuideArticles } from "@/lib/train-model-guides-content";

const SLUGS = ["how-to-train-your-own-ai-model", "best-ai-certifications-2026", "how-to-become-an-ai-trainer"];

function words(text: string) {
  return text.trim().split(/\s+/).length;
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("train-your-own-model guides", () => {
  test("all three are published", () => {
    expect(trainModelGuideArticles.map((article) => article.slug)).toEqual(SLUGS);
    expect(trainModelGuideArticles.every((article) => !article.draft)).toBe(true);
  });

  test("drafts are hidden in production and shown on previews", () => {
    expect(showDraftLearnArticles({ VERCEL_ENV: "production" })).toBe(false);
    expect(showDraftLearnArticles({ VERCEL_ENV: "preview" })).toBe(true);
    expect(showDraftLearnArticles({})).toBe(true);

    vi.stubEnv("VERCEL_ENV", "production");
    expect(getLearnArticleBySlug(SLUGS[0])?.title).toContain("train your own AI model");
    expect(getLearnArticles().some((article) => article.draft)).toBe(false);

    vi.stubEnv("VERCEL_ENV", "preview");
    expect(getLearnArticleBySlug(SLUGS[0])?.title).toContain("train your own AI model");
  });

  test("each guide follows the answer-first template", () => {
    for (const article of trainModelGuideArticles) {
      const shortAnswer = article.sections[0];
      expect(shortAnswer.title).toBe("Short answer");
      expect(words(shortAnswer.paragraphs[0])).toBeGreaterThanOrEqual(40);
      expect(words(shortAnswer.paragraphs[0])).toBeLessThanOrEqual(65);
      expect(article.sections.some((section) => section.blocks?.some((block) => block.type === "table"))).toBe(true);
      expect(article.sections.some((section) => section.blocks?.some((block) => block.type === "list" && block.ordered))).toBe(true);
      expect(article.faq.length).toBeGreaterThanOrEqual(4);
      for (const related of article.relatedSlugs) {
        vi.stubEnv("VERCEL_ENV", "preview");
        expect(getLearnArticleBySlug(related), related).not.toBeNull();
      }
    }
  });

  test("no guide names the training vendor", () => {
    const body = JSON.stringify(trainModelGuideArticles);
    expect(body).not.toMatch(/River|in the lab|our lab/i);
  });

  test("the main guide points readers to Model Lab, which is live", () => {
    const guide = trainModelGuideArticles[0];
    expect(guide.resource?.href).toBe("/train-your-own-model");
    expect(guide.resource?.label).toContain("Model Lab");
  });
});
