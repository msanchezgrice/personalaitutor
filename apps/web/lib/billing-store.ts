import "server-only";

import { randomUUID } from "node:crypto";
import {
  claimMemoryConversionDelivery,
  claimMemoryUniqueFunnelEvent,
  findBillingPassByPaymentIntent,
  getBillingCheckoutSession,
  getBillingPasses,
  getBillingSubscription,
  markMemoryConversionDeliveryResult,
  revokeBillingPassByPaymentIntent,
  upsertBillingCheckoutSession,
  upsertBillingPass,
  type BillingCheckoutSessionRecord,
  type BillingCheckoutSessionStatus,
  type BillingConversionDeliveryProvider,
  type BillingConversionDeliveryStatus,
  type BillingPass,
  type BillingSubscription,
} from "@aitutor/shared";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

type PersistenceMode = "memory" | "supabase";

function persistenceMode(): PersistenceMode {
  const explicit = process.env.PERSISTENCE_MODE?.trim().toLowerCase();
  if (explicit === "memory" || explicit === "supabase") return explicit;
  const hasSupabaseCreds = Boolean(
    (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY),
  );
  return hasSupabaseCreds ? "supabase" : "memory";
}

type BillingPassRow = {
  id: string;
  learner_profile_id: string;
  plan_type: string;
  stripe_checkout_session_id: string;
  stripe_payment_intent_id: string | null;
  stripe_customer_id: string | null;
  stripe_price_id: string;
  status: string;
  purchased_at: string;
  pass_expires_at: string;
  revoked_at: string | null;
  revocation_reason: string | null;
  last_webhook_event_id: string | null;
  last_webhook_received_at: string | null;
  created_at: string;
  updated_at: string;
};

type BillingCheckoutSessionRow = {
  learner_profile_id: string;
  plan: string;
  stripe_checkout_session_id: string | null;
  stripe_checkout_url: string | null;
  idempotency_key: string;
  attempt_seq: number;
  status: string;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
};

type BillingConversionDeliveryRow = {
  event_id: string;
  provider: string;
  status: string;
  attempts: number;
  last_http_status: number | null;
  last_response: string | null;
  sent_at: string | null;
  created_at: string;
  updated_at: string;
};

function mapPassRow(row: BillingPassRow): BillingPass {
  return {
    id: row.id,
    userId: row.learner_profile_id,
    planType: "career_switch_90d",
    stripeCheckoutSessionId: row.stripe_checkout_session_id,
    stripePaymentIntentId: row.stripe_payment_intent_id ?? null,
    stripeCustomerId: row.stripe_customer_id ?? null,
    stripePriceId: row.stripe_price_id,
    status: row.status === "revoked" ? "revoked" : "active",
    purchasedAt: row.purchased_at,
    passExpiresAt: row.pass_expires_at,
    revokedAt: row.revoked_at ?? null,
    revocationReason: row.revocation_reason ?? null,
    lastWebhookEventId: row.last_webhook_event_id ?? null,
    lastWebhookReceivedAt: row.last_webhook_received_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapCheckoutSessionRow(row: BillingCheckoutSessionRow): BillingCheckoutSessionRecord {
  const status: BillingCheckoutSessionStatus =
    row.status === "creating" || row.status === "open" || row.status === "completed" || row.status === "expired"
      ? row.status
      : "expired";
  return {
    userId: row.learner_profile_id,
    plan: row.plan,
    stripeCheckoutSessionId: row.stripe_checkout_session_id ?? null,
    stripeCheckoutUrl: row.stripe_checkout_url ?? null,
    idempotencyKey: row.idempotency_key,
    attemptSeq: Number(row.attempt_seq) || 1,
    status,
    expiresAt: row.expires_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const PASS_SELECT_COLUMNS =
  "id,learner_profile_id,plan_type,stripe_checkout_session_id,stripe_payment_intent_id,stripe_customer_id,stripe_price_id,status,purchased_at,pass_expires_at,revoked_at,revocation_reason,last_webhook_event_id,last_webhook_received_at,created_at,updated_at";

const CHECKOUT_SESSION_SELECT_COLUMNS =
  "learner_profile_id,plan,stripe_checkout_session_id,stripe_checkout_url,idempotency_key,attempt_seq,status,expires_at,created_at,updated_at";

export async function getRawSubscriptionRecord(userId: string): Promise<BillingSubscription | null> {
  if (persistenceMode() === "memory") {
    return getBillingSubscription(userId);
  }
  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from("billing_subscriptions")
    .select(
      "learner_profile_id,stripe_subscription_id,stripe_customer_id,stripe_price_id,status,plan_type,stripe_checkout_session_id,stripe_payment_intent_id,trial_ends_at,current_period_ends_at,pass_expires_at,cancel_at_period_end,last_webhook_event_id,last_webhook_received_at,created_at,updated_at",
    )
    .eq("learner_profile_id", userId)
    .maybeSingle();
  if (error || !data) return null;
  return {
    userId: String(data.learner_profile_id),
    stripeCustomerId: data.stripe_customer_id ? String(data.stripe_customer_id) : null,
    stripeSubscriptionId: String(data.stripe_subscription_id),
    stripePriceId: String(data.stripe_price_id),
    status: data.status as BillingSubscription["status"],
    planType: data.plan_type === "career_switch_90d" ? "career_switch_90d" : "subscription",
    stripeCheckoutSessionId: data.stripe_checkout_session_id ? String(data.stripe_checkout_session_id) : null,
    stripePaymentIntentId: data.stripe_payment_intent_id ? String(data.stripe_payment_intent_id) : null,
    trialEndsAt: data.trial_ends_at ? String(data.trial_ends_at) : null,
    currentPeriodEndsAt: data.current_period_ends_at ? String(data.current_period_ends_at) : null,
    passExpiresAt: data.pass_expires_at ? String(data.pass_expires_at) : null,
    cancelAtPeriodEnd: Boolean(data.cancel_at_period_end),
    lastWebhookEventId: data.last_webhook_event_id ? String(data.last_webhook_event_id) : null,
    lastWebhookReceivedAt: data.last_webhook_received_at ? String(data.last_webhook_received_at) : null,
    createdAt: String(data.created_at),
    updatedAt: String(data.updated_at),
  };
}

export async function listBillingPasses(userId: string): Promise<BillingPass[]> {
  if (persistenceMode() === "memory") {
    return getBillingPasses(userId);
  }
  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from("billing_passes")
    .select(PASS_SELECT_COLUMNS)
    .eq("learner_profile_id", userId)
    .order("pass_expires_at", { ascending: false });
  if (error) {
    throw new Error(`BILLING_PASSES_LIST_FAILED:${error.message}`);
  }
  return ((data ?? []) as BillingPassRow[]).map(mapPassRow);
}

export async function findPassByPaymentIntent(paymentIntentId: string): Promise<BillingPass | null> {
  const normalized = paymentIntentId.trim();
  if (!normalized) return null;
  if (persistenceMode() === "memory") {
    return findBillingPassByPaymentIntent(normalized);
  }
  const supabase = getSupabaseAdminClient();
  const { data: passRow, error } = await supabase
    .from("billing_passes")
    .select(PASS_SELECT_COLUMNS)
    .eq("stripe_payment_intent_id", normalized)
    .maybeSingle();
  if (error) {
    throw new Error(`BILLING_PASS_LOOKUP_FAILED:${error.message}`);
  }
  if (passRow) {
    return mapPassRow(passRow as BillingPassRow);
  }

  // Fallback for any legacy pass stored directly on billing_subscriptions.
  const { data: legacyRow } = await supabase
    .from("billing_subscriptions")
    .select(
      "learner_profile_id,stripe_subscription_id,stripe_customer_id,stripe_price_id,status,plan_type,stripe_checkout_session_id,stripe_payment_intent_id,pass_expires_at,last_webhook_event_id,last_webhook_received_at,created_at,updated_at",
    )
    .eq("stripe_payment_intent_id", normalized)
    .eq("plan_type", "career_switch_90d")
    .maybeSingle();
  if (!legacyRow) return null;
  return {
    userId: String(legacyRow.learner_profile_id),
    planType: "career_switch_90d",
    stripeCheckoutSessionId: String(legacyRow.stripe_checkout_session_id || legacyRow.stripe_subscription_id),
    stripePaymentIntentId: normalized,
    stripeCustomerId: legacyRow.stripe_customer_id ? String(legacyRow.stripe_customer_id) : null,
    stripePriceId: String(legacyRow.stripe_price_id || ""),
    status: legacyRow.status === "canceled" ? "revoked" : "active",
    purchasedAt: String(legacyRow.created_at),
    passExpiresAt: String(legacyRow.pass_expires_at || legacyRow.updated_at),
    lastWebhookEventId: legacyRow.last_webhook_event_id ? String(legacyRow.last_webhook_event_id) : null,
    lastWebhookReceivedAt: legacyRow.last_webhook_received_at ? String(legacyRow.last_webhook_received_at) : null,
    createdAt: String(legacyRow.created_at),
    updatedAt: String(legacyRow.updated_at),
  };
}

export async function upsertBillingPassRecord(input: {
  userId: string;
  stripeCheckoutSessionId: string;
  stripePaymentIntentId?: string | null;
  stripeCustomerId: string | null;
  stripePriceId: string;
  purchasedAt: string;
  passExpiresAt: string;
  lastWebhookEventId?: string | null;
  lastWebhookReceivedAt?: string | null;
}): Promise<BillingPass> {
  if (persistenceMode() === "memory") {
    return upsertBillingPass(input);
  }
  const supabase = getSupabaseAdminClient();
  const now = new Date().toISOString();

  if (input.stripeCustomerId) {
    await supabase
      .from("learner_profiles")
      .update({
        stripe_customer_id: input.stripeCustomerId,
        updated_at: now,
      })
      .eq("id", input.userId);
  }

  const { data: existing } = await supabase
    .from("billing_passes")
    .select(PASS_SELECT_COLUMNS)
    .eq("stripe_checkout_session_id", input.stripeCheckoutSessionId)
    .maybeSingle();

  if (existing) {
    const existingMapped = mapPassRow(existing as BillingPassRow);
    // Preserve revoked state on webhook/success replay.
    const nextStatus = existingMapped.status === "revoked" ? "revoked" : "active";
    const { data: updated, error } = await supabase
      .from("billing_passes")
      .update({
        stripe_payment_intent_id: input.stripePaymentIntentId ?? existingMapped.stripePaymentIntentId,
        stripe_customer_id: input.stripeCustomerId ?? existingMapped.stripeCustomerId,
        stripe_price_id: input.stripePriceId || existingMapped.stripePriceId,
        status: nextStatus,
        purchased_at: input.purchasedAt || existingMapped.purchasedAt,
        pass_expires_at: nextStatus === "revoked" ? existingMapped.passExpiresAt : input.passExpiresAt,
        last_webhook_event_id: input.lastWebhookEventId ?? existingMapped.lastWebhookEventId,
        last_webhook_received_at: input.lastWebhookReceivedAt ?? existingMapped.lastWebhookReceivedAt,
        updated_at: now,
      })
      .eq("id", existingMapped.id!)
      .select(PASS_SELECT_COLUMNS)
      .single();
    if (error || !updated) {
      throw new Error(`BILLING_PASS_UPDATE_FAILED:${error?.message ?? "UNKNOWN"}`);
    }
    return mapPassRow(updated as BillingPassRow);
  }

  const { data: inserted, error } = await supabase
    .from("billing_passes")
    .insert({
      id: randomUUID(),
      learner_profile_id: input.userId,
      plan_type: "career_switch_90d",
      stripe_checkout_session_id: input.stripeCheckoutSessionId,
      stripe_payment_intent_id: input.stripePaymentIntentId ?? null,
      stripe_customer_id: input.stripeCustomerId,
      stripe_price_id: input.stripePriceId,
      status: "active",
      purchased_at: input.purchasedAt,
      pass_expires_at: input.passExpiresAt,
      last_webhook_event_id: input.lastWebhookEventId ?? null,
      last_webhook_received_at: input.lastWebhookReceivedAt ?? null,
      created_at: now,
      updated_at: now,
    })
    .select(PASS_SELECT_COLUMNS)
    .single();

  if (error || !inserted) {
    if (error?.code === "23505") {
      const { data: raced } = await supabase
        .from("billing_passes")
        .select(PASS_SELECT_COLUMNS)
        .eq("stripe_checkout_session_id", input.stripeCheckoutSessionId)
        .maybeSingle();
      if (raced) return mapPassRow(raced as BillingPassRow);
    }
    throw new Error(`BILLING_PASS_INSERT_FAILED:${error?.message ?? "UNKNOWN"}`);
  }

  return mapPassRow(inserted as BillingPassRow);
}

export async function revokePassByPaymentIntent(input: {
  paymentIntentId: string;
  reason: string;
  revokedAt?: string;
  lastWebhookEventId?: string | null;
}): Promise<BillingPass | null> {
  const normalized = input.paymentIntentId.trim();
  if (!normalized) return null;
  const revokedAt = input.revokedAt || new Date().toISOString();

  if (persistenceMode() === "memory") {
    return revokeBillingPassByPaymentIntent({
      paymentIntentId: normalized,
      reason: input.reason,
      revokedAt,
      lastWebhookEventId: input.lastWebhookEventId ?? null,
    });
  }

  const supabase = getSupabaseAdminClient();
  const { data: existing } = await supabase
    .from("billing_passes")
    .select(PASS_SELECT_COLUMNS)
    .eq("stripe_payment_intent_id", normalized)
    .maybeSingle();

  let revokedPass: BillingPass | null = null;
  if (existing) {
    const existingExpiryMs = Date.parse(String(existing.pass_expires_at));
    const revokedMs = Date.parse(revokedAt);
    const nextExpiresAt =
      Number.isFinite(existingExpiryMs) && Number.isFinite(revokedMs) && existingExpiryMs < revokedMs
        ? String(existing.pass_expires_at)
        : revokedAt;
    const { data: updated, error } = await supabase
      .from("billing_passes")
      .update({
        status: "revoked",
        pass_expires_at: nextExpiresAt,
        revoked_at: revokedAt,
        revocation_reason: input.reason,
        last_webhook_event_id: input.lastWebhookEventId ?? existing.last_webhook_event_id ?? null,
        last_webhook_received_at: revokedAt,
        updated_at: new Date().toISOString(),
      })
      .eq("id", String(existing.id))
      .select(PASS_SELECT_COLUMNS)
      .single();
    if (error || !updated) {
      throw new Error(`BILLING_PASS_REVOKE_FAILED:${error?.message ?? "UNKNOWN"}`);
    }
    revokedPass = mapPassRow(updated as BillingPassRow);
  }

  // Also revoke any legacy pass stored in billing_subscriptions.
  const { data: legacyUpdated } = await supabase
    .from("billing_subscriptions")
    .update({
      status: "canceled",
      pass_expires_at: revokedAt,
      current_period_ends_at: revokedAt,
      last_webhook_event_id: input.lastWebhookEventId ?? null,
      last_webhook_received_at: revokedAt,
      updated_at: new Date().toISOString(),
    })
    .eq("stripe_payment_intent_id", normalized)
    .eq("plan_type", "career_switch_90d")
    .select(
      "learner_profile_id,stripe_subscription_id,stripe_customer_id,stripe_price_id,status,plan_type,stripe_checkout_session_id,stripe_payment_intent_id,pass_expires_at,last_webhook_event_id,last_webhook_received_at,created_at,updated_at",
    )
    .maybeSingle();

  if (!revokedPass && legacyUpdated) {
    revokedPass = {
      userId: String(legacyUpdated.learner_profile_id),
      planType: "career_switch_90d",
      stripeCheckoutSessionId: String(legacyUpdated.stripe_checkout_session_id || legacyUpdated.stripe_subscription_id),
      stripePaymentIntentId: normalized,
      stripeCustomerId: legacyUpdated.stripe_customer_id ? String(legacyUpdated.stripe_customer_id) : null,
      stripePriceId: String(legacyUpdated.stripe_price_id || ""),
      status: "revoked",
      purchasedAt: String(legacyUpdated.created_at),
      passExpiresAt: revokedAt,
      revokedAt,
      revocationReason: input.reason,
      lastWebhookEventId: input.lastWebhookEventId ?? null,
      lastWebhookReceivedAt: revokedAt,
      createdAt: String(legacyUpdated.created_at),
      updatedAt: String(legacyUpdated.updated_at),
    };
  }

  return revokedPass;
}

const CREATING_STALE_MS = 15_000;

export type CheckoutAttemptClaimResult =
  | { kind: "claimed"; record: BillingCheckoutSessionRecord }
  | { kind: "open"; record: BillingCheckoutSessionRecord }
  | { kind: "creating"; record: BillingCheckoutSessionRecord };

export function buildCheckoutIdempotencyKey(userId: string, plan: string, attemptSeq: number) {
  return `chk_${plan}_${userId}_v${attemptSeq}`.slice(0, 255);
}

export async function readBillingCheckoutSessionRecord(userId: string): Promise<BillingCheckoutSessionRecord | null> {
  if (persistenceMode() === "memory") {
    return getBillingCheckoutSession(userId);
  }
  const supabase = getSupabaseAdminClient();
  const { data } = await supabase
    .from("billing_checkout_sessions")
    .select(CHECKOUT_SESSION_SELECT_COLUMNS)
    .eq("learner_profile_id", userId)
    .maybeSingle();
  return data ? mapCheckoutSessionRow(data as BillingCheckoutSessionRow) : null;
}

export async function claimCheckoutSessionAttempt(input: {
  userId: string;
  plan: string;
  forceNewAttempt?: boolean;
}): Promise<CheckoutAttemptClaimResult> {
  const nowMs = Date.now();
  const nowIsoStr = new Date(nowMs).toISOString();

  if (persistenceMode() === "memory") {
    const existing = getBillingCheckoutSession(input.userId);
    if (!existing) {
      const attemptSeq = 1;
      const record = upsertBillingCheckoutSession({
        userId: input.userId,
        plan: input.plan,
        stripeCheckoutSessionId: null,
        stripeCheckoutUrl: null,
        idempotencyKey: buildCheckoutIdempotencyKey(input.userId, input.plan, attemptSeq),
        attemptSeq,
        status: "creating",
        expiresAt: null,
        createdAt: nowIsoStr,
        updatedAt: nowIsoStr,
      });
      return { kind: "claimed", record };
    }
    if (!input.forceNewAttempt && existing.status === "open") {
      return { kind: "open", record: existing };
    }
    if (!input.forceNewAttempt && existing.status === "creating") {
      const updatedMs = Date.parse(existing.updatedAt);
      if (Number.isFinite(updatedMs) && nowMs - updatedMs < CREATING_STALE_MS) {
        return { kind: "creating", record: existing };
      }
    }
    const nextSeq = existing.attemptSeq + 1;
    const record = upsertBillingCheckoutSession({
      userId: input.userId,
      plan: input.plan,
      stripeCheckoutSessionId: null,
      stripeCheckoutUrl: null,
      idempotencyKey: buildCheckoutIdempotencyKey(input.userId, input.plan, nextSeq),
      attemptSeq: nextSeq,
      status: "creating",
      expiresAt: null,
      updatedAt: nowIsoStr,
    });
    return { kind: "claimed", record };
  }

  const supabase = getSupabaseAdminClient();
  const existing = await readBillingCheckoutSessionRecord(input.userId);
  if (!existing) {
    const attemptSeq = 1;
    const idempotencyKey = buildCheckoutIdempotencyKey(input.userId, input.plan, attemptSeq);
    const { data: inserted, error } = await supabase
      .from("billing_checkout_sessions")
      .insert({
        learner_profile_id: input.userId,
        plan: input.plan,
        stripe_checkout_session_id: null,
        stripe_checkout_url: null,
        idempotency_key: idempotencyKey,
        attempt_seq: attemptSeq,
        status: "creating",
        expires_at: null,
        created_at: nowIsoStr,
        updated_at: nowIsoStr,
      })
      .select(CHECKOUT_SESSION_SELECT_COLUMNS)
      .single();
    if (!error && inserted) {
      return { kind: "claimed", record: mapCheckoutSessionRow(inserted as BillingCheckoutSessionRow) };
    }
    const raced = await readBillingCheckoutSessionRecord(input.userId);
    if (raced?.status === "open") return { kind: "open", record: raced };
    if (raced) return { kind: "creating", record: raced };
    throw new Error(`CHECKOUT_SESSION_CLAIM_FAILED:${error?.message ?? "UNKNOWN"}`);
  }

  if (!input.forceNewAttempt && existing.status === "open") {
    return { kind: "open", record: existing };
  }

  if (!input.forceNewAttempt && existing.status === "creating") {
    const updatedMs = Date.parse(existing.updatedAt);
    if (Number.isFinite(updatedMs) && nowMs - updatedMs < CREATING_STALE_MS) {
      return { kind: "creating", record: existing };
    }
  }

  const nextSeq = existing.attemptSeq + 1;
  const idempotencyKey = buildCheckoutIdempotencyKey(input.userId, input.plan, nextSeq);
  const { data: updated } = await supabase
    .from("billing_checkout_sessions")
    .update({
      plan: input.plan,
      stripe_checkout_session_id: null,
      stripe_checkout_url: null,
      idempotency_key: idempotencyKey,
      attempt_seq: nextSeq,
      status: "creating",
      expires_at: null,
      updated_at: nowIsoStr,
    })
    .eq("learner_profile_id", input.userId)
    .eq("attempt_seq", existing.attemptSeq)
    .select(CHECKOUT_SESSION_SELECT_COLUMNS)
    .maybeSingle();

  if (updated) {
    return { kind: "claimed", record: mapCheckoutSessionRow(updated as BillingCheckoutSessionRow) };
  }

  const latest = await readBillingCheckoutSessionRecord(input.userId);
  if (latest?.status === "open") return { kind: "open", record: latest };
  if (latest) return { kind: "creating", record: latest };
  throw new Error("CHECKOUT_SESSION_CLAIM_CONTENTION");
}

export async function saveCheckoutSessionOpen(input: {
  userId: string;
  plan: string;
  sessionId: string;
  url: string | null;
  expiresAt: string | null;
  idempotencyKey: string;
  attemptSeq: number;
}): Promise<BillingCheckoutSessionRecord> {
  const now = new Date().toISOString();
  if (persistenceMode() === "memory") {
    return upsertBillingCheckoutSession({
      userId: input.userId,
      plan: input.plan,
      stripeCheckoutSessionId: input.sessionId,
      stripeCheckoutUrl: input.url,
      idempotencyKey: input.idempotencyKey,
      attemptSeq: input.attemptSeq,
      status: "open",
      expiresAt: input.expiresAt,
      updatedAt: now,
    });
  }
  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from("billing_checkout_sessions")
    .upsert(
      {
        learner_profile_id: input.userId,
        plan: input.plan,
        stripe_checkout_session_id: input.sessionId,
        stripe_checkout_url: input.url,
        idempotency_key: input.idempotencyKey,
        attempt_seq: input.attemptSeq,
        status: "open",
        expires_at: input.expiresAt,
        updated_at: now,
      },
      { onConflict: "learner_profile_id" },
    )
    .select(CHECKOUT_SESSION_SELECT_COLUMNS)
    .single();
  if (error || !data) {
    throw new Error(`CHECKOUT_SESSION_SAVE_FAILED:${error?.message ?? "UNKNOWN"}`);
  }
  return mapCheckoutSessionRow(data as BillingCheckoutSessionRow);
}

export async function markCheckoutSessionStatus(input: {
  userId: string;
  status: Extract<BillingCheckoutSessionStatus, "completed" | "expired">;
  sessionId?: string | null;
}) {
  const now = new Date().toISOString();
  if (persistenceMode() === "memory") {
    const existing = getBillingCheckoutSession(input.userId);
    if (!existing) return;
    if (input.sessionId && existing.stripeCheckoutSessionId && existing.stripeCheckoutSessionId !== input.sessionId) {
      return;
    }
    upsertBillingCheckoutSession({
      ...existing,
      status: input.status,
      updatedAt: now,
    });
    return;
  }
  const supabase = getSupabaseAdminClient();
  let query = supabase
    .from("billing_checkout_sessions")
    .update({ status: input.status, updated_at: now })
    .eq("learner_profile_id", input.userId);
  if (input.sessionId) {
    query = query.eq("stripe_checkout_session_id", input.sessionId);
  }
  await query;
}

export async function claimUniqueBillingFunnelEvent(input: {
  eventKey: string;
  eventId: string;
  occurredAt: string;
  authUserId?: string | null;
  learnerProfileId: string;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  utmContent?: string | null;
  utmTerm?: string | null;
  firstUtmSource?: string | null;
  firstUtmMedium?: string | null;
  firstUtmCampaign?: string | null;
  firstUtmContent?: string | null;
  firstUtmTerm?: string | null;
  landingPath?: string | null;
  firstLandingPath?: string | null;
  referrer?: string | null;
  firstReferrer?: string | null;
  paidSource?: string | null;
  properties?: Record<string, unknown>;
}): Promise<{ won: boolean }> {
  if (persistenceMode() === "memory") {
    return { won: claimMemoryUniqueFunnelEvent(input.eventKey, input.eventId) };
  }
  const supabase = getSupabaseAdminClient();
  const { error } = await supabase.from("learner_funnel_events").insert({
    id: randomUUID(),
    event_id: input.eventId,
    event_key: input.eventKey,
    occurred_at: input.occurredAt,
    auth_user_id: input.authUserId ?? null,
    learner_profile_id: input.learnerProfileId,
    utm_source: input.utmSource ?? null,
    utm_medium: input.utmMedium ?? null,
    utm_campaign: input.utmCampaign ?? null,
    utm_content: input.utmContent ?? null,
    utm_term: input.utmTerm ?? null,
    first_utm_source: input.firstUtmSource ?? null,
    first_utm_medium: input.firstUtmMedium ?? null,
    first_utm_campaign: input.firstUtmCampaign ?? null,
    first_utm_content: input.firstUtmContent ?? null,
    first_utm_term: input.firstUtmTerm ?? null,
    landing_path: input.landingPath ?? null,
    first_landing_path: input.firstLandingPath ?? null,
    referrer: input.referrer ?? null,
    first_referrer: input.firstReferrer ?? null,
    paid_source: input.paidSource ?? null,
    properties: input.properties ?? {},
  });
  if (!error) return { won: true };
  if (error.code === "23505") return { won: false };
  throw new Error(`BILLING_FUNNEL_EVENT_CLAIM_FAILED:${error.message}`);
}

export async function claimBillingConversionDelivery(input: {
  eventId: string;
  provider: BillingConversionDeliveryProvider;
}): Promise<{ claimed: boolean; status: BillingConversionDeliveryStatus }> {
  if (persistenceMode() === "memory") {
    return claimMemoryConversionDelivery(input);
  }
  const supabase = getSupabaseAdminClient();
  const nowMs = Date.now();
  const nowIsoStr = new Date(nowMs).toISOString();

  const { error: insertErr } = await supabase.from("billing_conversion_deliveries").insert({
    event_id: input.eventId,
    provider: input.provider,
    status: "sending",
    attempts: 1,
    created_at: nowIsoStr,
    updated_at: nowIsoStr,
  });

  if (!insertErr) {
    return { claimed: true, status: "sending" };
  }
  if (insertErr.code !== "23505") {
    throw new Error(`CONVERSION_DELIVERY_CLAIM_FAILED:${insertErr.message}`);
  }

  const { data: existing, error: readErr } = await supabase
    .from("billing_conversion_deliveries")
    .select("event_id,provider,status,attempts,last_http_status,last_response,sent_at,created_at,updated_at")
    .eq("event_id", input.eventId)
    .eq("provider", input.provider)
    .maybeSingle();

  if (readErr || !existing) {
    throw new Error(`CONVERSION_DELIVERY_READ_FAILED:${readErr?.message ?? "NOT_FOUND"}`);
  }

  const row = existing as BillingConversionDeliveryRow;
  if (row.status === "sent") {
    return { claimed: false, status: "sent" };
  }

  const staleSending =
    row.status === "sending" && Number.isFinite(Date.parse(row.updated_at)) && nowMs - Date.parse(row.updated_at) >= 30_000;
  if (row.status !== "failed" && !staleSending) {
    return { claimed: false, status: "sending" };
  }

  const { data: claimedRetry } = await supabase
    .from("billing_conversion_deliveries")
    .update({
      status: "sending",
      attempts: (Number(row.attempts) || 1) + 1,
      updated_at: nowIsoStr,
    })
    .eq("event_id", input.eventId)
    .eq("provider", input.provider)
    .eq("status", row.status)
    .eq("updated_at", row.updated_at)
    .select("event_id")
    .maybeSingle();

  if (claimedRetry) {
    return { claimed: true, status: "sending" };
  }
  return { claimed: false, status: "sending" };
}

export async function markBillingConversionDeliveryResult(input: {
  eventId: string;
  provider: BillingConversionDeliveryProvider;
  status: Exclude<BillingConversionDeliveryStatus, "sending">;
  httpStatus?: number | null;
  responseText?: string | null;
}): Promise<void> {
  if (persistenceMode() === "memory") {
    markMemoryConversionDeliveryResult(input);
    return;
  }
  const supabase = getSupabaseAdminClient();
  const now = new Date().toISOString();
  await supabase
    .from("billing_conversion_deliveries")
    .update({
      status: input.status,
      last_http_status: input.httpStatus ?? null,
      last_response: input.responseText ? input.responseText.slice(0, 1000) : null,
      sent_at: input.status === "sent" ? now : null,
      updated_at: now,
    })
    .eq("event_id", input.eventId)
    .eq("provider", input.provider);
}
