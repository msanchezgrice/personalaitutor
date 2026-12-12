import { emailButton, emailParagraph, tutorEmail } from "./email-layout";
/**
 * Inactivity winback emails (rebuild Phase 3.5): 7/14/30-day nudges anchored
 * to the learner's assessment report ("your gap plan has N unfinished
 * steps"). Same campaign machinery + idempotency as lifecycle emails; the
 * sweep lives in `apps/web/lib/winback.ts`.
 *
 * This module is pure: window resolution + template.
 */

export const WINBACK_KEYS = ["winback_7", "winback_14", "winback_30"] as const;

export type WinbackKey = (typeof WINBACK_KEYS)[number];

export function isWinbackCampaignKey(value: string | null | undefined): value is WinbackKey {
  return WINBACK_KEYS.includes(value as WinbackKey);
}

export const WINBACK_WINDOWS_DAYS: Record<WinbackKey, { min: number; max: number | null }> = {
  winback_7: { min: 7, max: 14 },
  winback_14: { min: 14, max: 30 },
  winback_30: { min: 30, max: null },
};

/**
 * Which winback (if any) is due for a learner: mirrors
 * `resolveLifecycleEmailKey`'s window style — the CURRENT inactivity stage
 * fires once; earlier stages are never replayed once their window has passed.
 */
export function resolveWinbackKey(input: {
  lastActiveAt: string | null | undefined;
  sentKeys: string[];
  nowIso?: string;
}): WinbackKey | null {
  if (!input.lastActiveAt) return null;
  const lastActive = Date.parse(input.lastActiveAt);
  if (Number.isNaN(lastActive)) return null;

  const now = input.nowIso ? Date.parse(input.nowIso) : Date.now();
  if (Number.isNaN(now)) return null;

  const ageDays = (now - lastActive) / 86_400_000;
  const sent = new Set(input.sentKeys);

  for (const key of ["winback_30", "winback_14", "winback_7"] as const) {
    const window = WINBACK_WINDOWS_DAYS[key];
    const inWindow = ageDays >= window.min && (window.max === null || ageDays < window.max);
    if (inWindow && !sent.has(key)) return key;
  }
  return null;
}

export type WinbackEmailContext = {
  key: WinbackKey;
  baseUrl: string;
  learnerName: string;
  /** Display name of the learner's career path (never a raw id); null leaves it out. */
  careerPathName: string | null;
  readinessScore: number | null;
  /** Open gaps from the latest report that have no completed proof yet. */
  unfinishedGapCount: number;
  topGapTitle: string | null;
  dashboardUrl?: string;
};

export type WinbackEmail = {
  key: WinbackKey;
  subject: string;
  previewText: string;
  html: string;
  text: string;
};

export function buildWinbackEmail(context: WinbackEmailContext): WinbackEmail {
  const dashboardUrl = context.dashboardUrl ?? `${context.baseUrl.replace(/\/+$/, "")}/dashboard/`;
  const days = WINBACK_WINDOWS_DAYS[context.key].min;
  const gapCount = Math.max(0, Math.floor(context.unfinishedGapCount));
  const gapPhrase =
    gapCount > 0
      ? `your gap plan has ${gapCount} unfinished step${gapCount === 1 ? "" : "s"}`
      : "your gap plan is waiting for its next step";

  const subject =
    context.key === "winback_7"
      ? `It's been a week — ${gapPhrase}`
      : context.key === "winback_14"
        ? `Two weeks out: ${gapPhrase}`
        : `Your AI-readiness plan is going stale — ${gapPhrase}`;

  const scoreLine =
    context.readinessScore !== null
      ? `Your AI-readiness score is still ${context.readinessScore}/100 — it only moves when you close a gap with proof.`
      : "Your AI-readiness score is waiting on your first assessment.";

  const gapLine = context.topGapTitle
    ? `The highest-impact gap on your plan is still open: "${context.topGapTitle}".`
    : "Your next recommended module is ready in the dashboard.";

  const urgency =
    context.key === "winback_30"
      ? `It has been ${days} days since your last check-in. ${
          context.careerPathName ? `Your ${context.careerPathName} plan` : "Your plan"
        } is still there, and fifteen minutes gets you back on the board.`
      : `It has been ${days} days since your last check-in. One 15-minute action restarts your streak and counts toward this week's artifact.`;

  const previewText = `${gapPhrase[0].toUpperCase()}${gapPhrase.slice(1)} — 15 minutes gets you moving again.`;

  const html = tutorEmail({
    category: "Your learning plan",
    title: `${context.learnerName}, ${gapPhrase}.`,
    preview: previewText,
    contentHtml: [scoreLine, gapLine, urgency].map(emailParagraph).join("") +
      emailButton("Pick up where you left off", dashboardUrl),
  });

  const text = [
    `${context.learnerName}, ${gapPhrase}.`,
    scoreLine,
    gapLine,
    urgency,
    `Pick up where you left off: ${dashboardUrl}`,
  ].join("\n\n");

  return { key: context.key, subject, previewText, html, text };
}
