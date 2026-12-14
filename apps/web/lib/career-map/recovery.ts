import "server-only";
import {createHash} from "node:crypto";

import {
  CAREER_MAP_RECOVERY_CAMPAIGN_KEYS,
  CAREER_MAP_RECOVERY_LOOKBACK_HOURS,
  assertUnsubscribeSchemaReady,
  buildCareerMapRecoveryEmail,
  decideCareerMapRecoveryTouch,
  escapeLikePattern,
  isTestEmailAddress,
  isUnchangedStarterText,
  normalizeEmailAddress,
  recordUnsubscribeForAddress,
  resolveResendSender,
  type CareerMap,
  type CareerMapRecoveryTouch,
  type MarketingEmailPreparation,
} from "@aitutor/shared";
import { sendCampaignEmail, type SendEmailResult } from "@/lib/campaign-email";
import { getUnsubscribeStore, prepareWebMarketingEmail } from "@/lib/email-unsubscribe";
import { getSiteUrl } from "@/lib/site";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/**
 * Career Map follow-up sweep (cron GET /api/scheduler/career-map-recovery,
 * once a day). Only explicitly opted-in maps, one reminder at most. Schedule and copy: packages/shared/src/career-map-recovery.ts.
 *
 * Who: a completed map with a captured address, not linked to an account,
 * whose address belongs to no learner profile (so nobody who signed up or
 * paid: billing rows hang off profiles), that is not opted out (the shared
 * unsubscribe check), not test traffic (a test-pattern address, or a funnel
 * event for the map stamped traffic_type "qa") and not drawn from an
 * untouched starter sample (career_maps.input_text equals a starter chip).
 *
 * Never twice: each (map, touch) is claimed in career_map_recovery_emails
 * under a unique index before sending, then marked sent or failed with the
 * provider's reason; a failed touch is not retried. Resend also gets an
 * idempotency key per (map, touch). Per run: at most `limit` sends and one
 * email per address. Logs and summaries carry map ids, never addresses.
 */

export type CareerMapRecoveryCandidate = {
  id: string;
  token: string;
  /** Lower-cased. */
  email: string;
  capturedAt: string;
  inputText: string;
};

export type CareerMapRecoveryLedgerRow = {
  id: string;
  careerMapId: string | null;
  email: string;
  touchNumber: CareerMapRecoveryTouch;
  status: "sending" | "sent" | "failed";
  sentAt: string | null;
  createdAt: string;
};

export type CareerMapRecoveryDeps = {
  baseUrl: string;
  /** Throws when the tables or columns this needs are missing (migration not applied). */
  assertReady: () => Promise<void>;
  listCandidates: (sinceIso: string) => Promise<CareerMapRecoveryCandidate[]>;
  loadLedger: (input: { mapIds: string[]; emails: string[] }) => Promise<CareerMapRecoveryLedgerRow[]>;
  addressHasAccount: (email: string) => Promise<boolean>;
  mapHasQaTraffic: (mapId: string) => Promise<boolean>;
  loadMap: (mapId: string) => Promise<CareerMap | null>;
  prepareEmail: (input: { email: string }) => Promise<MarketingEmailPreparation>;
  claim: (input: {
    careerMapId: string;
    careerMapToken: string;
    email: string;
    touchNumber: CareerMapRecoveryTouch;
    campaignKey: string;
    subject: string;
    primaryTitle: string | null;
    emailCapturedAt: string;
    nowIso: string;
  }) => Promise<{ claimed: true; id: string } | { claimed: false }>;
  markSent: (input: { id: string; messageId: string | null; nowIso: string }) => Promise<void>;
  markFailed: (input: { id: string; errorCode: string; errorMessage: string | null; nowIso: string }) => Promise<void>;
  sendEmail: (input: {
    to: string;
    subject: string;
    html: string;
    text: string;
    headers?: Record<string, string>;
    idempotencyKey?: string;
  }) => Promise<SendEmailResult>;
};

export type CareerMapRecoverySummary =
  | {
      ok: true;
      evaluatedAt: string;
      candidates: number;
      sent: number;
      touch1Sent: number;
      touch2Sent: number;
      /** Not sent and why. Counts only. */
      skippedReasons: Record<string, number>;
      failed: Array<{ careerMapId: string; touch: CareerMapRecoveryTouch; errorCode: string }>;
      deliveries: Array<{ careerMapId: string; touch: CareerMapRecoveryTouch; messageId: string | null }>;
    }
  | { ok: false; evaluatedAt: string; errorCode: string; detail?: string };

export const CAREER_MAP_RECOVERY_DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;

function chunk<T>(items: T[], size: number) {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

function isCareerMapPayload(value: unknown): value is CareerMap {
  const candidate = value as Partial<CareerMap> | null;
  return Boolean(candidate && typeof candidate === "object" && candidate.primary && candidate.person);
}

// --- Supabase-backed deps ----------------------------------------------------------

async function assertReadyDb() {
  const supabase = getSupabaseAdminClient();
  await assertUnsubscribeSchemaReady(supabase);
  const ledger = await supabase.from("career_map_recovery_emails").select("id,career_map_id,touch_number,status,metadata").limit(1);
  if (ledger.error) throw new Error(`CAREER_MAP_RECOVERY_TABLE_NOT_READY:${ledger.error.message}`);
}

async function listCandidatesDb(sinceIso: string): Promise<CareerMapRecoveryCandidate[]> {
  const { data, error } = await getSupabaseAdminClient()
    .from("career_maps")
    .select("id,token,email,email_captured_at,input_text")
    .eq("status", "completed")
    .eq("practice_reminder", true)
    .not("email", "is", null)
    .is("learner_profile_id", null)
    .gte("email_captured_at", sinceIso)
    .order("email_captured_at", { ascending: false })
    .limit(1000);
  if (error) throw new Error(`CAREER_MAP_RECOVERY_LIST_FAILED:${error.message}`);
  return ((data ?? []) as Array<{ id: string; token: string; email: string | null; email_captured_at: string | null; input_text: string | null }>)
    .flatMap((row) => {
      const email = normalizeEmailAddress(row.email);
      if (!email || !row.email_captured_at || !row.token) return [];
      return [{ id: row.id, token: row.token, email, capturedAt: row.email_captured_at, inputText: row.input_text ?? "" }];
    });
}

async function loadLedgerDb(input: { mapIds: string[]; emails: string[] }): Promise<CareerMapRecoveryLedgerRow[]> {
  const supabase = getSupabaseAdminClient();
  const rows = new Map<string, CareerMapRecoveryLedgerRow>();
  const select = "id,career_map_id,email,touch_number,status,sent_at,created_at";
  const add = (data: unknown) => {
    for (const row of (data ?? []) as Array<{
      id: string;
      career_map_id: string | null;
      email: string;
      touch_number: number;
      status: string;
      sent_at: string | null;
      created_at: string;
    }>) {
      if ((row.touch_number !== 1 && row.touch_number !== 2) || !["sending", "sent", "failed"].includes(row.status)) continue;
      rows.set(row.id, {
        id: row.id,
        careerMapId: row.career_map_id,
        email: row.email,
        touchNumber: row.touch_number,
        status: row.status as CareerMapRecoveryLedgerRow["status"],
        sentAt: row.sent_at,
        createdAt: row.created_at,
      });
    }
  };
  for (const ids of chunk(input.mapIds, 100)) {
    const result = await supabase.from("career_map_recovery_emails").select(select).in("career_map_id", ids);
    if (result.error) throw new Error(`CAREER_MAP_RECOVERY_LEDGER_FAILED:${result.error.message}`);
    add(result.data);
  }
  for (const emails of chunk(input.emails, 100)) {
    const result = await supabase.from("career_map_recovery_emails").select(select).in("email", emails);
    if (result.error) throw new Error(`CAREER_MAP_RECOVERY_LEDGER_FAILED:${result.error.message}`);
    add(result.data);
  }
  return Array.from(rows.values());
}

async function addressHasAccountDb(email: string) {
  const { data, error } = await getSupabaseAdminClient()
    .from("learner_profiles")
    .select("id")
    .ilike("contact_email", escapeLikePattern(email))
    .limit(1);
  if (error) throw new Error(`CAREER_MAP_RECOVERY_PROFILE_LOOKUP_FAILED:${error.message}`);
  return ((data ?? []) as unknown[]).length > 0;
}

async function mapHasQaTrafficDb(mapId: string) {
  const { data, error } = await getSupabaseAdminClient()
    .from("learner_funnel_events")
    .select("id")
    .eq("properties->>career_map_id", mapId)
    .eq("properties->>traffic_type", "qa")
    .limit(1);
  if (error) throw new Error(`CAREER_MAP_RECOVERY_QA_LOOKUP_FAILED:${error.message}`);
  return ((data ?? []) as unknown[]).length > 0;
}

async function loadMapDb(mapId: string) {
  const { data, error } = await getSupabaseAdminClient().from("career_maps").select("map").eq("id", mapId).maybeSingle();
  if (error) throw new Error(`CAREER_MAP_RECOVERY_MAP_LOAD_FAILED:${error.message}`);
  const map = (data as { map?: unknown } | null)?.map;
  return isCareerMapPayload(map) ? map : null;
}

const claimDb: CareerMapRecoveryDeps["claim"] = async (input) => {
  const { data, error } = await getSupabaseAdminClient()
    .from("career_map_recovery_emails")
    .insert({
      email: input.email,
      touch_number: input.touchNumber,
      campaign_key: input.campaignKey,
      career_map_id: input.careerMapId,
      career_map_token: input.careerMapToken,
      primary_title: input.primaryTitle,
      email_captured_at: input.emailCapturedAt,
      status: "sending",
      subject: input.subject,
      provider: "resend",
      created_at: input.nowIso,
      updated_at: input.nowIso,
    })
    .select("id")
    .single();
  if (error) {
    // Either unique index (map + touch, or address + touch) already holds a claim.
    if (error.code === "23505") return { claimed: false };
    throw new Error(`CAREER_MAP_RECOVERY_CLAIM_FAILED:${error.message}`);
  }
  return { claimed: true, id: String((data as { id: string }).id) };
};

const markSentDb: CareerMapRecoveryDeps["markSent"] = async ({ id, messageId, nowIso }) => {
  const { error } = await getSupabaseAdminClient()
    .from("career_map_recovery_emails")
    .update({ status: "sent", provider_message_id: messageId, sent_at: nowIso, updated_at: nowIso })
    .eq("id", id);
  if (error) throw new Error(`CAREER_MAP_RECOVERY_MARK_SENT_FAILED:${error.message}`);
};

const markFailedDb: CareerMapRecoveryDeps["markFailed"] = async ({ id, errorCode, errorMessage, nowIso }) => {
  const { error } = await getSupabaseAdminClient()
    .from("career_map_recovery_emails")
    .update({ status: "failed", error_code: errorCode, error_message: errorMessage, updated_at: nowIso })
    .eq("id", id);
  if (error) throw new Error(`CAREER_MAP_RECOVERY_MARK_FAILED_FAILED:${error.message}`);
};

const sendEmailDefault: CareerMapRecoveryDeps["sendEmail"] = (input) => sendCampaignEmail(input);

// --- sweep -------------------------------------------------------------------------

export async function runCareerMapRecoverySweep(
  options: { now?: Date; limit?: number; deps?: Partial<CareerMapRecoveryDeps> } = {},
): Promise<CareerMapRecoverySummary> {
  const now = options.now ?? new Date();
  const nowMs = now.getTime();
  const evaluatedAt = now.toISOString();
  const limit = Math.min(Math.max(Math.floor(options.limit ?? CAREER_MAP_RECOVERY_DEFAULT_LIMIT), 1), MAX_LIMIT);

  // Fail closed on configuration: nothing is claimed or sent.
  if (!options.deps?.sendEmail) {
    if (!process.env.RESEND_API_KEY?.trim()) return { ok: false, evaluatedAt, errorCode: "RESEND_API_KEY_MISSING" };
    const sender = resolveResendSender();
    if (!sender.ok) return { ok: false, evaluatedAt, errorCode: sender.errorCode };
  }

  const deps: CareerMapRecoveryDeps = {
    baseUrl: getSiteUrl(),
    assertReady: assertReadyDb,
    listCandidates: listCandidatesDb,
    loadLedger: loadLedgerDb,
    addressHasAccount: addressHasAccountDb,
    mapHasQaTraffic: mapHasQaTrafficDb,
    loadMap: loadMapDb,
    prepareEmail: ({ email }) => prepareWebMarketingEmail({ email }),
    claim: claimDb,
    markSent: markSentDb,
    markFailed: markFailedDb,
    sendEmail: sendEmailDefault,
    ...Object.fromEntries(Object.entries(options.deps ?? {}).filter(([, value]) => value !== undefined)),
  };

  try {
    await deps.assertReady();
  } catch (error) {
    const detail = error instanceof Error ? error.message.slice(0, 200) : "unknown";
    console.error(`[career-map-recovery] not run: CAREER_MAP_RECOVERY_NOT_READY ${detail}`);
    return { ok: false, evaluatedAt, errorCode: "CAREER_MAP_RECOVERY_NOT_READY", detail };
  }

  const sinceIso = new Date(nowMs - CAREER_MAP_RECOVERY_LOOKBACK_HOURS * 60 * 60 * 1000).toISOString();
  const candidates = (await deps.listCandidates(sinceIso)).sort((a, b) => Date.parse(b.capturedAt) - Date.parse(a.capturedAt));
  const ledger = await deps.loadLedger({
    mapIds: candidates.map((entry) => entry.id),
    emails: Array.from(new Set(candidates.map((entry) => entry.email))),
  });

  const skippedReasons: Record<string, number> = {};
  const skip = (mapId: string, reason: string, log = false) => {
    skippedReasons[reason] = (skippedReasons[reason] ?? 0) + 1;
    if (log) console.warn(`[career-map-recovery] not_sent map=${mapId} reason=${reason}`);
  };
  const failed: Extract<CareerMapRecoverySummary, { ok: true }>["failed"] = [];
  const deliveries: Extract<CareerMapRecoverySummary, { ok: true }>["deliveries"] = [];
  const addressesThisRun = new Set<string>();
  let attempts = 0;
  let touch1Sent = 0;
  let touch2Sent = 0;

  for (const candidate of candidates) {
    if (isTestEmailAddress(candidate.email)) {
      skip(candidate.id, "test_traffic");
      continue;
    }
    if (isUnchangedStarterText(candidate.inputText)) {
      skip(candidate.id, "starter_unchanged");
      continue;
    }

    const mapRows = ledger.filter((row) => row.careerMapId === candidate.id);
    const addressRows = ledger.filter((row) => row.email === candidate.email && row.status !== "failed");
    const decision = decideCareerMapRecoveryTouch({
      capturedAt: candidate.capturedAt,
      nowMs,
      mapTouches: Object.fromEntries(mapRows.map((row) => [row.touchNumber, { status: row.status, sentAt: row.sentAt }])),
      addressTouchesSent: addressRows.map((row) => row.touchNumber),
      lastAddressSendAt:
        addressRows
          .map((row) => row.sentAt ?? row.createdAt)
          .sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null,
    });
    if (decision.touch === null) {
      skip(candidate.id, decision.reason);
      continue;
    }
    // One opt-in permits one reminder. Never enqueue the legacy sales follow-up.
    if (decision.touch === 2) { skip(candidate.id, "one_reminder_only"); continue; }
    const touch: CareerMapRecoveryTouch = decision.touch;

    if (addressesThisRun.has(candidate.email)) {
      skip(candidate.id, "address_cap");
      continue;
    }
    if (attempts >= limit) {
      skip(candidate.id, "run_cap");
      continue;
    }

    try {
      if (await deps.addressHasAccount(candidate.email)) {
        skip(candidate.id, "has_account");
        continue;
      }
      if (await deps.mapHasQaTraffic(candidate.id)) {
        skip(candidate.id, "test_traffic");
        continue;
      }
      const map = await deps.loadMap(candidate.id);
      if (!map) {
        skip(candidate.id, "map_missing", true);
        continue;
      }
      const prepared = await deps.prepareEmail({ email: candidate.email });
      if (!prepared.send) {
        const optedOut = prepared.reason === "unsubscribed" || prepared.reason === "provider_event";
        skip(candidate.id, prepared.reason, !optedOut);
        continue;
      }

      const email = buildCareerMapRecoveryEmail({
        touch,
        map,
        baseUrl: deps.baseUrl,
        mapToken: candidate.token,
        practiceRef:createHash("sha256").update(candidate.token).digest("hex").slice(0,24),
        unsubscribeUrl: prepared.unsubscribeUrl,
      });
      addressesThisRun.add(candidate.email);
      const claim = await deps.claim({
        careerMapId: candidate.id,
        careerMapToken: candidate.token,
        email: candidate.email,
        touchNumber: touch,
        campaignKey: CAREER_MAP_RECOVERY_CAMPAIGN_KEYS[touch],
        subject: email.subject,
        primaryTitle: email.primaryTitle,
        emailCapturedAt: candidate.capturedAt,
        nowIso: new Date().toISOString(),
      });
      if (!claim.claimed) {
        skip(candidate.id, "already_claimed");
        continue;
      }
      attempts += 1;

      const delivered = await deps.sendEmail({
        to: candidate.email,
        subject: email.subject,
        html: email.html,
        text: email.text,
        headers: prepared.headers,
        idempotencyKey: `career-map-recovery/${candidate.id}/${touch}`,
      });
      const finishedIso = new Date().toISOString();
      if (!delivered.ok) {
        await deps.markFailed({ id: claim.id, errorCode: delivered.errorCode, errorMessage: delivered.detail ?? null, nowIso: finishedIso });
        failed.push({ careerMapId: candidate.id, touch, errorCode: delivered.errorCode });
        console.warn(`[career-map-recovery] not_sent map=${candidate.id} touch=${touch} reason=${delivered.errorCode}`);
        continue;
      }
      await deps.markSent({ id: claim.id, messageId: delivered.messageId, nowIso: finishedIso });
      deliveries.push({ careerMapId: candidate.id, touch, messageId: delivered.messageId });
      if (touch === 1) touch1Sent += 1;
      else touch2Sent += 1;
    } catch (error) {
      const errorCode = error instanceof Error ? error.message.split(":")[0]!.slice(0, 80) : "CAREER_MAP_RECOVERY_FAILED";
      failed.push({ careerMapId: candidate.id, touch, errorCode });
      console.error(`[career-map-recovery] not_sent map=${candidate.id} touch=${touch} reason=${errorCode}`);
    }
  }

  return {
    ok: true,
    evaluatedAt,
    candidates: candidates.length,
    sent: touch1Sent + touch2Sent,
    touch1Sent,
    touch2Sent,
    skippedReasons,
    failed,
    deliveries,
  };
}

// --- Resend webhook: opt-outs from follow-up emails -----------------------------------

/**
 * Follow-up emails are not rows in learner_email_deliveries, so the Resend
 * webhook finds no delivery for them. This looks the message up in
 * career_map_recovery_emails instead and records an unsubscribe, complaint or
 * hard bounce in email_unsubscribes, which every marketing sender checks.
 * Soft (Transient) bounces change nothing.
 */
export async function recordCareerMapRecoveryOptOut(
  input: { providerMessageId: string; eventType: string; bounceType: string | null },
  deps: {
    findRecipientByMessageId?: (providerMessageId: string) => Promise<string | null>;
    recordOptOut?: (input: { email: string; source: string; reason: string | null }) => Promise<void>;
  } = {},
): Promise<"recorded" | "ignored" | "not_found"> {
  const eventType = input.eventType;
  if (eventType !== "unsubscribed" && eventType !== "complained" && eventType !== "bounced") return "ignored";
  if (eventType === "bounced" && (input.bounceType ?? "").toLowerCase() === "transient") return "ignored";

  const findRecipient =
    deps.findRecipientByMessageId ??
    (async (providerMessageId: string) => {
      const { data, error } = await getSupabaseAdminClient()
        .from("career_map_recovery_emails")
        .select("email")
        .eq("provider_message_id", providerMessageId)
        .limit(1)
        .maybeSingle();
      if (error) throw new Error(`CAREER_MAP_RECOVERY_LOOKUP_FAILED:${error.message}`);
      return (data as { email?: string } | null)?.email ?? null;
    });
  const recordOptOut =
    deps.recordOptOut ??
    (async (entry: { email: string; source: string; reason: string | null }) => {
      await recordUnsubscribeForAddress(getUnsubscribeStore(), entry);
    });

  const email = await findRecipient(input.providerMessageId);
  if (!email) return "not_found";
  await recordOptOut({ email, source: `resend_${eventType}`, reason: `career_map_recovery:${eventType}` });
  return "recorded";
}
