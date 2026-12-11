import { appendLifecycleEmailTracking } from "./email-tracking";
import { type BillingCheckoutReminderKey } from "./email-campaigns";

type BillingCheckoutReminderTemplate = {
  subject: string;
  previewText: string;
  html: string;
  text: string;
};

function escapeHtml(input: string) {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeDashboardReturnTo(value: string | null | undefined) {
  const normalized = String(value || "").trim();
  if (!normalized.startsWith("/dashboard") || normalized.startsWith("//")) {
    return "/dashboard";
  }
  return normalized || "/dashboard";
}

function normalizeBaseUrl(input: string) {
  return input.replace(/\/+$/, "");
}

function firstName(value: string | null | undefined) {
  const normalized = String(value || "").trim();
  return normalized ? normalized.split(/\s+/)[0] || "there" : "there";
}

function renderEmail(input: {
  eyebrow: string;
  title: string;
  paragraphs: string[];
  ctaLabel: string;
  ctaUrl: string;
  footer: string;
}) {
  const htmlParagraphs = input.paragraphs
    .filter(Boolean)
    .map((paragraph) => `<p style="margin:0 0 16px;">${escapeHtml(paragraph)}</p>`)
    .join("");

  const html = `
    <div style="margin:0;background:#f8fafc;padding:32px 16px;color:#0f172a;font-family:Arial,sans-serif;">
      <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:24px;padding:36px 32px;">
        <p style="margin:0 0 12px;font-size:12px;letter-spacing:0.16em;text-transform:uppercase;color:#10b981;">
          ${escapeHtml(input.eyebrow)}
        </p>
        <h1 style="margin:0 0 18px;font-size:32px;line-height:1.1;color:#0f172a;">
          ${escapeHtml(input.title)}
        </h1>
        <div style="font-size:16px;line-height:1.7;color:#334155;">
          ${htmlParagraphs}
        </div>
        <p style="margin:28px 0 0;">
          <a
            href="${escapeHtml(input.ctaUrl)}"
            style="display:inline-block;border-radius:999px;background:#10b981;padding:14px 20px;color:#ffffff;text-decoration:none;font-weight:700;"
          >
            ${escapeHtml(input.ctaLabel)}
          </a>
        </p>
        <p style="margin-top:24px;color:#64748b;">${escapeHtml(input.footer)}</p>
      </div>
    </div>
  `.trim();

  const text = [
    input.title,
    "",
    ...input.paragraphs,
    "",
    `${input.ctaLabel}: ${input.ctaUrl}`,
    "",
    input.footer,
  ].join("\n");

  return { html, text };
}

/** The brand every checkout reminder names, in its subject and body. */
export const BILLING_REMINDER_BRAND = "My AI Skill Tutor";

/** Plans a reminder can name. The retired annual plan is never one of them. */
export type BillingReminderPlan = "career_switch_90d" | "month";

export function resolveBillingReminderPlan(value: unknown): BillingReminderPlan | null {
  return value === "career_switch_90d" || value === "month" ? value : null;
}

export type BillingReminderPayload = {
  plan: BillingReminderPlan | null;
  trialDays: number | null;
  trafficType: "qa" | null;
};

/**
 * Reads what checkout start stored on the queued row. Rows queued before the
 * plan was stored read as `plan: null` and get neutral copy.
 */
export function readBillingReminderPayload(payload: unknown): BillingReminderPayload {
  const record = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
  const trialDays =
    typeof record.trialDays === "number" && Number.isFinite(record.trialDays) && record.trialDays >= 0
      ? Math.floor(record.trialDays)
      : null;
  return {
    plan: resolveBillingReminderPlan(record.plan),
    trialDays,
    trafficType: record.trafficType === "qa" ? "qa" : null,
  };
}

/** A reminder that could not go out on time is dropped rather than sent days late. */
export const BILLING_REMINDER_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export type BillingReminderSkipReason =
  | "qa_traffic"
  | "opted_out"
  | "already_paid"
  | "billing_lookup_failed"
  | "no_recipient"
  | "too_old";

export type BillingReminderDecision =
  | { send: true; plan: BillingReminderPlan | null; trialDays: number | null }
  | { send: false; reason: BillingReminderSkipReason };

/**
 * Send-time check for one queued reminder: test traffic, anyone who has paid
 * since (an active pass, or a trialing or active subscription), a failed
 * billing lookup (never risk emailing a payer), no address, or a stale row.
 */
export function decideBillingCheckoutReminderSend(input: {
  recipientEmail: string | null | undefined;
  payload: unknown;
  hasActivePass: boolean;
  subscriptionStatus: string | null | undefined;
  billingLookupFailed: boolean;
  /** Resend reported an unsubscribe, complaint or bounce for this learner (learner_email_events). */
  hasOptedOut?: boolean;
  createdAt: string | null | undefined;
  now?: string;
}): BillingReminderDecision {
  const payload = readBillingReminderPayload(input.payload);
  if (payload.trafficType === "qa") return { send: false, reason: "qa_traffic" };
  if (input.hasOptedOut) return { send: false, reason: "opted_out" };
  if (input.billingLookupFailed) return { send: false, reason: "billing_lookup_failed" };
  const status = String(input.subscriptionStatus || "").trim().toLowerCase();
  if (input.hasActivePass || status === "trialing" || status === "active") {
    return { send: false, reason: "already_paid" };
  }
  if (!input.recipientEmail?.trim()) return { send: false, reason: "no_recipient" };
  const createdMs = Date.parse(String(input.createdAt || ""));
  const nowMs = Date.parse(input.now || new Date().toISOString());
  if (Number.isFinite(createdMs) && Number.isFinite(nowMs) && nowMs - createdMs > BILLING_REMINDER_MAX_AGE_MS) {
    return { send: false, reason: "too_old" };
  }
  return { send: true, plan: payload.plan, trialDays: payload.trialDays };
}

/**
 * Link in a reminder: sign in, then land on the dashboard checkout gate. With a
 * known plan it carries `plan=` and `billing_resume=1`, so the checkout the
 * person left starts again. Without one (old rows) it opens the plan choice and
 * starts nothing.
 */
export function buildBillingCheckoutReminderResumeUrl(input: {
  baseUrl: string;
  returnTo?: string | null;
  deliveryId: string;
  campaignKey: BillingCheckoutReminderKey;
  plan?: BillingReminderPlan | null;
}) {
  const baseUrl = normalizeBaseUrl(input.baseUrl);
  const plan = resolveBillingReminderPlan(input.plan);
  const resumeUrl = new URL(`${baseUrl}/dashboard`);
  resumeUrl.searchParams.set("billing", "required");
  if (plan) {
    resumeUrl.searchParams.set("billing_resume", "1");
    resumeUrl.searchParams.set("plan", plan);
  }
  resumeUrl.searchParams.set("return_to", sanitizeDashboardReturnTo(input.returnTo));

  const trackedResumeUrl = appendLifecycleEmailTracking({
    url: resumeUrl.toString(),
    campaignKey: input.campaignKey,
    deliveryId: input.deliveryId,
    cta: "resume_trial",
  });

  const signInUrl = new URL(`${baseUrl}/sign-in`);
  signInUrl.searchParams.set("redirect_url", trackedResumeUrl);

  return appendLifecycleEmailTracking({
    url: signInUrl.toString(),
    campaignKey: input.campaignKey,
    deliveryId: input.deliveryId,
    cta: "resume_trial_sign_in",
  });
}

function template(input: {
  subject: string;
  previewText: string;
  eyebrow: string;
  title: string;
  paragraphs: string[];
  ctaLabel: string;
  ctaUrl: string;
  footer: string;
}): BillingCheckoutReminderTemplate {
  const rendered = renderEmail(input);
  return { subject: input.subject, previewText: input.previewText, html: rendered.html, text: rendered.text };
}

export function buildBillingCheckoutReminderEmail(input: {
  campaignKey: BillingCheckoutReminderKey;
  learnerName?: string | null;
  resumeUrl: string;
  /** From the queued row. Anything other than the two offered plans gets neutral copy. */
  plan?: BillingReminderPlan | null;
  /** Trial length the checkout offered (monthly only); 0 or unknown means no trial is promised. */
  trialDays?: number | null;
}): BillingCheckoutReminderTemplate {
  const brand = BILLING_REMINDER_BRAND;
  const name = firstName(input.learnerName);
  const early = input.campaignKey === "billing_checkout_reminder_1h";
  const plan = resolveBillingReminderPlan(input.plan);

  if (plan === "career_switch_90d") {
    return template({
      subject: early
        ? `Pick up where you left off: your 90-Day Career Switch at ${brand}`
        : `Your 90-Day Career Switch at ${brand} is still waiting`,
      previewText: "$99 one-time for 90 days. No subscription, no auto-renew.",
      eyebrow: "Checkout reminder",
      title: early ? `${name}, your 90-Day Career Switch is ready` : "Your 90-Day Career Switch is still waiting",
      paragraphs: [
        `You started checkout for the 90-Day Career Switch at ${brand} and did not finish.`,
        "It is $99 one-time for 90 days of full access: no subscription, no auto-renew, and a 7-day money-back guarantee.",
        early
          ? "After 90 days, your verified badges stay verifiable and your published portfolio site stays live read-only."
          : "This link takes you straight back to that checkout.",
      ],
      ctaLabel: "Return to your 90-Day Career Switch checkout",
      ctaUrl: input.resumeUrl,
      footer: `$99 one-time for 90 days · no auto-renew · 7-day money-back guarantee · ${brand}`,
    });
  }

  if (plan === "month") {
    const trialDays = typeof input.trialDays === "number" && input.trialDays > 0 ? Math.floor(input.trialDays) : 0;
    if (trialDays > 0) {
      return template({
        subject: early
          ? `Pick up where you left off with your ${brand} trial`
          : `Your ${brand} trial is still waiting`,
        previewText: `${trialDays}-day free trial, then $49.99/month.`,
        eyebrow: "Checkout reminder",
        title: early ? `${name}, your ${trialDays}-day trial is still ready` : "Your monthly plan is still waiting",
        paragraphs: [
          `You started checkout for the monthly plan at ${brand} and did not finish.`,
          `It starts with a ${trialDays}-day free trial, then $49.99/month. Your card is needed today and is not charged until the trial ends; cancel before then and you pay nothing.`,
          "This link takes you straight back to that checkout.",
        ],
        ctaLabel: "Return to your checkout",
        ctaUrl: input.resumeUrl,
        footer: `$49.99/month after a ${trialDays}-day free trial · cancel any time · ${brand}`,
      });
    }
    return template({
      subject: early
        ? `Pick up where you left off with your ${brand} monthly plan`
        : `Your ${brand} monthly plan is still waiting`,
      previewText: "$49.99/month, cancel any time.",
      eyebrow: "Checkout reminder",
      title: early ? `${name}, your monthly plan is still ready` : "Your monthly plan is still waiting",
      paragraphs: [
        `You started checkout for the monthly plan at ${brand} and did not finish.`,
        "It is $49.99/month and you can cancel any time.",
        "This link takes you straight back to that checkout.",
      ],
      ctaLabel: "Return to your checkout",
      ctaUrl: input.resumeUrl,
      footer: `$49.99/month · cancel any time · ${brand}`,
    });
  }

  return template({
    subject: early ? `Pick up where you left off at ${brand}` : `Your ${brand} checkout is still waiting`,
    previewText: "Your dashboard is still there.",
    eyebrow: "Checkout reminder",
    title: early ? `${name}, you are one step away` : "Your checkout is still waiting",
    paragraphs: [
      `You started checkout at ${brand} and did not finish.`,
      "Your dashboard is still there. This link brings you back to choose your plan and finish.",
    ],
    ctaLabel: `Return to ${brand}`,
    ctaUrl: input.resumeUrl,
    footer: brand,
  });
}
