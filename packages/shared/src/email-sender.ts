/**
 * One sender rule for every Resend send, in the web app and the worker, so the
 * two cannot drift. The sender comes only from `RESEND_FROM_EMAIL` (form:
 * `My AI Skill Tutor <name@verified-domain>`). There is no fallback to
 * Resend's shared test sender (`onboarding@resend.dev`): Resend only delivers
 * that sender to the account owner and answers 403 for everyone else, which
 * failed the worker's emails silently for months. A missing sender is now a
 * specific error the caller records and logs.
 */

export const RESEND_FROM_EMAIL_MISSING = "RESEND_FROM_EMAIL_MISSING" as const;

export type ResendSenderResult =
  | { ok: true; from: string }
  | { ok: false; errorCode: typeof RESEND_FROM_EMAIL_MISSING };

export function resolveResendSender(
  env: Record<string, string | undefined> = typeof process !== "undefined" ? process.env : {},
): ResendSenderResult {
  const configured = env.RESEND_FROM_EMAIL?.trim();
  if (!configured) return { ok: false, errorCode: RESEND_FROM_EMAIL_MISSING };
  return { ok: true, from: configured };
}

export const RESEND_FROM_EMAIL_MISSING_MESSAGE =
  "RESEND_FROM_EMAIL is not set: no email is sent. Set it to the verified sender, in the form `My AI Skill Tutor <name@your-verified-domain>`.";
