import { resolveResendSender } from "@aitutor/shared";

/** The configured sender, or null when RESEND_FROM_EMAIL is unset (no fallback to Resend's test sender). */
export function lifecycleFromAddress(): string | null {
  const sender = resolveResendSender();
  return sender.ok ? sender.from : null;
}

export async function sendResendEmail(input: {
  to: string;
  subject: string;
  html: string;
  text: string;
  idempotencyKey?: string;
  /** e.g. List-Unsubscribe headers from the shared unsubscribe helper. */
  headers?: Record<string, string>;
}) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return {
      ok: false as const,
      errorCode: "RESEND_API_KEY_MISSING",
    };
  }
  const sender = resolveResendSender();
  if (!sender.ok) {
    return {
      ok: false as const,
      errorCode: sender.errorCode,
      detail: "RESEND_FROM_EMAIL is not set on this service",
    };
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
        ...(input.idempotencyKey ? { "Idempotency-Key": input.idempotencyKey } : {}),
      },
      body: JSON.stringify({
        from: sender.from,
        to: [input.to],
        subject: input.subject,
        html: input.html,
        text: input.text,
        ...(input.headers && Object.keys(input.headers).length ? { headers: input.headers } : {}),
      }),
    });

    if (!response.ok) {
      const detail = await response.text();
      return {
        ok: false as const,
        errorCode: `RESEND_RESPONSE_${response.status}`,
        detail: detail.slice(0, 200),
      };
    }

    const payload = (await response.json().catch(() => null)) as { id?: unknown } | null;
    return {
      ok: true as const,
      messageId: typeof payload?.id === "string" && payload.id.trim() ? payload.id.trim() : null,
    };
  } catch (error) {
    return {
      ok: false as const,
      errorCode: "RESEND_REQUEST_FAILED",
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}
