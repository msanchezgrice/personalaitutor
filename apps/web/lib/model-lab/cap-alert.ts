import "server-only";

import { RESEND_FROM_EMAIL_MISSING_MESSAGE, resolveResendSender } from "@aitutor/shared";
import { adminEmailAllowlist } from "@/lib/admin-access";
import { captureServerPosthogEvent } from "@/lib/posthog-server";
import { BRAND_NAME } from "@/lib/site";

/**
 * Alerts the owner when Model Lab nears or hits its global training cap
 * (MODEL_LAB_GLOBAL_RUNS_PER_MONTH, 30 by default). Three places, so it is
 * hard to miss:
 * 1. console.error with "[model-lab-cap]": shows in Vercel runtime errors.
 * 2. PostHog event "model_lab_global_cap" (kind near | hit).
 * 3. An email to the first ADMIN_EMAIL_ALLOWLIST address via Resend.
 * "near" fires once, on the run that reaches 80% of the cap. "hit" fires when
 * a learner is turned away; repeats are held back for 6 hours per instance.
 */
export type ModelLabCapAlertKind = "near" | "hit";

const NEAR_FRACTION = 0.8;
const REPEAT_MS = 6 * 60 * 60 * 1000;
const lastSent = new Map<ModelLabCapAlertKind, number>();

/** The run count at which the "near" alert fires (the 24th run of 30). */
export function modelLabNearCapThreshold(cap: number): number {
  return Math.max(1, Math.ceil(cap * NEAR_FRACTION));
}

export function shouldSendModelLabCapAlert(kind: ModelLabCapAlertKind, nowMs: number, sent = lastSent): boolean {
  const last = sent.get(kind);
  if (last !== undefined && nowMs - last < REPEAT_MS) return false;
  sent.set(kind, nowMs);
  return true;
}

export function buildModelLabCapAlertEmail(input: { kind: ModelLabCapAlertKind; total: number; cap: number }) {
  const subject =
    input.kind === "hit"
      ? `${BRAND_NAME}: Model Lab hit its training cap (${input.total} of ${input.cap} runs)`
      : `${BRAND_NAME}: Model Lab is near its training cap (${input.total} of ${input.cap} runs)`;
  const text = [
    input.kind === "hit"
      ? `A learner was just turned away: Model Lab has used ${input.total} of its ${input.cap} training runs in the last 30 days.`
      : `Model Lab has used ${input.total} of its ${input.cap} training runs in the last 30 days.`,
    "",
    "To allow more runs, raise MODEL_LAB_GLOBAL_RUNS_PER_MONTH in Vercel (project personalaitutor) and redeploy.",
    "Check your River credit first: each run is billed by River.",
  ].join("\n");
  return { subject, text };
}

export async function sendModelLabCapAlert(input: {
  kind: ModelLabCapAlertKind;
  total: number;
  cap: number;
  nowMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<void> {
  const nowMs = input.nowMs ?? Date.now();
  if (!shouldSendModelLabCapAlert(input.kind, nowMs)) return;
  const fetchImpl = input.fetchImpl ?? fetch;

  console.error(`[model-lab-cap] ${input.kind}: ${input.total} of ${input.cap} training runs used in the last 30 days`);

  await Promise.allSettled([
    captureServerPosthogEvent({
      event: "model_lab_global_cap",
      distinctId: "system:model-lab",
      properties: { kind: input.kind, total: input.total, cap: input.cap },
      fetchImpl,
    }),
    emailOwner(input, fetchImpl),
  ]);
}

async function emailOwner(input: { kind: ModelLabCapAlertKind; total: number; cap: number }, fetchImpl: typeof fetch) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const to = [...adminEmailAllowlist()][0];
  if (!apiKey || !to) return;
  const { subject, text } = buildModelLabCapAlertEmail(input);
  const sender = resolveResendSender();
  if (!sender.ok) {
    console.error(`[model-lab-cap] alert email not sent: ${sender.errorCode}. ${RESEND_FROM_EMAIL_MISSING_MESSAGE}`);
    return;
  }
  const from = sender.from;
  const res = await fetchImpl("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, text }),
  });
  if (!res.ok) console.error(`[model-lab-cap] alert email failed with status ${res.status}`);
}
