import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { CAREER_SWITCH_90D_PLAN, resolveBillingGatePlanParam } from "@/lib/billing";

const billingGateOverlayPath = path.resolve(process.cwd(), "apps/web/components/billing-gate-overlay.tsx");

describe("billing gate overlay", () => {
  test("renders the 90-Day Career Switch pass as default with monthly secondary and no annual option", () => {
    const source = readFileSync(billingGateOverlayPath, "utf8");

    expect(source).toContain("Your dashboard is ready. Start your 90-Day Career Switch to build live proof.");
    expect(source).toContain("Your own public portfolio site (yourname.myaiskilltutor.app) with a live, interactive proof tool");
    expect(source).toContain("Verified skill badges anyone can check — add them to LinkedIn");
    expect(source).toContain("Guided skill modules + an AI coach that knows your Career Map");
    expect(source).toContain("Custom AI workflow tools tuned on your own examples + weekly build logs");
    expect(source).toContain("90-Day Career Switch");
    expect(source).toContain("90 days · no subscription · 7-day money-back guarantee");
    expect(source).toContain("CAREER_MAP_OFFER_CTA");
    expect(source).not.toContain("90-Day Access");
    expect(source).toContain("Prefer monthly? $49.99/mo with a 7-day trial");
    expect(source).not.toContain("Prefer annual");
    expect(source).not.toContain("$299");
    expect(source).not.toMatch(/annual/i);
    expect(source).toContain("Your 90-Day Career Switch pass has ended.");
    expect(source).toContain("CAREER_MAP_OFFER_RENEW_CTA");
    expect(source).not.toContain("90-Day Pass —");
    expect(source).toContain("Back to My Report");
    expect(source).not.toContain("/u/[handle]");
    expect(source).not.toContain("/verify/[id]");
    expect(source).not.toContain("Model Lab");
    expect(source).not.toContain("voice model");
    expect(source).toContain("fixed inset-0");
    expect(source).toContain("returnToReport");
    expect(source).toContain("autoStart");
    expect(source).toContain("resumeEmailDeliveryId");
    expect(source).toContain("resumeEmailCampaignKey");
    expect(source).toContain('captureAnalyticsEvent("billing_checkout_started"');
    expect(source).toContain("getOrCreateFunnelVisitorId()");
    expect(source).toContain("window.location.assign(returnToReport)");
    expect(source).toContain("mt-4 text-sm font-medium text-white");
    expect(source).toContain('data-billing-gate-heading="1"');
    expect(source).toContain('data-billing-gate-subcopy="1"');
    expect(source).toContain('data-billing-gate-footnote="1"');
    expect(source).toContain('data-billing-gate-error="1"');
    expect(source).toContain('data-billing-interval-picker="1"');
    expect(source).toContain('data-billing-plan="career_switch_90d"');
    expect(source).toContain('data-billing-interval="month"');
    expect(source).not.toContain('data-billing-interval="year"');
    expect(source).not.toContain('"year"');
    expect(source).toContain('data-billing-gate-card="1"');
    expect(source).toContain('data-billing-gate-plan-title="1"');
    expect(source).toContain('data-billing-gate-price="1"');

    const styles = readFileSync(path.resolve(process.cwd(), "apps/web/public/styles.css"), "utf8");
    expect(styles).toContain('[data-billing-gate="1"] [data-billing-gate-card="1"]');
    expect(styles).toContain('[data-billing-gate="1"] [data-billing-interval-picker="1"]');
    expect(styles).toContain('[data-billing-gate="1"] [data-billing-gate-price="1"]');
  });
  test("the gate's preselected plan accepts the aliases links use (pass_90d, monthly)", () => {
    expect(resolveBillingGatePlanParam("pass_90d")).toBe(CAREER_SWITCH_90D_PLAN);
    expect(resolveBillingGatePlanParam("career_switch_90d")).toBe(CAREER_SWITCH_90D_PLAN);
    expect(resolveBillingGatePlanParam("monthly")).toBe("month");
    expect(resolveBillingGatePlanParam(" Month ")).toBe("month");
    const dashboardPage = readFileSync(path.resolve(process.cwd(), "apps/web/app/dashboard/page.tsx"), "utf8");
    expect(dashboardPage).toContain("resolveBillingGatePlanParam(readQueryParam(params.plan))");
  });
});
