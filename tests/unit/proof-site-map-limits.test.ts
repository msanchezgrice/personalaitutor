import { describe, expect, test } from "vitest";
import { careerMapTranslationSchema, proofSiteTranslationSchema } from "@aitutor/shared";
import { proofSiteUpdateSchema } from "@/lib/proof/site-api";

/**
 * The site editor is pre-filled from the career map, and the site draft copies
 * map lines. A line the map accepts must therefore be a line the site accepts:
 * when the site's limits were shorter, a 119-character map line made both the
 * draft and every manual save fail (QA, 2026-12-08).
 */
describe("a career map line always fits on the proof site", () => {
  const before = "B".repeat(160);
  const now = "N".repeat(90);

  test("the longest line the map allows is valid for the map", () => {
    const row = { before, evidence: "quoted line", now, explanation: "Why the old work maps to the new skill." };
    expect(careerMapTranslationSchema.safeParse(row).success).toBe(true);
    expect(careerMapTranslationSchema.safeParse({ ...row, before: before + "B" }).success).toBe(false);
    expect(careerMapTranslationSchema.safeParse({ ...row, now: now + "N" }).success).toBe(false);
  });

  test("and for the site draft and the site save", () => {
    expect(proofSiteTranslationSchema.safeParse({ before, now }).success).toBe(true);
    const body = {
      handle: "jordan-vale",
      newTitle: "AI Support Operations Lead",
      tagline: "Support lead taking six years of help-center work into AI support operations.",
      bio: "I led a support team for six years and wrote the saved replies the team uses every day.",
      translations: [{ before, now }],
    };
    expect(proofSiteUpdateSchema.safeParse(body).success).toBe(true);
  });
});
