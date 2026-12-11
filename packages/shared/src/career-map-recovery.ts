import {
  CAREER_MAP_FIT_LABELS,
  describeCareerMapRole,
  describeCareerMapRoles,
  type CareerMap,
} from "./career-map";
import { formatIsoDate } from "./career-catalog";

/**
 * Career Map follow-up emails: someone made a map, left an email address and
 * did not sign up. Pure: schedule decision, links and copy. The sweep lives in
 * apps/web/lib/career-map/recovery.ts and runs once a day.
 *
 * Two touches per map, both anchored to when the address was left
 * (career_maps.email_captured_at). The person already got the "Your Career
 * Map" email they asked for at that moment, so the first follow-up waits a day.
 *   touch 1  24-72h after the address was left
 *   touch 2  96-192h after, only if touch 1 was sent, and 48h+ after touch 1
 * A touch whose window has closed is never sent late, so maps that exist when
 * this ships get only what is still open (never a burst of old touches).
 * Per address, across all of its maps: each touch once, and 48h+ between any
 * two follow-ups.
 */

export const CAREER_MAP_RECOVERY_SCHEDULE = {
  touch1: { minAgeHours: 24, maxAgeHours: 72 },
  touch2: { minAgeHours: 96, maxAgeHours: 192, minHoursAfterTouch1: 48 },
  minHoursBetweenEmailsToOneAddress: 48,
} as const;

/** How far back the sweep looks for maps (the end of the touch 2 window). */
export const CAREER_MAP_RECOVERY_LOOKBACK_HOURS = CAREER_MAP_RECOVERY_SCHEDULE.touch2.maxAgeHours;

export type CareerMapRecoveryTouch = 1 | 2;

export const CAREER_MAP_RECOVERY_CAMPAIGN_KEYS: Record<CareerMapRecoveryTouch, string> = {
  1: "career_map_recovery_touch_1",
  2: "career_map_recovery_touch_2",
};

export type CareerMapRecoverySkipReason =
  | "not_due"
  | "window_closed"
  | "touch_1_not_sent"
  | "all_touches_done"
  | "address_already_got_touch"
  | "address_recently_emailed"
  | "invalid_capture_time";

type TouchState = { status: "sending" | "sent" | "failed"; sentAt: string | null };

const HOUR_MS = 60 * 60 * 1000;

/**
 * Which touch (if any) is due for one map now. `mapTouches` are this map's
 * ledger rows; `addressTouchesSent` and `lastAddressSendAt` cover every map of
 * the same address (rows that are sending or sent).
 */
export function decideCareerMapRecoveryTouch(input: {
  capturedAt: string;
  nowMs: number;
  mapTouches: Partial<Record<CareerMapRecoveryTouch, TouchState>>;
  addressTouchesSent: CareerMapRecoveryTouch[];
  lastAddressSendAt: string | null;
}): { touch: CareerMapRecoveryTouch } | { touch: null; reason: CareerMapRecoverySkipReason } {
  const capturedMs = Date.parse(input.capturedAt);
  if (!Number.isFinite(capturedMs)) return { touch: null, reason: "invalid_capture_time" };
  const ageHours = (input.nowMs - capturedMs) / HOUR_MS;
  const schedule = CAREER_MAP_RECOVERY_SCHEDULE;

  let touch: CareerMapRecoveryTouch;
  const t1 = input.mapTouches[1];
  if (input.mapTouches[2]) return { touch: null, reason: "all_touches_done" };
  if (!t1) {
    if (ageHours < schedule.touch1.minAgeHours) return { touch: null, reason: "not_due" };
    if (ageHours > schedule.touch1.maxAgeHours) return { touch: null, reason: "window_closed" };
    touch = 1;
  } else {
    if (t1.status !== "sent") return { touch: null, reason: "touch_1_not_sent" };
    if (ageHours > schedule.touch2.maxAgeHours) return { touch: null, reason: "window_closed" };
    if (ageHours < schedule.touch2.minAgeHours) return { touch: null, reason: "not_due" };
    const t1SentMs = Date.parse(t1.sentAt ?? "");
    if (Number.isFinite(t1SentMs) && (input.nowMs - t1SentMs) / HOUR_MS < schedule.touch2.minHoursAfterTouch1) {
      return { touch: null, reason: "not_due" };
    }
    touch = 2;
  }

  if (input.addressTouchesSent.includes(touch)) return { touch: null, reason: "address_already_got_touch" };
  const lastMs = Date.parse(input.lastAddressSendAt ?? "");
  if (Number.isFinite(lastMs) && (input.nowMs - lastMs) / HOUR_MS < schedule.minHoursBetweenEmailsToOneAddress) {
    return { touch: null, reason: "address_recently_emailed" };
  }
  return { touch };
}

// --- links -------------------------------------------------------------------------

function withUtm(url: URL, campaignKey: string, content: string) {
  url.searchParams.set("utm_source", "email");
  url.searchParams.set("utm_medium", "lifecycle");
  url.searchParams.set("utm_campaign", campaignKey);
  url.searchParams.set("utm_content", content);
  return url.toString();
}

function siteUrl(baseUrl: string, path: string) {
  return new URL(path, `${baseUrl.replace(/\/+$/, "")}/`);
}

/** The person's own map, at its existing token URL. */
export function buildCareerMapRecoveryMapUrl(input: { baseUrl: string; mapToken: string; campaignKey: string }) {
  return withUtm(siteUrl(input.baseUrl, `/map/${encodeURIComponent(input.mapToken)}`), input.campaignKey, "open_map");
}

/**
 * Sign up, then the 90-Day Career Switch checkout. /sign-up sends a new
 * account to `redirect_url`; the dashboard reads `plan=career_switch_90d` and
 * `billing_resume=1` and starts that checkout on arrival
 * (apps/web/lib/billing.ts shouldAutoStartBillingResume), returning to Proof
 * Studio after payment. `from=pricing&plan=career_switch_90d` gives sign-up its
 * 90-day panel.
 */
export function buildCareerMapRecoveryOfferUrl(input: { baseUrl: string; campaignKey: string }) {
  const redirect = "/dashboard?return_to=%2Fdashboard%2Fproof&plan=career_switch_90d&billing_resume=1";
  const url = siteUrl(input.baseUrl, "/sign-up");
  url.searchParams.set("redirect_url", redirect);
  url.searchParams.set("from", "pricing");
  url.searchParams.set("plan", "career_switch_90d");
  return withUtm(url, input.campaignKey, "career_switch_90d");
}

function buildPricingUrl(input: { baseUrl: string; campaignKey: string }) {
  return withUtm(siteUrl(input.baseUrl, "/pricing"), input.campaignKey, "pricing");
}

// --- copy --------------------------------------------------------------------------

const BRAND = "My AI Skill Tutor";
const NUMBER_WORDS = ["no", "one", "two", "three", "four", "five", "six"];

function escapeHtml(input: string) {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function mapContentsLine(alternateCount: number) {
  if (alternateCount <= 0) return "one strongest match";
  const word = NUMBER_WORDS[alternateCount] ?? String(alternateCount);
  return `one strongest match and ${word} alternate${alternateCount === 1 ? "" : "s"}`;
}

export type CareerMapRecoveryEmail = {
  touch: CareerMapRecoveryTouch;
  campaignKey: string;
  subject: string;
  primaryTitle: string | null;
  html: string;
  text: string;
};

type Block = { kind: "p"; text: string } | { kind: "cta"; label: string; url: string } | { kind: "link"; label: string; url: string };

function render(blocks: Block[], unsubscribeUrl: string) {
  const htmlBlocks = blocks
    .map((block) => {
      if (block.kind === "p") return `<p style="margin:0 0 14px;line-height:1.6;color:#334155;">${escapeHtml(block.text)}</p>`;
      if (block.kind === "cta") {
        return `<p style="margin:4px 0 18px;"><a href="${escapeHtml(block.url)}" style="display:inline-block;background:#047857;color:#ffffff;padding:12px 18px;border-radius:10px;text-decoration:none;font-weight:600;">${escapeHtml(block.label)}</a></p>`;
      }
      return `<p style="margin:0 0 14px;line-height:1.6;color:#334155;"><a href="${escapeHtml(block.url)}" style="color:#047857;">${escapeHtml(block.label)}</a></p>`;
    })
    .join("");
  const html = `<div style="font-family:Inter,Arial,sans-serif;color:#0f172a;background:#f8fafc;padding:24px">
<div style="max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;padding:24px">
<div style="margin:0 0 16px;padding-bottom:12px;border-bottom:1px solid #e2e8f0;font-size:15px;font-weight:700;">${BRAND}</div>
${htmlBlocks}
<p style="margin:20px 0 0;padding-top:12px;border-top:1px solid #e2e8f0;font-size:12px;line-height:1.6;color:#64748b;">You get this because you left this address on your Career Map at ${BRAND}. Don't want these emails? <a href="${escapeHtml(unsubscribeUrl)}" style="color:#047857;">Unsubscribe</a>: ${escapeHtml(unsubscribeUrl)}</p>
</div></div>`;
  const text = [
    ...blocks.map((block) => (block.kind === "p" ? block.text : `${block.label}: ${block.url}`)),
    "--",
    `You get this because you left this address on your Career Map at ${BRAND}. Don't want these emails? Unsubscribe: ${unsubscribeUrl}`,
  ].join("\n\n");
  return { html, text };
}

/**
 * Copy rules (tested): brand "My AI Skill Tutor"; the paid product is the
 * 90-Day Career Switch, $99 one-time for 90 days, no auto-renew; the monthly
 * plan is $49.99/month with a 7-day trial; counts are "US postings, last 30
 * days, checked <date>"; titles are "job titles employers post" matched to the
 * person's own résumé; no implied career moves, no fixed role count, no urgency.
 */
export function buildCareerMapRecoveryEmail(input: {
  touch: CareerMapRecoveryTouch;
  map: CareerMap;
  baseUrl: string;
  mapToken: string;
  unsubscribeUrl: string;
}): CareerMapRecoveryEmail {
  const { touch, map } = input;
  const campaignKey = CAREER_MAP_RECOVERY_CAMPAIGN_KEYS[touch];
  const roles = describeCareerMapRoles(map);
  const roleOptions = { previousTitle: map.person?.previousTitle ?? null };
  const alternateCount = (map.alternates ?? []).filter((alt) => describeCareerMapRole(alt, roleOptions)).length;
  const primary = roles.primary;
  const primaryTitle = primary?.postedTitle ?? null;
  const fitLabel = map.primary?.fit ? CAREER_MAP_FIT_LABELS[map.primary.fit] : null;
  const firstName = map.person?.displayName?.trim().split(/\s+/)[0] ?? null;
  const greeting = firstName ? `Hi ${firstName},` : "Hi,";
  const mapUrl = buildCareerMapRecoveryMapUrl({ baseUrl: input.baseUrl, mapToken: input.mapToken, campaignKey });
  const offerUrl = buildCareerMapRecoveryOfferUrl({ baseUrl: input.baseUrl, campaignKey });
  const offerLine =
    "The 90-Day Career Switch is $99 one-time for 90 days: no subscription, no auto-renew, and a 7-day money-back guarantee. You get guided modules with an AI tutor that knows your Career Map, your own portfolio site with a proof tool hiring managers can try, and skill badges anyone can check.";
  const offerCta = { kind: "cta" as const, label: "Start the 90-Day Career Switch ($99)", url: offerUrl };

  if (touch === 1) {
    const countLine = primary?.count
      ? `${primary.postedTitle}: ${primary.count.count.toLocaleString("en-US")} US postings, last 30 days, checked ${formatIsoDate(primary.count.checkedAt)}.`
      : null;
    const blocks: Block[] = [
      { kind: "p", text: greeting },
      {
        kind: "p",
        text: `Your Career Map from ${BRAND} is saved at its own link, so you can open it again any time. It holds ${mapContentsLine(alternateCount)}: job titles employers post, matched to your own résumé.`,
      },
      ...(primaryTitle
        ? [{ kind: "p" as const, text: `Your strongest match: ${primaryTitle}${fitLabel ? ` (${fitLabel.toLowerCase()})` : ""}.` }]
        : []),
      ...(countLine ? [{ kind: "p" as const, text: countLine }] : []),
      { kind: "cta", label: "Open your Career Map", url: mapUrl },
      { kind: "p", text: `If you want help building toward ${primaryTitle ?? "one of those titles"}, that is the next step. ${offerLine}` },
      offerCta,
      { kind: "p", text: "A Career Map is a starting point, not a hiring prediction." },
    ];
    const subject = primaryTitle ? `Your Career Map is saved: ${primaryTitle}` : "Your Career Map is saved";
    return { touch, campaignKey, subject, primaryTitle, ...render(blocks, input.unsubscribeUrl) };
  }

  const pricingUrl = buildPricingUrl({ baseUrl: input.baseUrl, campaignKey });
  const blocks: Block[] = [
    { kind: "p", text: greeting },
    {
      kind: "p",
      text: `A few days ago you made a Career Map at ${BRAND}.${primaryTitle ? ` Your strongest match was ${primaryTitle}, one of the job titles employers post that fit your résumé.` : " It lists job titles employers post that fit your résumé."}`,
    },
    { kind: "p", text: `If you want to work toward it with help, here is what that looks like. ${offerLine}` },
    offerCta,
    { kind: "link", label: "Prefer to pay monthly? $49.99/month with a 7-day free trial. Compare both on the pricing page", url: pricingUrl },
    { kind: "link", label: "Or just look at your map again", url: mapUrl },
    { kind: "p", text: "This is the last email we will send about this map." },
  ];
  return {
    touch,
    campaignKey,
    subject: "One more note about your Career Map",
    primaryTitle,
    ...render(blocks, input.unsubscribeUrl),
  };
}
