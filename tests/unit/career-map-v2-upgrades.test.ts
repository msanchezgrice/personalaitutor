import { describe, expect, test, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "../../apps/web/node_modules/next/server.js";
import {
  CAREER_MAP_COOKIE_NAME,
  CAREER_MAP_OWNER_COOKIE_NAME,
  EXAMPLE_CAREER_MAP_INPUT,
  isShortOneLineCareerMapInput,
} from "@aitutor/shared";
import { HONEST_EXAMPLE_MAP } from "./career-map-fixtures";

const mockGetAuthSeed = vi.fn();

vi.mock("@/lib/auth", () => ({
  getAuthSeed: () => mockGetAuthSeed(),
}));

import { buildCareerMapPrompt, evaluateCareerMapOutput, groundQuoteList } from "@/lib/career-map/generate";
import {
  completeCareerMapRecord,
  createCareerMapRecord,
  findCareerMapByToken,
  linkCareerMapByToken,
  resetCareerMapStateForTests,
} from "@/lib/career-map/store";
import { linkCareerMapsForLearner, resetCareerMapLinkMemoForTests } from "@/lib/career-map-linking";
import { POST as createMapPost } from "../../apps/web/app/api/career-map/route";
import { DELETE as deleteMapRoute, GET as getMapRoute } from "../../apps/web/app/api/career-map/[token]/route";
import { POST as emailMapRoute } from "../../apps/web/app/api/career-map/[token]/email/route";
import { getStripeServerClient, sendTrialEndingReminderEmail } from "@/lib/stripe-server";

function extractCookie(res: Response, name: string): string | null {
  const raw = res.headers.get("set-cookie") ?? "";
  const match = raw.match(new RegExp(`${name}=([^;,\\s]+)`));
  return match ? decodeURIComponent(match[1]) : null;
}

describe("4-role Career Map engine, short-input pass-through, and C4 grounding hardening", () => {
  beforeEach(() => {
    resetCareerMapStateForTests();
    resetCareerMapLinkMemoForTests();
    vi.unstubAllEnvs();
    vi.stubEnv("OPENAI_API_KEY", "test-key");
    mockGetAuthSeed.mockReset();
    mockGetAuthSeed.mockResolvedValue(null);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  test("short 1-line inputs (>= 40 chars) proceed directly to OpenAI without a 422 blocker", async () => {
    const shortInput = "Detection & Investigative Analyst Sr., currently Security Professional";
    expect(isShortOneLineCareerMapInput(shortInput)).toBe(true);
    expect(isShortOneLineCareerMapInput(EXAMPLE_CAREER_MAP_INPUT)).toBe(false);

    const mockMap = {
      ...HONEST_EXAMPLE_MAP,
      primary: {
        ...HONEST_EXAMPLE_MAP.primary,
        summary: "Your investigative and security work is groundwork for checking AI outputs for policy risks.",
        whatCounted: ["Detection & Investigative Analyst Sr."],
      },
      alternates: HONEST_EXAMPLE_MAP.alternates.map((alt) => ({
        ...alt,
        whatCounted: ["currently Security Professional"],
      })),
      translations: [
        {
          before: "Worked as Detection & Investigative Analyst Sr.",
          evidence: "Detection & Investigative Analyst Sr.",
          now: "Reviewing alerts for policy risks",
          explanation: "Investigative review work is direct groundwork for structured AI risk evaluation.",
        },
        {
          before: "Works as a security professional",
          evidence: "currently Security Professional",
          now: "Writing compliance review checklists",
          explanation: "Security triage rules carry over into documented review workflows for AI outputs.",
        },
      ],
    };
    const fetchSpy = vi.fn(async () =>
      new Response(JSON.stringify({ id: "resp_1", status: "completed", model: "gpt-5.4", output_text: JSON.stringify(mockMap) }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchSpy);

    const req = new NextRequest("http://localhost:3000/api/career-map", {
      method: "POST",
      headers: { "content-type": "application/json", host: "localhost:3000" },
      body: JSON.stringify({ text: shortInput, source: "describe" }),
    });
    const res = await createMapPost(req);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; token: string };
    expect(body.ok).toBe(true);
    expect(body.token).toBeTruthy();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  test("a one-line input needs only 1 grounded translation (the prompt asks for 1 to 4)", () => {
    const shortInput = "Detection & Investigative Analyst Sr., currently Security Professional";
    expect(buildCareerMapPrompt({ inputText: shortInput })).toContain("1 to 4 grounded translations");
    const oneTranslation = {
      ...HONEST_EXAMPLE_MAP,
      primary: { ...HONEST_EXAMPLE_MAP.primary, whatCounted: ["Detection & Investigative Analyst Sr."] },
      alternates: HONEST_EXAMPLE_MAP.alternates.map((alt) => ({ ...alt, whatCounted: ["currently Security Professional"] })),
      translations: [
        {
          before: "Worked as Detection & Investigative Analyst Sr.",
          evidence: "Detection & Investigative Analyst Sr.",
          now: "Reviewing alerts for policy risks",
          explanation: "Investigative review work is direct groundwork for structured AI risk evaluation.",
        },
      ],
    };
    const result = evaluateCareerMapOutput(JSON.stringify(oneTranslation), shortInput);
    expect(result.ok ? null : result.problems).toBeNull();
    // A full résumé still needs 3.
    const longResult = evaluateCareerMapOutput(JSON.stringify(oneTranslation), EXAMPLE_CAREER_MAP_INPUT);
    expect(longResult.ok).toBe(false);
    if (!longResult.ok) expect(longResult.problems.join(" ")).toMatch(/at least 3 are needed/);
  });

  test("C4 & 4-role engine: prompt asks for 4 distinct roles, groundQuoteList skips >240 chars & <3 words", () => {
    const prompt = buildCareerMapPrompt({ inputText: EXAMPLE_CAREER_MAP_INPUT });
    // 2026-12-10: four role families employers post, the same-title rule, and no model-written search queries.
    expect(prompt).toContain("FOUR distinct role families");
    expect(prompt).toContain("SAME TITLE");
    expect(prompt).not.toContain('"searchQueries"');

    const overLong = `Managed ${"multi-site regional maintenance and predictive reliability inspection workflows ".repeat(5)}daily.`;
    expect(overLong.length).toBeGreaterThan(240);
    const resume = `${EXAMPLE_CAREER_MAP_INPUT}\n- ${overLong}`;

    expect(groundQuoteList([overLong, "team", "Planned 4 global game launches"], resume, 4)).toEqual([
      "Planned 4 global game launches",
    ]);

    const fiveRoleRaw = {
      ...structuredClone(HONEST_EXAMPLE_MAP),
      inputKind: "work",
      primary: {
        ...HONEST_EXAMPLE_MAP.primary,
        whatCounted: [overLong, "Planned 4 global game launches", "Wrote player emails to 12M players"],
      },
      alternates: [
        ...HONEST_EXAMPLE_MAP.alternates,
        {
          titleId: "ai-engineer",
          reason: "Extra fifth role trimmed past three alternates.",
          whatCounted: ["Planned 4 global game launches"],
        },
      ],
    };

    const evaluation = evaluateCareerMapOutput(JSON.stringify(fiveRoleRaw), resume);
    expect(evaluation.ok).toBe(true);
    if (!evaluation.ok) return;
    expect(evaluation.map.alternates).toHaveLength(3);
    expect(evaluation.map.primary.whatCounted).toEqual(["Planned 4 global game launches", "Wrote player emails to 12M players"]);
    // Search queries are no longer stored; every role carries the posted title the links are built from.
    expect(evaluation.map.primary.searchQueries).toBeUndefined();
    expect(evaluation.map.primary.postedTitle).toBeTruthy();
    for (const alt of evaluation.map.alternates) {
      expect(alt.whatCounted.length).toBeGreaterThanOrEqual(1);
      expect(alt.postedTitle).toBeTruthy();
    }
  });
});

describe("C2 owner key security (DELETE & email) and C6 trial_will_end reminder hardening", () => {
  beforeEach(() => {
    resetCareerMapStateForTests();
    resetCareerMapLinkMemoForTests();
    vi.unstubAllEnvs();
    vi.stubEnv("OPENAI_API_KEY", "test-key");
    mockGetAuthSeed.mockReset();
    mockGetAuthSeed.mockResolvedValue(null);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  test("C2: request carrying only share token (mast_cm) gets 403 on DELETE and POST /email; mast_cm_owner succeeds", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ output_text: JSON.stringify(HONEST_EXAMPLE_MAP) }), { status: 200 })),
    );

    const createReq = new NextRequest("http://localhost:3000/api/career-map", {
      method: "POST",
      headers: { "content-type": "application/json", host: "localhost:3000" },
      body: JSON.stringify({ text: EXAMPLE_CAREER_MAP_INPUT, source: "paste" }),
    });
    const createdRes = await createMapPost(createReq);
    expect(createdRes.status).toBe(200);
    const createdJson = (await createdRes.json()) as { token: string };
    const token = createdJson.token;
    const ownerKey = extractCookie(createdRes, CAREER_MAP_OWNER_COOKIE_NAME);
    expect(ownerKey).toBeTruthy();
    expect(ownerKey).not.toBe(token);

    // 1. No cookie -> 403
    const noCookieDelete = await deleteMapRoute(
      new Request(`http://localhost:3000/api/career-map/${token}`, { method: "DELETE" }),
      { params: Promise.resolve({ token }) },
    );
    expect(noCookieDelete.status).toBe(403);

    // 2. Carrying ONLY the share token (mast_cm=<token>) -> MUST get 403 on BOTH DELETE and email save!
    const shareTokenDelete = await deleteMapRoute(
      new Request(`http://localhost:3000/api/career-map/${token}`, {
        method: "DELETE",
        headers: { cookie: `${CAREER_MAP_COOKIE_NAME}=${encodeURIComponent(token)}` },
      }),
      { params: Promise.resolve({ token }) },
    );
    expect(shareTokenDelete.status).toBe(403);

    const shareTokenEmail = await emailMapRoute(
      new Request(`http://localhost:3000/api/career-map/${token}/email`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: `${CAREER_MAP_COOKIE_NAME}=${encodeURIComponent(token)}`,
        },
        body: JSON.stringify({ email: "attacker@example.com" }),
      }),
      { params: Promise.resolve({ token }) },
    );
    expect(shareTokenEmail.status).toBe(403);

    // 3. Valid mast_cm_owner cookie saves email and deletes cleanly
    const ownerEmail = await emailMapRoute(
      new Request(`http://localhost:3000/api/career-map/${token}/email`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: `${CAREER_MAP_OWNER_COOKIE_NAME}=${encodeURIComponent(ownerKey!)}`,
        },
        body: JSON.stringify({ email: "owner@example.com" }),
      }),
      { params: Promise.resolve({ token }) },
    );
    expect(ownerEmail.status).toBe(200);

    const okDelete = await deleteMapRoute(
      new Request(`http://localhost:3000/api/career-map/${token}`, {
        method: "DELETE",
        headers: {
          cookie: `${CAREER_MAP_COOKIE_NAME}=${encodeURIComponent(token)}; ${CAREER_MAP_OWNER_COOKIE_NAME}=${encodeURIComponent(ownerKey!)}`,
        },
      }),
      { params: Promise.resolve({ token }) },
    );
    expect(okDelete.status).toBe(200);
    expect(await okDelete.json()).toEqual({ ok: true, deleted: true });

    const afterGet = await getMapRoute(new Request(`http://localhost:3000/api/career-map/${token}`), {
      params: Promise.resolve({ token }),
    });
    expect(afterGet.status).toBe(404);
  });

  test("C2 account-linking protection: share token alone cannot link a map to another account to hijack/delete it", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ output_text: JSON.stringify(HONEST_EXAMPLE_MAP) }), { status: 200 })),
    );

    const createdRes = await createMapPost(
      new NextRequest("http://localhost:3000/api/career-map", {
        method: "POST",
        headers: { "content-type": "application/json", host: "localhost:3000" },
        body: JSON.stringify({ text: EXAMPLE_CAREER_MAP_INPUT, source: "paste" }),
      }),
    );
    expect(createdRes.status).toBe(200);
    const { token } = (await createdRes.json()) as { token: string };
    const ownerKey = extractCookie(createdRes, CAREER_MAP_OWNER_COOKIE_NAME)!;

    // Attacker holding only the share token tries to link the map to their account -> BLOCKED
    const hijackAttempt = await linkCareerMapsForLearner({
      learnerProfileId: "attacker_profile",
      cookieToken: token,
      ownerKey: null,
    });
    expect(hijackAttempt.linkedByToken).toBe(false);
    expect((await findCareerMapByToken(token))?.learnerProfileId).toBeNull();

    // Attacker with wrong ownerKey -> ALSO BLOCKED
    expect(await linkCareerMapByToken({ token, learnerProfileId: "attacker_profile", ownerKey: "wrong-key" })).toBeNull();
    expect((await findCareerMapByToken(token))?.learnerProfileId).toBeNull();

    // Real owner with verified mast_cm_owner links cleanly
    const ownerLink = await linkCareerMapsForLearner({
      learnerProfileId: "owner_profile",
      cookieToken: token,
      ownerKey,
    });
    expect(ownerLink.linkedByToken).toBe(true);
    expect((await findCareerMapByToken(token))?.learnerProfileId).toBe("owner_profile");
  });

  test("C2 legacy compatibility: pre-deploy maps without ownerKeyHash accept mast_cm token and reject non-owners", async () => {
    const legacy = await createCareerMapRecord({
      source: "paste",
      inputText: EXAMPLE_CAREER_MAP_INPUT,
      ownerKeyHash: null,
    });
    await completeCareerMapRecord({ id: legacy.id, map: HONEST_EXAMPLE_MAP, model: "test-model" });

    // Non-owner (no cookie or wrong cookie) still gets 403
    expect(
      (
        await emailMapRoute(
          new Request(`http://localhost:3000/api/career-map/${legacy.token}/email`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ email: "stranger@example.com" }),
          }),
          { params: Promise.resolve({ token: legacy.token }) },
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await deleteMapRoute(
          new Request(`http://localhost:3000/api/career-map/${legacy.token}`, {
            method: "DELETE",
            headers: { cookie: `${CAREER_MAP_COOKIE_NAME}=wrong_token` },
          }),
          { params: Promise.resolve({ token: legacy.token }) },
        )
      ).status,
    ).toBe(403);

    // Matching mast_cm cookie works for legacy rows on BOTH email save and DELETE
    const legacyEmail = await emailMapRoute(
      new Request(`http://localhost:3000/api/career-map/${legacy.token}/email`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: `${CAREER_MAP_COOKIE_NAME}=${encodeURIComponent(legacy.token)}`,
        },
        body: JSON.stringify({ email: "legacy@example.com" }),
      }),
      { params: Promise.resolve({ token: legacy.token }) },
    );
    expect(legacyEmail.status).toBe(200);

    const legacyDelete = await deleteMapRoute(
      new Request(`http://localhost:3000/api/career-map/${legacy.token}`, {
        method: "DELETE",
        headers: { cookie: `${CAREER_MAP_COOKIE_NAME}=${encodeURIComponent(legacy.token)}` },
      }),
      { params: Promise.resolve({ token: legacy.token }) },
    );
    expect(legacyDelete.status).toBe(200);
    expect(await findCareerMapByToken(legacy.token)).toBeNull();
  });

  test("C6: sendTrialEndingReminderEmail escapes HTML name, reads real trial length & price, and skips when cancel_at_period_end is true", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    vi.stubEnv("RESEND_FROM_EMAIL", "My AI Skill Tutor <hello@brand.test>");
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_dummy");
    const sentEmails: Array<{ to: string[]; subject: string; html: string; text: string }> = [];

    const stripe = getStripeServerClient();
    vi.spyOn(stripe.customers, "retrieve").mockResolvedValue({
      id: "cus_test",
      email: "user@example.com",
      name: "<script>alert(1)</script> Rivera",
      deleted: false,
    } as never);

    vi.stubGlobal("fetch", async (url: RequestInfo | URL, init?: RequestInit) => {
      const target = String(url);
      if (target.includes("api.resend.com/emails")) {
        const body = JSON.parse(String(init?.body ?? "{}"));
        sentEmails.push(body);
        return new Response(JSON.stringify({ id: "email_1" }), { status: 200 });
      }
      throw new Error(`Unexpected fetch: ${target}`);
    });

    // 1. Returns early when cancel_at_period_end, cancel_at, or pause_collection is set (zero Resend calls)
    const nowSec = Math.floor(Date.now() / 1000);
    for (const extra of [
      { cancel_at_period_end: true },
      { cancel_at_period_end: false, cancel_at: nowSec + 3 * 86400 },
      { cancel_at_period_end: false, pause_collection: { behavior: "void" } },
    ]) {
      const skipped = await sendTrialEndingReminderEmail({
        userId: "user_trial_cancel",
        subscription: {
          id: "sub_cancel",
          customer: "cus_test",
          status: "trialing",
          trial_start: nowSec - 4 * 86400,
          trial_end: nowSec + 3 * 86400,
          items: { data: [{ price: { unit_amount: 4999, currency: "usd", recurring: { interval: "month" } } }] },
          ...extra,
        } as never,
      });
      expect(skipped).toBe(false);
    }
    expect(sentEmails).toHaveLength(0);

    // 2. Reads real 14-day trial length + $39.00/month price & escapes learner name in HTML
    const ok = await sendTrialEndingReminderEmail({
      userId: "user_trial_1",
      subscription: {
        id: "sub_1",
        customer: "cus_test",
        status: "trialing",
        cancel_at_period_end: false,
        trial_start: nowSec - 11 * 86400,
        trial_end: nowSec + 3 * 86400,
        items: {
          data: [{ price: { unit_amount: 3900, currency: "usd", recurring: { interval: "month" } } }],
        },
      } as never,
    });

    expect(ok).toBe(true);
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].to).toEqual(["user@example.com"]);
    expect(sentEmails[0].subject).toContain("14-day");
    expect(sentEmails[0].subject).not.toContain("7-day");
    expect(sentEmails[0].html).not.toContain("<script>");
    expect(sentEmails[0].html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(sentEmails[0].text).toContain("$39.00/month");
    expect(sentEmails[0].text).toContain("Cancel before");

    // 3. When price & trial_start are missing, never hardcodes "7-day" or "49.99"
    const okNoPrice = await sendTrialEndingReminderEmail({
      userId: "user_trial_2",
      subscription: {
        id: "sub_2",
        customer: "cus_test",
        status: "trialing",
        cancel_at_period_end: false,
        trial_end: nowSec + 3 * 86400,
        items: { data: [] },
      } as never,
    });
    expect(okNoPrice).toBe(true);
    expect(sentEmails).toHaveLength(2);
    expect(sentEmails[1].subject).not.toContain("7-day");
    expect(sentEmails[1].html).not.toContain("49.99");
    expect(sentEmails[1].text).not.toContain("49.99");
  });
});

describe("career map: no reworded résumé lines", () => {
  test("the prompt never asks for a reworded line and the output budget shrank with it", async () => {
    const { CAREER_MAP_MAX_OUTPUT_TOKENS } = await import("@/lib/career-map/generate");
    const prompt = buildCareerMapPrompt({ inputText: EXAMPLE_CAREER_MAP_INPUT });
    expect(prompt).not.toMatch(/updatedBullet|current wording/);
    expect(prompt).toContain("Do not rewrite or reword the quoted line.");
    expect(CAREER_MAP_MAX_OUTPUT_TOKENS).toBe(4100);
  });

  test("a reworded line the model sends anyway is not kept on the map", () => {
    const raw = structuredClone(HONEST_EXAMPLE_MAP) as unknown as { inputKind: string; translations: Array<Record<string, unknown>> };
    raw.inputKind = "work";
    raw.translations = raw.translations.map((row) => ({ ...row, updatedBullet: `${String(row.evidence)} in current wording` }));
    const evaluation = evaluateCareerMapOutput(JSON.stringify(raw), EXAMPLE_CAREER_MAP_INPUT);
    expect(evaluation.ok).toBe(true);
    if (!evaluation.ok) return;
    for (const row of evaluation.map.translations) expect(row).not.toHaveProperty("updatedBullet");
  });
});
