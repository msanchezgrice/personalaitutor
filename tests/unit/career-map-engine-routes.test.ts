import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  CAREER_MAP_COOKIE_NAME,
  CAREER_MAP_OWNER_COOKIE_NAME,
  CAREER_MAP_VISITOR_PROOF_PLAN,
  EXAMPLE_CAREER_MAP_INPUT,
  toCareerMapView,
} from "@aitutor/shared";
// A model answer that passes the honesty checks (EXAMPLE_CAREER_MAP is the finished showcase).
import { HONEST_EXAMPLE_MAP as EXAMPLE_CAREER_MAP } from "./career-map-fixtures";

const { mockGetAuthSeed } = vi.hoisted(() => ({ mockGetAuthSeed: vi.fn() }));

class MockNextRequest extends Request {
  nextUrl: URL;

  constructor(input: string, init?: RequestInit) {
    super(input, init);
    this.nextUrl = new URL(input);
  }
}

vi.mock("next/server", () => ({ NextRequest: MockNextRequest }), { virtual: true });
vi.mock("@/lib/auth", () => ({ getAuthSeed: mockGetAuthSeed }));

import { POST as createPost } from "../../apps/web/app/api/career-map/route";
import { GET as tokenGet } from "../../apps/web/app/api/career-map/[token]/route";
import { POST as emailPost } from "../../apps/web/app/api/career-map/[token]/email/route";
import {
  completeCareerMapRecord,
  createCareerMapRecord,
  findCareerMapByToken, hashCareerMapOwnerKey, linkCareerMapByToken,
  getLatestCareerMapForProfile,
  resetCareerMapStateForTests,
} from "../../apps/web/lib/career-map/store";
import { runtimeGetBillingAccessState } from "../../apps/web/lib/runtime";

type Json = Record<string, any>;

function openAiAnswer(answer: object | string) {
  return {
    ok: true,
    status: 200,
    json: async () => ({ output_text: typeof answer === "string" ? answer : JSON.stringify(answer) }),
    text: async () => "",
  };
}

/** Routes OpenAI calls to queued answers and Resend calls to a recorder. */
function mockFetch(openAiAnswers: Array<object | string>, resendOk = true) {
  const openAiCalls: Json[] = [];
  const resendCalls: Json[] = [];
  const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    if (url.startsWith("https://api.resend.com")) {
      resendCalls.push(body);
      return { ok: resendOk, status: resendOk ? 200 : 500, json: async () => ({ id: "email_1" }), text: async () => "" };
    }
    openAiCalls.push(body);
    const next = openAiAnswers.shift();
    if (next === undefined) throw new Error("UNEXPECTED_OPENAI_CALL");
    return openAiAnswer(next);
  });
  vi.stubGlobal("fetch", fetchMock);
  return { openAiCalls, resendCalls };
}

function postMap(body: unknown, ip = "203.0.113.10") {
  return createPost(
    new MockNextRequest("http://localhost/api/career-map", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }) as never,
  );
}

function getMap(token: string, cookieHeader: string | null = null) {
  return tokenGet(new Request(`http://localhost/api/career-map/${token}`, cookieHeader ? { headers: { cookie: cookieHeader } } : undefined), {
    params: Promise.resolve({ token }),
  });
}

function extractCookieValue(res: Response, name: string): string | null {
  const raw = res.headers.get("set-cookie") ?? "";
  const match = raw.match(new RegExp(`${name}=([^;,\\s]+)`));
  return match ? decodeURIComponent(match[1]) : null;
}

/** By default the request carries the separate owner key cookie (`mast_cm_owner`) for that map. */
function postEmail(token: string, email: unknown, cookieHeader: string | null = null) {
  return emailPost(
    new Request(`http://localhost/api/career-map/${token}/email`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(cookieHeader ? { cookie: cookieHeader } : {}) },
      body: JSON.stringify({ email }),
    }),
    { params: Promise.resolve({ token }) },
  );
}

const VALID_BODY = { text: EXAMPLE_CAREER_MAP_INPUT, source: "paste", visitorId: "visitor_abc" };

describe("POST /api/career-map", () => {
  beforeEach(() => {
    resetCareerMapStateForTests();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.stubEnv("OPENAI_API_KEY", "test-key");
    vi.stubEnv("OPENAI_MODEL", "everyday-model");
    vi.stubEnv("OPENAI_WRITING_MODEL", "test-model");
    vi.stubEnv("RESEND_API_KEY", "");
    mockGetAuthSeed.mockReset();
    mockGetAuthSeed.mockResolvedValue(null);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  test("creates a map, returns the view and sets the httpOnly cookie", async () => {
    const { openAiCalls } = mockFetch([EXAMPLE_CAREER_MAP]);
    const res = await postMap(VALID_BODY);
    expect(res.status).toBe(200);
    const json = (await res.json()) as Json;
    expect(json.ok).toBe(true);
    expect(json.token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(json.mapPath).toBe(`/map/${json.token}`);
    expect(json.view).toMatchObject({ token: json.token, status: "completed", hasEmail: false, linked: false });
    expect(json.view.map).toEqual(EXAMPLE_CAREER_MAP);
    expect(JSON.stringify(json)).not.toContain("Kiteborne Games, 2018");
    expect(openAiCalls).toHaveLength(1);

    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toContain(`${CAREER_MAP_COOKIE_NAME}=${json.token}`);
    expect(cookie).toContain(`${CAREER_MAP_OWNER_COOKIE_NAME}=`);
    const ownerKey = extractCookieValue(res, CAREER_MAP_OWNER_COOKIE_NAME);
    expect(ownerKey).toBeTruthy();
    expect(ownerKey).not.toBe(json.token);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain(`Max-Age=${30 * 24 * 60 * 60}`);
    expect(cookie).toContain("Path=/");
    expect(cookie).not.toContain("Secure");

    const stored = await findCareerMapByToken(json.token);
    expect(stored).toMatchObject({ status: "completed", source: "paste", visitorId: "visitor_abc", model: "test-model" });
    expect(stored?.ownerKeyHash).toMatch(/^[a-f0-9]{64}$/);
    expect(stored?.ownerKeyHash).not.toBe(ownerKey);
    expect(JSON.stringify(json)).not.toContain(ownerKey!);
    expect(JSON.stringify(json)).not.toContain(stored?.ownerKeyHash ?? "never");
    expect(stored?.ipHash).toMatch(/^[a-f0-9]{64}$/);
    expect(stored?.ipHash).not.toContain("203.0.113.10");
    expect(stored?.inputText).toBe(EXAMPLE_CAREER_MAP_INPUT);
  });

  test("marks the cookie Secure in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    mockFetch([EXAMPLE_CAREER_MAP]);
    const res = await postMap(VALID_BODY);
    expect(res.headers.get("set-cookie")).toContain("Secure");
  });

  test("400 INVALID_BODY for a bad source, missing text or text over the limit", async () => {
    mockFetch([]);
    for (const body of [
      { text: EXAMPLE_CAREER_MAP_INPUT, source: "fax" },
      { source: "paste" },
      { text: "x".repeat(20001), source: "paste" },
      "not json",
    ]) {
      const res = await postMap(body);
      expect(res.status).toBe(400);
      expect(((await res.json()) as Json).error.code).toBe("INVALID_BODY");
    }
  });

  test("400 CAREER_MAP_INPUT_TOO_SHORT under the 40-char minimum", async () => {
    const { openAiCalls } = mockFetch([]);
    const res = await postMap({ text: "   I did marketing.   ", source: "describe" });
    expect(res.status).toBe(400);
    const json = (await res.json()) as Json;
    expect(json.error.code).toBe("CAREER_MAP_INPUT_TOO_SHORT");
    expect(json.error.minChars).toBe(40);
    expect(openAiCalls).toHaveLength(0);
  });

  test("200 OK generates a 4-role map immediately for short 1-line >= 40-char mobile inputs (no 422 blocker)", async () => {
    const shortInput = "Operations manager at logistics firm for 6 years, Excel, scheduling, vendor management";
    const mockShortMap = {
      ...EXAMPLE_CAREER_MAP,
      person: { ...EXAMPLE_CAREER_MAP.person, displayName: null, previousTitle: "Operations Manager", previousField: "Logistics", yearsExperience: "6 years" },
      // The person is still an Operations Manager: that family must be one of the four (same-title rule).
      primary: {
        ...EXAMPLE_CAREER_MAP.primary,
        titleId: "operations-manager",
        whatCounted: ["Operations manager at logistics firm"],
      },
      alternates: EXAMPLE_CAREER_MAP.alternates.map((alt) => ({
        ...alt,
        whatCounted: ["Excel, scheduling, vendor management"],
      })),
      translations: [
        {
          before: "Managed operations for a logistics company",
          evidence: "Operations manager at logistics firm",
          now: "Planning daily operations workflows",
          explanation: "Running daily logistics workflows is direct groundwork for designing automated operations.",
        },
        {
          before: "Handled scheduling and vendor management in Excel",
          evidence: "Excel, scheduling, vendor management",
          now: "Coordinating vendor schedules",
          explanation: "Structured scheduling and vendor tracking carry over to AI-assisted coordination tools.",
        },
      ],
    };
    const { openAiCalls } = mockFetch([mockShortMap]);
    const res = await postMap({ text: shortInput, source: "describe" });
    expect(res.status).toBe(200);
    const json = (await res.json()) as Json;
    expect(json.ok).toBe(true);
    expect(json.token).toBeTruthy();
    expect(openAiCalls).toHaveLength(1);
    const stored = await findCareerMapByToken(json.token);
    expect(stored?.inputText).toBe(shortInput);
    expect(stored?.status).toBe("completed");
  });

  test("two-phase prepare + email capture during wait auto-sends email once generation completes", async () => {
    vi.stubEnv("RESEND_API_KEY", "test-resend-key");
    vi.stubEnv("RESEND_FROM_EMAIL", "My AI Skill Tutor <hello@brand.test>");
    const { openAiCalls, resendCalls } = mockFetch([EXAMPLE_CAREER_MAP]);

    const prepRes = await postMap({ text: EXAMPLE_CAREER_MAP_INPUT, source: "paste", mode: "prepare" });
    expect(prepRes.status).toBe(200);
    const prepJson = (await prepRes.json()) as Json;
    expect(prepJson.prepared).toBe(true);
    const token = prepJson.token as string;
    const ownerCookie = extractCookieValue(prepRes, CAREER_MAP_OWNER_COOKIE_NAME)!;
    const cookieStr = `${CAREER_MAP_COOKIE_NAME}=${encodeURIComponent(token)}; ${CAREER_MAP_OWNER_COOKIE_NAME}=${encodeURIComponent(ownerCookie)}`;

    const emailRes = await postEmail(token, "early@example.com", cookieStr);
    expect(emailRes.status).toBe(200);
    const preStored = await findCareerMapByToken(token);
    expect(preStored?.email).toBe("early@example.com");
    expect(preStored?.status).toBe("generating");

    const genRes = await createPost(
      new MockNextRequest("http://localhost/api/career-map", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.10", cookie: cookieStr },
        body: JSON.stringify({ text: "completely different spoofed text that should be ignored on prepared run!!", source: "paste", preparedToken: token }),
      }) as never,
    );
    expect(genRes.status).toBe(200);
    expect(openAiCalls).toHaveLength(1);
    const completed = await findCareerMapByToken(token);
    expect(completed?.status).toBe("completed");
    expect(completed?.inputText).toBe(EXAMPLE_CAREER_MAP_INPUT);
    expect(completed?.email).toBe("early@example.com");
    expect(completed?.mapEmailSentAt).toBeTruthy();
    expect(resendCalls).toHaveLength(1);
    expect(resendCalls[0].to).toEqual(["early@example.com"]);
  });

  test("parallel preparedToken POSTs claim atomically and execute OpenAI at most once", async () => {
    let releaseFirstCall!: () => void;
    let openAiCalls = 0;
    const fetchMock = vi.fn(async () => {
      openAiCalls += 1;
      await new Promise<void>((resolve) => {
        releaseFirstCall = resolve;
      });
      return openAiAnswer(EXAMPLE_CAREER_MAP);
    });
    vi.stubGlobal("fetch", fetchMock);

    const prepRes = await postMap({ text: EXAMPLE_CAREER_MAP_INPUT, source: "paste", mode: "prepare" });
    expect(prepRes.status).toBe(200);
    expect(prepRes.headers.get("set-cookie")).not.toContain(`${CAREER_MAP_COOKIE_NAME}=`);
    const prepJson = (await prepRes.json()) as Json;
    const token = prepJson.token as string;
    const ownerCookie = extractCookieValue(prepRes, CAREER_MAP_OWNER_COOKIE_NAME)!;
    const cookieStr = `${CAREER_MAP_OWNER_COOKIE_NAME}=${encodeURIComponent(ownerCookie)}`;

    const makeGenReq = () =>
      createPost(
        new MockNextRequest("http://localhost/api/career-map", {
          method: "POST",
          headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.10", cookie: cookieStr },
          body: JSON.stringify({ text: EXAMPLE_CAREER_MAP_INPUT, source: "paste", preparedToken: token }),
        }) as never,
      );

    const firstPromise = makeGenReq();
    const secondRes = await makeGenReq();
    expect(secondRes.status).toBe(409);
    const secondJson = (await secondRes.json()) as Json;
    expect(secondJson.error.code).toBe("CAREER_MAP_ALREADY_IN_PROGRESS");

    releaseFirstCall();
    const firstRes = await firstPromise;
    expect(firstRes.status).toBe(200);
    expect(firstRes.headers.get("set-cookie")).toContain(`${CAREER_MAP_COOKIE_NAME}=${token}`);
    expect(openAiCalls).toBe(1);
  });

  test("429 CAREER_MAP_RATE_LIMITED with retryAfterSeconds once the hourly limit is hit", async () => {
    vi.stubEnv("CAREER_MAP_LIMIT_HOUR", "2");
    const { openAiCalls } = mockFetch([EXAMPLE_CAREER_MAP, EXAMPLE_CAREER_MAP]);
    expect((await postMap(VALID_BODY)).status).toBe(200);
    expect((await postMap(VALID_BODY)).status).toBe(200);
    const limited = await postMap(VALID_BODY);
    expect(limited.status).toBe(429);
    const json = (await limited.json()) as Json;
    expect(json.error.code).toBe("CAREER_MAP_RATE_LIMITED");
    expect(json.error.retryAfterSeconds).toBeGreaterThan(3500);
    expect(json.error.retryAfterSeconds).toBeLessThanOrEqual(3600);
    expect(limited.headers.get("retry-after")).toBe(String(json.error.retryAfterSeconds));
    expect(openAiCalls).toHaveLength(2);

    // A different IP is not limited.
    mockFetch([EXAMPLE_CAREER_MAP]);
    expect((await postMap(VALID_BODY, "198.51.100.20")).status).toBe(200);
  });

  test("failed generations do not use up the billable limit, so a visitor can try again", async () => {
    vi.stubEnv("CAREER_MAP_LIMIT_HOUR", "1");
    mockFetch(["nope", "nope", EXAMPLE_CAREER_MAP]);
    expect((await postMap(VALID_BODY)).status).toBe(502);
    expect((await postMap(VALID_BODY)).status).toBe(200);
    // That success used the one billable map this hour.
    mockFetch([]);
    expect((await postMap(VALID_BODY)).status).toBe(429);
  });

  test("failed generations still count toward the per-IP attempt cap", async () => {
    vi.stubEnv("CAREER_MAP_LIMIT_ATTEMPTS_HOUR", "2");
    mockFetch(["nope", "nope", "nope", "nope"]);
    expect((await postMap(VALID_BODY)).status).toBe(502);
    expect((await postMap(VALID_BODY)).status).toBe(502);
    const limited = await postMap(VALID_BODY);
    expect(limited.status).toBe(429);
    const json = (await limited.json()) as Json;
    expect(json.error).toMatchObject({ code: "CAREER_MAP_RATE_LIMITED", scope: "attempts_hour" });
  });

  test("prepared drafts are checked again when claimed, so preparing many cannot bypass the limit", async () => {
    vi.stubEnv("CAREER_MAP_LIMIT_HOUR", "1");
    const prepare = async (cookie: string | null) => {
      const res = await createPost(
        new MockNextRequest("http://localhost/api/career-map", {
          method: "POST",
          headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.10", ...(cookie ? { cookie } : {}) },
          body: JSON.stringify({ text: EXAMPLE_CAREER_MAP_INPUT, source: "paste", mode: "prepare" }),
        }) as never,
      );
      expect(res.status).toBe(200);
      const json = (await res.json()) as Json;
      return { token: json.token as string, owner: extractCookieValue(res, CAREER_MAP_OWNER_COOKIE_NAME)! };
    };
    const generate = (token: string, owner: string) =>
      createPost(
        new MockNextRequest("http://localhost/api/career-map", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-forwarded-for": "203.0.113.10",
            cookie: `${CAREER_MAP_OWNER_COOKIE_NAME}=${encodeURIComponent(owner)}`,
          },
          body: JSON.stringify({ text: EXAMPLE_CAREER_MAP_INPUT, source: "paste", preparedToken: token }),
        }) as never,
      );

    // Both prepares pass: an unclaimed draft is not billable.
    const first = await prepare(null);
    const second = await prepare(`${CAREER_MAP_OWNER_COOKIE_NAME}=${encodeURIComponent(first.owner)}`);
    // The second prepare kept the first map's key in the owner cookie.
    expect(second.owner.split(".")).toHaveLength(2);

    const { openAiCalls } = mockFetch([EXAMPLE_CAREER_MAP]);
    expect((await generate(first.token, second.owner)).status).toBe(200);
    const limited = await generate(second.token, second.owner);
    expect(limited.status).toBe(429);
    expect(((await limited.json()) as Json).error).toMatchObject({ code: "CAREER_MAP_RATE_LIMITED", scope: "hour" });
    expect(openAiCalls).toHaveLength(1);
    // The refused draft is closed, not left waiting.
    expect((await findCareerMapByToken(second.token))?.status).toBe("failed");
  });

  test("a later attempt adds its owner key without orphaning an earlier completed map", async () => {
    mockFetch([EXAMPLE_CAREER_MAP, "nope", "nope"]);
    const firstRes = await postMap(VALID_BODY);
    expect(firstRes.status).toBe(200);
    const firstJson = (await firstRes.json()) as Json;
    const firstToken = firstJson.token as string;
    const firstOwner = extractCookieValue(firstRes, CAREER_MAP_OWNER_COOKIE_NAME)!;

    const failedRes = await createPost(
      new MockNextRequest("http://localhost/api/career-map", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "203.0.113.10",
          cookie: `${CAREER_MAP_OWNER_COOKIE_NAME}=${encodeURIComponent(firstOwner)}`,
        },
        body: JSON.stringify({ ...VALID_BODY, mode: "prepare" }),
      }) as never,
    );
    expect(failedRes.status).toBe(200);
    const merged = extractCookieValue(failedRes, CAREER_MAP_OWNER_COOKIE_NAME)!;
    expect(merged.split(".")).toHaveLength(2);
    expect(merged.endsWith(firstOwner)).toBe(true);

    // The earlier map still opens as the owner's with the merged cookie.
    const view = await getMap(firstToken, `${CAREER_MAP_COOKIE_NAME}=${firstToken}; ${CAREER_MAP_OWNER_COOKIE_NAME}=${encodeURIComponent(merged)}`);
    expect(((await view.json()) as Json).view).toEqual(firstJson.view);
    // Without the cookie the same map is a visitor's view.
    const visitor = await getMap(firstToken);
    expect(((await visitor.json()) as Json).view).not.toEqual(firstJson.view);
  });

  test("502 OPENAI_CONFIG_MISSING when no key is configured; the record is marked failed", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    mockFetch([]);
    const res = await postMap(VALID_BODY);
    expect(res.status).toBe(502);
    const json = (await res.json()) as Json;
    expect(json.error.code).toBe("OPENAI_CONFIG_MISSING");
    expect(json.error.recoveryAction).toBeTruthy();
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  test("502 CAREER_MAP_FAILED with an add-more-detail recovery when output is ungrounded", async () => {
    const ungrounded = {
      ...EXAMPLE_CAREER_MAP,
      // Work the input never mentions. (A near-quote would be repaired from the input, not rejected.)
      translations: EXAMPLE_CAREER_MAP.translations.map((entry, index) => ({
        ...entry,
        evidence: ["Led a platform migration for the finance team", "Negotiated enterprise vendor contracts", "Taught a weekly analytics seminar", "Audited the payroll ledger"][index % 4],
      })),
    };
    const { openAiCalls } = mockFetch([ungrounded, ungrounded]);
    const res = await postMap(VALID_BODY);
    expect(res.status).toBe(502);
    const json = (await res.json()) as Json;
    expect(json.error.code).toBe("CAREER_MAP_FAILED");
    expect(json.error.reason).toBe("CAREER_MAP_INVALID_OUTPUT:UNGROUNDED");
    expect(json.error.recoveryAction).toMatch(/Add more detail about what you did/);
    expect(openAiCalls).toHaveLength(2);
  });

  test("422 CAREER_MAP_NOT_WORK for text that is not about work, after one model call, without a map or cookie", async () => {
    const recipe = "Easy Banana Bread\n\nIngredients\n3 ripe bananas, mashed\n1/3 cup melted butter\n\nSteps\n1. Preheat the oven to 350 degrees F.";
    const { openAiCalls } = mockFetch([{ ...EXAMPLE_CAREER_MAP, inputKind: "not_work", translations: [] }]);
    const res = await postMap({ text: recipe, source: "paste", visitorId: "visitor_abc" });
    expect(res.status).toBe(422);
    const json = (await res.json()) as Json;
    expect(json.error).toMatchObject({
      code: "CAREER_MAP_NOT_WORK",
      reason: "CAREER_MAP_INVALID_OUTPUT:NOT_WORK",
      recoveryAction: "Tell us about a job: your title, what you did most weeks, and one thing you are proud of.",
    });
    expect(json.error.message).toMatch(/doesn't describe a job/);
    expect(openAiCalls).toHaveLength(1);
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  test("502 CAREER_MAP_FAILED with a retry recovery on other failures", async () => {
    mockFetch(["not json", "still not json"]);
    const res = await postMap(VALID_BODY);
    const json = (await res.json()) as Json;
    expect(res.status).toBe(502);
    expect(json.error).toMatchObject({ code: "CAREER_MAP_FAILED", reason: "CAREER_MAP_INVALID_OUTPUT:NOT_JSON", recoveryAction: "Retry in a minute." });
  });

  test("links the map to the signed-in learner's profile", async () => {
    const seed = { userId: "user_map_1", email: "signed.in@example.com", name: "Signed In", handleBase: "signed-in" };
    mockGetAuthSeed.mockResolvedValue(seed);
    mockFetch([EXAMPLE_CAREER_MAP]);
    const res = await postMap(VALID_BODY);
    const json = (await res.json()) as Json;
    expect(res.status).toBe(200);
    expect(json.view.linked).toBe(true);
    // Session only: the route must not hand the request (and its x-user-id header) to getAuthSeed.
    expect(mockGetAuthSeed).toHaveBeenCalledWith();

    const billing = await runtimeGetBillingAccessState({ userId: seed.userId, seed });
    const profileId = billing.profile?.id;
    expect(profileId).toBeTruthy();
    const latest = await getLatestCareerMapForProfile(profileId!);
    expect(latest?.token).toBe(json.token);
  });

  test("a signed-out caller stays unlinked", async () => {
    mockFetch([EXAMPLE_CAREER_MAP]);
    const json = (await (await postMap(VALID_BODY)).json()) as Json;
    expect(json.view.linked).toBe(false);
    expect((await findCareerMapByToken(json.token))?.learnerProfileId).toBeNull();
  });
});

describe("GET /api/career-map/[token]", () => {
  beforeEach(() => {
    resetCareerMapStateForTests();
    vi.stubEnv("OPENAI_API_KEY", "test-key");
    mockGetAuthSeed.mockReset();
    mockGetAuthSeed.mockResolvedValue(null);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  test("returns the view to its owner, or 404 CAREER_MAP_NOT_FOUND", async () => {
    mockFetch([EXAMPLE_CAREER_MAP]);
    const createdRes = await postMap(VALID_BODY);
    const created = (await createdRes.json()) as Json;
    const ownerKey = extractCookieValue(createdRes, CAREER_MAP_OWNER_COOKIE_NAME)!;
    const res = await getMap(created.token, `${CAREER_MAP_OWNER_COOKIE_NAME}=${encodeURIComponent(ownerKey)}`);
    expect(res.status).toBe(200);
    const json = (await res.json()) as Json;
    expect(json.view).toEqual(created.view);
    expect(json.view).not.toHaveProperty("inputText");
    expect(json.view).not.toHaveProperty("ipHash");

    const missing = await getMap("does-not-exist");
    expect(missing.status).toBe(404);
    expect(((await missing.json()) as Json).error.code).toBe("CAREER_MAP_NOT_FOUND");
    expect((await getMap("%E0%A4%A")).status).toBe(404);
  });

  describe("owner vs visitor (same rule as the /map/[token] page)", () => {
    // Distinctive private strings that appear nowhere else in the fixture or the catalog.
    const SECRET_TITLE = "Zephyrine Ledger Wrangler";
    const SECRET_FIELD = "Quillmoor Foundry";
    const SECRET_ROW = {
      before: "Grommelt crate ledger upkeep",
      evidence: "Balanced the Grommelt crate ledger every Friday",
      now: "Reconciling Pellucid stock counts",
      explanation: "Postings now call the Grommelt ledger work Pellucid stock reconciliation.",
      postedAs: "Pellucid cycle counting",
      expectedTool: "Brindlewick ERP",
    };
    const SECRET_NEIGHBOR = "Vantorrel Yard Clerk";
    // The person's own proof plan names their old field and role: a distinctive value in every field.
    const SECRET_PLAN = {
      site: { headline: "Morvetta freight desk lead for Calquist shippers", summary: "Your page will show the Morvetta desk and the Calquist shipper work." },
      model: { name: "morvetta-voice", sampleType: "Tessirane manifest notes", summary: "Paste 10 or more Tessirane manifest notes from the Morvetta desk." },
      buildLog: { firstPostTitle: "I rebuilt the Calquist manifest check as one Orvanel workflow", summary: "Your first post: the Orvanel flow and the Calquist gap it closes." },
    };
    const SECRET_PLAN_VALUES = [
      SECRET_PLAN.site.headline,
      SECRET_PLAN.site.summary,
      SECRET_PLAN.model.name,
      SECRET_PLAN.model.sampleType,
      SECRET_PLAN.model.summary,
      SECRET_PLAN.buildLog.firstPostTitle,
      SECRET_PLAN.buildLog.summary,
    ];
    const SECRETS = [
      SECRET_TITLE,
      SECRET_FIELD,
      "Quillmoor",
      "Grommelt",
      "Pellucid",
      "Brindlewick",
      SECRET_NEIGHBOR,
      ...SECRET_PLAN_VALUES,
      "Morvetta",
      "Calquist",
      "Tessirane",
      "Orvanel",
    ];
    const privateMap = {
      ...EXAMPLE_CAREER_MAP,
      person: { ...EXAMPLE_CAREER_MAP.person, previousTitle: SECRET_TITLE, previousField: SECRET_FIELD },
      translations: [SECRET_ROW],
      proofPlan: SECRET_PLAN,
      neighbors: [SECRET_NEIGHBOR],
    };
    const OWNER_KEY = "owner-key-for-get-tests";

    async function seed(ownerKeyHash: string | null) {
      const created = await createCareerMapRecord({ source: "paste", inputText: "Balanced the Grommelt crate ledger every Friday", ownerKeyHash });
      return completeCareerMapRecord({ id: created.id, map: privateMap, model: "test-model" });
    }

    test("a visitor (no cookie, share token only, wrong owner key) gets the map without the private parts", async () => {
      const record = await seed(hashCareerMapOwnerKey(OWNER_KEY));
      for (const cookie of [
        null,
        `${CAREER_MAP_COOKIE_NAME}=${encodeURIComponent(record.token)}`,
        `${CAREER_MAP_COOKIE_NAME}=${encodeURIComponent(record.token)}; ${CAREER_MAP_OWNER_COOKIE_NAME}=wrong-key`,
      ]) {
        const res = await getMap(record.token, cookie);
        expect(res.status).toBe(200);
        const text = await res.text();
        for (const secret of SECRETS) expect(text).not.toContain(secret);
        const view = (JSON.parse(text) as Json).view;
        expect(view.token).toBe(record.token);
        expect(view.status).toBe("completed");
        expect(view.map.person.previousTitle).toBe("");
        expect(view.map.person.previousField).toBe("");
        expect(view.map.translations).toEqual([]);
        expect(view.map.neighbors).toEqual([]);
        // The plan keeps its shape but is the general one the page shows visitors.
        expect(view.map.proofPlan).toEqual(CAREER_MAP_VISITOR_PROOF_PLAN);
        // Roles and gaps stay.
        expect(view.map.primary).toEqual(privateMap.primary);
        expect(view.map.alternates).toEqual(privateMap.alternates);
        expect(view.map.gaps).toEqual(privateMap.gaps);
        expect(view).not.toHaveProperty("inputText");
        expect(view).not.toHaveProperty("ownerKeyHash");
      }
    });

    test("the owner (valid mast_cm_owner) gets the whole map, unchanged", async () => {
      const record = await seed(hashCareerMapOwnerKey(OWNER_KEY));
      const res = await getMap(record.token, `${CAREER_MAP_OWNER_COOKIE_NAME}=${encodeURIComponent(OWNER_KEY)}`);
      expect(res.status).toBe(200);
      const view = ((await res.json()) as Json).view;
      expect(view).toEqual(toCareerMapView(record));
      expect(view.map.person.previousTitle).toBe(SECRET_TITLE);
      expect(view.map.translations).toEqual([SECRET_ROW]);
      expect(view.map.proofPlan).toEqual(SECRET_PLAN);
      const text = JSON.stringify(view);
      for (const value of SECRET_PLAN_VALUES) expect(text).toContain(value);
    });

    test("a legacy map (no ownerKeyHash): the mast_cm cookie equal to the token is the owner; anyone else is a visitor", async () => {
      const record = await seed(null);
      const owner = ((await (await getMap(record.token, `${CAREER_MAP_COOKIE_NAME}=${encodeURIComponent(record.token)}`)).json()) as Json).view;
      expect(owner).toEqual(toCareerMapView(record));

      for (const cookie of [null, `${CAREER_MAP_COOKIE_NAME}=someone-elses-token-123`]) {
        const text = await (await getMap(record.token, cookie)).text();
        for (const secret of SECRETS) expect(text).not.toContain(secret);
      }
    });

    test("the route and the page share one owner rule", () => {
      const route = readFileSync(resolve(__dirname, "../../apps/web/app/api/career-map/[token]/route.ts"), "utf8");
      const page = readFileSync(resolve(__dirname, "../../apps/web/app/map/[token]/page.tsx"), "utf8");
      for (const source of [route, page]) expect(source).toContain("isCareerMapBrowserOwner(record, {");
      expect(page).not.toContain("verifyCareerMapOwnerKey(");
    });
  });
});

describe("POST /api/career-map/[token]/email", () => {
  let token = "";
  let ownerKey = "";
  let ownerCookieHeader = "";

  beforeEach(async () => {
    resetCareerMapStateForTests();
    vi.unstubAllEnvs();
    vi.stubEnv("OPENAI_API_KEY", "test-key");
    vi.stubEnv("RESEND_API_KEY", "");
    mockGetAuthSeed.mockReset();
    mockGetAuthSeed.mockResolvedValue(null);
    mockFetch([EXAMPLE_CAREER_MAP]);
    const createdRes = await postMap(VALID_BODY);
    const createdJson = (await createdRes.json()) as Json;
    token = createdJson.token;
    ownerKey = extractCookieValue(createdRes, CAREER_MAP_OWNER_COOKIE_NAME)!;
    ownerCookieHeader = `${CAREER_MAP_COOKIE_NAME}=${encodeURIComponent(token)}; ${CAREER_MAP_OWNER_COOKIE_NAME}=${encodeURIComponent(ownerKey)}`;
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  test("captures the email even when email delivery is not configured", async () => {
    const res = await postEmail(token, "Maya@Example.com", ownerCookieHeader);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, captured: true, mapId: expect.any(String), emailed: false, mapPath: `/map/${token}`, intent: "trial" });
    const stored = await findCareerMapByToken(token);
    expect(stored?.email).toBe("maya@example.com");
    expect(stored?.mapEmailSentAt).toBeNull();
    expect(((await (await getMap(token)).json()) as Json).view.hasEmail).toBe(true);
  });

  test("sends the map through Resend once and does not resend within the window", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("RESEND_FROM_EMAIL", "My AI Skill Tutor <hello@brand.test>");
    vi.stubEnv("APP_BASE_URL", "https://www.myaiskilltutor.com");
    const { resendCalls } = mockFetch([]);
    const first = (await (await postEmail(token, "maya@example.com", ownerCookieHeader)).json()) as Json;
    expect(first).toMatchObject({ captured: true, emailed: true });
    expect(resendCalls).toHaveLength(1);
    expect(resendCalls[0].to).toEqual(["maya@example.com"]);
    expect(resendCalls[0].subject).toContain("Marketing Manager");
    expect(resendCalls[0].html).toContain(`https://www.myaiskilltutor.com/map/${token}`);
    expect((await findCareerMapByToken(token))?.mapEmailSentAt).toBeTruthy();

    const again = (await (await postEmail(token, "maya@example.com", ownerCookieHeader)).json()) as Json;
    expect(again).toMatchObject({ captured: true, emailed: true });
    // An address is set once: a second address is refused and nothing is sent to it.
    const otherAddress = await postEmail(token, "someone.else@example.com", ownerCookieHeader);
    expect(otherAddress.status).toBe(409);
    expect(((await otherAddress.json()) as Json).error.code).toBe("CAREER_MAP_EMAIL_LOCKED");
    expect((await findCareerMapByToken(token))?.email).toBe("maya@example.com");
    expect(resendCalls).toHaveLength(1);
  });

  test("C2 security: only the browser holding mast_cm_owner can save an email; share token alone gets 403", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("RESEND_FROM_EMAIL", "My AI Skill Tutor <hello@brand.test>");
    const { resendCalls } = mockFetch([]);
    const noCookie = await postEmail(token, "attacker@example.com", null);
    expect(noCookie.status).toBe(403);
    expect(((await noCookie.json()) as Json).error.code).toBe("CAREER_MAP_NOT_OWNER");

    // Holding ONLY the shareable token (placed in mast_cm) MUST be rejected with 403!
    const shareTokenOnly = await postEmail(token, "attacker@example.com", `${CAREER_MAP_COOKIE_NAME}=${encodeURIComponent(token)}`);
    expect(shareTokenOnly.status).toBe(403);
    expect(((await shareTokenOnly.json()) as Json).error.code).toBe("CAREER_MAP_NOT_OWNER");

    // Wrong mast_cm_owner value MUST also be rejected with 403!
    const wrongOwnerKey = await postEmail(
      token,
      "attacker@example.com",
      `${CAREER_MAP_COOKIE_NAME}=${encodeURIComponent(token)}; ${CAREER_MAP_OWNER_COOKIE_NAME}=wrong-key-value`,
    );
    expect(wrongOwnerKey.status).toBe(403);
    expect((await findCareerMapByToken(token))?.email).toBeNull();
    expect(resendCalls).toHaveLength(0);
  });

  test("a map that already belongs to an account cannot be given an email", async () => {
    await linkCareerMapByToken({ token, learnerProfileId: "profile-owner", ownerKey });
    const res = await postEmail(token, "maya@example.com", ownerCookieHeader);
    expect(res.status).toBe(409);
    expect((await findCareerMapByToken(token))?.email).toBeNull();
  });

  test("a Resend failure still counts as captured", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("RESEND_FROM_EMAIL", "My AI Skill Tutor <hello@brand.test>");
    mockFetch([], false);
    const json = (await (await postEmail(token, "maya@example.com", ownerCookieHeader)).json()) as Json;
    expect(json).toMatchObject({ ok: true, captured: true, emailed: false });
    expect((await findCareerMapByToken(token))?.mapEmailSentAt).toBeNull();
  });

  test("400 for an invalid email, 404 for an unknown token", async () => {
    const bad = await postEmail(token, "nope", ownerCookieHeader);
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as Json).error.code).toBe("INVALID_BODY");
    const missing = await postEmail("unknown-token", "maya@example.com", ownerCookieHeader);
    expect(missing.status).toBe(404);
    expect(((await missing.json()) as Json).error.code).toBe("CAREER_MAP_NOT_FOUND");
  });
});

describe("POST /api/career-map request guards", () => {
  beforeEach(() => {
    resetCareerMapStateForTests();
    vi.unstubAllEnvs();
    vi.stubEnv("OPENAI_API_KEY", "test-key");
    mockGetAuthSeed.mockReset();
    mockGetAuthSeed.mockResolvedValue(null);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  function rawPost(headers: Record<string, string>, body: string) {
    return createPost(new MockNextRequest("http://localhost/api/career-map", { method: "POST", headers: { "x-forwarded-for": "203.0.113.77", ...headers }, body }) as never);
  }

  test("a cross-site form post cannot create a map or set the owner cookie", async () => {
    const { openAiCalls } = mockFetch([EXAMPLE_CAREER_MAP]);
    const body = JSON.stringify(VALID_BODY);
    const formPost = await rawPost({ "content-type": "text/plain" }, body);
    expect(formPost.status).toBe(415);
    expect(formPost.headers.get("set-cookie")).toBeNull();
    const crossSite = await rawPost({ "content-type": "application/json", "sec-fetch-site": "cross-site" }, body);
    expect(crossSite.status).toBe(415);
    const foreignOrigin = await rawPost({ "content-type": "application/json", origin: "https://evil.example" }, body);
    expect(foreignOrigin.status).toBe(415);
    expect(openAiCalls).toHaveLength(0);
    const sameOrigin = await rawPost({ "content-type": "application/json", origin: "http://localhost", "sec-fetch-site": "same-origin" }, body);
    expect(sameOrigin.status).toBe(200);
  });

  test("the hourly limit holds under a burst of parallel requests", async () => {
    vi.stubEnv("CAREER_MAP_LIMIT_HOUR", "3");
    mockFetch(Array.from({ length: 12 }, () => EXAMPLE_CAREER_MAP));
    const responses = await Promise.all(Array.from({ length: 12 }, () => postMap(VALID_BODY)));
    const ok = responses.filter((res) => res.status === 200).length;
    const limited = responses.filter((res) => res.status === 429).length;
    expect(ok).toBeLessThanOrEqual(3);
    expect(ok + limited).toBe(12);
    // A refused attempt leaves no record behind, so it does not count against the visitor later.
    vi.stubEnv("CAREER_MAP_LIMIT_HOUR", "50");
    mockFetch([EXAMPLE_CAREER_MAP]);
    expect((await postMap(VALID_BODY)).status).toBe(200);
  });
});
