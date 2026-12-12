import "server-only";

import { buildAssessmentMessage, RESEND_FROM_EMAIL_MISSING_MESSAGE, resolveResendSender } from "@aitutor/shared";

/**
 * Delivers the AI-readiness report link to the email captured at the end of
 * the anonymous assessment. Follows the repo's Resend pattern
 * (`sendWelcomeEmail` in runtime.ts): missing RESEND_API_KEY skips gracefully
 * (returns false) — email delivery is best-effort, unlike report generation.
 */

export async function sendAssessmentReportEmail(input: {
  to: string;
  name?: string | null;
  score: number;
  headline: string;
  reportUrl: string;
}): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return false;
  const sender = resolveResendSender();
  if (!sender.ok) {
    console.error(`[assessment-report-email] not sent: ${sender.errorCode}. ${RESEND_FROM_EMAIL_MISSING_MESSAGE}`);
    return false;
  }

  const displayName = input.name?.trim() || "there";
  const { subject, html, text } = buildAssessmentMessage({ ...input, name: displayName });

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      from: sender.from,
      to: [input.to],
      subject,
      html,
      text,
    }),
  });

  return res.ok;
}
