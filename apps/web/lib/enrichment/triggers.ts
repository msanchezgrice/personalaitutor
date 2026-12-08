import "server-only";

import { headers } from "next/headers";
import { hasGpcSignal } from "@/lib/privacy-signals";
import { normalizeEnrichmentEmail } from "@/lib/enrichment/email";
import { runAfterResponse } from "@/lib/enrichment/after-response";
import { enrichContactEmail, isContactEnrichmentConfigured } from "@/lib/enrichment/enrich";

/**
 * The only entry points non-admin code may import from `lib/enrichment/`.
 * Both return void: they never hand enrichment data back to the caller, and
 * the work runs after the response is sent (`after()` from next/server), so
 * it can neither slow down nor break the user's request.
 */

/** Career map email saved (first capture). `gpc` is the request's `Sec-GPC: 1`. */
export function triggerCareerMapEnrichment(input: { email: string; careerMapId: string; gpc: boolean }): void {
  try {
    if (!isContactEnrichmentConfigured()) return;
    runAfterResponse(() =>
      enrichContactEmail({ email: input.email, source: "career_map", careerMapId: input.careerMapId, gpc: input.gpc }),
    );
  } catch {
    // Never break the caller.
  }
}

// In-process memo so repeat profile reads in one instance do not touch the store.
const signupMemo = new Set<string>();
const SIGNUP_MEMO_MAX = 5000;

export function resetSignupEnrichmentMemoForTests(): void {
  signupMemo.clear();
}

async function requestHasGpc(): Promise<boolean> {
  try {
    return hasGpcSignal(await headers());
  } catch {
    return false; // no request scope (webhooks run in one, tests do not)
  }
}

/**
 * Account created: called from `runtimeGetOrCreateProfile` when it creates a
 * new learner profile with an email. One lookup per email is enforced by
 * `enrichContactEmail`; the memo keeps repeat calls in this process free.
 */
export function triggerSignupEnrichment(input: { email: string | null | undefined; learnerProfileId: string }): void {
  try {
    const email = normalizeEnrichmentEmail(input.email);
    if (!email || signupMemo.has(email)) return;
    if (!isContactEnrichmentConfigured()) return;
    if (signupMemo.size >= SIGNUP_MEMO_MAX) signupMemo.clear();
    signupMemo.add(email);
    // Read the GPC header now: server components cannot read headers inside after().
    const gpc = requestHasGpc();
    runAfterResponse(async () =>
      enrichContactEmail({ email, source: "signup", learnerProfileId: input.learnerProfileId, gpc: await gpc }),
    );
  } catch {
    // Never break the caller.
  }
}
