"use client";

import { useEffect, useRef, useState } from "react";
import type {
  BillingCheckoutReminderKey,
  BillingPlanType,
  BillingSubscriptionStatus,
} from "@aitutor/shared";
import { trackAdCheckoutStarted } from "@/lib/ad-conversions";
import { captureAnalyticsEvent, getOrCreateFunnelVisitorId } from "@/lib/analytics";
import { CAREER_MAP_OFFER_CTA, CAREER_MAP_OFFER_RENEW_CTA } from "@/lib/career-map/constants";
import { ManageBillingButton } from "@/components/manage-billing";

type CheckoutPlanChoice = "career_switch_90d" | "month" | "year";

type BillingGateOverlayProps = {
  returnTo?: string | null;
  returnToReport?: string | null;
  /** Label for the secondary button; it follows returnToReport (lib/billing.ts billingGateBackAction). */
  backLabel?: string;
  autoStart?: boolean;
  defaultPlan?: CheckoutPlanChoice;
  billingStatus?: BillingSubscriptionStatus | null;
  existingPlanType?: BillingPlanType | null;
  resumeEmailDeliveryId?: string | null;
  resumeEmailCampaignKey?: BillingCheckoutReminderKey | null;
  /** The learner already has a billing record (e.g. past due or portal-eligible): offer the billing portal. */
  billingPortalEnabled?: boolean;
};

export function BillingGateOverlay({
  returnTo = "/dashboard",
  returnToReport: returnToReportProp = "/onboarding?view=report",
  backLabel = "Back to My Report",
  autoStart = false,
  defaultPlan = "career_switch_90d",
  billingStatus = null,
  existingPlanType = null,
  resumeEmailDeliveryId = null,
  resumeEmailCampaignKey = null,
  billingPortalEnabled = false,
}: BillingGateOverlayProps) {
  const [selectedPlan, setSelectedPlan] = useState<CheckoutPlanChoice>(defaultPlan);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const returnToReport = returnToReportProp || "/onboarding?view=report";
  const isExpiredPass =
    billingStatus === "expired" || (existingPlanType === "career_switch_90d" && billingStatus !== "canceled");
  const autoStartedRef = useRef(false);
  const viewedRef = useRef(false);

  async function handleCheckoutStart(planOverride?: CheckoutPlanChoice) {
    const plan = planOverride ?? selectedPlan;
    const billingInterval = plan === "year" ? "year" : "month";
    const value = plan === "year" ? 299 : plan === "month" ? 49.99 : 99;
    try {
      setPending(true);
      setError(null);

      const response = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: {
          "content-type": "application/json",
        },
        credentials: "same-origin",
        body: JSON.stringify({
          returnTo,
          plan,
          billingInterval,
          visitorId: getOrCreateFunnelVisitorId(),
          resumeEmailDeliveryId,
          resumeEmailCampaignKey,
        }),
      });
      const payload = await response.json().catch(() => null);
      const checkoutUrl = payload?.url;

      if (!response.ok || typeof checkoutUrl !== "string" || !checkoutUrl) {
        const reason = payload?.error?.details?.reason ?? payload?.error?.reason;
        if (typeof reason === "string" && reason.endsWith("_MISSING")) {
          throw new Error("Billing is still being configured. Please try again in a few minutes.");
        }
        throw new Error(payload?.error?.message || "Unable to start billing checkout");
      }

      captureAnalyticsEvent("billing_checkout_started", {
        checkout_session_id: typeof payload?.sessionId === "string" ? payload.sessionId : null,
        return_to: returnTo,
        plan,
        billing_interval: billingInterval,
        source: resumeEmailCampaignKey ?? "billing_gate",
      });
      trackAdCheckoutStarted({
        sessionId: typeof payload?.sessionId === "string" ? payload.sessionId : null,
        source: resumeEmailCampaignKey ?? "billing_gate",
        value,
        currency: "USD",
        plan,
      });
      window.location.assign(checkoutUrl);
    } catch (checkoutError) {
      setError(checkoutError instanceof Error ? checkoutError.message : "Unable to start billing checkout");
      setPending(false);
    }
  }

  useEffect(() => {
    if (viewedRef.current) return;
    viewedRef.current = true;
    captureAnalyticsEvent("billing_hard_gate_viewed", {
      funnel: "acquisition_activation",
      return_to: returnTo,
      resume_email_delivery_id: resumeEmailDeliveryId,
      resume_email_campaign_key: resumeEmailCampaignKey,
      auto_start: autoStart,
    });
  }, [autoStart, resumeEmailCampaignKey, resumeEmailDeliveryId, returnTo]);

  useEffect(() => {
    if (!autoStart || pending || autoStartedRef.current) return;
    autoStartedRef.current = true;
    void handleCheckoutStart();
  }, [autoStart, pending]);

  function handleBackToReport() {
    window.location.assign(returnToReport);
  }

  const primaryCtaLabel = pending
    ? "Redirecting..."
    : selectedPlan === "career_switch_90d"
      ? isExpiredPass
        ? CAREER_MAP_OFFER_RENEW_CTA
        : CAREER_MAP_OFFER_CTA
      : selectedPlan === "month"
        ? isExpiredPass
          ? "Go Monthly — $49.99/mo"
          : "Start 7-Day Free Trial"
        : "Start 7-Day Trial ($299/yr)";

  return (
    <div data-billing-gate="1" className="fixed inset-0 z-[80] overflow-y-auto px-4 py-4 sm:px-6 sm:py-8">
      <div className="fixed inset-0 bg-[#040816]/80 backdrop-blur-md"></div>
      <div className="fixed inset-0 bg-[radial-gradient(circle_at_top,rgba(16,185,129,0.15),transparent_35%)]"></div>
      <div
        data-billing-gate-card="1"
        className="relative z-10 mx-auto my-auto w-full max-w-3xl rounded-[2rem] border border-white/15 bg-[#0b1220]/95 p-5 text-center shadow-[0_30px_80px_rgba(0,0,0,0.55)] sm:p-9"
      >
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/18 text-emerald-200 sm:mb-4 sm:h-13 sm:w-13">
          <i className="fa-solid fa-credit-card text-lg sm:text-xl"></i>
        </div>
        <h2 data-billing-gate-heading="1" className="text-xl font-[Outfit] leading-tight text-white sm:text-3xl">
          {isExpiredPass
            ? "Your 90-Day Career Switch pass has ended."
            : "Your dashboard is ready. Start your 90-Day Career Switch to build live proof."}
        </h2>
        <div data-billing-gate-subcopy="1" className="mt-3 space-y-2.5 text-left text-xs leading-5 text-slate-100 sm:mt-4 sm:space-y-3 sm:text-sm sm:leading-6">
          {isExpiredPass ? (
            <p className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-4 py-2.5 text-center text-xs text-emerald-100 sm:text-sm">
              Your earned verified skill badges stay verifiable permanently, and your public portfolio site stays live
              read-only. Renew below whenever you want to keep building.
            </p>
          ) : null}
          <ul className="list-disc space-y-1.5 rounded-2xl border border-white/10 bg-white/5 py-3 pl-9 pr-4 text-xs text-slate-100 sm:py-4 sm:pl-10 sm:pr-5 sm:text-sm">
            <li data-billing-gate-proof-studio="1">
              Your own public portfolio site (yourname.myaiskilltutor.app) with a live, interactive proof tool
            </li>
            <li>Verified skill badges anyone can check — add them to LinkedIn</li>
            <li>Guided skill modules + an AI coach that knows your Career Map</li>
            <li>Custom AI workflow tools tuned on your own examples + weekly build logs</li>
          </ul>
        </div>
        <div
          className="mt-4 grid gap-3 sm:mt-6 sm:grid-cols-2"
          role="radiogroup"
          aria-label="Choose your plan"
          data-billing-interval-picker="1"
        >
          <button
            type="button"
            role="radio"
            aria-checked={selectedPlan === "career_switch_90d"}
            data-billing-plan="career_switch_90d"
            disabled={pending}
            onClick={() => setSelectedPlan("career_switch_90d")}
            className={`rounded-2xl border p-3.5 text-left transition sm:p-4 ${
              selectedPlan === "career_switch_90d"
                ? "border-emerald-400 bg-emerald-500/15 text-white shadow-[0_0_0_1px_rgba(52,211,153,0.4)]"
                : "border-white/15 bg-white/5 text-slate-200 hover:border-white/30"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span data-billing-gate-plan-title="1" className="text-sm font-semibold text-white">
                90-Day Career Switch
              </span>
              <span className="shrink-0 whitespace-nowrap rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
                Most popular
              </span>
            </div>
            <div data-billing-gate-price="1" className="mt-1 font-[Outfit] text-2xl font-semibold text-white">
              $99<span className="text-sm font-normal text-slate-300"> one-time</span>
            </div>
            <div className="mt-1 text-xs text-slate-300">90 days · no subscription · 7-day money-back guarantee</div>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={selectedPlan === "month"}
            data-billing-plan="month"
            data-billing-interval="month"
            disabled={pending}
            onClick={() => setSelectedPlan("month")}
            className={`rounded-2xl border p-3.5 text-left transition sm:p-4 ${
              selectedPlan === "month"
                ? "border-emerald-400 bg-emerald-500/15 text-white shadow-[0_0_0_1px_rgba(52,211,153,0.4)]"
                : "border-white/15 bg-white/5 text-slate-200 hover:border-white/30"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span data-billing-gate-plan-title="1" className="text-sm font-semibold text-white">
                Monthly
              </span>
              <span className="shrink-0 whitespace-nowrap text-xs text-slate-300">
                {isExpiredPass ? "Flexible" : "7-day trial"}
              </span>
            </div>
            <div data-billing-gate-price="1" className="mt-1 font-[Outfit] text-2xl font-semibold text-white">
              $49.99<span className="text-sm font-normal text-slate-300">/month</span>
            </div>
            <div className="mt-1 text-xs text-slate-300">
              {isExpiredPass ? "Flexible month-to-month access" : "Prefer monthly? $49.99/mo with a 7-day trial"}
            </div>
          </button>
        </div>
        <div className="mt-4 flex flex-col gap-2.5 sm:mt-6 sm:flex-row sm:justify-center sm:gap-3">
          <button
            type="button"
            data-billing-gate-checkout="1"
            className="btn btn-primary min-w-[240px] justify-center disabled:cursor-not-allowed disabled:opacity-70"
            disabled={pending}
            onClick={() => void handleCheckoutStart()}
          >
            {primaryCtaLabel}
          </button>
          <button
            type="button"
            data-billing-gate-back="1"
            className="btn btn-secondary min-w-[200px] justify-center"
            disabled={pending}
            onClick={handleBackToReport}
          >
            {backLabel}
          </button>
        </div>
        <p data-billing-gate-footnote="1" className="mt-5 text-sm text-slate-300">
          {selectedPlan === "career_switch_90d"
            ? "$99 once for 90 days. No auto-renewal. Full refund on request within 7 days of purchase."
            : "Auto-renews at $49.99/month unless canceled before trial end."}
        </p>
        <div className="mt-2">
          <button
            type="button"
            data-billing-interval="year"
            disabled={pending}
            onClick={() => void handleCheckoutStart("year")}
            className="text-xs font-medium text-slate-400 underline underline-offset-4 hover:text-white disabled:opacity-50"
          >
            Prefer annual? $299/year with a 7-day trial
          </button>
        </div>
        {billingPortalEnabled ? (
          <p data-billing-gate-manage="1" className="mt-3 text-sm text-slate-300">
            Have an existing subscription? Manage your card or plan: <ManageBillingButton variant="inline" source="billing_gate" />
          </p>
        ) : null}
        {error ? <p data-billing-gate-error="1" className="mt-4 text-sm font-medium text-white">{error}</p> : null}
      </div>
    </div>
  );
}
