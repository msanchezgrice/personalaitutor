import "server-only";

import { randomUUID } from "node:crypto";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import type { EnrichmentSummary } from "@/lib/enrichment/provider-enformion";

/**
 * Persistence for contact enrichment (tables `public.contact_enrichments` and
 * `public.contact_enrichment_optouts`, migration
 * `supabase/migrations/20261208120000_add_contact_enrichment.sql`).
 *
 * Dual mode like `lib/career-map/store.ts`. ADMIN-ONLY DATA: nothing read from
 * here may reach a non-admin API response, a public page, an analytics event,
 * an ad platform or a log line.
 */

const TABLE = "contact_enrichments";
const OPTOUT_TABLE = "contact_enrichment_optouts";

export const ENRICHMENT_STATUSES = ["pending", "found", "not_found", "error", "skipped_gpc", "opted_out"] as const;
export type EnrichmentStatus = (typeof ENRICHMENT_STATUSES)[number];
export type EnrichmentSource = "career_map" | "signup";

/** Statuses that mean a provider call was made (or is in flight). Counted against the daily cap. */
export const PROVIDER_CALL_STATUSES: readonly EnrichmentStatus[] = ["pending", "found", "not_found", "error"];

export type ContactEnrichmentRecord = {
  id: string;
  email: string;
  source: EnrichmentSource;
  careerMapId: string | null;
  learnerProfileId: string | null;
  provider: string;
  status: EnrichmentStatus;
  matchCount: number | null;
  summary: EnrichmentSummary | null;
  raw: unknown | null;
  error: string | null;
  requestedAt: string;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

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

// --- memory mode -----------------------------------------------------------

const memoryRecords = new Map<string, ContactEnrichmentRecord>(); // keyed by email
const memoryOptouts = new Map<string, { emailHash: string; note: string | null; createdAt: string }>();

export function resetContactEnrichmentStateForTests(): void {
  memoryRecords.clear();
  memoryOptouts.clear();
}

function copy(record: ContactEnrichmentRecord): ContactEnrichmentRecord {
  return { ...record };
}

// --- supabase row mapping ---------------------------------------------------

type Row = {
  id: string;
  email: string;
  source: string;
  career_map_id: string | null;
  learner_profile_id: string | null;
  provider: string;
  status: string;
  match_count: number | null;
  summary: EnrichmentSummary | null;
  raw?: unknown | null;
  error: string | null;
  requested_at: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};

const LIST_FIELDS =
  "id,email,source,career_map_id,learner_profile_id,provider,status,match_count,summary,error,requested_at,completed_at,created_at,updated_at";
const FULL_FIELDS = `${LIST_FIELDS},raw`;

function fromRow(row: Row): ContactEnrichmentRecord {
  return {
    id: row.id,
    email: row.email,
    source: row.source === "signup" ? "signup" : "career_map",
    careerMapId: row.career_map_id,
    learnerProfileId: row.learner_profile_id,
    provider: row.provider,
    status: (ENRICHMENT_STATUSES as readonly string[]).includes(row.status) ? (row.status as EnrichmentStatus) : "error",
    matchCount: row.match_count,
    summary: row.summary ?? null,
    raw: row.raw ?? null,
    error: row.error,
    requestedAt: row.requested_at,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toRowPatch(patch: Partial<ContactEnrichmentRecord>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (patch.source !== undefined) out.source = patch.source;
  if (patch.careerMapId !== undefined) out.career_map_id = patch.careerMapId;
  if (patch.learnerProfileId !== undefined) out.learner_profile_id = patch.learnerProfileId;
  if (patch.provider !== undefined) out.provider = patch.provider;
  if (patch.status !== undefined) out.status = patch.status;
  if (patch.matchCount !== undefined) out.match_count = patch.matchCount;
  if (patch.summary !== undefined) out.summary = patch.summary;
  if (patch.raw !== undefined) out.raw = patch.raw;
  if (patch.error !== undefined) out.error = patch.error;
  if (patch.requestedAt !== undefined) out.requested_at = patch.requestedAt;
  if (patch.completedAt !== undefined) out.completed_at = patch.completedAt;
  out.updated_at = new Date().toISOString();
  return out;
}

// --- reads ------------------------------------------------------------------

export async function getContactEnrichmentByEmail(email: string): Promise<ContactEnrichmentRecord | null> {
  if (mode() === "memory") {
    const record = memoryRecords.get(email);
    return record ? copy(record) : null;
  }
  const { data, error } = await getSupabaseAdminClient().from(TABLE).select(LIST_FIELDS).eq("email", email).maybeSingle();
  if (error) throw new Error(`CONTACT_ENRICHMENT_READ_FAILED:${error.message}`);
  return data ? fromRow(data as Row) : null;
}

/** Includes the raw provider response. Admin raw download only. */
export async function getContactEnrichmentWithRawById(id: string): Promise<ContactEnrichmentRecord | null> {
  if (mode() === "memory") {
    for (const record of memoryRecords.values()) if (record.id === id) return copy(record);
    return null;
  }
  const { data, error } = await getSupabaseAdminClient().from(TABLE).select(FULL_FIELDS).eq("id", id).maybeSingle();
  if (error) throw new Error(`CONTACT_ENRICHMENT_READ_FAILED:${error.message}`);
  return data ? fromRow(data as Row) : null;
}

/** Newest first, without the raw response. */
export async function listContactEnrichments(input: { page: number; pageSize: number }): Promise<{
  rows: ContactEnrichmentRecord[];
  total: number;
}> {
  const page = Math.max(1, Math.floor(input.page));
  const pageSize = Math.max(1, Math.min(500, Math.floor(input.pageSize)));
  const from = (page - 1) * pageSize;
  if (mode() === "memory") {
    const all = [...memoryRecords.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { rows: all.slice(from, from + pageSize).map((r) => ({ ...copy(r), raw: null })), total: all.length };
  }
  const { data, error, count } = await getSupabaseAdminClient()
    .from(TABLE)
    .select(LIST_FIELDS, { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, from + pageSize - 1);
  if (error) throw new Error(`CONTACT_ENRICHMENT_LIST_FAILED:${error.message}`);
  return { rows: (data ?? []).map((row) => fromRow(row as Row)), total: count ?? 0 };
}

/** Provider calls started since `sinceIso` (rows whose last request falls in the window). */
export async function countProviderCallsSince(sinceIso: string): Promise<number> {
  if (mode() === "memory") {
    let count = 0;
    for (const record of memoryRecords.values()) {
      if (PROVIDER_CALL_STATUSES.includes(record.status) && record.requestedAt >= sinceIso) count += 1;
    }
    return count;
  }
  const { count, error } = await getSupabaseAdminClient()
    .from(TABLE)
    .select("id", { count: "exact", head: true })
    .in("status", [...PROVIDER_CALL_STATUSES])
    .gte("requested_at", sinceIso);
  if (error) throw new Error(`CONTACT_ENRICHMENT_COUNT_FAILED:${error.message}`);
  return count ?? 0;
}

// --- writes -----------------------------------------------------------------

type NewRecord = Pick<ContactEnrichmentRecord, "email" | "source" | "careerMapId" | "learnerProfileId" | "provider" | "status"> &
  Partial<Pick<ContactEnrichmentRecord, "completedAt">>;

/**
 * Inserts a record for an email that has none. Returns null when a record for
 * that email already exists (another request got there first).
 */
export async function insertContactEnrichment(input: NewRecord): Promise<ContactEnrichmentRecord | null> {
  const now = new Date().toISOString();
  if (mode() === "memory") {
    if (memoryRecords.has(input.email)) return null;
    const record: ContactEnrichmentRecord = {
      id: randomUUID(),
      email: input.email,
      source: input.source,
      careerMapId: input.careerMapId,
      learnerProfileId: input.learnerProfileId,
      provider: input.provider,
      status: input.status,
      matchCount: null,
      summary: null,
      raw: null,
      error: null,
      requestedAt: now,
      completedAt: input.completedAt ?? null,
      createdAt: now,
      updatedAt: now,
    };
    memoryRecords.set(input.email, record);
    return copy(record);
  }
  const { data, error } = await getSupabaseAdminClient()
    .from(TABLE)
    .insert({
      email: input.email,
      source: input.source,
      career_map_id: input.careerMapId,
      learner_profile_id: input.learnerProfileId,
      provider: input.provider,
      status: input.status,
      requested_at: now,
      completed_at: input.completedAt ?? null,
    })
    .select(LIST_FIELDS)
    .maybeSingle();
  if (error) {
    if (error.code === "23505") return null;
    throw new Error(`CONTACT_ENRICHMENT_INSERT_FAILED:${error.message}`);
  }
  return data ? fromRow(data as Row) : null;
}

/**
 * Re-claims an errored (or stuck `pending`) record for a retry, only if it is still in that state and
 * was last requested before `requestedBefore`. Returns null when another
 * request claimed it first.
 */
export async function claimErroredContactEnrichment(input: {
  id: string;
  requestedBefore: string;
  source: EnrichmentSource;
  careerMapId: string | null;
  learnerProfileId: string | null;
}): Promise<ContactEnrichmentRecord | null> {
  const now = new Date().toISOString();
  if (mode() === "memory") {
    for (const record of memoryRecords.values()) {
      if (record.id !== input.id) continue;
      if ((record.status !== "error" && record.status !== "pending") || record.requestedAt >= input.requestedBefore) return null;
      const next: ContactEnrichmentRecord = {
        ...record,
        status: "pending",
        source: input.source,
        careerMapId: input.careerMapId ?? record.careerMapId,
        learnerProfileId: input.learnerProfileId ?? record.learnerProfileId,
        error: null,
        requestedAt: now,
        completedAt: null,
        updatedAt: now,
      };
      memoryRecords.set(record.email, next);
      return copy(next);
    }
    return null;
  }
  const patch: Record<string, unknown> = { status: "pending", source: input.source, error: null, requested_at: now, completed_at: null, updated_at: now };
  if (input.careerMapId) patch.career_map_id = input.careerMapId;
  if (input.learnerProfileId) patch.learner_profile_id = input.learnerProfileId;
  const { data, error } = await getSupabaseAdminClient()
    .from(TABLE)
    .update(patch)
    .eq("id", input.id)
    .in("status", ["error", "pending"])
    .lt("requested_at", input.requestedBefore)
    .select(LIST_FIELDS)
    .maybeSingle();
  if (error) throw new Error(`CONTACT_ENRICHMENT_CLAIM_FAILED:${error.message}`);
  return data ? fromRow(data as Row) : null;
}

export async function updateContactEnrichment(
  id: string,
  patch: Partial<Pick<ContactEnrichmentRecord, "status" | "matchCount" | "summary" | "raw" | "error" | "completedAt">>,
): Promise<void> {
  if (mode() === "memory") {
    for (const record of memoryRecords.values()) {
      if (record.id !== id) continue;
      memoryRecords.set(record.email, { ...record, ...patch, updatedAt: new Date().toISOString() });
      return;
    }
    return;
  }
  const { error } = await getSupabaseAdminClient().from(TABLE).update(toRowPatch(patch)).eq("id", id);
  if (error) throw new Error(`CONTACT_ENRICHMENT_UPDATE_FAILED:${error.message}`);
}

export async function deleteContactEnrichmentByEmail(email: string): Promise<number> {
  if (mode() === "memory") {
    return memoryRecords.delete(email) ? 1 : 0;
  }
  const { data, error } = await getSupabaseAdminClient().from(TABLE).delete().eq("email", email).select("id");
  if (error) throw new Error(`CONTACT_ENRICHMENT_DELETE_FAILED:${error.message}`);
  return (data ?? []).length;
}

// --- opt-outs (hashed emails only) -----------------------------------------------

export async function insertOptoutHash(emailHash: string, note: string | null): Promise<void> {
  if (mode() === "memory") {
    if (!memoryOptouts.has(emailHash)) memoryOptouts.set(emailHash, { emailHash, note, createdAt: new Date().toISOString() });
    return;
  }
  const { error } = await getSupabaseAdminClient()
    .from(OPTOUT_TABLE)
    .upsert({ email_hash: emailHash, note }, { onConflict: "email_hash", ignoreDuplicates: true });
  if (error) throw new Error(`CONTACT_ENRICHMENT_OPTOUT_FAILED:${error.message}`);
}

export async function hasOptoutHash(emailHash: string): Promise<boolean> {
  if (mode() === "memory") return memoryOptouts.has(emailHash);
  const { data, error } = await getSupabaseAdminClient()
    .from(OPTOUT_TABLE)
    .select("email_hash")
    .eq("email_hash", emailHash)
    .maybeSingle();
  if (error) throw new Error(`CONTACT_ENRICHMENT_OPTOUT_READ_FAILED:${error.message}`);
  return Boolean(data);
}

export async function deleteOptoutHash(emailHash: string): Promise<boolean> {
  if (mode() === "memory") return memoryOptouts.delete(emailHash);
  const { data, error } = await getSupabaseAdminClient().from(OPTOUT_TABLE).delete().eq("email_hash", emailHash).select("email_hash");
  if (error) throw new Error(`CONTACT_ENRICHMENT_OPTOUT_DELETE_FAILED:${error.message}`);
  return (data ?? []).length > 0;
}
