import { describe, expect, test } from "vitest";
import { buildQueuedBillingReminderRows } from "../../apps/web/lib/stripe-server";

function dashboardTarget(ctaUrl: string) {
  return new URL(new URL(ctaUrl).searchParams.get("redirect_url")!);
}

describe("checkout start queues reminders that remember the plan", () => {
  const base = {
    userId: "profile_1",
    learnerName: "Sam Lee",
    recipientEmail: "person@example.com",
    returnTo: "/dashboard",
    baseUrl: "https://www.myaiskilltutor.com",
    acquisition: undefined,
    now: "2026-12-11T12:00:00.000Z",
  };

  test("a $99 pass checkout stores the plan, no trial, and a link back to the pass checkout", () => {
    const rows = buildQueuedBillingReminderRows({ ...base, plan: "career_switch_90d", trialDays: 0, trafficType: null });
    expect(rows.map((row) => row.campaign_key)).toEqual(["billing_checkout_reminder_1h", "billing_checkout_reminder_24h"]);
    for (const row of rows) {
      expect(row.status).toBe("queued");
      expect(row.payload.plan).toBe("career_switch_90d");
      expect(row.payload.trialDays).toBe(0);
      expect(row.payload.trafficType).toBeNull();
      expect(dashboardTarget(row.payload.ctaUrl).searchParams.get("plan")).toBe("career_switch_90d");
      expect(row.subject).toContain("90-Day Career Switch");
      expect(row.subject).toContain("My AI Skill Tutor");
    }
  });

  test("a monthly checkout stores the plan and its trial length", () => {
    const rows = buildQueuedBillingReminderRows({ ...base, plan: "month", trialDays: 7, trafficType: null });
    for (const row of rows) {
      expect(row.payload.plan).toBe("month");
      expect(row.payload.trialDays).toBe(7);
      expect(dashboardTarget(row.payload.ctaUrl).searchParams.get("plan")).toBe("month");
    }
  });

  test("test traffic is marked on the row so the worker skips it", () => {
    const rows = buildQueuedBillingReminderRows({ ...base, plan: "month", trialDays: 7, trafficType: "qa" });
    for (const row of rows) expect(row.payload.trafficType).toBe("qa");
  });
});

describe("the dashboard resume honours the plan in the link", () => {
  test("a pass or monthly link starts that checkout; an annual link starts none", async () => {
    const { resolveBillingGatePlanParam, shouldAutoStartBillingResume } = await import("../../apps/web/lib/billing");
    expect(shouldAutoStartBillingResume({ billingResume: "1", plan: "month" })).toBe(true);
    expect(resolveBillingGatePlanParam("month")).toBe("month");
    expect(shouldAutoStartBillingResume({ billingResume: "1", plan: "career_switch_90d" })).toBe(true);
    expect(resolveBillingGatePlanParam("career_switch_90d")).toBe("career_switch_90d");
    // Existing offer links carry billing_resume=1 and no plan: still the default offer.
    expect(shouldAutoStartBillingResume({ billingResume: "1", plan: null })).toBe(true);
    for (const plan of ["year", "annual", "yearly", "YEAR"]) {
      expect(shouldAutoStartBillingResume({ billingResume: "1", plan })).toBe(false);
    }
    expect(shouldAutoStartBillingResume({ billingResume: null, plan: "month" })).toBe(false);
  });

  test("the dashboard page uses the guard", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("apps/web/app/dashboard/page.tsx", "utf8");
    expect(src).toContain("shouldAutoStartBillingResume");
  });
});
