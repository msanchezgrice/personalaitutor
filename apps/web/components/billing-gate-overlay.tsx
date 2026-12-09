"use client";

import { useEffect, useRef, useState } from "react";
import type { BillingCheckoutReminderKey } from "@aitutor/shared";
import { trackAdCheckoutStarted } from "@/lib/ad-conversions";
import { captureAnalyticsEvent, getOrCreateFunnelVisitorId } from "@/lib/analytics";
import { ManageBillingButton } from "@/components/manage-billing";

type BillingGateOverlayProps = {
  returnTo?: string | null;
  returnToReport?: string | null;
  autoStart?: boolean;
  resumeEmailDeliveryId?: string | null;
  resumeEmailCampaignKey?: BillingCheckoutReminderKey | null;
  /** The learner already has a subscription record (for example past due): offer the billing portal. */
  billingPortalEnabled?: boolean;
};

export function BillingGateOverlay({
  returnTo = "/dashboard",
  returnToReport: returnToReportProp = "/onboarding?view=report",
  autoStart = false,
  resumeEmailDeliveryId = null,
  resumeEmailCampaignKey = null,
  billingPortalEnabled = false,
}: BillingGateOverlayProps) {
  const [billingInterval, setBillingInterval] = useState<"month" | "year">("month");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const returnToReport = returnToReportProp || "/onboarding?view=report";
  // Visitors who signed up from a Model Lab ad land here on their way to the lab: lead with it.
  const forModelLab = typeof returnTo === "string" && returnTo.startsWith("/dashboard/proof/lab");
  const autoStartedRef = useRef(false);
  const viewedRef = useRef(false);

  async function handleCheckoutStart(intervalOverride?: "month" | "year") {
    const selectedInterval = intervalOverride ?? billingInterval;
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
          billingInterval: selectedInterval,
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
        billing_interval: selectedInterval,
        source: resumeEmailCampaignKey ?? "billing_gate",
      });
      trackAdCheckoutStarted({
        sessionId: typeof payload?.sessionId === "string" ? payload.sessionId : null,
        source: resumeEmailCampaignKey ?? "billing_gate",
        value: selectedInterval === "year" ? 299 : 49.99,
        currency: "USD",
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

  return (
    <div data-billing-gate="1" className="fixed inset-0 z-[80] flex items-center justify-center px-6 py-10">
      <div className="absolute inset-0 bg-[#040816]/80 backdrop-blur-md"></div>
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(16,185,129,0.15),transparent_35%)]"></div>
      <div className="relative z-10 w-full max-w-3xl rounded-[2rem] border border-white/15 bg-[#0b1220]/96 p-8 text-center shadow-[0_30px_80px_rgba(0,0,0,0.55)] sm:p-10">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/18 text-emerald-200">
          <i className="fa-solid fa-credit-card text-xl"></i>
        </div>
        <h2 data-billing-gate-heading="1" className="text-3xl font-[Outfit] leading-tight text-white">
          {forModelLab
            ? "Start your 7-day free trial and Model Lab opens next."
            : "Your dashboard is ready. Start your 7-day free trial to unlock the paid experience."}
        </h2>
        <div data-billing-gate-subcopy="1" className="mt-4 space-y-3 text-left text-base leading-7 text-slate-100">
          <p className="text-center text-slate-100">{forModelLab ? "What the trial includes:" : "Pay to unlock features including:"}</p>
          <ul className="space-y-2 rounded-2xl border border-white/10 bg-white/5 px-5 py-4 text-sm text-slate-100 sm:text-base">
            <li data-billing-gate-model-lab="1">
              Model Lab: fine-tune a real open model on your own writing, watch it learn, and compare it with the untuned base
            </li>
            <li data-billing-gate-proof-studio="1">
              Proof Studio: a public site, a voice model tuned on your own writing, and a build log of what you make
            </li>
            <li>A weekly plan of AI skills modules for your new title, with a tutor to help</li>
            <li>Daily AI news for your field, with cited sources</li>
          </ul>
          <p className="text-center text-sm text-slate-200">Card required. Cancel before day 7 and you pay nothing.</p>
        </div>
        <div
          className="mt-6 grid gap-3 sm:grid-cols-2"
          role="radiogroup"
          aria-label="Choose billing cadence"
          data-billing-interval-picker="1"
        >
          <button
            type="button"
            role="radio"
            aria-checked={billingInterval === "month"}
            data-billing-interval="month"
            disabled={pending}
            onClick={() => setBillingInterval("month")}
            className={`rounded-2xl border p-4 text-left transition ${
              billingInterval === "month"
                ? "border-emerald-400 bg-emerald-500/15 text-white shadow-[0_0_0_1px_rgba(52,211,153,0.4)]"
                : "border-white/15 bg-white/5 text-slate-200 hover:border-white/30"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">Monthly</span>
              <span className="text-xs text-slate-300">7 days free</span>
            </div>
            <div className="mt-1 font-[Outfit] text-2xl font-semibold text-white">
              $49.99<span className="text-sm font-normal text-slate-300">/month</span>
            </div>
            <div className="mt-1 text-xs text-slate-300">Flexible month-to-month access</div>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={billingInterval === "year"}
            data-billing-interval="year"
            disabled={pending}
            onClick={() => setBillingInterval("year")}
            className={`rounded-2xl border p-4 text-left transition ${
              billingInterval === "year"
                ? "border-emerald-400 bg-emerald-500/15 text-white shadow-[0_0_0_1px_rgba(52,211,153,0.4)]"
                : "border-white/15 bg-white/5 text-slate-200 hover:border-white/30"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">Annual</span>
              <span className="rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
                Save 50%
              </span>
            </div>
            <div className="mt-1 font-[Outfit] text-2xl font-semibold text-white">
              $299<span className="text-sm font-normal text-slate-300">/year</span>
            </div>
            <div className="mt-1 text-xs text-slate-300">$24.92/month billed annually after trial</div>
          </button>
        </div>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <button
            type="button"
            data-billing-gate-checkout="1"
            className="btn btn-primary min-w-[220px] justify-center disabled:cursor-not-allowed disabled:opacity-70"
            disabled={pending}
            onClick={() => void handleCheckoutStart()}
          >
            {pending ? "Redirecting..." : "Start 7-Day Free Trial"}
          </button>
          <button
            type="button"
            data-billing-gate-back="1"
            className="btn btn-secondary min-w-[220px] justify-center"
            disabled={pending}
            onClick={handleBackToReport}
          >
            Back to My Report
          </button>
        </div>
        <p data-billing-gate-footnote="1" className="mt-5 text-sm text-slate-300">
          {billingInterval === "year"
            ? "Auto-renews at $299/year ($24.92/month, save 50%) unless canceled before trial end."
            : "Auto-renews at $49.99/month unless canceled before trial end."}
        </p>
        {billingPortalEnabled ? (
          <p data-billing-gate-manage="1" className="mt-3 text-sm text-slate-300">
            Already subscribed? Update your card or plan: <ManageBillingButton variant="inline" source="billing_gate" />
          </p>
        ) : null}
        {error ? <p data-billing-gate-error="1" className="mt-4 text-sm font-medium text-white">{error}</p> : null}
      </div>
    </div>
  );
}
