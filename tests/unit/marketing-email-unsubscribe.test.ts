import { beforeEach, describe, expect, test } from "vitest";
import { buildWinbackEmail, WINBACK_KEYS, type MarketingEmailPreparation, type WeeklyReportContext } from "@aitutor/shared";
import { sendWinbacksDue, type WinbackCandidate } from "../../apps/web/lib/winback";
import { sendWeeklyReportsDue } from "../../apps/web/lib/weekly-report";
import { resetMemoryUnsubscribeStore } from "../../apps/web/lib/email-unsubscribe";

const NOW = new Date("2026-07-31T12:00:00.000Z");
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();

type Sent = { to: string; subject: string; html: string; text: string; headers?: Record<string, string> };

function winbackHarness(candidates: WinbackCandidate[]) {
  const sends: Sent[] = [];
  const recorded: Array<{ status: string; payload?: Record<string, unknown> }> = [];
  const deps = {
    listCandidates: async () => candidates,
    sentCampaignKeys: async () => [] as string[],
    loadAnchor: async () => ({ readinessScore: 40, unfinishedGapCount: 2, topGapTitle: "Prompt evals" }),
    sendEmail: async (input: Sent) => {
      sends.push(input);
      return { ok: true as const, messageId: `m${sends.length}` };
    },
    recordDelivery: async (input: { status: string; payload?: Record<string, unknown> }) => {
      recorded.push(input);
    },
  };
  return { deps, sends, recorded };
}

const learner = (overrides: Partial<WinbackCandidate> = {}): WinbackCandidate => ({
  learnerProfileId: "learner-1",
  externalUserId: "user_1",
  name: "Sam",
  email: "sam@mail.com",
  careerPathName: null,
  lastActiveAt: daysAgo(8),
  ...overrides,
});

beforeEach(() => {
  resetMemoryUnsubscribeStore();
});

describe("winbacks carry the unsubscribe link and respect opt-outs", () => {
  test("footer link and List-Unsubscribe headers on every winback", async () => {
    const harness = winbackHarness([learner()]);
    const result = await sendWinbacksDue({ now: NOW, deps: harness.deps });
    expect(result.sent).toBe(1);
    const [sent] = harness.sends;
    expect(sent.headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    const url = sent.headers?.["List-Unsubscribe"]?.slice(1, -1) ?? "";
    expect(url).toMatch(/\/unsubscribe\?t=[A-Za-z0-9_-]{43}$/);
    expect(sent.html).toContain(url);
    expect(sent.text).toContain(url);
    expect(url).not.toContain("sam");
  });

  test("an unsubscribed address gets nothing, with the reason recorded", async () => {
    const store = resetMemoryUnsubscribeStore({ suppressedByProvider: ["sam@mail.com"] });
    expect(store).toBeTruthy();
    const harness = winbackHarness([learner()]);
    const result = await sendWinbacksDue({ now: NOW, deps: harness.deps });
    expect(result.sent).toBe(0);
    expect(harness.sends).toHaveLength(0);
    expect(result.skippedReasons).toEqual({ provider_event: 1 });
  });

  test("test traffic is skipped: QA-flagged learners and test addresses", async () => {
    const harness = winbackHarness([
      learner({ learnerProfileId: "qa-1", qaTraffic: true }),
      learner({ learnerProfileId: "qa-2", email: "sam+qa@gmail.com" }),
      learner({ learnerProfileId: "qa-3", email: "someone@example.com" }),
    ]);
    const result = await sendWinbacksDue({ now: NOW, deps: harness.deps });
    expect(harness.sends).toHaveLength(0);
    expect(result.skippedReasons).toEqual({ test_traffic: 3 });
  });

  test("a failed suppression lookup holds the email (named reason, nothing sent)", async () => {
    const harness = winbackHarness([learner()]);
    const deps = {
      ...harness.deps,
      prepareEmail: async (): Promise<MarketingEmailPreparation> => ({ send: false, reason: "SUPPRESSION_LOOKUP_FAILED" }),
    };
    const result = await sendWinbacksDue({ now: NOW, deps });
    expect(harness.sends).toHaveLength(0);
    expect(result.skippedReasons).toEqual({ SUPPRESSION_LOOKUP_FAILED: 1 });
  });

  test("winback copy never pitches a purchase, so payers can get it as is", () => {
    for (const key of WINBACK_KEYS) {
      const email = buildWinbackEmail({
        key,
        baseUrl: "https://www.myaiskilltutor.com",
        learnerName: "Sam",
        careerPathName: "Marketing & SEO",
        readinessScore: 40,
        unfinishedGapCount: 2,
        topGapTitle: "Prompt evals",
      });
      expect(`${email.subject} ${email.text}`).not.toMatch(/\$|price|upgrade|buy|purchase|checkout|subscribe now|trial|90-Day/i);
    }
  });
});

describe("weekly report carries the unsubscribe link and respects opt-outs", () => {
  const context: WeeklyReportContext = {
    baseUrl: "https://www.myaiskilltutor.com",
    learnerName: "Sam",
    careerPathName: null,
    scoreTrend: { current: 52, weekAgo: 52, delta: 0 },
    gapsClosed: [],
    artifactsGenerated: [],
    streak: { current: 0, longest: 0 },
    landscapeChange: null,
    nextStep: "Start the next tutor session.",
  };

  function weeklyHarness() {
    const sends: Sent[] = [];
    const deps = {
      listActiveSubscribers: async () => [
        { learnerProfileId: "l1", externalUserId: null, name: "Sam", email: "sam@mail.com", careerPathId: null },
        { learnerProfileId: "l2", externalUserId: null, name: "Ana", email: "ana@mail.com", careerPathId: null },
      ],
      sentCampaignKeys: async () => [] as string[],
      computeContext: async () => context,
      sendEmail: async (input: Sent) => {
        sends.push(input);
        return { ok: true as const, messageId: "m" };
      },
      recordDelivery: async () => undefined,
    };
    return { deps, sends };
  }

  test("link + headers, and an opted-out address is skipped", async () => {
    resetMemoryUnsubscribeStore({ suppressedByProvider: ["ana@mail.com"] });
    const harness = weeklyHarness();
    const result = await sendWeeklyReportsDue({ now: NOW, deps: harness.deps });
    expect(result.sent).toBe(1);
    expect(harness.sends.map((s) => s.to)).toEqual(["sam@mail.com"]);
    expect(harness.sends[0].headers?.["List-Unsubscribe"]).toMatch(/^<https?:\/\/.+\/unsubscribe\?t=/);
    expect(harness.sends[0].text).toMatch(/Unsubscribe: https?:\/\/.+\/unsubscribe\?t=/);
    expect(result.skippedReasons).toEqual({ provider_event: 1 });
  });
});
