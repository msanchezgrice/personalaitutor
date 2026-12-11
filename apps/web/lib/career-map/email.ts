import "server-only";

import {
  CAREER_MAP_FIT_LABELS,
  UNSUBSCRIBE_TOKEN_UNAVAILABLE,
  appendUnsubscribeFooter,
  buildUnsubscribeUrl,
  describeCareerMapRole,
  describeCareerMapRoles,
  getOrCreateUnsubscribeToken,
  resolveResendSender,
  type CareerMap,
  type UnsubscribeTokenResult,
} from "@aitutor/shared";
import { claimCareerMapEmailSend, releaseCareerMapEmailSend } from "@/lib/career-map/store";
import { getUnsubscribeStore } from "@/lib/email-unsubscribe";
import { BRAND_NAME, getSiteUrl } from "@/lib/site";

/**
 * Sends the "keep this map" email: the visitor's 4 matched job titles (primary
 * + 3 alternates) as employers post them, grounded translations, and link back
 * to their map. Old maps with retired ids show the real posted title plus one
 * short note per retired role; a raw id is never shown.
 * Best-effort: missing RESEND_API_KEY or a Resend error returns false without
 * breaking map saving.
 */


function escapeHtml(input: string) {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function buildCareerMapEmail(input: { map: CareerMap; mapUrl: string }) {
  const { map } = input;
  const roles = describeCareerMapRoles(map);
  const roleOptions = { previousTitle: map.person?.previousTitle ?? null };
  const newTitle = roles.primary?.postedTitle ?? null;
  const alternates = (map.alternates ?? []).flatMap((alt) => {
    const role = describeCareerMapRole(alt, roleOptions);
    return role ? [{ alt, role }] : [];
  });
  const legacyNotes = [roles.primary, ...alternates.map((entry) => entry.role)]
    .map((role) => role?.legacyNote ?? null)
    .filter((note): note is string => Boolean(note));
  const countLabel = roles.primary?.count?.label ?? null;
  const oldTitle = map.person.previousTitle;
  const fitLabel = CAREER_MAP_FIT_LABELS[map.primary.fit];
  const firstName = map.person.displayName?.split(/\s+/)[0] ?? null;
  const greeting = firstName ? `Hi ${firstName},` : "Hi,";
  const translations = map.translations.slice(0, 4);
  const alternatesCount = alternates.length;
  const url = escapeHtml(input.mapUrl);
  const deleteUrl = `${url}#delete-map`;

  const subject = newTitle
    ? alternatesCount
      ? `Your Career Map: ${newTitle} and ${alternatesCount} more`
      : `Your Career Map: ${newTitle}`
    : "Your Career Map";

  const translationRows = translations
    .map(
      (entry) => `
        <tr>
          <td style="padding:8px 0;border-top:1px solid #e2e8f0;color:#475569;font-size:14px;line-height:1.5;">${escapeHtml(entry.before)}</td>
          <td style="padding:8px 0 8px 12px;border-top:1px solid #e2e8f0;color:#0f172a;font-size:14px;font-weight:600;line-height:1.5;">${escapeHtml(entry.now)}</td>
        </tr>`,
    )
    .join("");

  const alternateListHtml = alternates
    .map(({ alt, role }) => {
      const altFit = alt.fit ? ` (${CAREER_MAP_FIT_LABELS[alt.fit]})` : "";
      return `<li style="margin:0 0 6px;color:#334155;font-size:14px;"><strong>${escapeHtml(role.postedTitle)}${escapeHtml(altFit)}</strong>: ${escapeHtml(alt.reason)}</li>`;
    })
    .join("");
  const legacyHtml = legacyNotes.length
    ? `<p style="margin:0 0 16px;font-size:12px;color:#64748b;">${legacyNotes.map((note) => escapeHtml(note)).join("<br/>")}</p>`
    : "";

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;color:#0f172a;background:#f8fafc;padding:24px">
      <div style="max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;padding:24px">
        <div style="margin:0 0 16px;padding-bottom:12px;border-bottom:1px solid #e2e8f0;font-size:15px;font-weight:700;">${escapeHtml(BRAND_NAME)}</div>
        <p style="margin:0 0 8px;color:#475569;">${escapeHtml(greeting)} here is the career map built from your experience.</p>
        <p style="margin:0 0 4px;font-size:13px;color:#64748b;">${escapeHtml(oldTitle)} &rarr;</p>
        <h1 style="margin:0 0 6px;font-size:26px;line-height:1.2;">${escapeHtml(newTitle ?? "Your career map")}</h1>
        <p style="margin:0 0 12px;font-size:13px;font-weight:600;color:#047857;">${escapeHtml(fitLabel)}</p>${
          countLabel ? `\n        <p style="margin:0 0 12px;font-size:13px;color:#475569;">${escapeHtml(countLabel)}.</p>` : ""
        }
        <p style="margin:0 0 18px;line-height:1.6;color:#334155;">${escapeHtml(map.primary.summary)}</p>
        <table role="presentation" style="width:100%;border-collapse:collapse;margin:0 0 20px;">
          <tr>
            <th align="left" style="padding:0 0 6px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#64748b;">What you did</th>
            <th align="left" style="padding:0 0 6px 12px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#64748b;">What it becomes</th>
          </tr>${translationRows}
        </table>
        ${
          alternateListHtml
            ? `<p style="margin:0 0 8px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#64748b;font-weight:700;">Other matched job titles</p>
        <ul style="margin:0 0 20px;padding-left:18px;">${alternateListHtml}</ul>`
            : ""
        }
        ${legacyHtml}
        <a href="${url}" style="display:inline-block;background:#047857;color:#ffffff;padding:12px 18px;border-radius:10px;text-decoration:none;font-weight:600;">Open your Career Map</a>
        <p style="margin:20px 0 0;font-size:12px;color:#64748b;">Or open this link: <a href="${url}" style="color:#047857;">${url}</a></p>
        <p style="margin:12px 0 0;font-size:12px;color:#64748b;">A career map is a starting hypothesis, not a hiring prediction. You can remove your résumé and map any time from <a href="${deleteUrl}" style="color:#047857;">your map page</a>.</p>
      </div>
    </div>
  `.trim();

  const text = [
    `${greeting} here is the career map built from your experience.`,
    "",
    newTitle ? `${oldTitle} -> ${newTitle} (${fitLabel})` : `${oldTitle} (${fitLabel})`,
    ...(countLabel ? [`${countLabel}.`] : []),
    map.primary.summary,
    "",
    ...translations.map((entry) => `- ${entry.before} -> ${entry.now}`),
    "",
    ...(alternates.length ? ["Other matched job titles:", ...alternates.map(({ alt, role }) => `- ${role.postedTitle}: ${alt.reason}`), ""] : []),
    ...(legacyNotes.length ? [...legacyNotes, ""] : []),
    `Open your Career Map: ${input.mapUrl}`,
    "",
    `A career map is a starting hypothesis, not a hiring prediction. Remove your résumé and map any time at ${input.mapUrl}#delete-map`,
  ].join("\n");

  return { subject, html, text };
}

/** Why an email did not go out: a missing setting or the provider's answer. Never contains the address. */
export type CareerMapEmailOutcome = { sent: true; reason: null } | { sent: false; reason: string };

async function sendResendEmail(input: { to: string; subject: string; html: string; text: string }): Promise<CareerMapEmailOutcome> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return { sent: false, reason: "RESEND_API_KEY_MISSING" };
  const sender = resolveResendSender();
  if (!sender.ok) return { sent: false, reason: sender.errorCode };

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from: sender.from,
        to: [input.to],
        subject: input.subject,
        html: input.html,
        text: input.text,
      }),
    });
    return res.ok ? { sent: true, reason: null } : { sent: false, reason: `RESEND_RESPONSE_${res.status}` };
  } catch {
    return { sent: false, reason: "RESEND_REQUEST_FAILED" };
  }
}

/**
 * The Career Map email is the one the person asked for a moment ago, so it is
 * sent even when the address opted out of marketing email, and it carries no
 * List-Unsubscribe headers. It does carry the footer link, so anyone can stop
 * the follow-ups from the first email. If no token can be had, the email still
 * goes out without the link and one line names the reason.
 */
async function withUnsubscribeFooter(body: { html: string; text: string }, to: string, mapId: string | null | undefined) {
  let token: UnsubscribeTokenResult;
  try {
    token = await getOrCreateUnsubscribeToken(getUnsubscribeStore(), to);
  } catch {
    token = { ok: false, errorCode: UNSUBSCRIBE_TOKEN_UNAVAILABLE };
  }
  if (!token.ok) {
    console.warn(`[career-map-email] unsubscribe_link_missing map=${mapId ?? "unknown"} reason=${token.errorCode}`);
    return body;
  }
  return appendUnsubscribeFooter(body, buildUnsubscribeUrl(getSiteUrl(), token.token));
}

function logNotSent(kind: string, mapId: string | null | undefined, reason: string) {
  console.warn(`[career-map-email] not_sent${kind ? ` kind=${kind}` : ""} map=${mapId ?? "unknown"} reason=${reason}`);
}

/** Sends the Career Map email and logs one structured line (map id and reason, no address) when it does not go out. */
export async function sendCareerMapEmailWithReason(input: {
  to: string;
  map: CareerMap;
  mapUrl: string;
  mapId?: string | null;
}): Promise<CareerMapEmailOutcome> {
  const built = buildCareerMapEmail(input);
  const { html, text } = await withUnsubscribeFooter(built, input.to, input.mapId);
  const outcome = await sendResendEmail({ to: input.to, subject: built.subject, html, text });
  if (!outcome.sent) logNotSent("", input.mapId, outcome.reason);
  return outcome;
}

export async function sendCareerMapEmail(input: { to: string; map: CareerMap; mapUrl: string; mapId?: string | null }): Promise<boolean> {
  return (await sendCareerMapEmailWithReason(input)).sent;
}

/**
 * Atomically claims `mapEmailSentAt`, sends the Career Map email once, and
 * releases the claim on failure so later retries can succeed.
 */
export async function deliverCareerMapEmailOnce(input: {
  id: string;
  to: string;
  map: CareerMap;
  mapUrl: string;
  resendWindowMs?: number;
}): Promise<{ claimed: boolean; emailed: boolean; reason: string | null }> {
  const claimed = await claimCareerMapEmailSend(input.id, input.resendWindowMs ?? 10 * 60 * 1000);
  if (!claimed) return { claimed: false, emailed: false, reason: "ALREADY_CLAIMED" };
  try {
    const outcome = await sendCareerMapEmailWithReason({ to: input.to, map: input.map, mapUrl: input.mapUrl, mapId: input.id });
    if (!outcome.sent) await releaseCareerMapEmailSend(input.id).catch(() => undefined);
    return { claimed: true, emailed: outcome.sent, reason: outcome.reason };
  } catch (error) {
    await releaseCareerMapEmailSend(input.id).catch(() => undefined);
    throw error;
  }
}

/** Sends a brief retry note when a visitor left their email during the wait and generation failed. */
export async function sendCareerMapFailedEmail(input: { to: string; mapPageUrl: string }): Promise<boolean> {
  const retryUrl = escapeHtml(input.mapPageUrl);
  const subject = "We couldn't finish your Career Map — try again in 20 seconds";
  const html = `
    <div style="font-family:Inter,Arial,sans-serif;color:#0f172a;background:#f8fafc;padding:24px">
      <div style="max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;padding:24px">
        <div style="margin:0 0 16px;padding-bottom:12px;border-bottom:1px solid #e2e8f0;font-size:15px;font-weight:700;">${escapeHtml(BRAND_NAME)}</div>
        <p style="margin:0 0 12px;line-height:1.6;color:#334155;">We couldn&apos;t finish drawing your Career Map from that draft.</p>
        <p style="margin:0 0 18px;line-height:1.6;color:#334155;">Try adding a quick line about what you owned week-to-week and draw it again for free:</p>
        <a href="${retryUrl}" style="display:inline-block;background:#047857;color:#ffffff;padding:12px 18px;border-radius:10px;text-decoration:none;font-weight:600;">Try Career Map again</a>
      </div>
    </div>
  `.trim();
  const text = [
    "We couldn't finish drawing your Career Map from that draft.",
    "",
    "Try adding a quick line about what you owned week-to-week and draw it again for free:",
    input.mapPageUrl,
  ].join("\n");
  const outcome = await sendResendEmail({ to: input.to, subject, html, text });
  if (!outcome.sent) logNotSent("failed_map", null, outcome.reason);
  return outcome.sent;
}
