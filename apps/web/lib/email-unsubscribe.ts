import "server-only";

import {
  memoryUnsubscribeStore,
  prepareMarketingEmail,
  supabaseUnsubscribeStore,
  type MarketingEmailPreparation,
  type UnsubscribeStore,
} from "@aitutor/shared";
import { getSiteUrl } from "@/lib/site";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/**
 * Web side of the shared unsubscribe mechanism (packages/shared/src/email-unsubscribe.ts).
 * PERSISTENCE_MODE=memory (tests, local runs without a database) uses one
 * in-memory store per process; everything else uses Supabase.
 */

declare global {
  var __aitutorUnsubscribeMemoryStore: ReturnType<typeof memoryUnsubscribeStore> | undefined;
}

function memoryMode() {
  return process.env.PERSISTENCE_MODE?.trim().toLowerCase() === "memory";
}

export function getUnsubscribeStore(): UnsubscribeStore {
  if (memoryMode()) {
    globalThis.__aitutorUnsubscribeMemoryStore ??= memoryUnsubscribeStore();
    return globalThis.__aitutorUnsubscribeMemoryStore;
  }
  return supabaseUnsubscribeStore(getSupabaseAdminClient());
}

export function resetMemoryUnsubscribeStore(options?: Parameters<typeof memoryUnsubscribeStore>[0]) {
  globalThis.__aitutorUnsubscribeMemoryStore = memoryUnsubscribeStore(options);
  return globalThis.__aitutorUnsubscribeMemoryStore;
}

/** Suppression check + unsubscribe link for one non-transactional email from the web app. */
export async function prepareWebMarketingEmail(input: {
  email: string;
  learnerProfileId?: string | null;
}): Promise<MarketingEmailPreparation> {
  let store: UnsubscribeStore;
  try {
    store = getUnsubscribeStore();
  } catch (error) {
    return {
      send: false,
      reason: "SUPPRESSION_LOOKUP_FAILED",
      detail: error instanceof Error ? error.message.slice(0, 200) : "unknown",
    };
  }
  return prepareMarketingEmail(store, { email: input.email, learnerProfileId: input.learnerProfileId ?? null, baseUrl: getSiteUrl() });
}
