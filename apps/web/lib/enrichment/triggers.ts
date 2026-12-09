import "server-only";

/**
 * Automatic background contact-lookup enrichment is disabled. Career map
 * email capture and account sign-up only store the email and send the
 * requested map/account emails without calling third-party person lookup APIs.
 */
export const CONTACT_ENRICHMENT_ENABLED = false;

/** No-op: automatic contact lookup on career map email save is disabled. */
export function triggerCareerMapEnrichment(_input: { email: string; careerMapId: string; gpc: boolean }): void {
  // Intentionally disabled.
}

export function resetSignupEnrichmentMemoForTests(): void {
  // Intentionally disabled.
}

/** No-op: automatic contact lookup on account creation is disabled. */
export function triggerSignupEnrichment(_input: { email: string | null | undefined; learnerProfileId: string }): void {
  // Intentionally disabled.
}
