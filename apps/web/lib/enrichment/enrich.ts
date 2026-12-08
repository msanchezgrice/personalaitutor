import "server-only";

import { isSkippedEnrichmentEmail, normalizeEnrichmentEmail } from "@/lib/enrichment/email";
import { isEmailOptedOut } from "@/lib/enrichment/optout";
import {
  ENFORMION_PROVIDER,
  readEnformionCredentials,
  searchEnformionPersonByEmail,
} from "@/lib/enrichment/provider-enformion";
import {
  claimErroredContactEnrichment,
  countProviderCallsSince,
  getContactEnrichmentByEmail,
  insertContactEnrichment,
  updateContactEnrichment,
  type ContactEnrichmentRecord,
  type EnrichmentSource,
} from "@/lib/enrichment/store";

/**
 * Contact enrichment for an email a visitor gave us. Rules, in order:
 *  1. normalise the email (invalid -> skipped)
 *  2. not configured (ENFORMION_AP_NAME / ENFORMION_AP_PASSWORD) -> skipped, no record
 *  3. Global Privacy Control -> record `skipped_gpc`, no lookup (now or later)
 *  4. opted out -> `opted_out`, no provider call, nothing stored
 *  5. obvious non-people -> skipped, no record
 *  6. one lookup per email, ever; an `error` may be retried after 24 hours
 *  7. global daily cap on provider calls (CONTACT_ENRICHMENT_DAILY_CAP, default 200)
 *  8. call the provider and record `found` / `not_found` / `error`
 *
 * Never throws. Logs only status and counts: never the email, the response
 * or any part of either.
 */

export type EnrichOutcome =
  | "skipped_invalid"
  | "skipped_not_configured"
  | "skipped_gpc"
  | "opted_out"
  | "skipped_non_person"
  | "skipped_duplicate"
  | "skipped_cap"
  | "found"
  | "not_found"
  | "error";

export const ERROR_RETRY_AFTER_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_DAILY_CAP = 200;

let notConfiguredLogged = false;

/** Test hook: lets the "not configured" notice log again. */
export function resetEnrichmentLogStateForTests(): void {
  notConfiguredLogged = false;
}

export function isContactEnrichmentConfigured(): boolean {
  if (readEnformionCredentials()) return true;
  if (!notConfiguredLogged) {
    notConfiguredLogged = true;
    console.info("[enrichment] contact enrichment is not configured; lookups are skipped");
  }
  return false;
}

export function contactEnrichmentDailyCap(): number {
  const parsed = Number.parseInt(String(process.env.CONTACT_ENRICHMENT_DAILY_CAP ?? ""), 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : DEFAULT_DAILY_CAP;
}

function startOfUtcDay(now = new Date()): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
}

function log(outcome: EnrichOutcome, source: EnrichmentSource, extra?: Record<string, number | string>) {
  console.info("[enrichment] lookup", { outcome, source, ...(extra ?? {}) });
}

/** Whether an existing record blocks a new lookup. */
function blocksLookup(record: ContactEnrichmentRecord, now: number): boolean {
  if (record.status === "error" || record.status === "pending") {
    const requested = Date.parse(record.requestedAt);
    return Number.isFinite(requested) && now - requested < ERROR_RETRY_AFTER_MS;
  }
  return true; // found, not_found, skipped_gpc, opted_out: final
}

export async function enrichContactEmail(input: {
  email: string | null | undefined;
  source: EnrichmentSource;
  careerMapId?: string | null;
  learnerProfileId?: string | null;
  gpc?: boolean;
}): Promise<EnrichOutcome> {
  const source = input.source;
  try {
    const email = normalizeEnrichmentEmail(input.email);
    if (!email) return "skipped_invalid";

    const credentials = readEnformionCredentials();
    if (!credentials) {
      isContactEnrichmentConfigured();
      return "skipped_not_configured";
    }

    const careerMapId = input.careerMapId ?? null;
    const learnerProfileId = input.learnerProfileId ?? null;

    if (input.gpc) {
      const existing = await getContactEnrichmentByEmail(email);
      if (!existing) {
        await insertContactEnrichment({
          email,
          source,
          careerMapId,
          learnerProfileId,
          provider: ENFORMION_PROVIDER,
          status: "skipped_gpc",
          completedAt: new Date().toISOString(),
        });
      }
      log("skipped_gpc", source);
      return "skipped_gpc";
    }

    if (await isEmailOptedOut(email)) {
      log("opted_out", source);
      return "opted_out";
    }

    if (isSkippedEnrichmentEmail(email)) {
      log("skipped_non_person", source);
      return "skipped_non_person";
    }

    const existing = await getContactEnrichmentByEmail(email);
    if (existing && blocksLookup(existing, Date.now())) {
      log("skipped_duplicate", source);
      return "skipped_duplicate";
    }

    const callsToday = await countProviderCallsSince(startOfUtcDay());
    const cap = contactEnrichmentDailyCap();
    if (callsToday >= cap) {
      log("skipped_cap", source, { callsToday, cap });
      return "skipped_cap";
    }

    const claimed = existing
      ? await claimErroredContactEnrichment({
          id: existing.id,
          requestedBefore: new Date(Date.now() - ERROR_RETRY_AFTER_MS).toISOString(),
          source,
          careerMapId,
          learnerProfileId,
        })
      : await insertContactEnrichment({
          email,
          source,
          careerMapId,
          learnerProfileId,
          provider: ENFORMION_PROVIDER,
          status: "pending",
        });
    if (!claimed) {
      log("skipped_duplicate", source);
      return "skipped_duplicate";
    }

    const result = await searchEnformionPersonByEmail(email, credentials);
    const completedAt = new Date().toISOString();
    if (result.status === "error") {
      await updateContactEnrichment(claimed.id, {
        status: "error",
        error: result.error,
        raw: result.raw ?? null,
        completedAt,
      });
      log("error", source, { code: result.error });
      return "error";
    }

    await updateContactEnrichment(claimed.id, {
      status: result.status,
      matchCount: result.summary.matchCount,
      summary: result.summary,
      raw: result.raw,
      error: null,
      completedAt,
    });
    log(result.status, source, {
      matches: result.summary.matchCount,
      phones: result.summary.phones.length,
      addresses: result.summary.addresses.length,
      relatives: result.summary.relatives.length,
    });
    return result.status;
  } catch (error) {
    // Error messages from the store carry database text only, never the email; log the code part.
    const code = error instanceof Error ? error.message.split(":")[0].slice(0, 80) : "UNKNOWN";
    console.warn("[enrichment] lookup failed", { source, code });
    return "error";
  }
}
