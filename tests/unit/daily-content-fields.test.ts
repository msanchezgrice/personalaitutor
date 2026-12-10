import { describe, expect, test } from "vitest";
import { CAREER_FIELDS, CAREER_PATHS, CAREER_ROLE_FAMILIES } from "@aitutor/shared";
import {
  FEEDS,
  FIELD_CATEGORIES,
  FIELD_FEEDS,
  GENERAL_CATEGORY,
  PATH_HOME_FIELD,
  allFeeds,
  composeBriefing,
  contentHash,
  feedsForCategory,
  feedsForField,
  feedsTaggedForField,
  fieldBriefingKey,
  getBriefingCategory,
  getCareerPathCategory,
  matchPhrases,
  parseFieldBriefingKey,
  rankForCategory,
  recencyDecay,
  type FeedItem,
  type FetchStats,
} from "@aitutor/daily-content";

const NOW = new Date("2026-12-10T12:00:00.000Z");

function item(overrides: Partial<FeedItem>): FeedItem {
  const url = overrides.url ?? "https://example.com/story";
  const title = overrides.title ?? "A story";
  return {
    url,
    originalUrl: url,
    title,
    summary: overrides.summary ?? "",
    source: overrides.source ?? "Example Feed",
    tier: overrides.tier ?? "press",
    published: overrides.published ?? "2026-12-10T09:00:00Z",
    contentHash: contentHash(url, title),
    trendingScore: overrides.trendingScore,
  };
}

const STATS: FetchStats = { ok: 3, fail: 0, totalFeeds: 3, totalItems: 3, failures: [] };

describe("phrase matching", () => {
  test("matches a multi-word phrase as a whole phrase, case-insensitively", () => {
    expect(matchPhrases("New PRIOR AUTHORIZATION rules for insurers", ["prior authorization"])).toEqual([
      "prior authorization",
    ]);
    expect(matchPhrases("Prior-authorization reform passes", ["prior authorization"])).toEqual(["prior authorization"]);
  });

  test("a single word from a phrase never counts", () => {
    expect(matchPhrases("Sales rose 4% at the chipmaker", ["B2B sales", "sales quotas"])).toEqual([]);
    expect(matchPhrases("A new model is out", ["foundation model", "AI model evaluation"])).toEqual([]);
    expect(matchPhrases("Authorization required for the API", ["prior authorization"])).toEqual([]);
  });

  test("words must be whole words, not substrings", () => {
    expect(matchPhrases("Wholesales of marketing automationware", ["marketing automation"])).toEqual([]);
    expect(matchPhrases("presales engineers", ["sales engineers"])).toEqual([]);
  });

  test("a plural or singular last word still matches", () => {
    expect(matchPhrases("Executive assistant roles change", ["executive assistants"])).toEqual(["executive assistants"]);
    expect(matchPhrases("Teams cut claim denials", ["claim denial"])).toEqual(["claim denial"]);
  });

  test("returns each phrase once, in the order given", () => {
    expect(
      matchPhrases("Retail media networks and retail media networks again; ecommerce returns", [
        "ecommerce returns",
        "retail media networks",
        "Retail Media Networks",
      ]),
    ).toEqual(["ecommerce returns", "retail media networks"]);
  });
});

describe("field categories from the catalog", () => {
  test("there is one category per catalog field, keyed field:<id>", () => {
    expect(FIELD_CATEGORIES).toHaveLength(CAREER_FIELDS.length);
    expect(FIELD_CATEGORIES.map((category) => category.id)).toEqual(CAREER_FIELDS.map((field) => fieldBriefingKey(field.id)));
    for (const category of FIELD_CATEGORIES) {
      expect(category.kind).toBe("field");
      expect(category.name).toBe(CAREER_FIELDS.find((field) => field.id === category.fieldId)?.label);
    }
  });

  test("each field's phrases are its families' newsTerms plus their headlines", () => {
    for (const category of FIELD_CATEGORIES) {
      const families = CAREER_ROLE_FAMILIES.filter((family) => family.field === category.fieldId);
      const lower = category.phrases.map((phrase) => phrase.toLowerCase());
      for (const family of families) {
        for (const term of family.newsTerms) expect(lower).toContain(term.toLowerCase());
      }
      expect(category.phrases.length).toBeGreaterThanOrEqual(families.length);
    }
  });

  test("single-word phrases are only posted job titles (headlines), never loose words", () => {
    const headlines = new Set(CAREER_ROLE_FAMILIES.map((family) => family.headline.toLowerCase()));
    for (const category of FIELD_CATEGORIES) {
      for (const phrase of category.phrases) {
        if (phrase.trim().split(/\s+/).length === 1) {
          expect(headlines.has(phrase.toLowerCase()), `${category.id}: "${phrase}"`).toBe(true);
        }
      }
    }
    const sales = getBriefingCategory("field:sales")!;
    expect(sales.phrases.map((phrase) => phrase.toLowerCase())).not.toContain("sales");
  });

  test("keys resolve: path ids, field keys, general; unknown is null", () => {
    expect(getBriefingCategory("field:healthcare")?.name).toBe("Healthcare");
    expect(getBriefingCategory("marketing-seo")?.kind).toBe("path");
    expect(getBriefingCategory("general")).toBe(GENERAL_CATEGORY);
    expect(getBriefingCategory("field:astronaut")).toBeNull();
    expect(getBriefingCategory("astronaut")).toBeNull();
    // The path-only lookup stays path-only.
    expect(getCareerPathCategory("field:healthcare")).toBeNull();
    expect(parseFieldBriefingKey("field:it-data")).toBe("it-data");
    expect(parseFieldBriefingKey("field:nope")).toBeNull();
    expect(parseFieldBriefingKey("marketing-seo")).toBeNull();
  });

  test("every learning path has a home field and gets that field's phrases", () => {
    for (const path of CAREER_PATHS) {
      const home = PATH_HOME_FIELD[path.id];
      expect(home, path.id).toBeTruthy();
      const category = getCareerPathCategory(path.id)!;
      expect(category.fieldId).toBe(home);
      const fieldCategory = getBriefingCategory(fieldBriefingKey(home))!;
      for (const phrase of fieldCategory.phrases.slice(0, 3)) expect(category.phrases).toContain(phrase);
      // Single words from the old term lists ("RPA", "Midjourney") are not phrases.
      for (const phrase of category.phrases) {
        if (phrase.split(/\s+/).length === 1) expect(fieldCategory.phrases, `${path.id}: ${phrase}`).toContain(phrase);
      }
    }
  });
});

describe("field feeds", () => {
  test("every field has at least 3 tagged feeds, and sales has at least 4", () => {
    for (const field of CAREER_FIELDS) {
      expect(feedsTaggedForField(field.id).length, field.id).toBeGreaterThanOrEqual(3);
    }
    expect(feedsTaggedForField("sales").length).toBeGreaterThanOrEqual(4);
  });

  test("a field's feeds have no duplicate URLs, and every feed has a source name", () => {
    for (const field of CAREER_FIELDS) {
      const urls = feedsTaggedForField(field.id).map((feed) => feed.url);
      expect(new Set(urls).size, field.id).toBe(urls.length);
    }
    for (const feed of allFeeds()) expect(feed.source.trim().length, feed.url).toBeGreaterThan(0);
  });

  test("feeds that answered 403 to the briefing fetcher are not configured", () => {
    expect(allFeeds().map((feed) => feed.url)).not.toContain("https://searchengineland.com/feed");
  });

  test("field feeds use the existing four trust tiers, https, and no duplicate URLs anywhere", () => {
    const tiers = new Set(["primary", "press", "research", "indie"]);
    for (const feed of FIELD_FEEDS) {
      expect(tiers.has(feed.tier)).toBe(true);
      expect(feed.url).toMatch(/^https:\/\//);
      expect(feed.fields?.length).toBeGreaterThan(0);
      for (const fieldId of feed.fields ?? []) {
        expect(CAREER_FIELDS.some((field) => field.id === fieldId), `${feed.source}: ${fieldId}`).toBe(true);
      }
    }
    const urls = allFeeds().map((feed) => feed.url);
    expect(new Set(urls).size).toBe(urls.length);
  });

  test("an on-demand field build fetches the general roster plus only that field's feeds", () => {
    const healthcare = feedsForField("healthcare");
    expect(healthcare.length).toBe(FEEDS.length + FIELD_FEEDS.filter((feed) => feed.fields?.includes("healthcare")).length);
    expect(healthcare.some((feed) => feed.source === "Healthcare Dive")).toBe(true);
    expect(healthcare.some((feed) => feed.source === "Retail Dive")).toBe(false);
    expect(feedsForCategory(GENERAL_CATEGORY)).toEqual(FEEDS);
    expect(feedsForCategory(getCareerPathCategory("customer-support")!).some((feed) => feed.source === "CX Dive")).toBe(true);
  });

  test("Fierce Healthcare's 'Dec 10, 2026 7:45am' dates are read", () => {
    expect(recencyDecay("Dec 10, 2026 7:45am", NOW)).toBeGreaterThan(0.9);
  });
});

describe("field briefings drop unrelated stories and say when they are short", () => {
  const healthcare = getBriefingCategory("field:healthcare")!;
  const items = [
    item({ url: "https://a.example.com/1", title: "Insurers ease prior authorization for imaging", source: "Healthcare Dive" }),
    item({ url: "https://a.example.com/2", title: "Hospitals see more claim denials from Medicare Advantage plans" }),
    item({ url: "https://a.example.com/3", title: "A new model beats benchmarks", summary: "Sales of chips rose." }),
    item({ url: "https://a.example.com/4", title: "Holiday retail sales report" }),
  ];

  test("zero-overlap stories are dropped, not padded in", () => {
    const ranked = rankForCategory(items, healthcare, { now: NOW });
    expect(ranked.map((entry) => entry.url).sort()).toEqual(["https://a.example.com/1", "https://a.example.com/2"]);
  });

  test("a short briefing records how many stories matched against the full size", async () => {
    const briefing = await composeBriefing({
      category: healthcare,
      items,
      fetchedUrls: new Set(items.map((entry) => entry.url)),
      stats: STATS,
      now: NOW,
      summarize: async (ranked) => ranked,
    });
    expect(briefing.careerPathId).toBe("field:healthcare");
    expect(briefing.categoryKind).toBe("field");
    expect(briefing.storyTarget).toBe(6);
    expect(briefing.matchedStoryCount).toBe(2);
    expect(1 + briefing.quickHits.length).toBe(2);
    expect(briefing.topStory?.matchedPhrases?.length).toBeGreaterThan(0);
  });

  test("no matching story at all is still the hard failure", async () => {
    await expect(
      composeBriefing({
        category: healthcare,
        items: [items[2], items[3]],
        fetchedUrls: new Set([items[2].url, items[3].url]),
        stats: STATS,
        now: NOW,
        summarize: async (ranked) => ranked,
      }),
    ).rejects.toThrowError("BRIEFING_TOP_STORY_MISSING");
  });
});
