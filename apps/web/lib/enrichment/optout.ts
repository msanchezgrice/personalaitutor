import "server-only";

import { createHash } from "node:crypto";
import { normalizeEnrichmentEmail } from "@/lib/enrichment/email";
import { deleteContactEnrichmentByEmail, deleteOptoutHash, hasOptoutHash, insertOptoutHash } from "@/lib/enrichment/store";

/**
 * Opt-outs from contact enrichment. We keep a salted sha256 of the
 * lower-cased email, never the email itself. Salt: CONTACT_ENRICHMENT_SALT,
 * else SUPABASE_SERVICE_ROLE_KEY under a fixed label (so a hash is stable
 * across instances without a new secret). Changing the salt orphans every
 * existing opt-out, so set CONTACT_ENRICHMENT_SALT once and keep it.
 */

const FALLBACK_LABEL = "contact-enrichment-optout:v1:";

function salt(): string {
  const explicit = process.env.CONTACT_ENRICHMENT_SALT?.trim();
  if (explicit) return explicit;
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY)?.trim();
  if (serviceKey) return `${FALLBACK_LABEL}${serviceKey}`;
  return FALLBACK_LABEL;
}

export function hashOptoutEmail(email: string): string {
  return createHash("sha256").update(`${salt()}\n${email.trim().toLowerCase()}`).digest("hex");
}

/** Adds an opt-out and deletes any stored enrichment for that email. */
export async function addEnrichmentOptout(input: { email: string; note?: string | null }): Promise<{ deleted: number } | null> {
  const email = normalizeEnrichmentEmail(input.email);
  if (!email) return null;
  const note = input.note?.trim().slice(0, 500) || null;
  await insertOptoutHash(hashOptoutEmail(email), note);
  const deleted = await deleteContactEnrichmentByEmail(email);
  return { deleted };
}

export async function isEmailOptedOut(email: string): Promise<boolean> {
  const normalized = normalizeEnrichmentEmail(email);
  if (!normalized) return false;
  return hasOptoutHash(hashOptoutEmail(normalized));
}

/** Undo an opt-out. Does not trigger a lookup by itself. */
export async function removeEnrichmentOptout(email: string): Promise<boolean | null> {
  const normalized = normalizeEnrichmentEmail(email);
  if (!normalized) return null;
  return deleteOptoutHash(hashOptoutEmail(normalized));
}
