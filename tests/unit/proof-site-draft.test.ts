import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { EXAMPLE_CAREER_MAP, type CareerMap } from "@aitutor/shared";
import {
  buildProofSiteDraftPrompt,
  draftProofSite,
  findProofSiteDraftGroundingIssue,
  groundProofSiteDraftCopy,
  parseProofSiteDraftCopy,
  proofSiteTranslationsFromMap,
} from "@/lib/proof/site-draft";

const PROFILE = { name: "Maya Ortiz" };

// The model writes only tagline and bio; translations come from the map.
const GOOD = {
  tagline: "I plan go-to-market launches and write lifecycle email programs for game studios.",
  bio: "I spent 7 years in games marketing planning launches, writing player emails and growing a community. Next I plan go-to-market launches and lifecycle email programs.",
};

const MAP_ROWS = EXAMPLE_CAREER_MAP.translations.map((row) => ({ before: row.before, now: row.now }));

/** Same person, but the top match is a title she does not hold. */
const ADJACENT_MAP: CareerMap = {
  ...EXAMPLE_CAREER_MAP,
  primary: { ...EXAMPLE_CAREER_MAP.primary, titleId: "product-marketing-manager", postedTitle: "Product Marketing Manager", moveType: "adjacent" },
};

function mockOpenAi(...payloads: unknown[]) {
  const fetchMock = vi.fn();
  for (const payload of payloads) {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ output_text: typeof payload === "string" ? payload : JSON.stringify(payload) }),
      text: async () => "",
    });
  }
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("parseProofSiteDraftCopy", () => {
  test("accepts valid JSON, with or without code fences", () => {
    expect(parseProofSiteDraftCopy(JSON.stringify(GOOD))).toEqual(GOOD);
    expect(parseProofSiteDraftCopy("```json\n" + JSON.stringify(GOOD) + "\n```").tagline).toBe(GOOD.tagline);
  });

  test("ignores translations in an old-shape answer", () => {
    const old = { ...GOOD, translations: [{ before: "Managed a team of engineers", now: "Leads platform engineering" }] };
    expect(parseProofSiteDraftCopy(JSON.stringify(old))).toEqual(GOOD);
  });

  test("rejects non-JSON and too-short or missing fields with a coded error", () => {
    expect(() => parseProofSiteDraftCopy("not json")).toThrow("PROOF_SITE_DRAFT_INVALID_OUTPUT:NOT_JSON");
    expect(() => parseProofSiteDraftCopy("[]")).toThrow("PROOF_SITE_DRAFT_INVALID_OUTPUT:ROOT");
    expect(() => parseProofSiteDraftCopy(JSON.stringify({ ...GOOD, bio: "too short" }))).toThrow("PROOF_SITE_DRAFT_INVALID_OUTPUT:bio");
    expect(() => parseProofSiteDraftCopy(JSON.stringify({ bio: GOOD.bio }))).toThrow("PROOF_SITE_DRAFT_INVALID_OUTPUT:tagline");
  });

  test("an over-long tagline is cut at a sentence end inside the limit, not rejected", () => {
    const tagline = "I planned game launches and wrote player emails. I am updating that work for how launch teams plan go-to-market today.";
    expect(tagline.length).toBeGreaterThan(110);
    const copy = parseProofSiteDraftCopy(JSON.stringify({ ...GOOD, tagline }));
    expect(copy.tagline).toBe("I planned game launches and wrote player emails.");
  });

  test("with no sentence end inside the limit, it cuts at a word boundary", () => {
    const tagline = "I planned game launches and wrote player emails and grew a community and ran paid campaigns across many ad networks for years";
    const copy = parseProofSiteDraftCopy(JSON.stringify({ ...GOOD, tagline }));
    expect(copy.tagline.length).toBeLessThanOrEqual(110);
    expect(tagline.startsWith(copy.tagline)).toBe(true);
    expect(tagline[copy.tagline.length]).toBe(" ");
  });

  test("an over-long bio is cut to the last sentence inside 600 characters", () => {
    const sentence = "I planned launches, wrote player emails and grew a community for a game studio over several years of work.";
    const bio = Array.from({ length: 8 }, () => sentence).join(" ");
    const copy = parseProofSiteDraftCopy(JSON.stringify({ ...GOOD, bio }));
    expect(copy.bio.length).toBeLessThanOrEqual(600);
    expect(copy.bio.endsWith(".")).toBe(true);
    expect(bio.startsWith(copy.bio)).toBe(true);
  });
});

describe("translations from the map", () => {
  test("are the map's rows in order, at most six, cut to the site limits at a word boundary", () => {
    expect(proofSiteTranslationsFromMap(EXAMPLE_CAREER_MAP)).toEqual(MAP_ROWS);
    const long = { ...EXAMPLE_CAREER_MAP.translations[0], before: "Planned launches ".repeat(12).trim(), now: "Planning go-to-market launches ".repeat(4).trim() };
    const map = { ...EXAMPLE_CAREER_MAP, translations: Array.from({ length: 8 }, () => long) } as CareerMap;
    const rows = proofSiteTranslationsFromMap(map);
    expect(rows).toHaveLength(6);
    for (const row of rows) {
      expect(row.before.length).toBeLessThanOrEqual(160);
      expect(row.now.length).toBeLessThanOrEqual(90);
      expect(long.before.startsWith(row.before)).toBe(true);
      expect(long.now.startsWith(row.now)).toBe(true);
      expect(row.now.endsWith(" ")).toBe(false);
    }
  });
});

describe("grounding check", () => {
  test("a draft built from the map passes", () => {
    expect(findProofSiteDraftGroundingIssue(GOOD, EXAMPLE_CAREER_MAP, PROFILE)).toBeNull();
  });

  test("a number that is not in the map fails", () => {
    const draft = { ...GOOD, bio: `${GOOD.bio} I lifted retention by 40% across the portfolio.` };
    expect(findProofSiteDraftGroundingIssue(draft, EXAMPLE_CAREER_MAP, PROFILE)).toBe("UNGROUNDED_NUMBER");
  });

  test("a bio sentence with an ungrounded number is dropped when enough bio remains", () => {
    const result = groundProofSiteDraftCopy({ ...GOOD, bio: `${GOOD.bio} I lifted retention by 40% across the portfolio.` }, EXAMPLE_CAREER_MAP, PROFILE);
    expect(result).toEqual({ ok: true, copy: GOOD });
  });

  test("it is an issue when too little bio would remain, or the tagline has the number", () => {
    expect(groundProofSiteDraftCopy({ ...GOOD, bio: "I ran 25 launches. Then I wrote 40 emails to players every week." }, EXAMPLE_CAREER_MAP, PROFILE)).toEqual({
      ok: false,
      issue: "UNGROUNDED_NUMBER",
    });
    expect(groundProofSiteDraftCopy({ ...GOOD, tagline: "I grew revenue 300% with launches." }, EXAMPLE_CAREER_MAP, PROFILE)).toEqual({
      ok: false,
      issue: "UNGROUNDED_NUMBER",
    });
  });
});

describe("prompt", () => {
  test("carries only map facts and the grounding rules, and asks for tagline and bio only", () => {
    const prompt = buildProofSiteDraftPrompt({ map: EXAMPLE_CAREER_MAP, profile: PROFILE });
    expect(prompt).toContain("Marketing Manager");
    expect(prompt).toContain("Planned 4 global game launches");
    expect(prompt).toContain("Do not name any employer");
    expect(prompt).toContain("Do not add any number");
    expect(prompt).toContain("the job title it maps to, as employers post it");
    expect(prompt).not.toContain("AI-era");
    expect(prompt).not.toContain("Kiteborne");
    expect(prompt).not.toContain('"translations": array');
    expect(buildProofSiteDraftPrompt({ map: EXAMPLE_CAREER_MAP, profile: PROFILE, strict: true, lastIssue: "UNGROUNDED_NUMBER" })).toContain(
      "Your last answer broke these rules (it had a number that is not in the facts)",
    );
  });

  test("same title: describes updated work under the title they hold, never a move into it", () => {
    // Maya's own title (Marketing Manager) is an alternate on the example map; make it the top match.
    const sameTitleMap = { ...EXAMPLE_CAREER_MAP, primary: { ...EXAMPLE_CAREER_MAP.alternates[1], summary: EXAMPLE_CAREER_MAP.primary.summary } };
    const prompt = buildProofSiteDraftPrompt({ map: sameTitleMap, profile: PROFILE });
    expect(prompt).toContain('The person already holds this title ("Marketing Manager")');
    expect(prompt).toContain("describe updated work under the same title");
    expect(prompt).not.toContain("where the person is heading with their experience");
    expect(prompt).not.toContain("I am taking that into");
    expect(prompt).not.toContain("I am taking six years");
  });

  test("a different title: describes it as where the person is heading", () => {
    const prompt = buildProofSiteDraftPrompt({ map: ADJACENT_MAP, profile: PROFILE });
    expect(prompt).toContain('describe "Product Marketing Manager" as where the person is heading');
    expect(prompt).not.toContain("already holds this title");
  });
});

describe("draftProofSite", () => {
  beforeEach(() => {
    vi.stubEnv("OPENAI_API_KEY", "test-key");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  test("returns tagline and bio from the model, translations from the map, title and previous role from the map", async () => {
    const fetchMock = mockOpenAi(GOOD);
    const result = await draftProofSite({ map: EXAMPLE_CAREER_MAP, profile: PROFILE });
    expect(result.draft).toEqual({ ...GOOD, translations: MAP_ROWS });
    expect(result.newTitle).toBe("Product Marketing Manager");
    expect(result.previousRole).toBe("Senior Marketing Manager");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.text.format).toEqual({ type: "json_object" });
  });

  test("translations equal the map's rows even when the model returns different ones", async () => {
    mockOpenAi({ ...GOOD, translations: [{ before: "Managed a team of engineers", now: "Leads platform engineering" }] });
    const result = await draftProofSite({ map: EXAMPLE_CAREER_MAP, profile: PROFILE });
    expect(result.draft.translations).toEqual(MAP_ROWS);
  });

  test("a schema miss on attempt 1 is retried, then succeeds", async () => {
    const fetchMock = mockOpenAi({ ...GOOD, bio: "too short" }, GOOD);
    const result = await draftProofSite({ map: EXAMPLE_CAREER_MAP, profile: PROFILE });
    expect(result.draft).toEqual({ ...GOOD, translations: MAP_ROWS });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const retry = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(retry.input).toContain("Your last answer broke these rules");
  });

  test("invalid JSON is retried", async () => {
    const fetchMock = mockOpenAi("{ nope", GOOD);
    const result = await draftProofSite({ map: EXAMPLE_CAREER_MAP, profile: PROFILE });
    expect(result.draft.tagline).toBe(GOOD.tagline);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  test("an over-long tagline is cut on the first attempt, not rejected", async () => {
    const tagline = "I planned game launches and wrote player emails. I am updating that work for how launch teams plan go-to-market today.";
    const fetchMock = mockOpenAi({ ...GOOD, tagline });
    const result = await draftProofSite({ map: EXAMPLE_CAREER_MAP, profile: PROFILE });
    expect(result.draft.tagline).toBe("I planned game launches and wrote player emails.");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test("an ungrounded number in a bio sentence is dropped without a retry", async () => {
    const fetchMock = mockOpenAi({ ...GOOD, bio: `${GOOD.bio} I shipped 25 launches.` });
    const result = await draftProofSite({ map: EXAMPLE_CAREER_MAP, profile: PROFILE });
    expect(result.draft.bio).toBe(GOOD.bio);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test("retries with a stricter prompt when the tagline is ungrounded", async () => {
    const fetchMock = mockOpenAi({ ...GOOD, tagline: "I grew revenue 300% with launch workflows." }, GOOD);
    const result = await draftProofSite({ map: EXAMPLE_CAREER_MAP, profile: PROFILE });
    expect(result.draft.tagline).toBe(GOOD.tagline);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  test("three failures throw with the reason, the model and the attempt count; the third runs at low temperature", async () => {
    const bad = { ...GOOD, tagline: "I shipped 25 launches." };
    const fetchMock = mockOpenAi(bad, bad, bad);
    const error = await draftProofSite({ map: EXAMPLE_CAREER_MAP, profile: PROFILE }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toBe("PROOF_SITE_DRAFT_INVALID_OUTPUT:UNGROUNDED_NUMBER");
    expect(error).toMatchObject({ attempts: 3, model: expect.any(String) });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const temperatures = fetchMock.mock.calls.map((call) => JSON.parse(call[1].body).temperature);
    expect(temperatures[2]).toBeLessThan(temperatures[0]);
  });

  test("maps a missing key to OPENAI_CONFIG_MISSING", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    await expect(draftProofSite({ map: EXAMPLE_CAREER_MAP, profile: PROFILE })).rejects.toThrow("OPENAI_CONFIG_MISSING");
  });

  test("passes provider failures through as errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}), text: async () => "upstream" }));
    await expect(draftProofSite({ map: EXAMPLE_CAREER_MAP, profile: PROFILE })).rejects.toThrow("OPENAI_RESPONSE_FAILED:500");
  });
});
