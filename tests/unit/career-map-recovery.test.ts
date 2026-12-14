import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  CAREER_MAP_RECOVERY_SCHEDULE,
  CAREER_MAP_STARTER_CHIPS,
  EXAMPLE_CAREER_MAP,
  buildCareerMapRecoveryEmail,
  buildCareerMapRecoveryOfferUrl,
  decideCareerMapRecoveryTouch,
  memoryUnsubscribeStore,
  prepareMarketingEmail,
  type CareerMap,
  type MarketingEmailPreparation,
} from "@aitutor/shared";
import {
  recordCareerMapRecoveryOptOut,
  runCareerMapRecoverySweep,
  type CareerMapRecoveryCandidate,
  type CareerMapRecoveryDeps,
  type CareerMapRecoveryLedgerRow,
} from "../../apps/web/lib/career-map/recovery";

const HOUR = 60 * 60 * 1000;
const NOW = new Date("2026-12-11T15:00:00.000Z");
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * HOUR).toISOString();
const BASE = "https://www.myaiskilltutor.com";
const MAP = EXAMPLE_CAREER_MAP as CareerMap;

describe("schedule", () => {
  test("two touches: day 1 (24-72h after the email was left) and day 4 (96-192h, 48h+ after touch 1)", () => {
    expect(CAREER_MAP_RECOVERY_SCHEDULE).toEqual({
      touch1: { minAgeHours: 24, maxAgeHours: 72 },
      touch2: { minAgeHours: 96, maxAgeHours: 192, minHoursAfterTouch1: 48 },
      minHoursBetweenEmailsToOneAddress: 48,
    });
  });

  const base = { nowMs: NOW.getTime(), mapTouches: {}, addressTouchesSent: [] as Array<1 | 2>, lastAddressSendAt: null };

  test("touch 1 only inside its window", () => {
    expect(decideCareerMapRecoveryTouch({ ...base, capturedAt: hoursAgo(2) })).toEqual({ touch: null, reason: "not_due" });
    expect(decideCareerMapRecoveryTouch({ ...base, capturedAt: hoursAgo(25) })).toEqual({ touch: 1 });
    // Maps that already exist when this ships: an old map whose window closed gets nothing (no burst of old touches).
    expect(decideCareerMapRecoveryTouch({ ...base, capturedAt: hoursAgo(100) })).toEqual({ touch: null, reason: "window_closed" });
  });

  test("touch 2 only after touch 1 was sent, inside its window, and 48h after touch 1", () => {
    const sentT1 = { 1: { status: "sent" as const, sentAt: hoursAgo(80) } };
    expect(decideCareerMapRecoveryTouch({ ...base, capturedAt: hoursAgo(100), mapTouches: sentT1 })).toEqual({ touch: 2 });
    expect(decideCareerMapRecoveryTouch({ ...base, capturedAt: hoursAgo(80), mapTouches: sentT1 })).toEqual({ touch: null, reason: "not_due" });
    expect(
      decideCareerMapRecoveryTouch({ ...base, capturedAt: hoursAgo(100), mapTouches: { 1: { status: "sent", sentAt: hoursAgo(30) } } }),
    ).toEqual({ touch: null, reason: "not_due" });
    expect(decideCareerMapRecoveryTouch({ ...base, capturedAt: hoursAgo(200), mapTouches: sentT1 })).toEqual({ touch: null, reason: "window_closed" });
    expect(
      decideCareerMapRecoveryTouch({ ...base, capturedAt: hoursAgo(100), mapTouches: { 1: { status: "failed", sentAt: null } } }),
    ).toEqual({ touch: null, reason: "touch_1_not_sent" });
    expect(
      decideCareerMapRecoveryTouch({ ...base, capturedAt: hoursAgo(100), mapTouches: { ...sentT1, 2: { status: "sent", sentAt: hoursAgo(1) } } }),
    ).toEqual({ touch: null, reason: "all_touches_done" });
  });

  test("per-address cap across maps", () => {
    expect(decideCareerMapRecoveryTouch({ ...base, capturedAt: hoursAgo(25), addressTouchesSent: [1] })).toEqual({
      touch: null,
      reason: "address_already_got_touch",
    });
    expect(decideCareerMapRecoveryTouch({ ...base, capturedAt: hoursAgo(25), lastAddressSendAt: hoursAgo(10) })).toEqual({
      touch: null,
      reason: "address_recently_emailed",
    });
  });
});

describe("copy", () => {
  const unsubscribeUrl = `${BASE}/unsubscribe?t=${"a".repeat(43)}`;
  const emails = ([1, 2] as const).map((touch) =>
    buildCareerMapRecoveryEmail({ touch, map: MAP, baseUrl: BASE, mapToken: "tok123", unsubscribeUrl }),
  );

  test("brand, offer and prices are the real ones", () => {
    for (const email of emails) {
      const all = `${email.subject}\n${email.text}\n${email.html}`;
      expect(all).toContain("My AI Skill Tutor");
      if(email.touch===1){
        expect(all).not.toMatch(/90-Day Career Switch|billing_resume|\$99/);
        expect(all).toContain("Try the second task");
        continue;
      }
      expect(all).toContain("90-Day Career Switch");
      expect(all).toContain("$99 one-time for 90 days");
      expect(all).toMatch(/no auto-renew/i);
      expect(all).not.toMatch(/Career Builder|\$299|annual|yearly|per year|\/yr/i);
      expect(all).not.toMatch(/\$49\.99(?!\/month)/);
    }
    expect(emails[1].text).toContain("$49.99/month with a 7-day free trial");
  });

  test("posting counts: 'US postings, last 30 days, checked <date>', never demand/open jobs/refresh", () => {
    for (const email of emails) {
      const all = `${email.subject}\n${email.text}\n${email.html}`;
      expect(all).not.toMatch(/open jobs|open roles|demand|in-demand|refresh(es|ed)? daily|updated daily|growing|trend/i);
    }
    expect(emails[0].text).toMatch(/[\d,]+ US postings, last 30 days, checked [A-Z][a-z]{2} \d{1,2}, \d{4}/);
  });

  test("no implied career moves, no hard-coded role count, no urgency tricks", () => {
    const IMPLIED_MOVES = /often move|moves? into|moved into|people move into|common route|common background|commonly (?:come|hold|move)|usual background|typical (?:path|route)|most (?:people|often) (?:move|go|switch)/i;
    for (const email of emails) {
      const all = `${email.subject}\n${email.text}\n${email.html}`;
      expect(all).not.toMatch(IMPLIED_MOVES);
      expect(all).not.toMatch(/4-role|four-role|4 roles/i);
      expect(all).not.toMatch(/last chance|hurry|only \d+ left|expires (today|soon)|act now|don't miss|limited time/i);
      expect(all).toContain("job titles employers post");
    }
    expect(emails[0].text).toContain("one strongest match and three alternates");
  });

  test("alternate count follows the map", () => {
    const oneAlt = { ...MAP, alternates: MAP.alternates.slice(0, 1) } as CareerMap;
    const email = buildCareerMapRecoveryEmail({ touch: 1, map: oneAlt, baseUrl: BASE, mapToken: "t", unsubscribeUrl });
    expect(email.text).toContain("one strongest match and one alternate");
  });

  test("links: the person's own map, the 90-Day checkout through sign-up, and unsubscribe", () => {
    const [t1, t2] = emails;
    expect(t1.text).toContain(`${BASE}/map/tok123?utm_source=email`);
    expect(t1.text).toContain(unsubscribeUrl);
    expect(t1.html).toContain(unsubscribeUrl);
    expect(t2.text).toContain(unsubscribeUrl);
    const offer = new URL(buildCareerMapRecoveryOfferUrl({ baseUrl: BASE, campaignKey: "career_map_recovery_touch_1" }));
    expect(offer.pathname).toBe("/sign-up");
    expect(offer.searchParams.get("plan")).toBe("career_switch_90d");
    expect(offer.searchParams.get("from")).toBe("pricing");
    const redirect = new URL(offer.searchParams.get("redirect_url") ?? "", BASE);
    expect(redirect.pathname).toBe("/dashboard");
    expect(redirect.searchParams.get("plan")).toBe("career_switch_90d");
    expect(redirect.searchParams.get("billing_resume")).toBe("1");
    expect(redirect.searchParams.get("return_to")).toBe("/dashboard/proof");
    expect(t1.text).not.toContain(offer.toString());
    expect(t1.text).toContain("/practice?role=");
    expect(`${t1.text}${t2.text}`).not.toContain("pass_90d");
  });

  test("touch 2 says it is the last one", () => {
    expect(emails[1].text).toMatch(/last email we will send about this map/i);
  });
});

// --- sweep ---------------------------------------------------------------------------

type Harness = {
  deps: Partial<CareerMapRecoveryDeps>;
  ledger: CareerMapRecoveryLedgerRow[];
  sends: Array<{ to: string; subject: string; headers?: Record<string, string>; idempotencyKey?: string }>;
};

function candidate(overrides: Partial<CareerMapRecoveryCandidate> = {}): CareerMapRecoveryCandidate {
  return {
    id: "map-1",
    token: "tok-1",
    email: "person@mail.com",
    capturedAt: hoursAgo(30),
    inputText: "I ran payroll and vendor onboarding for a 200-person company for six years.",
    ...overrides,
  };
}

function harness(candidates: CareerMapRecoveryCandidate[], options: { profiles?: string[]; qaMaps?: string[]; suppressed?: string[] } = {}): Harness {
  const ledger: CareerMapRecoveryLedgerRow[] = [];
  const sends: Harness["sends"] = [];
  const store = memoryUnsubscribeStore({ suppressedByProvider: options.suppressed ?? [] });
  let nextId = 1;
  const deps: Partial<CareerMapRecoveryDeps> = {
    baseUrl: BASE,
    assertReady: async () => undefined,
    listCandidates: async () => candidates,
    loadLedger: async () => ledger.map((row) => ({ ...row })),
    addressHasAccount: async (email) => (options.profiles ?? []).includes(email),
    mapHasQaTraffic: async (mapId) => (options.qaMaps ?? []).includes(mapId),
    loadMap: async () => MAP,
    prepareEmail: async ({ email }): Promise<MarketingEmailPreparation> => prepareMarketingEmail(store, { email, baseUrl: BASE }),
    claim: async (input) => {
      const clash = ledger.some(
        (row) =>
          (row.careerMapId === input.careerMapId && row.touchNumber === input.touchNumber) ||
          (row.email === input.email && row.touchNumber === input.touchNumber && row.status !== "failed"),
      );
      if (clash) return { claimed: false };
      const id = `row-${nextId++}`;
      ledger.push({ id, careerMapId: input.careerMapId, email: input.email, touchNumber: input.touchNumber, status: "sending", sentAt: null, createdAt: input.nowIso });
      return { claimed: true, id };
    },
    markSent: async ({ id, nowIso }) => {
      const row = ledger.find((entry) => entry.id === id);
      if (row) Object.assign(row, { status: "sent", sentAt: nowIso });
    },
    markFailed: async ({ id }) => {
      const row = ledger.find((entry) => entry.id === id);
      if (row) row.status = "failed";
    },
    sendEmail: async (input) => {
      sends.push(input);
      return { ok: true, messageId: `msg-${sends.length}` };
    },
  };
  return { deps, ledger, sends };
}

describe("follow-up sweep", () => {
  // Delivery timestamps are the actual completion time. Keep the simulated
  // clock and sweep time in sync, even when running days after the fixture.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });
  afterEach(() => { vi.useRealTimers(); });

  test("sends touch 1 once with link and headers; running twice sends nothing new", async () => {
    const h = harness([candidate()]);
    const first = await runCareerMapRecoverySweep({ now: NOW, deps: h.deps });
    expect(first).toMatchObject({ ok: true, sent: 1, touch1Sent: 1 });
    expect(h.sends[0].headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(h.sends[0].idempotencyKey).toBe("career-map-recovery/map-1/1");
    const second = await runCareerMapRecoverySweep({ now: NOW, deps: h.deps });
    expect(second.sent).toBe(0);
    expect(h.sends).toHaveLength(1);
    expect(h.ledger).toHaveLength(1);
  });

  test("one reminder only, even at the legacy second-touch boundary", async () => {
    const h = harness([candidate()]);
    await runCareerMapRecoverySweep({ now: NOW, deps: h.deps });
    const later = new Date(NOW.getTime() + 72 * HOUR);
    vi.setSystemTime(later);
    const t2 = await runCareerMapRecoverySweep({ now: later, deps: h.deps });
    expect(t2).toMatchObject({ sent: 0, touch2Sent: 0 });
    const again = await runCareerMapRecoverySweep({ now: new Date(later.getTime() + 24 * HOUR), deps: h.deps });
    expect(again.sent).toBe(0);
    expect(h.sends.map((s) => s.idempotencyKey)).toEqual(["career-map-recovery/map-1/1"]);
  });

  test("exclusions: account holders, QA traffic, test addresses, starter sample text, opted out", async () => {
    const h = harness(
      [
        candidate({ id: "has-account", email: "member@mail.com" }),
        candidate({ id: "qa-map", email: "qa@mail.com" }),
        candidate({ id: "test-addr", email: "me+qa@gmail.com" }),
        candidate({ id: "starter", email: "starter@mail.com", inputText: CAREER_MAP_STARTER_CHIPS[0].prompt }),
        candidate({ id: "opted-out", email: "gone@mail.com" }),
      ],
      { profiles: ["member@mail.com"], qaMaps: ["qa-map"], suppressed: ["gone@mail.com"] },
    );
    const result = await runCareerMapRecoverySweep({ now: NOW, deps: h.deps });
    expect(result.sent).toBe(0);
    expect(h.sends).toHaveLength(0);
    expect(h.ledger).toHaveLength(0);
    expect(result.skippedReasons).toEqual({ has_account: 1, test_traffic: 2, starter_unchanged: 1, provider_event: 1 });
  });

  test("one email per address per run, newest map first; per-run cap", async () => {
    const h = harness([
      candidate({ id: "older", capturedAt: hoursAgo(40) }),
      candidate({ id: "newer", capturedAt: hoursAgo(26) }),
      candidate({ id: "other-1", email: "a@mail.com" }),
      candidate({ id: "other-2", email: "b@mail.com" }),
    ]);
    const result = await runCareerMapRecoverySweep({ now: NOW, limit: 2, deps: h.deps });
    expect(result.sent).toBe(2);
    expect(h.sends[0].idempotencyKey).toBe("career-map-recovery/newer/1");
    expect(result.skippedReasons.address_cap).toBe(1);
    expect(result.skippedReasons.run_cap).toBe(1);
  });

  test("a failed send is recorded with its reason and never retried for that map and touch", async () => {
    const h = harness([candidate()]);
    const failing = { ...h.deps, sendEmail: async () => ({ ok: false as const, errorCode: "RESEND_RESPONSE_500" }) };
    const first = await runCareerMapRecoverySweep({ now: NOW, deps: failing });
    expect(first.failed).toEqual([{ careerMapId: "map-1", touch: 1, errorCode: "RESEND_RESPONSE_500" }]);
    expect(h.ledger[0].status).toBe("failed");
    const retry = await runCareerMapRecoverySweep({ now: NOW, deps: h.deps });
    expect(retry.sent).toBe(0);
  });

  test("fails closed with a named error when the schema is not ready or the sender is missing", async () => {
    const h = harness([candidate()]);
    const notReady = await runCareerMapRecoverySweep({
      now: NOW,
      deps: { ...h.deps, assertReady: async () => { throw new Error("UNSUBSCRIBE_SCHEMA_NOT_READY:column token does not exist"); } },
    });
    expect(notReady).toMatchObject({ ok: false, errorCode: "CAREER_MAP_RECOVERY_NOT_READY" });
    expect(h.sends).toHaveLength(0);

    const prevKey = process.env.RESEND_API_KEY;
    const prevFrom = process.env.RESEND_FROM_EMAIL;
    process.env.RESEND_API_KEY = "re_test";
    process.env.RESEND_FROM_EMAIL = "";
    try {
      const noSender = await runCareerMapRecoverySweep({ now: NOW, deps: { ...h.deps, sendEmail: undefined } });
      expect(noSender).toMatchObject({ ok: false, errorCode: "RESEND_FROM_EMAIL_MISSING" });
    } finally {
      if (prevKey === undefined) delete process.env.RESEND_API_KEY;
      else process.env.RESEND_API_KEY = prevKey;
      if (prevFrom === undefined) delete process.env.RESEND_FROM_EMAIL;
      else process.env.RESEND_FROM_EMAIL = prevFrom;
    }
    expect(h.sends).toHaveLength(0);
  });

  test("summaries and logs carry map ids and reasons, never addresses", async () => {
    const h = harness([candidate()]);
    const result = await runCareerMapRecoverySweep({ now: NOW, deps: h.deps });
    expect(JSON.stringify(result)).not.toContain("person@mail.com");
    const src = readFileSync(path.resolve(process.cwd(), "apps/web/lib/career-map/recovery.ts"), "utf8");
    expect(src).not.toMatch(/console\.[a-z]+\([^)]*\.email\b/);
  });
});

describe("wiring", () => {
  test("cron entry in vercel.json, in the existing crons format, daily", () => {
    const vercel = JSON.parse(readFileSync(path.resolve(process.cwd(), "apps/web/vercel.json"), "utf8"));
    const entry = vercel.crons.find((cron: { path: string }) => cron.path === "/api/scheduler/career-map-recovery");
    expect(entry).toBeTruthy();
    expect(entry.schedule).toMatch(/^\d+ \d+ \* \* \*$/);
  });
});

describe("Resend webhook events for follow-ups", () => {
  async function run(eventType: string, bounceType: string | null, found = true) {
    const recorded: Array<{ email: string; source: string; reason: string | null }> = [];
    const result = await recordCareerMapRecoveryOptOut(
      { providerMessageId: "msg-1", eventType, bounceType },
      {
        findRecipientByMessageId: async () => (found ? "person@mail.com" : null),
        recordOptOut: async (input) => {
          recorded.push(input);
        },
      },
    );
    return { result, recorded };
  }

  test("unsubscribed, complained and hard bounces stop future marketing email to that address", async () => {
    for (const [type, bounce] of [["unsubscribed", null], ["complained", null], ["bounced", "Permanent"]] as const) {
      const { result, recorded } = await run(type, bounce);
      expect(result).toBe("recorded");
      expect(recorded).toEqual([{ email: "person@mail.com", source: `resend_${type}`, reason: `career_map_recovery:${type}` }]);
    }
  });

  test("soft bounces, other events and unknown messages change nothing", async () => {
    expect((await run("bounced", "Transient")).recorded).toHaveLength(0);
    expect((await run("opened", null)).result).toBe("ignored");
    expect((await run("unsubscribed", null, false)).result).toBe("not_found");
  });
});
