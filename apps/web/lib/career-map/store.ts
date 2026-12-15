import "server-only";
import { privateQuiz, type submittedOnboarding } from "@/lib/workspace-onboarding";
import type { PracticeExample } from "@/lib/first-project";
import type { z } from "zod";

import { cache } from "react";
import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { withoutRewordedLines, type CareerMap, type CareerMapRecord as BaseRecord, type CareerMapSource, type CareerMapStatus } from "@aitutor/shared";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/**
 * Persistence for career maps (table `public.career_maps`, migration
 * `supabase/migrations/20261126030000_add_career_map_and_proof_studio.sql`).
 *
 * Dual mode like `lib/anonymous-assessment.ts`: `memory` for tests and local
 * runs (PERSISTENCE_MODE=memory), `supabase` (service role) in production.
 * Maps are keyed by an unguessable token; the row never leaves the server
 * as-is. Public surfaces go through `toCareerMapView`.
 */

type PrivateOnboarding = {
  role?: string;
  years?: string;
  quiz?: ReturnType<typeof privateQuiz>;
  examples?: PracticeExample[];
};
type CareerMapRecord = BaseRecord & { onboarding?: PrivateOnboarding };

const TABLE = "career_maps";

type PersistenceMode = "memory" | "supabase";

function mode(): PersistenceMode {
  const explicit = process.env.PERSISTENCE_MODE?.toLowerCase();
  if (explicit === "supabase" || explicit === "memory") return explicit;
  if (explicit) {
    throw new Error("PERSISTENCE_MODE_INVALID");
  }
  const hasSupabaseCreds = Boolean(
    (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY),
  );
  if (hasSupabaseCreds) return "supabase";
  throw new Error("PERSISTENCE_MODE_REQUIRED");
}

export function generateCareerMapToken(): string {
  return randomBytes(24).toString("base64url");
}

/** Separate random owner secret stored only in the HttpOnly `mast_cm_owner` cookie. */
export function generateCareerMapOwnerKey(): string {
  return randomBytes(32).toString("base64url");
}

/** Deterministic SHA-256 hex digest of an owner key, stored on the map record instead of the raw secret. */
export function hashCareerMapOwnerKey(ownerKey: string): string {
  return createHash("sha256").update(ownerKey.trim()).digest("hex");
}

/**
 * How many owner keys the `mast_cm_owner` cookie keeps. Every new map adds
 * its key at the front; keeping a few older ones means a later failed attempt
 * does not orphan an earlier completed map. Four 43-character keys joined by
 * "." stay under the 200-character cookie cap that readers enforce.
 */
export const CAREER_MAP_OWNER_KEYS_MAX = 4;
const OWNER_KEY_SEPARATOR = ".";
const OWNER_KEY_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;

/** The owner keys held in a `mast_cm_owner` cookie value, newest first. */
export function parseCareerMapOwnerKeys(cookieValue: string | null | undefined): string[] {
  if (typeof cookieValue !== "string") return [];
  const keys: string[] = [];
  for (const part of cookieValue.split(OWNER_KEY_SEPARATOR)) {
    const key = part.trim();
    if (!key || keys.includes(key)) continue;
    // A single legacy value is kept as-is (it was one raw key).
    if (!OWNER_KEY_PATTERN.test(key) && cookieValue.includes(OWNER_KEY_SEPARATOR)) continue;
    keys.push(key);
    if (keys.length >= CAREER_MAP_OWNER_KEYS_MAX) break;
  }
  return keys;
}

/** The cookie value after adding a new owner key: newest first, at most CAREER_MAP_OWNER_KEYS_MAX keys. */
export function addCareerMapOwnerKey(cookieValue: string | null | undefined, ownerKey: string): string {
  const existing = parseCareerMapOwnerKeys(cookieValue).filter((key) => key !== ownerKey && OWNER_KEY_PATTERN.test(key));
  return [ownerKey, ...existing].slice(0, CAREER_MAP_OWNER_KEYS_MAX).join(OWNER_KEY_SEPARATOR);
}

function verifySingleOwnerKey(ownerKey: string, expectedHash: string): boolean {
  const actual = Buffer.from(hashCareerMapOwnerKey(ownerKey), "hex");
  const expected = Buffer.from(expectedHash.toLowerCase(), "hex");
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

/**
 * Constant-time verification of a `mast_cm_owner` cookie value against a
 * stored `ownerKeyHash`. The cookie may hold several keys (see
 * CAREER_MAP_OWNER_KEYS_MAX); any one of them proves ownership.
 */
export function verifyCareerMapOwnerKey(ownerKey: string | null | undefined, expectedHash: string | null | undefined): boolean {
  if (typeof ownerKey !== "string" || typeof expectedHash !== "string") return false;
  const trimmedHash = expectedHash.trim();
  if (!/^[a-f0-9]{64}$/i.test(trimmedHash)) return false;
  let match = false;
  for (const key of parseCareerMapOwnerKeys(ownerKey)) {
    // No early exit: every key is checked so timing does not reveal which matched.
    if (verifySingleOwnerKey(key, trimmedHash)) match = true;
  }
  return match;
}

/**
 * Checks whether the current browser owns a career map record.
 * - For all maps with an `ownerKeyHash` (every newly created map), strictly
 *   requires a verified `mast_cm_owner` cookie; holding only the share token
 *   in `mast_cm` returns false.
 * - For legacy pre-deploy maps (`ownerKeyHash == null`), falls back to matching
 *   the `mast_cm` cookie against `record.token`.
 */
export function isCareerMapBrowserOwner(
  record: Pick<CareerMapRecord, "token" | "ownerKeyHash">,
  cookies: { token?: string | null; ownerKey?: string | null },
): boolean {
  if (record.ownerKeyHash) {
    return verifyCareerMapOwnerKey(cookies.ownerKey, record.ownerKeyHash);
  }
  return Boolean(cookies.token && cookies.token === record.token);
}

/** Lower-cased, trimmed email, or null when it is not a plausible address. */
export function normalizeCareerMapEmail(input: string | null | undefined): string | null {
  if (typeof input !== "string") return null;
  const normalized = input.trim().toLowerCase();
  if (!normalized || normalized.length > 320) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized)) return null;
  return normalized;
}

function cleanText(value: unknown, maxLen: number): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  if (!normalized) return null;
  return normalized.slice(0, maxLen);
}

const SOURCES: readonly CareerMapSource[] = ["paste", "upload", "describe"];
const STATUSES: readonly CareerMapStatus[] = ["generating", "completed", "failed"];

// --- memory mode -----------------------------------------------------------

const memoryMaps = new Map<string, CareerMapRecord>();

export function resetCareerMapStateForTests(): void {
  memoryMaps.clear();
}

function copy(record: CareerMapRecord): CareerMapRecord {
  return { ...record };
}

function findMemoryByToken(token: string): CareerMapRecord | null {
  for (const record of memoryMaps.values()) {
    if (record.token === token) return record;
  }
  return null;
}

// --- supabase row mapping ---------------------------------------------------

type CareerMapRow = {
  id: string;
  token: string;
  owner_key_hash?: string | null;
  status: string;
  source: string;
  input_text: string;
  workspace_onboarding?: PrivateOnboarding | null;
  map: unknown;
  model: string | null;
  failure_reason: string | null;
  email: string | null;
  email_captured_at: string | null;
  map_email_sent_at: string | null;
  learner_profile_id: string | null;
  linked_at: string | null;
  visitor_id: string | null;
  ip_hash: string | null;
  created_at: string;
  updated_at: string;
};

const SELECT_FIELDS =
  "id,token,owner_key_hash,status,source,input_text,workspace_onboarding,map,model,failure_reason,email,email_captured_at,map_email_sent_at,learner_profile_id,linked_at,visitor_id,ip_hash,created_at,updated_at";

function fromRow(row: CareerMapRow): CareerMapRecord {
  const status = STATUSES.includes(row.status as CareerMapStatus) ? (row.status as CareerMapStatus) : "failed";
  const source = SOURCES.includes(row.source as CareerMapSource) ? (row.source as CareerMapSource) : "paste";
  // Older maps may hold a reworded line per translation; it is dropped on read and never shown.
  const map = row.map && typeof row.map === "object" ? withoutRewordedLines(row.map as CareerMap) : null;
  return {
    id: row.id,
    token: row.token,
    ownerKeyHash: row.owner_key_hash ?? null,
    status,
    source,
    inputText: row.input_text ?? "",
    onboarding: row.workspace_onboarding ?? undefined,
    map,
    model: row.model,
    failureReason: row.failure_reason,
    email: row.email,
    emailCapturedAt: row.email_captured_at,
    mapEmailSentAt: row.map_email_sent_at,
    learnerProfileId: row.learner_profile_id,
    linkedAt: row.linked_at,
    visitorId: row.visitor_id,
    ipHash: row.ip_hash,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// --- lifecycle --------------------------------------------------------------

export const PREPARED_CAREER_MAP_MODEL = "__prepared__";

export async function createCareerMapRecord(input: {
  onboarding?: z.infer<typeof submittedOnboarding>;
  source: CareerMapSource;
  inputText: string;
  ownerKeyHash?: string | null;
  model?: string | null;
  visitorId?: string | null;
  ipHash?: string | null;
  learnerProfileId?: string | null;
}): Promise<CareerMapRecord> {
  const now = new Date().toISOString();
  const learnerProfileId = cleanText(input.learnerProfileId, 80);
  const ownerKeyHash = cleanText(input.ownerKeyHash, 128);
  const model = cleanText(input.model, 80);
  const record: CareerMapRecord = {
    id: randomUUID(),
    token: generateCareerMapToken(),
    ownerKeyHash,
    status: "generating",
    source: SOURCES.includes(input.source) ? input.source : "paste",
    inputText: input.inputText,
    onboarding: input.onboarding && {
      role: input.onboarding.role,
      years: input.onboarding.years,
      quiz: privateQuiz(input.onboarding.quiz),
    },
    map: null,
    model,
    failureReason: null,
    email: null,
    emailCapturedAt: null,
    mapEmailSentAt: null,
    learnerProfileId,
    linkedAt: learnerProfileId ? now : null,
    visitorId: cleanText(input.visitorId, 160),
    ipHash: cleanText(input.ipHash, 128),
    createdAt: now,
    updatedAt: now,
  };

  if (mode() === "memory") {
    memoryMaps.set(record.id, record);
    return copy(record);
  }

  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from(TABLE)
    .insert({
      id: record.id,
      token: record.token,
      owner_key_hash: record.ownerKeyHash,
      status: record.status,
      source: record.source,
      input_text: record.inputText,
      ...(record.onboarding && { workspace_onboarding: record.onboarding }),
      model: record.model,
      learner_profile_id: record.learnerProfileId,
      linked_at: record.linkedAt,
      visitor_id: record.visitorId,
      ip_hash: record.ipHash,
      created_at: record.createdAt,
      updated_at: record.updatedAt,
    })
    .select(SELECT_FIELDS)
    .single();

  if (error || !data) {
    throw new Error(`CAREER_MAP_CREATE_FAILED:${error?.message ?? "NO_ROW"}`);
  }
  return fromRow(data as CareerMapRow);
}

/**
 * Atomically claims a `prepared` career map draft so concurrent POSTs for the
 * same `preparedToken` can trigger generation at most once.
 */
export async function claimPreparedCareerMapRecord(id: string): Promise<CareerMapRecord | null> {
  const now = new Date().toISOString();

  if (mode() === "memory") {
    const record = memoryMaps.get(id);
    if (!record || record.status !== "generating" || record.model !== PREPARED_CAREER_MAP_MODEL) {
      return null;
    }
    const next: CareerMapRecord = { ...record, model: null, updatedAt: now };
    memoryMaps.set(id, next);
    return copy(next);
  }

  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from(TABLE)
    .update({ model: null, updated_at: now })
    .eq("id", id)
    .eq("status", "generating")
    .eq("model", PREPARED_CAREER_MAP_MODEL)
    .select(SELECT_FIELDS)
    .maybeSingle();

  if (error) {
    throw new Error(`CAREER_MAP_CLAIM_FAILED:${error.message}`);
  }
  return data ? fromRow(data as CareerMapRow) : null;
}

export async function completeCareerMapRecord(input: {
  id: string; map: CareerMap; model: string; onboarding?: PrivateOnboarding; examples?: PracticeExample[];
}): Promise<CareerMapRecord> {
  const onboarding = input.examples?.length ? { ...input.onboarding, examples: input.examples } : input.onboarding;
  const now = new Date().toISOString();

  if (mode() === "memory") {
    const record = memoryMaps.get(input.id);
    if (!record) throw new Error("CAREER_MAP_COMPLETE_FAILED:NOT_FOUND");
    const next: CareerMapRecord = {
      ...record,
      status: "completed",
      map: input.map,
      onboarding: onboarding ?? record.onboarding,
      model: input.model,
      failureReason: null,
      updatedAt: now,
    };
    memoryMaps.set(record.id, next);
    return copy(next);
  }

  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from(TABLE)
    .update({
      status: "completed",
      map: input.map,
      model: input.model,
      ...(onboarding && { workspace_onboarding: onboarding }),
      failure_reason: null,
      previous_title: input.map.person.previousTitle,
      primary_title_id: input.map.primary.titleId,
      updated_at: now,
    })
    .eq("id", input.id)
    .select(SELECT_FIELDS)
    .single();

  if (error || !data) {
    throw new Error(`CAREER_MAP_COMPLETE_FAILED:${error?.message ?? "NOT_FOUND"}`);
  }
  return fromRow(data as CareerMapRow);
}

export async function failCareerMapRecord(input: { id: string; reason: string }): Promise<void> {
  const now = new Date().toISOString();
  const reason = (input.reason || "UNKNOWN").slice(0, 300);

  if (mode() === "memory") {
    const record = memoryMaps.get(input.id);
    if (!record) return;
    memoryMaps.set(record.id, { ...record, status: "failed", failureReason: reason, updatedAt: now });
    return;
  }

  const supabase = getSupabaseAdminClient();
  const { error } = await supabase
    .from(TABLE)
    .update({ status: "failed", failure_reason: reason, updated_at: now })
    .eq("id", input.id);
  if (error) {
    throw new Error(`CAREER_MAP_FAIL_UPDATE_FAILED:${error.message}`);
  }
}

/** One map by its id, or null. */
export async function findCareerMapById(id: string): Promise<CareerMapRecord | null> {
  const normalized = cleanText(id, 80);
  if (!normalized) return null;

  if (mode() === "memory") {
    const record = memoryMaps.get(normalized);
    return record ? copy(record) : null;
  }

  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase.from(TABLE).select(SELECT_FIELDS).eq("id", normalized).maybeSingle();
  if (error) {
    throw new Error(`CAREER_MAP_READ_FAILED:${error.message}`);
  }
  return data ? fromRow(data as CareerMapRow) : null;
}

export async function findCareerMapByToken(token: string): Promise<CareerMapRecord | null> {
  const normalized = cleanText(token, 200);
  if (!normalized) return null;

  if (mode() === "memory") {
    const match = findMemoryByToken(normalized);
    return match ? copy(match) : null;
  }

  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase.from(TABLE).select(SELECT_FIELDS).eq("token", normalized).maybeSingle();
  if (error) {
    throw new Error(`CAREER_MAP_READ_FAILED:${error.message}`);
  }
  return data ? fromRow(data as CareerMapRow) : null;
}

/** Thrown when a map already has a different email, or already belongs to an account. */
export const CAREER_MAP_EMAIL_LOCKED = "CAREER_MAP_EMAIL_LOCKED";

/**
 * Saves the email on the map. Returns null when the token is unknown.
 *
 * An email is set once: a map that already has a different address, or that
 * is already linked to an account, is not changed (`CAREER_MAP_EMAIL_LOCKED`).
 * The write is conditional in the database, so two concurrent requests cannot
 * both set an address.
 */
export async function captureCareerMapEmail(input: { token: string; email: string; reminder?:boolean }): Promise<CareerMapRecord | null> {
  const email = normalizeCareerMapEmail(input.email);
  if (!email) return null;
  const existing = await findCareerMapByToken(input.token);
  if (!existing) return null;
  if (existing.email === email) return existing;
  if (existing.email || existing.learnerProfileId) throw new Error(CAREER_MAP_EMAIL_LOCKED);

  const now = new Date().toISOString();

  if (mode() === "memory") {
    const record = memoryMaps.get(existing.id);
    if (!record) return null;
    if (record.email || record.learnerProfileId) throw new Error(CAREER_MAP_EMAIL_LOCKED);
    const next: CareerMapRecord = {
      ...record,
      email,
      emailCapturedAt: record.emailCapturedAt ?? now,
      updatedAt: now,
    };
    memoryMaps.set(record.id, next);
    return copy(next);
  }

  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from(TABLE)
    .update({ email, practice_reminder: input.reminder===true, email_captured_at: existing.emailCapturedAt ?? now, updated_at: now })
    .eq("id", existing.id)
    .is("email", null)
    .is("learner_profile_id", null)
    .select(SELECT_FIELDS)
    .maybeSingle();
  if (error) {
    throw new Error(`CAREER_MAP_EMAIL_CAPTURE_FAILED:${error.message}`);
  }
  // No row: another request set an address (or linked the map) first.
  if (!data) throw new Error(CAREER_MAP_EMAIL_LOCKED);
  return fromRow(data as CareerMapRow);
}

/** Removes a record that was created and then refused (over a rate limit). */
export async function deleteCareerMapRecord(id: string): Promise<void> {
  if (mode() === "memory") {
    memoryMaps.delete(id);
    return;
  }
  const supabase = getSupabaseAdminClient();
  const { error } = await supabase.from(TABLE).delete().eq("id", id);
  if (error) {
    throw new Error(`CAREER_MAP_DELETE_FAILED:${error.message}`);
  }
}

export async function markCareerMapEmailSent(id: string): Promise<void> {
  const now = new Date().toISOString();

  if (mode() === "memory") {
    const record = memoryMaps.get(id);
    if (!record) return;
    memoryMaps.set(id, { ...record, mapEmailSentAt: now, updatedAt: now });
    return;
  }

  const supabase = getSupabaseAdminClient();
  const { error } = await supabase.from(TABLE).update({ map_email_sent_at: now, updated_at: now }).eq("id", id);
  if (error) {
    throw new Error(`CAREER_MAP_EMAIL_MARK_FAILED:${error.message}`);
  }
}

/**
 * Atomically claims the right to send the Career Map email once (or after
 * `resendWindowMs` has elapsed). Prevents double-sends when completion
 * auto-dispatch races with POST /api/career-map/[token]/email.
 */
export async function claimCareerMapEmailSend(id: string, resendWindowMs: number): Promise<boolean> {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const cutoffIso = new Date(nowMs - resendWindowMs).toISOString();

  if (mode() === "memory") {
    const record = memoryMaps.get(id);
    if (!record) return false;
    const sentAt = record.mapEmailSentAt ? Date.parse(record.mapEmailSentAt) : Number.NaN;
    if (Number.isFinite(sentAt) && nowMs - sentAt < resendWindowMs) return false;
    memoryMaps.set(id, { ...record, mapEmailSentAt: nowIso, updatedAt: nowIso });
    return true;
  }

  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from(TABLE)
    .update({ map_email_sent_at: nowIso, updated_at: nowIso })
    .eq("id", id)
    .or(`map_email_sent_at.is.null,map_email_sent_at.lt.${cutoffIso}`)
    .select("id")
    .maybeSingle();

  if (error) {
    throw new Error(`CAREER_MAP_EMAIL_MARK_FAILED:${error.message}`);
  }
  return Boolean(data);
}

/** Clears `mapEmailSentAt` when a claimed send attempt fails so a retry can still deliver. */
export async function releaseCareerMapEmailSend(id: string): Promise<void> {
  if (mode() === "memory") {
    const record = memoryMaps.get(id);
    if (!record) return;
    memoryMaps.set(id, { ...record, mapEmailSentAt: null });
    return;
  }
  const supabase = getSupabaseAdminClient();
  await supabase.from(TABLE).update({ map_email_sent_at: null }).eq("id", id);
}

/**
 * Links one map to a learner profile. Idempotent: a map already linked to this
 * profile is returned as-is. Never steals a map linked to someone else: that
 * case returns null, as does an unknown token.
 *
 * Security (C2): when the map has an `ownerKeyHash`, linking requires a verified
 * `ownerKey` (from the HttpOnly `mast_cm_owner` cookie) so a recipient holding
 * only the shareable `token` cannot hijack the map by linking it to their own
 * account and deleting it. Legacy pre-deploy rows (`ownerKeyHash == null`)
 * continue linking by token alone.
 */
export async function linkCareerMapByToken(input: {
  token: string;
  learnerProfileId: string;
  ownerKey?: string | null;
}): Promise<CareerMapRecord | null> {
  const learnerProfileId = cleanText(input.learnerProfileId, 80);
  if (!learnerProfileId) return null;
  const existing = await findCareerMapByToken(input.token);
  if (!existing) return null;
  if (existing.learnerProfileId) {
    return existing.learnerProfileId === learnerProfileId ? existing : null;
  }
  if (existing.ownerKeyHash && !verifyCareerMapOwnerKey(input.ownerKey, existing.ownerKeyHash)) {
    return null;
  }

  const now = new Date().toISOString();

  if (mode() === "memory") {
    const record = memoryMaps.get(existing.id);
    if (!record) return null;
    if (record.learnerProfileId) {
      return record.learnerProfileId === learnerProfileId ? copy(record) : null;
    }
    const next: CareerMapRecord = { ...record, learnerProfileId, linkedAt: now, updatedAt: now };
    memoryMaps.set(record.id, next);
    return copy(next);
  }

  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from(TABLE)
    .update({ learner_profile_id: learnerProfileId, linked_at: now, updated_at: now })
    .eq("id", existing.id)
    .is("learner_profile_id", null)
    .select(SELECT_FIELDS)
    .maybeSingle();
  if (error) {
    throw new Error(`CAREER_MAP_LINK_FAILED:${error.message}`);
  }
  if (data) return fromRow(data as CareerMapRow);

  // Lost a race: someone linked it between the read and the update.
  const reread = await findCareerMapByToken(input.token);
  return reread && reread.learnerProfileId === learnerProfileId ? reread : null;
}

/**
 * Links one map by id after the caller has verified a signed claim
 * (lib/career-map/claim-token.ts). Only a completed, unlinked map can be
 * linked this way; a map already linked to this profile is returned as-is and
 * a map linked to anyone else returns null.
 */
export async function linkCareerMapByClaim(input: { id: string; learnerProfileId: string }): Promise<CareerMapRecord | null> {
  const learnerProfileId = cleanText(input.learnerProfileId, 80);
  if (!learnerProfileId) return null;
  const existing = await findCareerMapById(input.id);
  if (!existing || existing.status !== "completed" || !existing.map) return null;
  if (existing.learnerProfileId) {
    return existing.learnerProfileId === learnerProfileId ? existing : null;
  }

  const now = new Date().toISOString();

  if (mode() === "memory") {
    const record = memoryMaps.get(existing.id);
    if (!record || record.learnerProfileId) {
      return record?.learnerProfileId === learnerProfileId ? copy(record) : null;
    }
    const next: CareerMapRecord = { ...record, learnerProfileId, linkedAt: now, updatedAt: now };
    memoryMaps.set(record.id, next);
    return copy(next);
  }

  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from(TABLE)
    .update({ learner_profile_id: learnerProfileId, linked_at: now, updated_at: now })
    .eq("id", existing.id)
    .is("learner_profile_id", null)
    .select(SELECT_FIELDS)
    .maybeSingle();
  if (error) {
    throw new Error(`CAREER_MAP_LINK_FAILED:${error.message}`);
  }
  if (data) return fromRow(data as CareerMapRow);
  const reread = await findCareerMapById(existing.id);
  return reread && reread.learnerProfileId === learnerProfileId ? reread : null;
}

/** Links every unlinked map captured with this email. Returns how many were linked. */
export async function linkCareerMapsByEmail(input: { email: string; learnerProfileId: string }): Promise<number> {
  const learnerProfileId = cleanText(input.learnerProfileId, 80);
  const email = normalizeCareerMapEmail(input.email);
  if (!learnerProfileId || !email) return 0;

  const now = new Date().toISOString();

  if (mode() === "memory") {
    let linked = 0;
    for (const [id, record] of memoryMaps) {
      if (record.email !== email || record.learnerProfileId) continue;
      memoryMaps.set(id, { ...record, learnerProfileId, linkedAt: now, updatedAt: now });
      linked += 1;
    }
    return linked;
  }

  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from(TABLE)
    .update({ learner_profile_id: learnerProfileId, linked_at: now, updated_at: now })
    .eq("email", email)
    .is("learner_profile_id", null)
    .select("id");
  if (error) {
    throw new Error(`CAREER_MAP_LINK_FAILED:${error.message}`);
  }
  return data?.length ?? 0;
}

const getLatestCareerMapForProfileCached = cache(async (normalized: string): Promise<CareerMapRecord | null> => {
  if (mode() === "memory") {
    const matches = Array.from(memoryMaps.values())
      .filter((entry) => entry.learnerProfileId === normalized && entry.status === "completed" && entry.map)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const latest = matches[matches.length - 1];
    return latest ? copy(latest) : null;
  }

  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from(TABLE)
    .select(SELECT_FIELDS)
    .eq("learner_profile_id", normalized)
    .eq("status", "completed")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    throw new Error(`CAREER_MAP_READ_FAILED:${error.message}`);
  }
  return data ? fromRow(data as CareerMapRow) : null;
});

/** Latest completed map linked to the profile, or null. */
export async function getLatestCareerMapForProfile(learnerProfileId: string): Promise<CareerMapRecord | null> {
  const normalized = cleanText(learnerProfileId, 80);
  if (!normalized) return null;
  return getLatestCareerMapForProfileCached(normalized);
}

/**
 * Which maps a rate-limit count covers:
 * - `billable`: attempts that cost (or are costing) a model call. Leaves out
 *   failed maps and prepared drafts nobody has started generating yet.
 * - `all`: every attempt, whatever happened to it.
 */
export type CareerMapCountScope = "billable" | "all";

function isBillableCareerMap(record: Pick<CareerMapRecord, "status" | "model">): boolean {
  if (record.status === "failed") return false;
  if (record.status === "generating" && record.model === PREPARED_CAREER_MAP_MODEL) return false;
  return true;
}

function inWindow(record: CareerMapRecord, ipHash: string | null, sinceIso: string, scope: CareerMapCountScope) {
  if (record.createdAt < sinceIso) return false;
  if (ipHash && record.ipHash !== ipHash) return false;
  return scope === "all" || isBillableCareerMap(record);
}

/**
 * Supabase form of the `billable` filter. A prepared draft is the only row
 * with model `__prepared__`; `.neq("model", …)` alone would also drop rows
 * whose model is NULL (maps still generating), so NULL is kept explicitly.
 */
const BILLABLE_MODEL_FILTER = `model.is.null,model.neq.${PREPARED_CAREER_MAP_MODEL}`;

/**
 * Count of maps created since `sinceIso`, for one ip hash or (when ipHash is
 * omitted) for everyone. `scope` defaults to `all`.
 */
export async function countRecentCareerMaps(input: {
  ipHash?: string | null;
  sinceIso: string;
  scope?: CareerMapCountScope;
}): Promise<number> {
  const ipHash = cleanText(input.ipHash, 128);
  const scope = input.scope ?? "all";

  if (mode() === "memory") {
    let count = 0;
    for (const record of memoryMaps.values()) {
      if (inWindow(record, ipHash, input.sinceIso, scope)) count += 1;
    }
    return count;
  }

  const supabase = getSupabaseAdminClient();
  let query = supabase.from(TABLE).select("id", { count: "exact", head: true }).gte("created_at", input.sinceIso);
  if (ipHash) query = query.eq("ip_hash", ipHash);
  if (scope === "billable") query = query.neq("status", "failed").or(BILLABLE_MODEL_FILTER);
  const { count, error } = await query;
  if (error) {
    throw new Error(`CAREER_MAP_COUNT_FAILED:${error.message}`);
  }
  return count ?? 0;
}

/**
 * `createdAt` of the oldest map in the window (same filter as
 * `countRecentCareerMaps`), or null when the window is empty. Used to tell a
 * rate-limited visitor when the window frees up.
 */
export async function findOldestRecentCareerMapAt(input: {
  ipHash?: string | null;
  sinceIso: string;
  scope?: CareerMapCountScope;
}): Promise<string | null> {
  const ipHash = cleanText(input.ipHash, 128);
  const scope = input.scope ?? "all";

  if (mode() === "memory") {
    let oldest: string | null = null;
    for (const record of memoryMaps.values()) {
      if (!inWindow(record, ipHash, input.sinceIso, scope)) continue;
      if (!oldest || record.createdAt < oldest) oldest = record.createdAt;
    }
    return oldest;
  }

  const supabase = getSupabaseAdminClient();
  let query = supabase.from(TABLE).select("created_at").gte("created_at", input.sinceIso);
  if (ipHash) query = query.eq("ip_hash", ipHash);
  if (scope === "billable") query = query.neq("status", "failed").or(BILLABLE_MODEL_FILTER);
  const { data, error } = await query.order("created_at", { ascending: true }).limit(1).maybeSingle();
  if (error) {
    throw new Error(`CAREER_MAP_COUNT_FAILED:${error.message}`);
  }
  return (data as { created_at?: string } | null)?.created_at ?? null;
}

/** Test helper: shifts a stored map's createdAt (memory mode only). */
export function setCareerMapCreatedAtForTests(id: string, createdAt: string): void {
  const record = memoryMaps.get(id);
  if (record) memoryMaps.set(id, { ...record, createdAt });
}
