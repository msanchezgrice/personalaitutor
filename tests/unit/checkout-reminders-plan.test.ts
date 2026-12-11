import { describe, expect, test } from "vitest";
import {
  BILLING_REMINDER_BRAND,
  buildBillingCheckoutReminderEmail,
  buildBillingCheckoutReminderResumeUrl,
  decideBillingCheckoutReminderSend,
  readBillingReminderPayload,
  resolveResendSender,
  RESEND_FROM_EMAIL_MISSING,
} from "@aitutor/shared";

const RESUME = "https://www.myaiskilltutor.com/sign-in?redirect_url=x";
const KEYS = ["billing_checkout_reminder_1h", "billing_checkout_reminder_24h"] as const;

function allText(email: { subject: string; previewText: string; html: string; text: string }) {
  return `${email.subject}\n${email.previewText}\n${email.html}\n${email.text}`;
}

describe("checkout reminder copy follows the plan the person chose", () => {
  test("every reminder names the brand and never a retired name or the annual plan", () => {
    for (const campaignKey of KEYS) {
      for (const plan of ["career_switch_90d", "month", null] as const) {
        const email = buildBillingCheckoutReminderEmail({ campaignKey, learnerName: "Sam Lee", resumeUrl: RESUME, plan, trialDays: 7 });
        const all = allText(email);
        expect(email.subject, `${campaignKey} ${plan}`).toContain(BILLING_REMINDER_BRAND);
        expect(email.text).toContain(BILLING_REMINDER_BRAND);
        expect(BILLING_REMINDER_BRAND).toBe("My AI Skill Tutor");
        expect(all).not.toMatch(/Career Builder/i);
        expect(all).not.toMatch(/\$299|annual|per year|\/year/i);
        expect(all).not.toMatch(/daily/i);
      }
    }
  });

  test("a $99 pass abandoner gets pass copy and no monthly or trial wording", () => {
    for (const campaignKey of KEYS) {
      const email = buildBillingCheckoutReminderEmail({ campaignKey, learnerName: "Sam", resumeUrl: RESUME, plan: "career_switch_90d", trialDays: 0 });
      const all = allText(email);
      expect(all).toContain("90-Day Career Switch");
      expect(all).toContain("$99 one-time");
      expect(all).toMatch(/no auto-renew/i);
      expect(all).not.toContain("$49.99");
      expect(all).not.toMatch(/trial/i);
      expect(email.html).toContain(RESUME);
    }
  });

  test("a monthly abandoner gets monthly copy with the 7-day trial", () => {
    for (const campaignKey of KEYS) {
      const email = buildBillingCheckoutReminderEmail({ campaignKey, learnerName: "Sam", resumeUrl: RESUME, plan: "month", trialDays: 7 });
      const all = allText(email);
      expect(all).toContain("$49.99/month");
      expect(all).toContain("7-day");
      expect(all).toMatch(/trial/i);
      expect(all).not.toContain("$99");
      expect(all).not.toContain("90-Day");
    }
  });

  test("a monthly abandoner who already used a trial is not promised one", () => {
    const email = buildBillingCheckoutReminderEmail({
      campaignKey: "billing_checkout_reminder_1h",
      learnerName: "Sam",
      resumeUrl: RESUME,
      plan: "month",
      trialDays: 0,
    });
    const all = allText(email);
    expect(all).toContain("$49.99/month");
    expect(all).not.toMatch(/trial/i);
  });

  test("rows queued before the plan was stored get neutral copy that names no price or plan", () => {
    for (const campaignKey of KEYS) {
      for (const plan of [null, undefined, "year", "garbage"] as const) {
        const email = buildBillingCheckoutReminderEmail({ campaignKey, learnerName: null, resumeUrl: RESUME, plan: plan as never });
        const all = allText(email);
        expect(all).not.toMatch(/\$\d/);
        expect(all).not.toMatch(/90-Day|monthly|\/month|trial|auto-renew/i);
        expect(email.subject).toContain(BILLING_REMINDER_BRAND);
      }
    }
  });
});

describe("the resume link carries the plan", () => {
  function dashboardUrl(link: string) {
    return new URL(new URL(link).searchParams.get("redirect_url")!);
  }

  test("pass and monthly links resume that checkout", () => {
    for (const plan of ["career_switch_90d", "month"] as const) {
      const link = buildBillingCheckoutReminderResumeUrl({
        baseUrl: "https://www.myaiskilltutor.com",
        returnTo: "/dashboard",
        deliveryId: "d1",
        campaignKey: "billing_checkout_reminder_1h",
        plan,
      });
      const target = dashboardUrl(link);
      expect(target.pathname).toBe("/dashboard");
      expect(target.searchParams.get("plan")).toBe(plan);
      expect(target.searchParams.get("billing_resume")).toBe("1");
      expect(target.searchParams.get("billing")).toBe("required");
    }
  });

  test("an unknown or annual plan opens the plan choice without starting a checkout", () => {
    for (const plan of [null, "year"] as const) {
      const link = buildBillingCheckoutReminderResumeUrl({
        baseUrl: "https://www.myaiskilltutor.com",
        returnTo: "/dashboard",
        deliveryId: "d1",
        campaignKey: "billing_checkout_reminder_24h",
        plan: plan as never,
      });
      const target = dashboardUrl(link);
      expect(target.searchParams.get("billing")).toBe("required");
      expect(target.searchParams.get("billing_resume")).toBeNull();
      expect(target.searchParams.get("plan")).toBeNull();
    }
  });
});

describe("queued reminder payload", () => {
  test("reads plan, trial days and traffic type, tolerating old rows", () => {
    expect(readBillingReminderPayload({ plan: "career_switch_90d", trialDays: 0, trafficType: "qa" })).toEqual({
      plan: "career_switch_90d",
      trialDays: 0,
      trafficType: "qa",
    });
    expect(readBillingReminderPayload({ plan: "month", trialDays: 7 })).toEqual({ plan: "month", trialDays: 7, trafficType: null });
    expect(readBillingReminderPayload({ returnTo: "/dashboard" })).toEqual({ plan: null, trialDays: null, trafficType: null });
    expect(readBillingReminderPayload(null)).toEqual({ plan: null, trialDays: null, trafficType: null });
    expect(readBillingReminderPayload({ plan: "year" }).plan).toBeNull();
  });
});

describe("who gets a checkout reminder", () => {
  const base = {
    recipientEmail: "person@example.com",
    payload: { plan: "career_switch_90d", trialDays: 0 },
    hasActivePass: false,
    subscriptionStatus: null as string | null,
    billingLookupFailed: false,
    createdAt: "2026-12-10T10:00:00.000Z",
    now: "2026-12-10T11:30:00.000Z",
  };

  test("an unpaid person with an email is sent the plan they chose", () => {
    expect(decideBillingCheckoutReminderSend(base)).toEqual({ send: true, plan: "career_switch_90d", trialDays: 0 });
  });

  test("test traffic is skipped", () => {
    expect(decideBillingCheckoutReminderSend({ ...base, payload: { ...base.payload, trafficType: "qa" } })).toEqual({
      send: false,
      reason: "qa_traffic",
    });
  });

  test("anyone who has since paid is skipped: pass, trialing or active subscription", () => {
    expect(decideBillingCheckoutReminderSend({ ...base, hasActivePass: true })).toEqual({ send: false, reason: "already_paid" });
    expect(decideBillingCheckoutReminderSend({ ...base, subscriptionStatus: "trialing" })).toEqual({ send: false, reason: "already_paid" });
    expect(decideBillingCheckoutReminderSend({ ...base, subscriptionStatus: "ACTIVE" })).toEqual({ send: false, reason: "already_paid" });
    expect(decideBillingCheckoutReminderSend({ ...base, subscriptionStatus: "canceled" }).send).toBe(true);
  });

  test("anyone who unsubscribed, complained or bounced (Resend webhook events) is skipped", () => {
    expect(decideBillingCheckoutReminderSend({ ...base, hasOptedOut: true })).toEqual({ send: false, reason: "opted_out" });
  });

  test("a failed billing lookup never risks emailing a payer", () => {
    expect(decideBillingCheckoutReminderSend({ ...base, billingLookupFailed: true })).toEqual({ send: false, reason: "billing_lookup_failed" });
  });

  test("no address or a stale row is skipped", () => {
    expect(decideBillingCheckoutReminderSend({ ...base, recipientEmail: "  " })).toEqual({ send: false, reason: "no_recipient" });
    expect(decideBillingCheckoutReminderSend({ ...base, now: "2026-12-20T11:30:00.000Z" })).toEqual({ send: false, reason: "too_old" });
  });

  test("an old row without a plan still sends (neutral copy)", () => {
    expect(decideBillingCheckoutReminderSend({ ...base, payload: { returnTo: "/dashboard" } })).toEqual({
      send: true,
      plan: null,
      trialDays: null,
    });
  });
});

describe("email sender resolution", () => {
  test("a missing sender is a specific error, never the shared test sender", () => {
    expect(resolveResendSender({})).toEqual({ ok: false, errorCode: RESEND_FROM_EMAIL_MISSING });
    expect(resolveResendSender({ RESEND_FROM_EMAIL: "   " })).toEqual({ ok: false, errorCode: RESEND_FROM_EMAIL_MISSING });
    expect(RESEND_FROM_EMAIL_MISSING).toBe("RESEND_FROM_EMAIL_MISSING");
    expect(resolveResendSender({ RESEND_FROM_EMAIL: "Brand <hello@brand.test>" })).toEqual({ ok: true, from: "Brand <hello@brand.test>" });
  });
});
