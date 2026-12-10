import { beforeEach, describe, expect, test } from "vitest";
import {
  LEGACY_CAREER_MAP_TITLE_IDS,
  getFamily,
  resolveFamilyId,
} from "@aitutor/shared";
import type { DailyBriefing } from "@aitutor/daily-content";
import {
  fieldKeysForTitleIds,
  resolveLearnerNewsTarget,
} from "../../apps/web/lib/career-catalog/learner-field";
import {
  briefingNewsForPath,
  briefingNewsForTarget,
  refreshAllDailyBriefings,
  shortBriefingNote,
} from "../../apps/web/lib/daily-briefing";
import { getDailyBriefing, resetDailyBriefingStateForTests } from "../../apps/web/lib/daily-briefing-store";

process.env.PERSISTENCE_MODE = "memory";

function briefing(overrides: Partial<DailyBriefing> = {}): DailyBriefing {
  return {
    careerPathId: "field:marketing",
    careerPathName: "Marketing",
    date: "2026-12-10",
    dayOfWeek: 4,
    dowTheme: "Thursday",
    dowBlurb: "",
    topStory: {
      headline: "Retail media networks add AI ad tools",
      summary: "Grounded.",
      source: "Digiday",
      url: "https://real.example.com/top",
      published: "2026-12-10T09:00:00Z",
      trendingScore: 1,
      matchedPhrases: ["retail media networks"],
    },
    quickHits: [],
    sources: [{ name: "Digiday", url: "https://real.example.com/top" }],
    toolOfTheDay: null,
    byTheNumbers: null,
    fetchedCount: 400,
    feedsOk: 40,
    feedsFail: 1,
    validated: true,
    categoryKind: "field",
    storyTarget: 6,
    matchedStoryCount: 1,
    ...overrides,
  };
}

const retiredId = LEGACY_CAREER_MAP_TITLE_IDS.find((id) => resolveFamilyId(id)?.retired === true);

describe("which briefing a learner gets", () => {
  test("a new map id: the field of the map's family, with the posted title in the header", () => {
    const target = resolveLearnerNewsTarget({
      mapPrimaryTitleId: "digital-marketing-manager",
      pathIds: ["product-management"],
    });
    expect(target.key).toBe("field:marketing");
    expect(target.basis).toBe("career_map");
    expect(target.fieldLabel).toBe("Marketing");
    expect(target.headline).toBe("For Marketing, from your Career Map: Digital Marketing Manager");
    expect(target.changeHref).toBe("/map");
  });

  test("a retired map id still resolves to its replacement family's field", () => {
    expect(retiredId, "the catalog keeps at least one retired id").toBeTruthy();
    const resolved = resolveFamilyId(retiredId!)!;
    const target = resolveLearnerNewsTarget({ mapPrimaryTitleId: retiredId, pathIds: ["product-management"] });
    expect(target.key).toBe(`field:${resolved.family.field}`);
    expect(target.basis).toBe("career_map");
  });

  test("the map wins over the profile path", () => {
    const nurse = resolveLearnerNewsTarget({ mapPrimaryTitleId: "medical-coder", pathIds: ["software-engineering"] });
    expect(nurse.key).toBe(`field:${getFamily("medical-coder")!.field}`);
  });

  test("no map: the learning path on the profile, said plainly", () => {
    const target = resolveLearnerNewsTarget({ mapPrimaryTitleId: null, pathIds: ["customer-support"] });
    expect(target.key).toBe("customer-support");
    expect(target.basis).toBe("learning_path");
    expect(target.headline).toContain("learning path on your profile");
  });

  test("neither: the general briefing, with no product-management default", () => {
    for (const input of [{}, { pathIds: [null, undefined, "junk"] }, { mapPrimaryTitleId: "not-a-title" }]) {
      const target = resolveLearnerNewsTarget(input);
      expect(target.key).toBe("general");
      expect(target.basis).toBe("general");
      expect(target.headline).toBe("General AI and work news. It is not tailored to your field yet.");
      expect(target.changeLabel).toBe("Draw a Career Map to tailor it to your field");
      expect(JSON.stringify(target)).not.toContain("product-management");
    }
  });

  test("storage keys: field:<id>, path ids unchanged, deduped and sorted for the cron", () => {
    expect(fieldKeysForTitleIds(["digital-marketing-manager", "marketing-manager", null, "nope", "medical-coder"])).toEqual(
      [`field:${getFamily("medical-coder")!.field}`, "field:marketing"].sort(),
    );
  });
});

describe("briefing header and short-briefing note", () => {
  beforeEach(() => resetDailyBriefingStateForTests());

  test("the served result carries who it is for and a plain short note", async () => {
    const target = resolveLearnerNewsTarget({ mapPrimaryTitleId: "digital-marketing-manager" });
    const result = await briefingNewsForTarget({
      target,
      maxStories: 6,
      now: new Date("2026-12-10T12:00:00Z"),
      build: async () => briefing(),
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.careerPathId).toBe("field:marketing");
    expect(result.briefingFor.headline).toBe("For Marketing, from your Career Map: Digital Marketing Manager");
    expect(result.briefingFor.shortNote).toBe(
      "Only 1 story today matched Marketing topics. We left the rest out rather than show unrelated news.",
    );
    expect(result.stories[0].whyRelevant).toBe("Matched: retail media networks.");
    expect(JSON.stringify(result)).not.toMatch(/relevance/i);
    // Persisted under the field key.
    expect(await getDailyBriefing({ careerPathId: "field:marketing", briefingDate: "2026-12-10" })).not.toBeNull();
  });

  test("a full briefing has no short note; old rows without counts have none either", () => {
    expect(shortBriefingNote(briefing({ matchedStoryCount: 9 }), 6, "Marketing")).toBeNull();
    expect(shortBriefingNote(briefing({ matchedStoryCount: undefined, storyTarget: undefined }), 1, "Marketing")).toBeNull();
  });

  test("no valid path at all builds and serves the general briefing, never product-management", async () => {
    const built: string[] = [];
    const result = await briefingNewsForPath({
      careerPathId: null,
      maxStories: 3,
      now: new Date("2026-12-10T12:00:00Z"),
      build: async (key) => {
        built.push(key);
        return briefing({ careerPathId: key, careerPathName: "AI and work" });
      },
    });
    expect(built).toEqual(["general"]);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.briefingFor.basis).toBe("general");
  });
});

describe("daily cron field selection", () => {
  beforeEach(() => resetDailyBriefingStateForTests());

  test("refreshes the 9 paths plus only the fields of learners' latest maps", async () => {
    let requested: string[] = [];
    const result = await refreshAllDailyBriefings({
      now: new Date("2026-12-10T06:00:00Z"),
      listMapTitleIds: async () => ["digital-marketing-manager", "marketing-manager", "medical-coder"],
      buildMany: async (keys) => {
        requested = [...keys];
        return {
          briefings: keys.map((key) => briefing({ careerPathId: key })),
          failures: [],
          stats: { ok: 40, fail: 1, totalFeeds: 41, totalItems: 400, failures: [] },
        };
      },
    });
    const healthcareKey = `field:${getFamily("medical-coder")!.field}`;
    expect(result.fieldKeys).toEqual([healthcareKey, "field:marketing"].sort());
    expect(requested.filter((key) => key.startsWith("field:")).sort()).toEqual(result.fieldKeys);
    expect(requested.filter((key) => !key.startsWith("field:"))).toHaveLength(9);
    expect(requested).not.toContain("field:retail");
    expect(result.refreshed).toContain("field:marketing");
  });

  test("a failed map query still refreshes the paths and reports the failure", async () => {
    const result = await refreshAllDailyBriefings({
      now: new Date("2026-12-10T06:00:00Z"),
      listMapTitleIds: async () => {
        throw new Error("CAREER_MAP_FIELDS_READ_FAILED:boom");
      },
      buildMany: async (keys) => ({
        briefings: keys.map((key) => briefing({ careerPathId: key })),
        failures: [],
        stats: { ok: 1, fail: 0, totalFeeds: 1, totalItems: 1, failures: [] },
      }),
    });
    expect(result.fieldKeys).toEqual([]);
    expect(result.refreshed).toHaveLength(9);
    expect(result.failures[0]).toEqual({ careerPathId: "field:*", error: "CAREER_MAP_FIELDS_READ_FAILED:boom" });
  });
});
