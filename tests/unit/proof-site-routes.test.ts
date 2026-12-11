import { beforeEach, describe, expect, test, vi } from "vitest";
import {
  EXAMPLE_CAREER_MAP,
  findUserById,
  resetStateForTests,
  upsertBillingSubscription,
  upsertUserProfile,
  type CareerMapRecord,
} from "@aitutor/shared";

/**
 * Proof site API: auth, billing gate, validation, handle rules, profile sync,
 * draft hard-failure contract and unpublish. Real memory-mode stores; auth,
 * the career map store (workstream A) and the LLM are mocked.
 */

const mocks = vi.hoisted(() => ({
  getAuthSeed: vi.fn(),
  getLatestCareerMapForProfile: vi.fn(),
  draftProofSite: vi.fn(),
}));

class MockNextRequest extends Request {
  nextUrl: URL;
  constructor(input: string, init?: RequestInit) {
    super(input, init);
    this.nextUrl = new URL(input);
  }
}

vi.mock("next/server", () => ({ NextRequest: MockNextRequest }), { virtual: true });
vi.mock("@/lib/auth", () => ({ getAuthSeed: mocks.getAuthSeed }));
vi.mock("@/lib/career-map/store", () => ({ getLatestCareerMapForProfile: mocks.getLatestCareerMapForProfile }));
vi.mock("@/lib/proof/site-draft", () => ({ draftProofSite: mocks.draftProofSite }));

import { GET, PUT } from "@/app/api/proof/site/route";
import { POST as DRAFT } from "@/app/api/proof/site/draft/route";
import { POST as UNPUBLISH } from "@/app/api/proof/site/unpublish/route";
import { POST as PUBLISH } from "@/app/api/profile/publish/route";
import { POST as PUBLISH_SITE } from "@/app/api/proof/site/publish/route";
import { getProofSite, resetProofSiteStateForTests } from "@/lib/proof/site-store";

const USER_ID = "user_proof_site_1";

function mapRecord(overrides: Partial<CareerMapRecord> = {}): CareerMapRecord {
  return {
    id: "map-record-1",
    token: "tok_example_123456789012345",
    status: "completed",
    source: "paste",
    inputText: "résumé text",
    map: EXAMPLE_CAREER_MAP,
    model: "test-model",
    failureReason: null,
    email: null,
    emailCapturedAt: null,
    mapEmailSentAt: null,
    learnerProfileId: USER_ID,
    linkedAt: "2026-11-24T00:00:00.000Z",
    visitorId: null,
    ipHash: null,
    createdAt: "2026-11-24T00:00:00.000Z",
    updatedAt: "2026-11-24T00:00:00.000Z",
    ...overrides,
  };
}

function seedUser(options: { billing?: "active" | "none"; published?: boolean } = {}) {
  upsertUserProfile({
    id: USER_ID,
    handle: "proof-site-learner",
    name: "Pat Rivera",
    headline: "AI Builder",
    bio: "Building practical AI workflows and sharing public proof of execution.",
    published: options.published ?? false,
    skills: [],
    socialLinks: {},
  });
  if (options.billing !== "none") {
    upsertBillingSubscription({
      userId: USER_ID,
      stripeCustomerId: "cus_ps",
      stripeSubscriptionId: "sub_ps",
      stripePriceId: "price_ps",
      status: "active",
      trialEndsAt: null,
      currentPeriodEndsAt: null,
      cancelAtPeriodEnd: false,
    });
  }
}

function request(method: string, body?: unknown, path = "/api/proof/site") {
  return new MockNextRequest(`http://localhost${path}`, {
    method,
    headers: { "content-type": "application/json", "x-user-id": USER_ID },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  }) as never;
}

const VALID_BODY = {
  handle: "pat-rivera",
  newTitle: "Go-to-Market Engineer",
  previousRole: "Senior Marketing Manager at a game studio, 2018 to 2025",
  tagline: "I turn launch plans into AI workflows.",
  bio: "Seven years of launches, lifecycle email and community work, now built as AI workflows.",
  translations: [
    { before: "Planned 4 global game launches", now: "Builds AI launch workflows" },
    { before: "Wrote player emails to 12M players", now: "Writes brand-voice prompts" },
  ],
  contactEmail: "Pat@Example.com",
  linkedinUrl: "linkedin.com/in/pat-rivera",
};

beforeEach(() => {
  resetStateForTests();
  resetProofSiteStateForTests();
  mocks.getAuthSeed.mockReset();
  mocks.getAuthSeed.mockResolvedValue({ userId: USER_ID });
  mocks.getLatestCareerMapForProfile.mockReset();
  mocks.getLatestCareerMapForProfile.mockResolvedValue(null);
  mocks.draftProofSite.mockReset();
});

describe("auth and billing gate", () => {
  test("signed out is 401", async () => {
    mocks.getAuthSeed.mockResolvedValue(null);
    const response = await GET(new MockNextRequest("http://localhost/api/proof/site") as never);
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe("UNAUTHENTICATED");
  });

  test("no active plan is 402 on GET, PUT and draft", async () => {
    seedUser({ billing: "none" });
    for (const response of [await GET(request("GET")), await PUT(request("PUT", VALID_BODY)), await DRAFT(request("POST", {}, "/api/proof/site/draft"))]) {
      expect(response.status).toBe(402);
      expect((await response.json()).error.code).toBe("SUBSCRIPTION_REQUIRED");
    }
  });
});

describe("GET /api/proof/site", () => {
  test("returns site null, profile basics and the latest map view without private fields", async () => {
    seedUser();
    mocks.getLatestCareerMapForProfile.mockResolvedValue(mapRecord());
    const response = await GET(request("GET"));
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.ok).toBe(true);
    expect(json.site).toBeNull();
    expect(json.profile).toEqual({ handle: "proof-site-learner", name: "Pat Rivera", published: false });
    expect(json.map.token).toBe("tok_example_123456789012345");
    expect(json.map.map.primary.titleId).toBe("product-marketing-manager");
    expect(json.map).not.toHaveProperty("inputText");
    expect(json.map).not.toHaveProperty("email");
    expect(mocks.getLatestCareerMapForProfile).toHaveBeenCalledWith(USER_ID);
  });

  test("a map that is not completed counts as no map", async () => {
    seedUser();
    mocks.getLatestCareerMapForProfile.mockResolvedValue(mapRecord({ status: "failed", map: null }));
    const json = await (await GET(request("GET"))).json();
    expect(json.map).toBeNull();
  });
});

describe("PUT /api/proof/site", () => {
  test("saves the site and syncs handle, headline, bio and LinkedIn onto the profile", async () => {
    seedUser();
    mocks.getLatestCareerMapForProfile.mockResolvedValue(mapRecord());
    const response = await PUT(request("PUT", VALID_BODY));
    const json = await response.json();
    expect(response.status).toBe(200);
    expect(json.publicUrl).toBe("/u/pat-rivera");
    expect(json.site).toMatchObject({
      learnerProfileId: USER_ID,
      careerMapId: "map-record-1",
      newTitle: "Go-to-Market Engineer",
      contactEmail: "pat@example.com",
      linkedinUrl: "https://linkedin.com/in/pat-rivera",
    });
    const profile = findUserById(USER_ID);
    expect(profile?.handle).toBe("pat-rivera");
    expect(profile?.headline).toBe("Go-to-Market Engineer");
    expect(profile?.bio).toBe(VALID_BODY.bio);
    expect(profile?.socialLinks.linkedin).toBe("https://linkedin.com/in/pat-rivera");
    expect((await getProofSite(USER_ID))?.tagline).toBe(VALID_BODY.tagline);
  });

  test("invalid bodies are 400 with issues", async () => {
    seedUser();
    const response = await PUT(request("PUT", { ...VALID_BODY, bio: "short", translations: [] }));
    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.error.code).toBe("INVALID_BODY");
    expect(json.error.issues.length).toBeGreaterThan(0);
    expect((await PUT(request("PUT", "not json"))).status).toBe(400);
  });

  test("a non-LinkedIn address is rejected", async () => {
    seedUser();
    const response = await PUT(request("PUT", { ...VALID_BODY, linkedinUrl: "https://evil.example.com/in/pat" }));
    expect(response.status).toBe(400);
    expect((await response.json()).error.field).toBe("linkedinUrl");
  });

  test("a handle held by someone else is 409 HANDLE_TAKEN and nothing is saved", async () => {
    seedUser();
    upsertUserProfile({ id: "someone-else", handle: "pat-rivera", name: "Other Pat", published: true, skills: [], socialLinks: {} });
    const response = await PUT(request("PUT", VALID_BODY));
    expect(response.status).toBe(409);
    const json = await response.json();
    expect(json.error.code).toBe("HANDLE_TAKEN");
    expect(json.error.field).toBe("handle");
    expect(json.error.message).toContain("/u/pat-rivera");
    expect(await getProofSite(USER_ID)).toBeNull();
    expect(findUserById(USER_ID)?.handle).toBe("proof-site-learner");
  });

  test("example handles are reserved and malformed handles are 400", async () => {
    seedUser();
    for (const handle of ["maya-ortiz", "alex-chen-ai"]) {
      const response = await PUT(request("PUT", { ...VALID_BODY, handle }));
      expect(response.status).toBe(409);
    }
    const bad = await PUT(request("PUT", { ...VALID_BODY, handle: "Pat Rivera!" }));
    expect(bad.status).toBe(400);
    expect((await bad.json()).error).toMatchObject({ code: "HANDLE_INVALID", field: "handle" });
    expect((await PUT(request("PUT", { ...VALID_BODY, handle: "ab" }))).status).toBe(400);
  });

  test("keeping your own handle is fine and a second save keeps the linked map", async () => {
    seedUser();
    mocks.getLatestCareerMapForProfile.mockResolvedValue(mapRecord());
    await PUT(request("PUT", { ...VALID_BODY, handle: "proof-site-learner" }));
    mocks.getLatestCareerMapForProfile.mockResolvedValue(mapRecord({ id: "map-record-2" }));
    const response = await PUT(request("PUT", { ...VALID_BODY, handle: "proof-site-learner", contactEmail: "", linkedinUrl: "" }));
    const json = await response.json();
    expect(response.status).toBe(200);
    expect(json.site.careerMapId).toBe("map-record-1");
    expect(json.site.contactEmail).toBeNull();
    expect(json.site.linkedinUrl).toBeNull();
    expect(findUserById(USER_ID)?.socialLinks.linkedin).toBeUndefined();
  });

  test("a save without previousRole (the editor no longer sends it) keeps the saved one; an explicit null clears it", async () => {
    seedUser();
    await PUT(request("PUT", VALID_BODY));
    expect((await getProofSite(USER_ID))?.previousRole).toBe(VALID_BODY.previousRole);
    const { previousRole: _omitted, ...withoutPreviousRole } = VALID_BODY;
    const response = await PUT(request("PUT", { ...withoutPreviousRole, tagline: "I turn launch plans into checked AI workflows." }));
    expect(response.status).toBe(200);
    const saved = await getProofSite(USER_ID);
    expect(saved?.tagline).toBe("I turn launch plans into checked AI workflows.");
    expect(saved?.previousRole).toBe(VALID_BODY.previousRole);
    await PUT(request("PUT", { ...VALID_BODY, previousRole: null }));
    expect((await getProofSite(USER_ID))?.previousRole).toBeNull();
  });
});

describe("POST /api/proof/site/draft", () => {
  test("409 when the learner has no career map", async () => {
    seedUser();
    const response = await DRAFT(request("POST", {}, "/api/proof/site/draft"));
    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe("CAREER_MAP_MISSING");
    expect(mocks.draftProofSite).not.toHaveBeenCalled();
  });

  test("returns the draft without saving anything", async () => {
    seedUser();
    mocks.getLatestCareerMapForProfile.mockResolvedValue(mapRecord());
    const draft = { tagline: "I turn launch plans into AI workflows.", bio: "x".repeat(60), translations: VALID_BODY.translations };
    mocks.draftProofSite.mockResolvedValue({ draft, model: "gpt-test", newTitle: "Go-to-Market Engineer", previousRole: "Senior Marketing Manager" });
    const response = await DRAFT(request("POST", {}, "/api/proof/site/draft"));
    const json = await response.json();
    expect(response.status).toBe(200);
    expect(json).toMatchObject({ draft, newTitle: "Go-to-Market Engineer", previousRole: "Senior Marketing Manager", careerMapId: "map-record-1" });
    // The route passes one deadline, before its 120 s limit, to every draft attempt.
    expect(mocks.draftProofSite).toHaveBeenCalledWith({ map: EXAMPLE_CAREER_MAP, profile: { name: "Pat Rivera" }, deadlineAt: expect.any(Number) });
    const { deadlineAt } = mocks.draftProofSite.mock.calls[0][0] as { deadlineAt: number };
    expect(deadlineAt - Date.now()).toBeLessThanOrEqual(111_000);
    expect(await getProofSite(USER_ID)).toBeNull();
  });

  test("LLM failure is a 502 with reason and recovery, never content", async () => {
    seedUser();
    mocks.getLatestCareerMapForProfile.mockResolvedValue(mapRecord());
    mocks.draftProofSite.mockRejectedValue(new Error("PROOF_SITE_DRAFT_INVALID_OUTPUT:UNGROUNDED_NUMBER"));
    const response = await DRAFT(request("POST", {}, "/api/proof/site/draft"));
    expect(response.status).toBe(502);
    const json = await response.json();
    expect(json.ok).toBe(false);
    expect(json.error.code).toBe("PROOF_SITE_DRAFT_FAILED");
    expect(json.error.reason).toContain("UNGROUNDED_NUMBER");
    expect(json.error.recoveryAction).toBeTruthy();
    expect(json).not.toHaveProperty("draft");
  });

  test("a failed draft logs one line with the reason code, model and attempts, and no draft text", async () => {
    seedUser();
    mocks.getLatestCareerMapForProfile.mockResolvedValue(mapRecord());
    const failure = Object.assign(new Error("PROOF_SITE_DRAFT_INVALID_OUTPUT:UNGROUNDED_NUMBER"), { model: "gpt-4.1-mini", attempts: 3 });
    mocks.draftProofSite.mockRejectedValue(failure);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const response = await DRAFT(request("POST", {}, "/api/proof/site/draft"));
      expect(response.status).toBe(502);
      const lines = warn.mock.calls.map((call) => call.map(String).join(" ")).filter((line) => line.includes("proof-site-draft"));
      expect(lines).toEqual(["[proof-site-draft] failed reason=PROOF_SITE_DRAFT_INVALID_OUTPUT:UNGROUNDED_NUMBER model=gpt-4.1-mini attempts=3"]);
      const logged = warn.mock.calls.flat().map(String).join(" ");
      for (const fact of ["Pat Rivera", "Planned 4 global game launches", "Senior Marketing Manager"]) expect(logged).not.toContain(fact);
    } finally {
      warn.mockRestore();
    }
  });

  test("a missing key maps to OPENAI_CONFIG_MISSING", async () => {
    seedUser();
    mocks.getLatestCareerMapForProfile.mockResolvedValue(mapRecord());
    mocks.draftProofSite.mockRejectedValue(new Error("OPENAI_CONFIG_MISSING"));
    const response = await DRAFT(request("POST", {}, "/api/proof/site/draft"));
    expect(response.status).toBe(502);
    expect((await response.json()).error.code).toBe("OPENAI_CONFIG_MISSING");
  });
});

describe("publish and unpublish", () => {
  test("publish through /api/profile/publish, then unpublish takes the page down", async () => {
    seedUser();
    await PUT(request("PUT", VALID_BODY));
    const published = await PUBLISH(request("POST", {}, "/api/profile/publish"));
    expect(published.status).toBe(200);
    expect(findUserById(USER_ID)?.published).toBe(true);

    const response = await UNPUBLISH(request("POST", {}, "/api/proof/site/unpublish"));
    expect(response.status).toBe(200);
    expect((await response.json()).profile).toEqual({ handle: "pat-rivera", name: "Pat Rivera", published: false });
    expect(findUserById(USER_ID)?.published).toBe(false);
  });

  test("unpublish works without an active plan but still needs a signed-in user", async () => {
    seedUser({ billing: "none", published: true });
    const response = await UNPUBLISH(request("POST", {}, "/api/proof/site/unpublish"));
    expect(response.status).toBe(200);
    expect(findUserById(USER_ID)?.published).toBe(false);

    mocks.getAuthSeed.mockResolvedValue(null);
    const anonymous = await UNPUBLISH(new MockNextRequest("http://localhost/api/proof/site/unpublish", { method: "POST" }) as never);
    expect(anonymous.status).toBe(401);
  });
});

describe("draft vs live (POST /api/proof/site/publish)", () => {
  test("a profile that was already public: saving keeps the site a draft until it is published from the editor", async () => {
    seedUser({ published: true });
    const saved = await PUT(request("PUT", VALID_BODY));
    expect(saved.status).toBe(200);
    const savedJson = await saved.json();
    expect(savedJson.profile.published).toBe(true);
    expect(savedJson.siteLive).toBe(false);
    expect((await (await GET(request("GET"))).json()).siteLive).toBe(false);

    const published = await PUBLISH_SITE(request("POST", {}, "/api/proof/site/publish"));
    expect(published.status).toBe(200);
    expect(await published.json()).toMatchObject({ siteLive: true, publicUrl: "/u/pat-rivera", profile: { published: true } });
    expect((await (await GET(request("GET"))).json()).siteLive).toBe(true);

    // After that, saves are live straight away, as the editor says.
    const again = await PUT(request("PUT", { ...VALID_BODY, tagline: "I turn launch plans into AI agents." }));
    expect((await again.json()).siteLive).toBe(true);
  });

  test("an unpublished profile is published by the editor's publish", async () => {
    seedUser({ published: false });
    await PUT(request("PUT", VALID_BODY));
    const response = await PUBLISH_SITE(request("POST", {}, "/api/proof/site/publish"));
    expect(response.status).toBe(200);
    expect(findUserById(USER_ID)?.published).toBe(true);
    expect((await (await GET(request("GET"))).json()).siteLive).toBe(true);
  });

  test("needs a saved site, an active plan and a signed-in user", async () => {
    seedUser({ published: true });
    const unsaved = await PUBLISH_SITE(request("POST", {}, "/api/proof/site/publish"));
    expect(unsaved.status).toBe(409);
    expect((await unsaved.json()).error.code).toBe("PROOF_SITE_NOT_SAVED");

    resetStateForTests();
    seedUser({ billing: "none", published: true });
    expect((await PUBLISH_SITE(request("POST", {}, "/api/proof/site/publish"))).status).toBe(402);

    mocks.getAuthSeed.mockResolvedValue(null);
    const anonymous = await PUBLISH_SITE(new MockNextRequest("http://localhost/api/proof/site/publish", { method: "POST" }) as never);
    expect(anonymous.status).toBe(401);
  });
});
