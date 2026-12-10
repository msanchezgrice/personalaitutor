import { describe, expect, test } from "vitest";
import type { DailyBriefing } from "@aitutor/daily-content";
import { briefingToNewsStories } from "@/lib/daily-briefing";

/**
 * E. "Why relevant" / "Action" must be per-story and derived only from REAL
 * selection signals: the whole phrases the story matched (stored per story
 * since 2026-12-10, recomputed with the same matcher for older rows) and the
 * persisted cross-feed trending count. No fabrication, and no relevance
 * percentage (expectation changed 2026-12-10: "It mentions ..." and "#N in
 * today's picks" were replaced by "Matched: ...").
 */

function story(input: {
  headline: string;
  summary?: string;
  source?: string;
  trendingScore?: number;
}) {
  return {
    headline: input.headline,
    summary: input.summary ?? "",
    source: input.source ?? "TechCrunch",
    url: "https://example.com/story",
    published: "2026-07-08T09:00:00Z",
    trendingScore: input.trendingScore ?? 1,
  };
}

function fixtureBriefing(): DailyBriefing {
  return {
    careerPathId: "marketing-seo",
    careerPathName: "Marketing & SEO",
    date: "2026-07-08",
    dayOfWeek: 2,
    dowTheme: "Tool Tuesday",
    dowBlurb: "New tools worth a look.",
    topStory: story({
      headline: "Programmatic SEO platform ships AI copywriting agents",
      summary: "Bulk content generation with keyword clustering built in.",
      source: "Search Engine Land",
      trendingScore: 3,
    }),
    quickHits: [
      story({
        headline: "Quarterly earnings beat expectations at chipmaker",
        summary: "Revenue rose on datacenter demand.",
        source: "Reuters",
        trendingScore: 1,
      }),
    ],
    sources: [
      { name: "Search Engine Land", url: "https://example.com/story" },
      { name: "Reuters", url: "https://example.com/story" },
    ],
    toolOfTheDay: null,
    byTheNumbers: null,
    fetchedCount: 100,
    feedsOk: 30,
    feedsFail: 2,
    validated: true,
  };
}

describe("briefing news honesty copy", () => {
  const stories = briefingToNewsStories(fixtureBriefing(), 5);

  test("whyRelevant is per-story, built from matched phrases and trending count", () => {
    expect(stories).toHaveLength(2);
    const [top, hit] = stories;

    expect(top.whyRelevant).not.toBe(hit.whyRelevant);
    // Real whole-phrase matches from the catalog phrases for this briefing.
    expect(top.whyRelevant).toMatch(/^Matched: /);
    expect(top.matchedPhrases.length).toBeGreaterThan(0);
    expect(top.whyRelevant).toContain("programmatic SEO");
    // Real persisted trending signal.
    expect(top.whyRelevant).toContain("3 news feeds ran it today.");

    // The phrase-free story claims nothing: no match, no trending, no rank line.
    expect(hit.matchedPhrases).toEqual([]);
    expect(hit.whyRelevant).toBe("");
  });

  test("stored matched phrases are used as-is", () => {
    const briefing = fixtureBriefing();
    briefing.topStory = { ...briefing.topStory!, matchedPhrases: ["prior authorization"] };
    const [top] = briefingToNewsStories(briefing, 1);
    expect(top.matchedPhrases).toEqual(["prior authorization"]);
    expect(top.whyRelevant).toContain("Matched: prior authorization.");
  });

  test("there is no relevance percentage anywhere in the story shape", () => {
    for (const entry of stories) {
      expect(entry).not.toHaveProperty("relevanceScore");
      expect(entry).not.toHaveProperty("rankingScore");
      expect(entry.whyRelevant).not.toMatch(/\d+%/);
      expect(entry.whyRelevant).not.toMatch(/relevance/i);
    }
  });

  test("recommendedAction varies between stories and names the source", () => {
    const [top, hit] = stories;
    expect(top.recommendedAction).not.toBe(hit.recommendedAction);
    expect(top.recommendedAction).toContain("Search Engine Land");
    expect(hit.recommendedAction).toContain("Reuters");
  });

  test("no invented signals: copy only cites keyword/trending/rank sources", () => {
    for (const entry of stories) {
      // Trust tier is not persisted per story, so it must never be claimed.
      expect(entry.whyRelevant.toLowerCase()).not.toContain("trust tier");
    }
  });
});
