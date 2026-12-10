"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { trackAdCheckoutCompleted } from "@/lib/ad-conversions";
import { captureAnalyticsEvent } from "@/lib/analytics";

const CHECKOUT_COMPLETED_TRACKED_KEY = "ai_tutor_checkout_completed_tracked_v1";

declare global {
  interface Window {
    __AITUTOR_ROUTE_HYDRATE?: () => Promise<void> | void;
    __AITUTOR_LAST_HYDRATED_PATH?: string;
  }
}

export function DashboardRouteHydrator() {
  const pathname = usePathname();

  useEffect(() => {
    let cancelled = false;
    const targetPath = (pathname || "/dashboard").replace(/\/+$/, "") || "/";

    const run = async () => {
      for (let attempt = 0; attempt < 20; attempt += 1) {
        if (cancelled) return;
        if (typeof window !== "undefined" && typeof window.__AITUTOR_ROUTE_HYDRATE === "function") {
          const lastHydratedPath = (window.__AITUTOR_LAST_HYDRATED_PATH || "").replace(/\/+$/, "") || "/";
          if (lastHydratedPath === targetPath && document.documentElement.getAttribute("data-runtime-ready") === "1") {
            return;
          }
          await window.__AITUTOR_ROUTE_HYDRATE();
          return;
        }
        await new Promise((resolve) => window.setTimeout(resolve, 50));
      }
    };

    void run();

    if (typeof window !== "undefined") {
      const searchParams = new URLSearchParams(window.location.search);
      const billingIntent = searchParams.get("billing");
      const checkoutSessionId = searchParams.get("session_id")?.trim() || null;
      const planParam = searchParams.get("plan")?.trim() || null;
      const shellLocked =
        document.querySelector('[data-dashboard-shell-content="1"]')?.getAttribute("data-dashboard-shell-locked") === "1";

      if (billingIntent === "success" && checkoutSessionId && !shellLocked) {
        const storageKey = `${CHECKOUT_COMPLETED_TRACKED_KEY}:${checkoutSessionId}`;
        let alreadyTracked = false;
        try {
          alreadyTracked = window.sessionStorage.getItem(storageKey) === "1";
        } catch {
          alreadyTracked = false;
        }

        if (!alreadyTracked) {
          const isPass = planParam === "career_switch_90d";
          const resolvedPlanId = isPass ? "career_switch_90d" : "monthly_subscription";
          trackAdCheckoutCompleted({
            sessionId: checkoutSessionId,
            source: "dashboard_billing_success_redirect",
            planId: resolvedPlanId,
            value: isPass ? 99 : undefined,
          });
          captureAnalyticsEvent("billing_checkout_completed", {
            funnel: "acquisition_activation",
            checkout_session_id: checkoutSessionId,
            plan: resolvedPlanId,
            source: "dashboard_billing_success_redirect",
          });
          try {
            window.sessionStorage.setItem(storageKey, "1");
          } catch {
            // Ignore storage failures.
          }
        }
      }
    }

    return () => {
      cancelled = true;
    };
  }, [pathname]);

  return null;
}
