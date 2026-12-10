import "server-only";

import { createHash } from "node:crypto";
import Stripe from "stripe";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { sendGa4MeasurementEvent } from "@/lib/ga4-server";
import { recordPersistedFunnelEvent } from "@/lib/funnel-events-server";
import { captureServerPosthogEvent } from "@/lib/posthog-server";
import { getSiteUrl } from "@/lib/site";

type RelayResult = {
  provider: "meta" | "google" | "ga4";
  delivered: boolean;
  status?: number;
  reason?: string;
};

type AcquisitionPoint = {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  utmTerm?: string;
  fbclid?: string;
  capturedAt?: string;
  referrer?: string;
  landingPath?: string;
  gclid?: string;
  msclkid?: string;
};

type RelayInput = {
  userId: string;
  profile: {
    id: string;
    contactEmail?: string | null;
    acquisition?: {
      first?: AcquisitionPoint;
      last?: AcquisitionPoint;
    };
  };
  invoice: Stripe.Invoice;
  subscription?: Stripe.Subscription | null;
};

const FIRST_PAID_INVOICE_EVENT_KEY = "billing_first_paid_invoice";
const PASS_PURCHASE_EVENT_KEY = "billing_pass_purchased";

function cleanText(value: string | null | undefined) {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  return normalized || null;
}

function uppercaseCurrency(value: string | null | undefined) {
  return cleanText(value)?.toUpperCase() ?? "USD";
}

function invoiceAmountPaid(invoice: Stripe.Invoice) {
  const amountPaid = Number(invoice.amount_paid ?? 0);
  if (!Number.isFinite(amountPaid) || amountPaid <= 0) return 0;
  return amountPaid / 100;
}

function invoiceOccurredAt(invoice: Stripe.Invoice) {
  const paidAt = Number(invoice.status_transitions?.paid_at ?? 0);
  if (Number.isFinite(paidAt) && paidAt > 0) {
    return new Date(paidAt * 1000).toISOString();
  }

  const created = Number(invoice.created ?? 0);
  if (Number.isFinite(created) && created > 0) {
    return new Date(created * 1000).toISOString();
  }

  return new Date().toISOString();
}

function invoiceSubscriptionRef(invoice: Stripe.Invoice) {
  return invoice.parent?.subscription_details?.subscription ?? null;
}

function invoiceSubscriptionId(invoice: Stripe.Invoice, subscription?: Stripe.Subscription | null) {
  const ref = invoiceSubscriptionRef(invoice);
  if (typeof ref === "string") {
    return cleanText(ref);
  }
  if (ref && typeof ref === "object" && typeof ref.id === "string") {
    return cleanText(ref.id);
  }
  if (subscription?.id) {
    return cleanText(subscription.id);
  }
  return null;
}

function isEligibleFirstPaidInvoice(invoice: Stripe.Invoice) {
  const amountPaid = Number(invoice.amount_paid ?? 0);
  return Boolean(
    (invoice.status === "paid" || Number(invoice.status_transitions?.paid_at ?? 0) > 0) &&
      Number.isFinite(amountPaid) &&
      amountPaid > 0,
  );
}

function normalizePaidSource(input: RelayInput["profile"]["acquisition"]) {
  const last = input?.last;
  const source = cleanText(last?.utmSource)?.toLowerCase() ?? "";

  if (source.includes("linkedin")) return "linkedin";
  if (source === "x" || source.includes("twitter")) return "x";
  if (source.includes("facebook") || source.includes("instagram") || source.includes("meta")) return "facebook";
  if (source.includes("google") || last?.gclid) return "google";
  if (source.includes("bing") || last?.msclkid) return "bing";
  return "unknown";
}

function sha256(value: string | null | undefined) {
  const normalized = cleanText(value)?.toLowerCase();
  if (!normalized) return null;
  return createHash("sha256").update(normalized).digest("hex");
}

async function hasRecordedFirstPaidInvoice(profileId: string) {
  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from("learner_funnel_events")
    .select("id")
    .eq("learner_profile_id", profileId)
    .eq("event_key", FIRST_PAID_INVOICE_EVENT_KEY)
    .limit(1);

  if (error) {
    throw new Error(`FIRST_PAID_INVOICE_LOOKUP_FAILED:${error.message}`);
  }

  return Boolean(data?.length);
}

function buildMetaFbc(acquisition: RelayInput["profile"]["acquisition"]): string | undefined {
  const point = acquisition?.last?.fbclid ? acquisition.last : acquisition?.first?.fbclid ? acquisition.first : null;
  const fbclid = cleanText(point?.fbclid);
  if (!fbclid) return undefined;
  if (fbclid.startsWith("fb.")) return fbclid;
  const parsedMs = point?.capturedAt ? Date.parse(point.capturedAt) : Number.NaN;
  const ts = Number.isFinite(parsedMs) && parsedMs > 0 ? Math.trunc(parsedMs) : Date.now();
  return `fb.1.${ts}.${fbclid}`;
}

function invoicePriceId(invoice: Stripe.Invoice, subscription?: Stripe.Subscription | null): string | undefined {
  const fromSub = cleanText(subscription?.items?.data?.[0]?.price?.id ?? null);
  if (fromSub) return fromSub;
  const linePrice = invoice.lines?.data?.[0]?.pricing?.price_details?.price;
  if (typeof linePrice === "string") return cleanText(linePrice) ?? undefined;
  return cleanText(linePrice?.id ?? null) ?? undefined;
}

async function relayMetaFirstPaidInvoice(input: RelayInput): Promise<RelayResult> {
  const pixelId = process.env.META_PIXEL_ID?.trim() || process.env.NEXT_PUBLIC_FB_PIXEL_ID?.trim();
  const token = process.env.META_CONVERSIONS_ACCESS_TOKEN?.trim();
  if (!pixelId || !token) {
    return { provider: "meta", delivered: false, reason: "MISSING_CONFIG" };
  }

  const value = invoiceAmountPaid(input.invoice);
  const currency = uppercaseCurrency(input.invoice.currency);
  const occurredAt = Math.floor(new Date(invoiceOccurredAt(input.invoice)).getTime() / 1000);
  const eventSourceUrl = `${getSiteUrl()}/dashboard?billing=invoice_paid`;
  const subscriptionId = invoiceSubscriptionId(input.invoice, input.subscription) ?? undefined;
  const priceId = invoicePriceId(input.invoice, input.subscription) ?? "career_builder";
  const billingReason = cleanText(input.invoice.billing_reason);
  const userData = {
    em: sha256(input.profile.contactEmail ?? null) ?? undefined,
    external_id: sha256(input.profile.id) ?? undefined,
    fbc: buildMetaFbc(input.profile.acquisition),
  };

  const body = {
    data: [
      {
        event_name: "Purchase",
        event_time: occurredAt,
        action_source: "website",
        event_id: `invoice_paid_${input.invoice.id}`,
        event_source_url: eventSourceUrl,
        custom_data: {
          value,
          currency,
          order_id: input.invoice.id,
          invoice_id: input.invoice.id,
          content_type: "product",
          content_ids: [priceId],
          billing_reason: billingReason,
          stripe_subscription_id: subscriptionId,
        },
        user_data: userData,
      },
      {
        event_name: "Subscribe",
        event_time: occurredAt,
        action_source: "website",
        event_id: `invoice_paid_subscribe_${input.invoice.id}`,
        event_source_url: eventSourceUrl,
        custom_data: {
          value,
          currency,
          predicted_ltv: value,
          order_id: input.invoice.id,
          invoice_id: input.invoice.id,
          content_type: "product",
          content_ids: [priceId],
          billing_reason: billingReason,
          stripe_subscription_id: subscriptionId,
        },
        user_data: userData,
      },
    ],
  };

  const res = await fetch(
    `https://graph.facebook.com/v19.0/${encodeURIComponent(pixelId)}/events?access_token=${encodeURIComponent(token)}`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    },
  );

  return {
    provider: "meta",
    delivered: res.ok,
    status: res.status,
    reason: res.ok ? undefined : "META_RELAY_FAILED",
  };
}

async function relayGa4FirstPaidInvoice(input: RelayInput): Promise<RelayResult> {
  const first = input.profile.acquisition?.first;
  const last = input.profile.acquisition?.last;
  const value = invoiceAmountPaid(input.invoice);
  const currency = uppercaseCurrency(input.invoice.currency);
  const subscriptionId = invoiceSubscriptionId(input.invoice, input.subscription) ?? undefined;
  const occurredMs = new Date(invoiceOccurredAt(input.invoice)).getTime();
  const timestampMicros = Number.isFinite(occurredMs) && occurredMs > 0 ? occurredMs * 1000 : undefined;
  const sharedParams = {
    value,
    currency,
    transaction_id: input.invoice.id,
    stripe_subscription_id: subscriptionId,
    utm_source: last?.utmSource ?? first?.utmSource ?? undefined,
    utm_medium: last?.utmMedium ?? first?.utmMedium ?? undefined,
    utm_campaign: last?.utmCampaign ?? first?.utmCampaign ?? undefined,
    utm_content: last?.utmContent ?? first?.utmContent ?? undefined,
    paid_source: normalizePaidSource(input.profile.acquisition),
  };

  const [purchaseRes, invoiceRes] = await Promise.all([
    sendGa4MeasurementEvent({
      name: "purchase",
      clientId: input.profile.id,
      timestampMicros,
      params: sharedParams,
    }),
    sendGa4MeasurementEvent({
      name: "billing_first_paid_invoice",
      clientId: input.profile.id,
      timestampMicros,
      params: sharedParams,
    }),
  ]);

  return {
    provider: "ga4",
    delivered: purchaseRes.delivered && invoiceRes.delivered,
    status: purchaseRes.status ?? invoiceRes.status,
    reason: purchaseRes.delivered && invoiceRes.delivered ? undefined : purchaseRes.reason ?? invoiceRes.reason,
  };
}

function normalizeGoogleAdsCustomerId(value: string | null | undefined) {
  const digits = String(value || "").replace(/\D+/g, "");
  return digits || null;
}

function formatGoogleAdsDateTime(isoString: string) {
  const date = new Date(isoString);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const seconds = String(date.getSeconds()).padStart(2, "0");
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const absoluteMinutes = Math.abs(offsetMinutes);
  const offsetHours = String(Math.floor(absoluteMinutes / 60)).padStart(2, "0");
  const offsetRemainderMinutes = String(absoluteMinutes % 60).padStart(2, "0");
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}${sign}${offsetHours}:${offsetRemainderMinutes}`;
}

async function relayGoogleFirstPaidInvoice(input: RelayInput): Promise<RelayResult> {
  const customerId = normalizeGoogleAdsCustomerId(process.env.GOOGLE_ADS_CUSTOMER_ID);
  const developerToken = process.env.GOOGLE_ADS_DEVELOPER_TOKEN?.trim();
  const clientId = process.env.GOOGLE_ADS_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_ADS_CLIENT_SECRET?.trim();
  const refreshToken = process.env.GOOGLE_ADS_REFRESH_TOKEN?.trim();
  const loginCustomerId = normalizeGoogleAdsCustomerId(process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID);
  const conversionAction = process.env.GOOGLE_ADS_INVOICE_PAID_CONVERSION_ACTION?.trim();
  const apiVersion = process.env.GOOGLE_ADS_API_VERSION?.trim() || "v22";
  const gclid =
    cleanText(input.profile.acquisition?.last?.gclid) ??
    cleanText(input.profile.acquisition?.first?.gclid);

  if (!customerId || !developerToken || !clientId || !clientSecret || !refreshToken || !conversionAction) {
    return { provider: "google", delivered: false, reason: "MISSING_CONFIG" };
  }

  if (!gclid) {
    return { provider: "google", delivered: false, reason: "MISSING_CLICK_ID" };
  }

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });

  if (!tokenRes.ok) {
    return {
      provider: "google",
      delivered: false,
      status: tokenRes.status,
      reason: "GOOGLE_TOKEN_FAILED",
    };
  }

  const tokenPayload = await tokenRes.json().catch(() => null) as { access_token?: string } | null;
  const accessToken = cleanText(tokenPayload?.access_token);
  if (!accessToken) {
    return {
      provider: "google",
      delivered: false,
      reason: "GOOGLE_TOKEN_MISSING",
    };
  }

  const occurredAt = invoiceOccurredAt(input.invoice);
  const value = invoiceAmountPaid(input.invoice);
  const uploadRes = await fetch(
    `https://googleads.googleapis.com/${encodeURIComponent(apiVersion)}/customers/${encodeURIComponent(customerId)}:uploadClickConversions`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${accessToken}`,
        "content-type": "application/json",
        "developer-token": developerToken,
        ...(loginCustomerId ? { "login-customer-id": loginCustomerId } : {}),
      },
      body: JSON.stringify({
        conversions: [
          {
            conversionAction: conversionAction,
            gclid,
            conversionDateTime: formatGoogleAdsDateTime(occurredAt),
            conversionValue: value,
            currencyCode: uppercaseCurrency(input.invoice.currency),
            orderId: input.invoice.id,
          },
        ],
        partialFailure: false,
        validateOnly: false,
      }),
    },
  );

  return {
    provider: "google",
    delivered: uploadRes.ok,
    status: uploadRes.status,
    reason: uploadRes.ok ? undefined : "GOOGLE_RELAY_FAILED",
  };
}

export async function relayFirstPaidInvoiceConversion(input: RelayInput) {
  if (!isEligibleFirstPaidInvoice(input.invoice)) {
    return {
      skipped: true as const,
      reason: "INVOICE_NOT_ELIGIBLE",
    };
  }

  if (await hasRecordedFirstPaidInvoice(input.profile.id)) {
    return {
      skipped: true as const,
      reason: "FIRST_PAID_INVOICE_ALREADY_RECORDED",
    };
  }

  const first = input.profile.acquisition?.first;
  const last = input.profile.acquisition?.last;
  const occurredAt = invoiceOccurredAt(input.invoice);
  const amountPaid = invoiceAmountPaid(input.invoice);
  const currency = uppercaseCurrency(input.invoice.currency);
  const subscriptionId = invoiceSubscriptionId(input.invoice, input.subscription);

  await recordPersistedFunnelEvent({
    eventKey: FIRST_PAID_INVOICE_EVENT_KEY,
    eventId: input.invoice.id,
    occurredAt,
    authUserId: input.userId === input.profile.id ? null : input.userId,
    learnerProfileId: input.profile.id,
    utmSource: last?.utmSource ?? first?.utmSource ?? null,
    utmMedium: last?.utmMedium ?? first?.utmMedium ?? null,
    utmCampaign: last?.utmCampaign ?? first?.utmCampaign ?? null,
    utmContent: last?.utmContent ?? first?.utmContent ?? null,
    utmTerm: last?.utmTerm ?? first?.utmTerm ?? null,
    firstUtmSource: first?.utmSource ?? null,
    firstUtmMedium: first?.utmMedium ?? null,
    firstUtmCampaign: first?.utmCampaign ?? null,
    firstUtmContent: first?.utmContent ?? null,
    firstUtmTerm: first?.utmTerm ?? null,
    landingPath: last?.landingPath ?? first?.landingPath ?? null,
    firstLandingPath: first?.landingPath ?? null,
    referrer: last?.referrer ?? first?.referrer ?? null,
    firstReferrer: first?.referrer ?? null,
    paidSource: normalizePaidSource(input.profile.acquisition),
    properties: {
      invoice_id: input.invoice.id,
      stripe_subscription_id: subscriptionId,
      amount_paid: amountPaid,
      currency,
      billing_reason: cleanText(input.invoice.billing_reason),
    },
  });

  const [meta, google, ga4] = await Promise.all([
    relayMetaFirstPaidInvoice(input),
    relayGoogleFirstPaidInvoice(input),
    relayGa4FirstPaidInvoice(input),
    captureServerPosthogEvent({
      event: FIRST_PAID_INVOICE_EVENT_KEY,
      distinctId: input.userId || input.profile.id,
      insertId: `first_paid_invoice_${input.invoice.id}`,
      timestamp: occurredAt,
      properties: {
        funnel: "acquisition_activation",
        learner_profile_id: input.profile.id,
        invoice_id: input.invoice.id,
        stripe_subscription_id: subscriptionId,
        revenue: amountPaid,
        value: amountPaid,
        currency,
        billing_reason: cleanText(input.invoice.billing_reason) ?? undefined,
        utm_source: last?.utmSource ?? first?.utmSource ?? undefined,
        utm_medium: last?.utmMedium ?? first?.utmMedium ?? undefined,
        utm_campaign: last?.utmCampaign ?? first?.utmCampaign ?? undefined,
        landing_path: last?.landingPath ?? first?.landingPath ?? undefined,
      },
    }),
  ]);

  return {
    skipped: false as const,
    relays: [meta, google, ga4],
  };
}

export type PaidPassRelayInput = {
  userId: string;
  profile: {
    id: string;
    contactEmail?: string | null;
    acquisition?: {
      first?: AcquisitionPoint;
      last?: AcquisitionPoint;
    };
  };
  session: {
    id: string;
    amountTotal: number | null | undefined;
    currency: string | null | undefined;
    paymentStatus: string | null | undefined;
    created?: number | null;
    paidAtUnix?: number | null;
    priceId?: string | null;
    paymentIntentId?: string | null;
  };
  plan?: string | null;
};

async function hasRecordedPassPurchase(eventId: string) {
  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from("learner_funnel_events")
    .select("id")
    .eq("event_key", PASS_PURCHASE_EVENT_KEY)
    .eq("event_id", eventId)
    .limit(1);

  if (error) {
    throw new Error(`PASS_PURCHASE_LOOKUP_FAILED:${error.message}`);
  }

  return Boolean(data?.length);
}

export async function relayPaidPassConversion(input: PaidPassRelayInput) {
  const amountCents = Number(input.session.amountTotal ?? 0);
  if (input.session.paymentStatus !== "paid" || !Number.isFinite(amountCents) || amountCents <= 0) {
    return {
      skipped: true as const,
      reason: "PASS_PAYMENT_NOT_ELIGIBLE",
    };
  }

  const eventId = `pass_purchase_${input.session.id}`;
  if (await hasRecordedPassPurchase(eventId)) {
    return {
      skipped: true as const,
      reason: "PASS_PURCHASE_ALREADY_RECORDED",
    };
  }

  const plan = cleanText(input.plan) ?? "career_switch_90d";
  const value = amountCents / 100;
  const currency = uppercaseCurrency(input.session.currency);
  const paidAtUnix =
    typeof input.session.paidAtUnix === "number" && Number.isFinite(input.session.paidAtUnix) && input.session.paidAtUnix > 0
      ? Math.trunc(input.session.paidAtUnix)
      : typeof input.session.created === "number" && Number.isFinite(input.session.created) && input.session.created > 0
        ? Math.trunc(input.session.created)
        : Math.floor(Date.now() / 1000);
  const occurredAt = new Date(paidAtUnix * 1000).toISOString();
  const first = input.profile.acquisition?.first;
  const last = input.profile.acquisition?.last;
  const paidSource = normalizePaidSource(input.profile.acquisition);

  await recordPersistedFunnelEvent({
    eventKey: PASS_PURCHASE_EVENT_KEY,
    eventId,
    occurredAt,
    authUserId: input.userId === input.profile.id ? null : input.userId,
    learnerProfileId: input.profile.id,
    utmSource: last?.utmSource ?? first?.utmSource ?? null,
    utmMedium: last?.utmMedium ?? first?.utmMedium ?? null,
    utmCampaign: last?.utmCampaign ?? first?.utmCampaign ?? null,
    utmContent: last?.utmContent ?? first?.utmContent ?? null,
    utmTerm: last?.utmTerm ?? first?.utmTerm ?? null,
    firstUtmSource: first?.utmSource ?? null,
    firstUtmMedium: first?.utmMedium ?? null,
    firstUtmCampaign: first?.utmCampaign ?? null,
    firstUtmContent: first?.utmContent ?? null,
    firstUtmTerm: first?.utmTerm ?? null,
    landingPath: last?.landingPath ?? first?.landingPath ?? null,
    firstLandingPath: first?.landingPath ?? null,
    referrer: last?.referrer ?? first?.referrer ?? null,
    firstReferrer: first?.referrer ?? null,
    paidSource,
    properties: {
      checkout_session_id: input.session.id,
      payment_intent_id: input.session.paymentIntentId ?? null,
      price_id: input.session.priceId ?? null,
      plan,
      amount_paid: value,
      currency,
    },
  });

  const relayMetaPass = async (): Promise<RelayResult> => {
    const pixelId = process.env.META_PIXEL_ID?.trim() || process.env.NEXT_PUBLIC_FB_PIXEL_ID?.trim();
    const token = process.env.META_CONVERSIONS_ACCESS_TOKEN?.trim();
    if (!pixelId || !token) {
      return { provider: "meta", delivered: false, reason: "MISSING_CONFIG" };
    }

    const contentIds = [plan, cleanText(input.session.priceId)].filter((v): v is string => Boolean(v));
    const body = {
      data: [
        {
          event_name: "Purchase",
          event_time: paidAtUnix,
          action_source: "website",
          event_id: eventId,
          event_source_url: `${getSiteUrl()}/dashboard?billing=success`,
          custom_data: {
            value,
            currency,
            order_id: input.session.id,
            content_type: "product",
            content_ids: contentIds,
            plan,
          },
          user_data: {
            em: sha256(input.profile.contactEmail ?? null) ?? undefined,
            external_id: sha256(input.profile.id) ?? undefined,
            fbc: buildMetaFbc(input.profile.acquisition),
          },
        },
      ],
    };

    const res = await fetch(
      `https://graph.facebook.com/v19.0/${encodeURIComponent(pixelId)}/events?access_token=${encodeURIComponent(token)}`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
      },
    );

    return {
      provider: "meta",
      delivered: res.ok,
      status: res.status,
      reason: res.ok ? undefined : "META_RELAY_FAILED",
    };
  };

  const relayGa4Pass = async (): Promise<RelayResult> => {
    const res = await sendGa4MeasurementEvent({
      name: "purchase",
      clientId: input.profile.id,
      timestampMicros: paidAtUnix * 1000 * 1000,
      params: {
        value,
        currency,
        transaction_id: input.session.id,
        plan,
        utm_source: last?.utmSource ?? first?.utmSource ?? undefined,
        utm_medium: last?.utmMedium ?? first?.utmMedium ?? undefined,
        utm_campaign: last?.utmCampaign ?? first?.utmCampaign ?? undefined,
        utm_content: last?.utmContent ?? first?.utmContent ?? undefined,
        paid_source: paidSource,
      },
    });
    return {
      provider: "ga4",
      delivered: res.delivered,
      status: res.status,
      reason: res.reason,
    };
  };

  const [meta, ga4] = await Promise.all([
    relayMetaPass(),
    relayGa4Pass(),
    captureServerPosthogEvent({
      event: PASS_PURCHASE_EVENT_KEY,
      distinctId: input.userId || input.profile.id,
      insertId: eventId,
      timestamp: occurredAt,
      properties: {
        funnel: "acquisition_activation",
        learner_profile_id: input.profile.id,
        checkout_session_id: input.session.id,
        payment_intent_id: input.session.paymentIntentId ?? undefined,
        plan,
        revenue: value,
        value,
        currency,
        utm_source: last?.utmSource ?? first?.utmSource ?? undefined,
        utm_medium: last?.utmMedium ?? first?.utmMedium ?? undefined,
        utm_campaign: last?.utmCampaign ?? first?.utmCampaign ?? undefined,
        landing_path: last?.landingPath ?? first?.landingPath ?? undefined,
      },
    }),
  ]);

  return {
    skipped: false as const,
    eventId,
    relays: [meta, ga4],
  };
}
