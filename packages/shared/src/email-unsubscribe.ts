/**
 * One unsubscribe mechanism for every non-transactional email, shared by the
 * web app and the worker so the two cannot drift.
 *
 * - `public.email_unsubscribes` holds one row per lower-cased address: a
 *   random token (32 bytes from the platform CSPRNG, base64url) and
 *   `unsubscribed_at` (null while subscribed). No secret or environment
 *   variable is involved: the token is looked up, not verified.
 * - The token is created when an email is about to be sent (get-or-create,
 *   safe to run repeatedly: the address is the primary key and the insert
 *   ignores duplicates).
 * - Links go to `/unsubscribe?t=<token>`: GET shows a confirmation with one
 *   button (link scanners follow links, so GET never unsubscribes), POST
 *   unsubscribes, including RFC 8058 one-click POSTs from mail clients.
 * - One suppression check for every sender: an address is suppressed when its
 *   row has `unsubscribed_at`, or when the Resend webhook recorded an
 *   unsubscribed, complained or bounced event for it.
 *
 * Never log or put an address in a URL. This module is pure apart from the
 * store passed in, and uses Web Crypto (no node:crypto) because the shared
 * package is also bundled into client code.
 */

export const UNSUBSCRIBE_PATH = "/unsubscribe" as const;
export const UNSUBSCRIBE_TOKEN_PARAM = "t" as const;

/** The token could not be read or created (table missing, column missing, database error). The email is not sent. */
export const UNSUBSCRIBE_TOKEN_UNAVAILABLE = "UNSUBSCRIBE_TOKEN_UNAVAILABLE" as const;
/** The suppression lookup failed. The email is not sent (never risk mailing someone who opted out). */
export const SUPPRESSION_LOOKUP_FAILED = "SUPPRESSION_LOOKUP_FAILED" as const;

/** Events from the Resend webhook (learner_email_events) that suppress an address. */
export const SUPPRESSING_EMAIL_EVENT_TYPES = ["unsubscribed", "complained", "bounced"] as const;

export function normalizeEmailAddress(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const normalized = input.trim().toLowerCase();
  if (!normalized || normalized.length > 320) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized)) return null;
  return normalized;
}

const TEST_DOMAINS = new Set(["example.com", "example.org", "example.net", "localhost"]);
const TEST_DOMAIN_SUFFIXES = [".example", ".test", ".invalid", ".localhost"];

/**
 * Test addresses, never mailed by a sweep. The same rule as contact enrichment
 * (apps/web/lib/enrichment/email.ts: example.com/.org, `test.` domains, a
 * `+qa` plus-tag) plus the other RFC 2606 reserved names.
 */
export function isTestEmailAddress(email: string): boolean {
  const normalized = normalizeEmailAddress(email);
  if (!normalized) return true;
  const at = normalized.lastIndexOf("@");
  const local = normalized.slice(0, at);
  const domain = normalized.slice(at + 1);
  if (TEST_DOMAINS.has(domain)) return true;
  if (TEST_DOMAIN_SUFFIXES.some((suffix) => domain.endsWith(suffix))) return true;
  if (domain.startsWith("test.")) return true;
  const plus = local.indexOf("+");
  if (plus >= 0 && local.slice(plus).includes("+qa")) return true;
  return false;
}

/** 32 random bytes from the CSPRNG, base64url (43 characters). */
export function generateUnsubscribeToken(): string {
  const cryptoApi = (globalThis as { crypto?: { getRandomValues?: <T extends Uint8Array>(array: T) => T } }).crypto;
  if (!cryptoApi?.getRandomValues) throw new Error("CSPRNG_UNAVAILABLE");
  const bytes = cryptoApi.getRandomValues(new Uint8Array(32));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function isWellFormedUnsubscribeToken(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{32,128}$/.test(value);
}

export function buildUnsubscribeUrl(baseUrl: string, token: string): string {
  const url = new URL(UNSUBSCRIBE_PATH, `${baseUrl.replace(/\/+$/, "")}/`);
  url.searchParams.set(UNSUBSCRIBE_TOKEN_PARAM, token);
  return url.toString();
}

/** RFC 2369 / RFC 8058 headers: mail clients show an unsubscribe button and POST one-click to the same URL. */
export function buildListUnsubscribeHeaders(unsubscribeUrl: string): Record<string, string> {
  return {
    "List-Unsubscribe": `<${unsubscribeUrl}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}

function escapeHtml(input: string) {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export const UNSUBSCRIBE_FOOTER_LINE = "Don't want these emails? Unsubscribe";

/** Adds the unsubscribe footer to a rendered email (after the body, so every template gets the same line). */
export function appendUnsubscribeFooter(
  email: { html: string; text: string },
  unsubscribeUrl: string,
  options: { brand?: string; line?: string } = {},
): { html: string; text: string } {
  const brand = options.brand ?? "My AI Skill Tutor";
  const line = options.line ?? UNSUBSCRIBE_FOOTER_LINE;
  const footerHtml =
    `<div style="max-width:620px;margin:16px auto 0;padding:0 16px 24px;font-family:Arial,sans-serif;font-size:12px;line-height:1.6;color:#64748b;text-align:center;">` +
    `${escapeHtml(brand)} &middot; ${escapeHtml(line)}: <a href="${escapeHtml(unsubscribeUrl)}" style="color:#2245e8;overflow-wrap:anywhere;word-break:break-all;">${escapeHtml(unsubscribeUrl)}</a>` +
    `</div>`;
  return {
    html: email.html.includes("</body>")
      ? email.html.replace("</body>", () => footerHtml + "</body>")
      : email.html + footerHtml,
    text: `${email.text}\n\n--\n${brand}. ${line}: ${unsubscribeUrl}`,
  };
}

// --- store ------------------------------------------------------------------------

export type UnsubscribeRow = { email: string; token: string | null; unsubscribedAt: string | null };

/** Where tokens and opt-outs live. `supabaseUnsubscribeStore` is the real one; tests use an in-memory one. */
export type UnsubscribeStore = {
  findByEmail(email: string): Promise<UnsubscribeRow | null>;
  findByToken(token: string): Promise<UnsubscribeRow | null>;
  /** Insert a subscribed row with this token; does nothing when the address already has a row. */
  insertIfAbsent(input: { email: string; token: string; nowIso: string }): Promise<void>;
  /** Give an existing row without a token this token; does nothing when it already has one. */
  setTokenIfMissing(input: { email: string; token: string; nowIso: string }): Promise<void>;
  /** Set unsubscribed_at on the row with this token, only if it is not set yet. */
  markUnsubscribedByToken(input: { token: string; source: string; reason: string | null; nowIso: string }): Promise<void>;
  /** Set unsubscribed_at for an address (insert the row if missing), only if it is not set yet. */
  markUnsubscribedByEmail(input: { email: string; source: string; reason: string | null; nowIso: string; token: string }): Promise<void>;
  /** True when the Resend webhook recorded an unsubscribed, complained or bounced event for this address or learner. */
  hasProviderSuppressionEvent(input: { email: string; learnerProfileId?: string | null }): Promise<boolean>;
};

export type UnsubscribeTokenResult =
  | { ok: true; token: string }
  | { ok: false; errorCode: typeof UNSUBSCRIBE_TOKEN_UNAVAILABLE | "INVALID_ADDRESS"; detail?: string };

function errorDetail(error: unknown) {
  return error instanceof Error ? error.message.slice(0, 200) : "unknown";
}

/** The address's token, created on first use. Safe to call repeatedly and concurrently. */
export async function getOrCreateUnsubscribeToken(
  store: UnsubscribeStore,
  rawEmail: string,
  now: Date = new Date(),
): Promise<UnsubscribeTokenResult> {
  const email = normalizeEmailAddress(rawEmail);
  if (!email) return { ok: false, errorCode: "INVALID_ADDRESS" };
  const nowIso = now.toISOString();
  try {
    const existing = await store.findByEmail(email);
    if (existing?.token) return { ok: true, token: existing.token };
    const candidate = generateUnsubscribeToken();
    if (existing) await store.setTokenIfMissing({ email, token: candidate, nowIso });
    else await store.insertIfAbsent({ email, token: candidate, nowIso });
    // Read back: a concurrent caller may have won; its token is the one that counts.
    const stored = await store.findByEmail(email);
    if (stored?.token) return { ok: true, token: stored.token };
    return { ok: false, errorCode: UNSUBSCRIBE_TOKEN_UNAVAILABLE, detail: "token not stored" };
  } catch (error) {
    return { ok: false, errorCode: UNSUBSCRIBE_TOKEN_UNAVAILABLE, detail: errorDetail(error) };
  }
}

export type UnsubscribeByTokenResult = "unsubscribed" | "already_unsubscribed" | "unknown_token";

export async function unsubscribeByToken(
  store: UnsubscribeStore,
  token: string | null | undefined,
  input: { source: string; reason?: string | null; now?: Date },
): Promise<UnsubscribeByTokenResult> {
  if (!isWellFormedUnsubscribeToken(token)) return "unknown_token";
  const row = await store.findByToken(token);
  if (!row) return "unknown_token";
  if (row.unsubscribedAt) return "already_unsubscribed";
  await store.markUnsubscribedByToken({
    token,
    source: input.source,
    reason: input.reason ?? null,
    nowIso: (input.now ?? new Date()).toISOString(),
  });
  return "unsubscribed";
}

/** Read-only: does this token exist (for the confirmation page)? Never returns the address. */
export async function lookupUnsubscribeToken(
  store: UnsubscribeStore,
  token: string | null | undefined,
): Promise<"subscribed" | "unsubscribed" | "unknown_token"> {
  if (!isWellFormedUnsubscribeToken(token)) return "unknown_token";
  const row = await store.findByToken(token);
  if (!row) return "unknown_token";
  return row.unsubscribedAt ? "unsubscribed" : "subscribed";
}

export type SuppressionResult =
  | { ok: true; suppressed: false }
  | { ok: true; suppressed: true; reason: "unsubscribed" | "provider_event" }
  | { ok: false; errorCode: typeof SUPPRESSION_LOOKUP_FAILED; detail?: string };

/** The one suppression rule for every non-transactional sender. */
export async function checkEmailSuppression(
  store: UnsubscribeStore,
  input: { email: string; learnerProfileId?: string | null },
): Promise<SuppressionResult> {
  const email = normalizeEmailAddress(input.email);
  if (!email) return { ok: false, errorCode: SUPPRESSION_LOOKUP_FAILED, detail: "invalid address" };
  try {
    const row = await store.findByEmail(email);
    if (row?.unsubscribedAt) return { ok: true, suppressed: true, reason: "unsubscribed" };
    if (await store.hasProviderSuppressionEvent({ email, learnerProfileId: input.learnerProfileId ?? null })) {
      return { ok: true, suppressed: true, reason: "provider_event" };
    }
    return { ok: true, suppressed: false };
  } catch (error) {
    return { ok: false, errorCode: SUPPRESSION_LOOKUP_FAILED, detail: errorDetail(error) };
  }
}

export type MarketingEmailPreparation =
  | { send: true; unsubscribeUrl: string; headers: Record<string, string> }
  | {
      send: false;
      /** Why it is not sent: opted out, or a named error (the email is held, never sent without a working link). */
      reason: "unsubscribed" | "provider_event" | typeof SUPPRESSION_LOOKUP_FAILED | typeof UNSUBSCRIBE_TOKEN_UNAVAILABLE | "INVALID_ADDRESS";
      detail?: string;
    };

/**
 * Call right before sending any non-transactional email: the suppression
 * check, then the address's unsubscribe link and headers. Anything other than
 * `send: true` means do not send.
 */
export async function prepareMarketingEmail(
  store: UnsubscribeStore,
  input: { email: string; baseUrl: string; learnerProfileId?: string | null; now?: Date },
): Promise<MarketingEmailPreparation> {
  const suppression = await checkEmailSuppression(store, input);
  if (!suppression.ok) return { send: false, reason: suppression.errorCode, detail: suppression.detail };
  if (suppression.suppressed) return { send: false, reason: suppression.reason };
  const token = await getOrCreateUnsubscribeToken(store, input.email, input.now);
  if (!token.ok) return { send: false, reason: token.errorCode, detail: token.detail };
  const unsubscribeUrl = buildUnsubscribeUrl(input.baseUrl, token.token);
  return { send: true, unsubscribeUrl, headers: buildListUnsubscribeHeaders(unsubscribeUrl) };
}

/** For the Resend webhook: record an opt-out for an address that has no delivery row (Career Map follow-ups). */
export async function recordUnsubscribeForAddress(
  store: UnsubscribeStore,
  input: { email: string; source: string; reason: string | null; now?: Date },
): Promise<boolean> {
  const email = normalizeEmailAddress(input.email);
  if (!email) return false;
  await store.markUnsubscribedByEmail({
    email,
    source: input.source,
    reason: input.reason,
    nowIso: (input.now ?? new Date()).toISOString(),
    token: generateUnsubscribeToken(),
  });
  return true;
}

// --- Supabase adapter (web and worker) -------------------------------------------

/**
 * Minimal shape of a Supabase client. Typed loosely on purpose: the web app and
 * the worker each pass their own `SupabaseClient` and this package does not
 * depend on supabase-js.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type SupabaseLikeClient = { from: (table: string) => any };

type DbRow = { email?: string | null; token?: string | null; unsubscribed_at?: string | null };

function toRow(data: unknown): UnsubscribeRow | null {
  const row = data as DbRow | null;
  if (!row?.email) return null;
  return { email: row.email, token: row.token ?? null, unsubscribedAt: row.unsubscribed_at ?? null };
}

function check(result: { error?: { message?: string } | null }, label: string) {
  if (result?.error) throw new Error(`${label}:${result.error.message ?? "unknown"}`);
}

/** Escapes LIKE wildcards so an address with `_` or `%` only matches itself in a case-insensitive lookup. */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

export function supabaseUnsubscribeStore(db: SupabaseLikeClient): UnsubscribeStore {
  const table = "email_unsubscribes";
  return {
    async findByEmail(email) {
      const result = await db.from(table).select("email,token,unsubscribed_at").eq("email", email).maybeSingle();
      check(result, "EMAIL_UNSUBSCRIBE_READ_FAILED");
      return toRow(result.data);
    },
    async findByToken(token) {
      const result = await db.from(table).select("email,token,unsubscribed_at").eq("token", token).maybeSingle();
      check(result, "EMAIL_UNSUBSCRIBE_READ_FAILED");
      return toRow(result.data);
    },
    async insertIfAbsent({ email, token, nowIso }) {
      const result = await db.from(table).upsert(
        { email, token, scope: "all", source: "issued", reason: null, unsubscribed_at: null, created_at: nowIso, updated_at: nowIso },
        { onConflict: "email", ignoreDuplicates: true },
      );
      check(result, "EMAIL_UNSUBSCRIBE_INSERT_FAILED");
    },
    async setTokenIfMissing({ email, token, nowIso }) {
      const result = await db.from(table).update({ token, updated_at: nowIso }).eq("email", email).is("token", null);
      check(result, "EMAIL_UNSUBSCRIBE_UPDATE_FAILED");
    },
    async markUnsubscribedByToken({ token, source, reason, nowIso }) {
      const result = await db
        .from(table)
        .update({ unsubscribed_at: nowIso, source, reason, updated_at: nowIso })
        .eq("token", token)
        .is("unsubscribed_at", null);
      check(result, "EMAIL_UNSUBSCRIBE_UPDATE_FAILED");
    },
    async markUnsubscribedByEmail({ email, source, reason, nowIso, token }) {
      const inserted = await db.from(table).upsert(
        { email, token, scope: "all", source, reason, unsubscribed_at: nowIso, created_at: nowIso, updated_at: nowIso },
        { onConflict: "email", ignoreDuplicates: true },
      );
      check(inserted, "EMAIL_UNSUBSCRIBE_INSERT_FAILED");
      const updated = await db
        .from(table)
        .update({ unsubscribed_at: nowIso, source, reason, updated_at: nowIso })
        .eq("email", email)
        .is("unsubscribed_at", null);
      check(updated, "EMAIL_UNSUBSCRIBE_UPDATE_FAILED");
    },
    async hasProviderSuppressionEvent({ email, learnerProfileId }) {
      const types = [...SUPPRESSING_EMAIL_EVENT_TYPES];
      if (learnerProfileId) {
        const byLearner = await db
          .from("learner_email_events")
          .select("id")
          .eq("learner_profile_id", learnerProfileId)
          .in("event_type", types)
          .limit(1);
        check(byLearner, "EMAIL_EVENTS_READ_FAILED");
        if (((byLearner.data ?? []) as unknown[]).length) return true;
      }
      const deliveries = await db
        .from("learner_email_deliveries")
        .select("id")
        .ilike("recipient_email", escapeLikePattern(email))
        .limit(500);
      check(deliveries, "EMAIL_DELIVERIES_READ_FAILED");
      const ids = ((deliveries.data ?? []) as Array<{ id: string }>).map((row) => row.id);
      if (!ids.length) return false;
      const byAddress = await db.from("learner_email_events").select("id").in("delivery_id", ids).in("event_type", types).limit(1);
      check(byAddress, "EMAIL_EVENTS_READ_FAILED");
      return ((byAddress.data ?? []) as unknown[]).length > 0;
    },
  };
}

/** Throws a named error when the email_unsubscribes.token column is missing (migration not applied). */
export async function assertUnsubscribeSchemaReady(db: SupabaseLikeClient): Promise<void> {
  const result = await db.from("email_unsubscribes").select("email,token,unsubscribed_at").limit(1);
  if (result?.error) throw new Error(`UNSUBSCRIBE_SCHEMA_NOT_READY:${result.error.message ?? "unknown"}`);
}

/** In-memory store for tests and local runs without a database. */
export function memoryUnsubscribeStore(options: { suppressedByProvider?: Iterable<string>; failWith?: string } = {}): UnsubscribeStore & {
  rows: Map<string, UnsubscribeRow & { source: string | null; reason: string | null }>;
} {
  const rows = new Map<string, UnsubscribeRow & { source: string | null; reason: string | null }>();
  const providerSuppressed = new Set(options.suppressedByProvider ?? []);
  const byToken = (token: string) => Array.from(rows.values()).find((row) => row.token === token) ?? null;
  return {
    rows,
    async findByEmail(email) {
      if (options.failWith) throw new Error(options.failWith);
      const row = rows.get(email);
      return row ? { email: row.email, token: row.token, unsubscribedAt: row.unsubscribedAt } : null;
    },
    async findByToken(token) {
      const row = byToken(token);
      return row ? { email: row.email, token: row.token, unsubscribedAt: row.unsubscribedAt } : null;
    },
    async insertIfAbsent({ email, token }) {
      if (!rows.has(email)) rows.set(email, { email, token, unsubscribedAt: null, source: "issued", reason: null });
    },
    async setTokenIfMissing({ email, token }) {
      const row = rows.get(email);
      if (row && !row.token) row.token = token;
    },
    async markUnsubscribedByToken({ token, source, reason, nowIso }) {
      const row = byToken(token);
      if (row && !row.unsubscribedAt) Object.assign(row, { unsubscribedAt: nowIso, source, reason });
    },
    async markUnsubscribedByEmail({ email, source, reason, nowIso, token }) {
      const row = rows.get(email);
      if (!row) rows.set(email, { email, token, unsubscribedAt: nowIso, source, reason });
      else if (!row.unsubscribedAt) Object.assign(row, { unsubscribedAt: nowIso, source, reason });
    },
    async hasProviderSuppressionEvent({ email, learnerProfileId }) {
      return providerSuppressed.has(email) || Boolean(learnerProfileId && providerSuppressed.has(learnerProfileId));
    },
  };
}
