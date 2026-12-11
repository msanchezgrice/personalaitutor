import { describe, expect, test } from "vitest";
import { aiCareerGuideArticles } from "@/lib/ai-career-guides-content";
import { getLearnArticleBySlug, learnArticles } from "@/lib/learn-content";
import {
  AD_LANDINGS,
  adLandingDestinationUrl,
  adLandingMapHref,
  adLandingVariant,
  getAdLanding,
} from "@/lib/ad-landings";

function words(text: string) {
  return text.trim().split(/\s+/).length;
}

describe("AI career guides (SEO plan pieces 4, 6-12)", () => {
  test("eight published guides with unique slugs", () => {
    expect(aiCareerGuideArticles).toHaveLength(8);
    expect(aiCareerGuideArticles.every((article) => !article.draft)).toBe(true);
    const slugs = learnArticles.map((article) => article.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  test("each guide follows the answer-first template", () => {
    for (const article of aiCareerGuideArticles) {
      const shortAnswer = article.sections[0];
      expect(shortAnswer.title, article.slug).toBe("Short answer");
      expect(words(shortAnswer.paragraphs[0]), article.slug).toBeGreaterThanOrEqual(40);
      expect(words(shortAnswer.paragraphs[0]), article.slug).toBeLessThanOrEqual(65);
      expect(article.sections.some((s) => s.blocks?.some((b) => b.type === "table")), article.slug).toBe(true);
      expect(article.sections.some((s) => s.blocks?.some((b) => b.type === "list" && b.ordered)), article.slug).toBe(true);
      expect(article.faq.length, article.slug).toBeGreaterThanOrEqual(4);
      expect(article.faq.length, article.slug).toBeLessThanOrEqual(6);
      for (const related of article.relatedSlugs) {
        expect(getLearnArticleBySlug(related), `${article.slug} -> ${related}`).not.toBeNull();
      }
    }
  });

  test("no false claims that lab models publish to the proof site", () => {
    const body = JSON.stringify(aiCareerGuideArticles);
    expect(body).not.toMatch(/publish(es|ed)? (it|your model|the model) (on|to) your proof/i);
  });
});

describe("ad landing pages", () => {
  test("five Model Lab ads plus the 2026-12b set, each with its own slug and variant", () => {
    expect(AD_LANDINGS.filter((l) => (l.template ?? "model_lab") === "model_lab")).toHaveLength(5);
    expect(new Set(AD_LANDINGS.map((l) => l.slug)).size).toBe(AD_LANDINGS.length);
    expect(new Set(AD_LANDINGS.map((l) => l.id)).size).toBe(AD_LANDINGS.length);
    for (const landing of AD_LANDINGS) {
      expect(getAdLanding(landing.slug)).toBe(landing);
      expect(adLandingVariant(landing)).toBe(`ad_${landing.id}`);
      expect(adLandingMapHref(landing)).toContain(`lp=${landing.id}`);
      const url = new URL(adLandingDestinationUrl("https://www.myaiskilltutor.com", landing));
      expect(url.pathname).toBe(`/lp/${landing.slug}`);
      expect(url.searchParams.get("utm_source")).toBe("facebook");
      expect(url.searchParams.get("utm_medium")).toBe("paid_social");
      expect(url.searchParams.get("utm_content")).toBe(landing.id);
    }
  });

  test("ad copy makes no proof-site publishing claim for lab models", () => {
    const body = JSON.stringify(AD_LANDINGS);
    expect(body).not.toMatch(/proof site/i);
    expect(getAdLanding("nope")).toBeNull();
  });
});
