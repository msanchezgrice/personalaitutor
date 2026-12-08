import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { describe, expect, test, vi } from "vitest";

vi.mock("@/lib/analytics", () => ({ captureAnalyticsEvent: vi.fn(), getOrCreateFunnelVisitorId: vi.fn(() => "visitor_test") }));
vi.mock("@/lib/ad-conversions", () => ({ trackAdCheckoutStarted: vi.fn() }));
vi.mock("@/components/dashboard-route-prefetcher", () => ({ DashboardRoutePrefetcher: () => null }));
vi.mock("@/components/dashboard-route-hydrator", () => ({ DashboardRouteHydrator: () => null }));
vi.mock("next/script", () => ({ default: () => null }));

import { DashboardSettingsMenu } from "@/components/dashboard-settings-menu";
import { DashboardShell } from "@/components/dashboard-runtime-shell";
import { BillingGateOverlay } from "@/components/billing-gate-overlay";
import {
  BILLING_PORTAL_ERROR_TEXT,
  BILLING_PORTAL_EVENT,
  MANAGE_BILLING_LABEL,
  ManageBillingView,
  openBillingPortal,
  requestBillingPortal,
} from "@/components/manage-billing";
import { MANAGE_BILLING_LABEL as TERMS_MANAGE_BILLING_LABEL } from "@/components/legal/terms-content";
import { LEGAL_CONTACT_EMAIL } from "@/components/legal/legal-types";
import { CLIENT_PERSISTED_FUNNEL_EVENTS } from "@/lib/funnel-events";
import { buildAdminAnalyticsReportFromEvents } from "@/lib/admin-analytics";

(globalThis as { React?: typeof React }).React = React;

const dashboardSettingsMenuPath = path.resolve(process.cwd(), "apps/web/components/dashboard-settings-menu.tsx");
const render = (element: React.ReactElement) => renderToStaticMarkup(element);

function jsonResponse(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

describe("dashboard auth control", () => {
  test("keeps direct auth actions instead of the old settings dropdown", () => {
    const source = readFileSync(dashboardSettingsMenuPath, "utf8");

    expect(source).toContain("Sign Out");
    expect(source).toContain("Sign In");
    expect(source).toContain("/sign-out");
    expect(source).toContain("/sign-in?redirect_url=/dashboard/");
    expect(source).not.toContain("Profile Settings");
    expect(source).not.toContain("Operator Tools");
  });
});

describe("Manage billing in the dashboard settings menu", () => {
  test("is shown for a signed-in learner with a subscription record", () => {
    const html = render(createElement(DashboardSettingsMenu, { signedIn: true, billingPortalEnabled: true }));
    expect(html).toContain('data-manage-billing="1"');
    expect(html).toContain(MANAGE_BILLING_LABEL);
    expect(html).toContain('data-auth-action="sign-out"');
  });

  test("is hidden without a subscription record, and when signed out", () => {
    for (const props of [
      { signedIn: true, billingPortalEnabled: false },
      { signedIn: true },
      { signedIn: false, billingPortalEnabled: true },
    ]) {
      const html = render(createElement(DashboardSettingsMenu, props));
      expect(html, JSON.stringify(props)).not.toContain("data-manage-billing");
      expect(html).toContain("data-auth-action");
    }
  });

  test("the shell forwards billingPortalEnabled to the menu and links the legal pages", () => {
    const bootstrap = { auth: { userId: "user_1", name: null, email: null, avatarUrl: null }, summary: null };
    const withSub = render(
      createElement(DashboardShell, { activeTab: "home", headerTitle: "Hi", billingPortalEnabled: true, runtimeBootstrap: bootstrap }, "body"),
    );
    expect(withSub).toContain('data-manage-billing="1"');
    expect(withSub).toContain('href="/privacy"');
    expect(withSub).toContain('href="/terms"');
    const withoutSub = render(
      createElement(DashboardShell, { activeTab: "home", headerTitle: "Hi", billingPortalEnabled: false, runtimeBootstrap: bootstrap }, "body"),
    );
    expect(withoutSub).not.toContain("data-manage-billing");
  });

  test("every dashboard page that renders the shell passes the subscription flag", () => {
    const root = path.resolve(process.cwd(), "apps/web/app/dashboard");
    const pages: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = path.join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (name === "page.tsx") pages.push(full);
      }
    };
    walk(root);
    const shellPages = pages.filter((file) => readFileSync(file, "utf8").includes("<DashboardShell"));
    expect(shellPages.length).toBeGreaterThanOrEqual(16);
    for (const file of shellPages) {
      expect(readFileSync(file, "utf8"), file).toContain("billingPortalEnabled={Boolean(state.billing.subscription)}");
    }
  });

  test("the billing gate offers the portal only to learners with a subscription record", () => {
    expect(render(createElement(BillingGateOverlay, { billingPortalEnabled: true }))).toContain('data-billing-gate-manage="1"');
    expect(render(createElement(BillingGateOverlay, {}))).not.toContain("data-manage-billing");
  });

  test("the label matches the one the Terms of Service use", () => {
    expect(TERMS_MANAGE_BILLING_LABEL).toBe(MANAGE_BILLING_LABEL);
  });
});

describe("Manage billing click flow", () => {
  test("posts to the portal route, records billing_portal_opened and goes to Stripe", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(200, { ok: true, url: "https://billing.stripe.com/p/session/test_1" }));
    const navigate = vi.fn();
    const capture = vi.fn();

    const result = await openBillingPortal({ returnTo: "/dashboard/map", source: "dashboard_settings_menu", fetchImpl, navigate, capture });

    expect(result).toEqual({ ok: true, url: "https://billing.stripe.com/p/session/test_1" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/billing/portal");
    expect(init.method).toBe("POST");
    expect(init.credentials).toBe("same-origin");
    expect(JSON.parse(String(init.body))).toEqual({ returnTo: "/dashboard/map" });
    expect(capture).toHaveBeenCalledWith(BILLING_PORTAL_EVENT, { source: "dashboard_settings_menu", return_to: "/dashboard/map" });
    expect(navigate).toHaveBeenCalledWith("https://billing.stripe.com/p/session/test_1");
  });

  test("on a failed response it records nothing, does not navigate and returns the error code", async () => {
    for (const [response, code] of [
      [jsonResponse(409, { ok: false, error: { code: "BILLING_CUSTOMER_NOT_FOUND" } }), "BILLING_CUSTOMER_NOT_FOUND"],
      [jsonResponse(401, { ok: false, error: { code: "UNAUTHENTICATED" } }), "UNAUTHENTICATED"],
      [jsonResponse(500, null), "HTTP_500"],
      [jsonResponse(200, { ok: true }), "HTTP_200"],
    ] as const) {
      const navigate = vi.fn();
      const capture = vi.fn();
      const result = await openBillingPortal({ returnTo: "/dashboard", source: "test", fetchImpl: async () => response, navigate, capture });
      expect(result).toEqual({ ok: false, code });
      expect(navigate).not.toHaveBeenCalled();
      expect(capture).not.toHaveBeenCalled();
    }
  });

  test("a network error is a failure, not a throw", async () => {
    const result = await requestBillingPortal({
      returnTo: "/dashboard",
      fetchImpl: async () => {
        throw new TypeError("Failed to fetch");
      },
    });
    expect(result).toEqual({ ok: false, code: "NETWORK_ERROR" });
  });

  test("the busy state disables the button and says what is happening", () => {
    const html = render(createElement(ManageBillingView, { status: "busy", variant: "header" }));
    expect(html).toContain("disabled");
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("Opening billing...");
  });

  test("the failure state is a plain sentence with a retry and the support email", () => {
    for (const variant of ["header", "inline"] as const) {
      const html = render(createElement(ManageBillingView, { status: "error", variant }));
      expect(html).toContain('role="alert"');
      expect(html).toContain(BILLING_PORTAL_ERROR_TEXT);
      expect(html).toContain('data-billing-portal-retry="1"');
      expect(html).toContain("Try again");
      expect(html).toContain(`href="mailto:${LEGAL_CONTACT_EMAIL}"`);
    }
    expect(render(createElement(ManageBillingView, { status: "idle", variant: "header" }))).not.toContain('role="alert"');
  });

  test("billing_portal_opened is a registered, counted funnel event", () => {
    expect(CLIENT_PERSISTED_FUNNEL_EVENTS.has(BILLING_PORTAL_EVENT)).toBe(true);
    const union = readFileSync(path.resolve(process.cwd(), "apps/web/lib/funnel-events.ts"), "utf8");
    expect(union).toContain('| "billing_portal_opened"');
    const report = buildAdminAnalyticsReportFromEvents({
      window: "30d",
      now: "2026-12-08T12:00:00.000Z",
      events: [
        { eventKey: "billing_portal_opened", occurredAt: "2026-12-07T12:00:00.000Z", visitorId: "v1" },
        { eventKey: "billing_portal_opened", occurredAt: "2026-12-07T13:00:00.000Z", visitorId: "v1" },
      ],
    });
    expect(report.trackedSteps.billingPortalOpened).toBe(1);
  });
});
