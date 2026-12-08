"use client";

import { useState } from "react";
import { LEGAL_CONTACT_EMAIL } from "@/components/legal/legal-types";
import { captureAnalyticsEvent } from "@/lib/analytics";

/**
 * "Manage billing": sends a learner who has a subscription record to the
 * Stripe billing portal (POST /api/billing/portal returns { url }). Used in
 * the dashboard header next to Sign Out, and on the billing gate for a
 * learner whose subscription is no longer active (for example past due).
 */

export const MANAGE_BILLING_LABEL = "Manage billing";
export const BILLING_PORTAL_EVENT = "billing_portal_opened";
export const BILLING_PORTAL_ERROR_TEXT = "We could not open your billing page.";

export type BillingPortalResult = { ok: true; url: string } | { ok: false; code: string };

type FetchLike = (input: string, init?: RequestInit) => Promise<Pick<Response, "ok" | "status" | "json">>;

/** Calls the portal route. Never throws. */
export async function requestBillingPortal(input: {
  returnTo: string;
  fetchImpl?: FetchLike;
}): Promise<BillingPortalResult> {
  const fetchImpl: FetchLike = input.fetchImpl ?? ((url, init) => fetch(url, init));
  try {
    const response = await fetchImpl("/api/billing/portal", {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ returnTo: input.returnTo }),
    });
    const payload = (await response.json().catch(() => null)) as
      | { url?: unknown; error?: { code?: unknown } }
      | null;
    const url = payload?.url;
    if (response.ok && typeof url === "string" && /^https:\/\//.test(url)) {
      return { ok: true, url };
    }
    const code = typeof payload?.error?.code === "string" ? payload.error.code : `HTTP_${response.status}`;
    return { ok: false, code };
  } catch {
    return { ok: false, code: "NETWORK_ERROR" };
  }
}

/**
 * Requests a portal session, records `billing_portal_opened` and sends the
 * browser to the portal. On failure it records nothing and returns the code.
 */
export async function openBillingPortal(input: {
  returnTo: string;
  source: string;
  fetchImpl?: FetchLike;
  navigate?: (url: string) => void;
  capture?: (event: string, properties: Record<string, string>) => unknown;
}): Promise<BillingPortalResult> {
  const result = await requestBillingPortal({ returnTo: input.returnTo, fetchImpl: input.fetchImpl });
  if (!result.ok) return result;
  (input.capture ?? captureAnalyticsEvent)(BILLING_PORTAL_EVENT, {
    source: input.source,
    return_to: input.returnTo,
  });
  (input.navigate ?? ((url: string) => window.location.assign(url)))(result.url);
  return result;
}

export type ManageBillingStatus = "idle" | "busy" | "error";
export type ManageBillingVariant = "header" | "inline";

/** Presentational part, kept separate so it renders on the server and in tests. */
export function ManageBillingView({
  status,
  variant,
  onOpen,
  onDismiss,
}: {
  status: ManageBillingStatus;
  variant: ManageBillingVariant;
  onOpen?: () => void;
  onDismiss?: () => void;
}) {
  const busy = status === "busy";
  const busyLabel = "Opening billing...";
  const button =
    variant === "header" ? (
      <button
        type="button"
        onClick={onOpen}
        disabled={busy}
        aria-busy={busy ? "true" : undefined}
        aria-label={busy ? busyLabel : MANAGE_BILLING_LABEL}
        data-manage-billing="1"
        data-agent-action="manage-billing"
        className="flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-black/30 px-3 text-xs font-medium text-gray-100 hover:bg-white/10 shadow-[0_6px_18px_rgba(0,0,0,0.25)] disabled:cursor-wait disabled:opacity-70"
      >
        <i className={busy ? "fa-solid fa-spinner fa-spin" : "fa-solid fa-credit-card"} aria-hidden="true"></i>
        <span className="hidden md:inline">{busy ? busyLabel : MANAGE_BILLING_LABEL}</span>
      </button>
    ) : (
      <button
        type="button"
        onClick={onOpen}
        disabled={busy}
        aria-busy={busy ? "true" : undefined}
        data-manage-billing="1"
        data-agent-action="manage-billing"
        className="font-medium text-emerald-300 underline underline-offset-2 hover:text-emerald-200 disabled:cursor-wait disabled:opacity-70"
      >
        {busy ? busyLabel : MANAGE_BILLING_LABEL}
      </button>
    );

  const error =
    status === "error" ? (
      <div
        role="alert"
        data-billing-portal-error="1"
        className={
          variant === "header"
            ? "absolute right-0 top-full z-30 mt-2 w-72 rounded-xl border border-white/15 bg-[#0b1220] p-3 text-left text-xs leading-5 text-gray-100 shadow-[0_12px_30px_rgba(0,0,0,0.45)]"
            : "mt-2 text-sm text-slate-200"
        }
      >
        {BILLING_PORTAL_ERROR_TEXT}{" "}
        <button
          type="button"
          onClick={onOpen}
          data-billing-portal-retry="1"
          className="font-medium text-emerald-300 underline underline-offset-2 hover:text-emerald-200"
        >
          Try again
        </button>{" "}
        or email{" "}
        <a href={`mailto:${LEGAL_CONTACT_EMAIL}`} className="text-emerald-300 underline underline-offset-2">
          {LEGAL_CONTACT_EMAIL}
        </a>
        .
        {variant === "header" && onDismiss ? (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Close"
            className="absolute right-2 top-2 text-gray-400 hover:text-white"
          >
            <i className="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        ) : null}
      </div>
    ) : null;

  return (
    <span className={variant === "header" ? "relative inline-flex" : "inline"} data-manage-billing-root={variant}>
      {button}
      {error}
    </span>
  );
}

export function ManageBillingButton({ variant, source }: { variant: ManageBillingVariant; source: string }) {
  const [status, setStatus] = useState<ManageBillingStatus>("idle");

  async function handleOpen() {
    if (status === "busy") return;
    setStatus("busy");
    const returnTo = `${window.location.pathname}${window.location.search}`;
    const result = await openBillingPortal({ returnTo, source });
    // On success the browser is leaving for Stripe; stay busy until it does.
    if (!result.ok) setStatus("error");
  }

  return (
    <ManageBillingView
      status={status}
      variant={variant}
      onOpen={() => void handleOpen()}
      onDismiss={() => setStatus("idle")}
    />
  );
}
