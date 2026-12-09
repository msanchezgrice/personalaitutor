import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

const billingGateOverlayPath = path.resolve(process.cwd(), "apps/web/components/billing-gate-overlay.tsx");

describe("billing gate overlay", () => {
  test("renders the approved trial messaging and actions", () => {
    const source = readFileSync(billingGateOverlayPath, "utf8");

    expect(source).toContain("Your dashboard is ready. Start your 7-day free trial");
    expect(source).toContain("Pay to unlock features including:");
    expect(source).toContain("Start your 7-day free trial and Model Lab opens next.");
    expect(source).toContain('data-billing-gate-model-lab="1"');
    expect(source).toContain("Daily AI news for your field, with cited sources");
    expect(source).toContain("A weekly plan of AI skills modules for your new title, with a tutor to help");
    expect(source).toContain("Card required. Cancel before day 7 and you pay nothing.");
    expect(source).not.toContain("Satisfaction guaranteed");
    expect(source).toContain("Start 7-Day Free Trial");
    expect(source).toContain("Back to My Report");
    expect(source).toContain("Auto-renews at $49.99/month unless canceled before trial end.");
    expect(source).toContain("fixed inset-0");
    expect(source).toContain("returnToReport");
    expect(source).toContain("autoStart");
    expect(source).toContain("resumeEmailDeliveryId");
    expect(source).toContain("resumeEmailCampaignKey");
    expect(source).toContain("captureAnalyticsEvent(\"billing_checkout_started\"");
    expect(source).toContain("getOrCreateFunnelVisitorId()");
    expect(source).toContain("window.location.assign(returnToReport)");
    expect(source).toContain("mt-4 text-sm font-medium text-white");
    expect(source).toContain('data-billing-gate-heading="1"');
    expect(source).toContain('data-billing-gate-subcopy="1"');
    expect(source).toContain('data-billing-gate-footnote="1"');
    expect(source).toContain('data-billing-gate-error="1"');
    expect(source).toContain('data-billing-interval-picker="1"');
    expect(source).toContain('data-billing-interval="year"');
    expect(source).toContain("$299");
    expect(source).toContain("Save 50%");
  });
});
