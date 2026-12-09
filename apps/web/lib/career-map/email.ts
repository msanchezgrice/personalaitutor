import "server-only";

import { CAREER_MAP_FIT_LABELS, formatBlsBenchmark, getCareerMapTitle, type CareerMap } from "@aitutor/shared";
import { BRAND_NAME } from "@/lib/site";

/**
 * Sends the "keep this map" email: the visitor's primary role, alternates,
 * search strings, and link back to their map. Best-effort: missing RESEND_API_KEY
 * or a Resend error returns false without breaking map saving.
 */

function fromAddress() {
  const configured = process.env.RESEND_FROM_EMAIL?.trim();
  if (configured) return configured;
  return `${BRAND_NAME} <onboarding@resend.dev>`;
}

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
  const newTitle = getCareerMapTitle(map.primary.titleId)?.title ?? map.primary.titleId;
  const oldTitle = map.person.previousTitle;
  const fitLabel = CAREER_MAP_FIT_LABELS[map.primary.fit];
  const payRange = formatBlsBenchmark(map.primary.titleId)?.rangeText;
  const firstName = map.person.displayName?.split(/\s+/)[0] ?? null;
  const greeting = firstName ? `Hi ${firstName},` : "Hi,";
  const translations = map.translations.slice(0, 4);
  const alternatesCount = map.alternates.length;
  const url = escapeHtml(input.mapUrl);
  const deleteUrl = `${url}#delete-map`;

  const subject = `Your Career Map: ${newTitle} and ${alternatesCount} more`;

  const translationRows = translations
    .map(
      (entry) => `
        <tr>
          <td style="padding:8px 0;border-top:1px solid #e2e8f0;color:#475569;font-size:14px;line-height:1.5;">${escapeHtml(entry.before)}</td>
          <td style="padding:8px 0 8px 12px;border-top:1px solid #e2e8f0;color:#0f172a;font-size:14px;font-weight:600;line-height:1.5;">${escapeHtml(entry.now)}</td>
        </tr>`,
    )
    .join("");

  const alternateListHtml = map.alternates
    .map((alt) => {
      const altTitle = getCareerMapTitle(alt.titleId)?.title ?? alt.titleId;
      const altFit = alt.fit ? ` (${CAREER_MAP_FIT_LABELS[alt.fit]})` : "";
      return `<li style="margin:0 0 6px;color:#334155;font-size:14px;"><strong>${escapeHtml(altTitle)}${escapeHtml(altFit)}</strong>: ${escapeHtml(alt.reason)}</li>`;
    })
    .join("");

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;color:#0f172a;background:#f8fafc;padding:24px">
      <div style="max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;padding:24px">
        <div style="margin:0 0 16px;padding-bottom:12px;border-bottom:1px solid #e2e8f0;font-size:15px;font-weight:700;">${escapeHtml(BRAND_NAME)}</div>
        <p style="margin:0 0 8px;color:#475569;">${escapeHtml(greeting)} here is the career map built from your experience.</p>
        <p style="margin:0 0 4px;font-size:13px;color:#64748b;">${escapeHtml(oldTitle)} &rarr;</p>
        <h1 style="margin:0 0 6px;font-size:26px;line-height:1.2;">${escapeHtml(newTitle)}</h1>
        <p style="margin:0 0 12px;font-size:13px;font-weight:600;color:#047857;">${escapeHtml(fitLabel)}${payRange ? ` &middot; ${escapeHtml(payRange)}` : ""}</p>
        <p style="margin:0 0 18px;line-height:1.6;color:#334155;">${escapeHtml(map.primary.summary)}</p>
        <table role="presentation" style="width:100%;border-collapse:collapse;margin:0 0 20px;">
          <tr>
            <th align="left" style="padding:0 0 6px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#64748b;">What you did</th>
            <th align="left" style="padding:0 0 6px 12px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#64748b;">What it becomes</th>
          </tr>${translationRows}
        </table>
        <p style="margin:0 0 8px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#64748b;font-weight:700;">Other strong directions</p>
        <ul style="margin:0 0 20px;padding-left:18px;">${alternateListHtml}</ul>
        <a href="${url}" style="display:inline-block;background:#047857;color:#ffffff;padding:12px 18px;border-radius:10px;text-decoration:none;font-weight:600;">Open your Career Map</a>
        <p style="margin:20px 0 0;font-size:12px;color:#64748b;">Or open this link: <a href="${url}" style="color:#047857;">${url}</a></p>
        <p style="margin:12px 0 0;font-size:12px;color:#64748b;">A career map is a starting hypothesis, not a hiring prediction. You can remove your résumé and map any time from <a href="${deleteUrl}" style="color:#047857;">your map page</a>, or reply STOP to opt out of follow-up emails.</p>
      </div>
    </div>
  `.trim();

  const text = [
    `${greeting} here is the career map built from your experience.`,
    "",
    `${oldTitle} -> ${newTitle} (${fitLabel}${payRange ? `, ${payRange}` : ""})`,
    map.primary.summary,
    "",
    ...translations.map((entry) => `- ${entry.before} -> ${entry.now}`),
    "",
    "Other directions:",
    ...map.alternates.map((alt) => {
      const altTitle = getCareerMapTitle(alt.titleId)?.title ?? alt.titleId;
      return `- ${altTitle}: ${alt.reason}`;
    }),
    "",
    `Open your Career Map: ${input.mapUrl}`,
    "",
    `A career map is a starting hypothesis, not a hiring prediction. Remove your résumé and map any time at ${input.mapUrl}#delete-map`,
  ].join("\n");

  return { subject, html, text };
}

export async function sendCareerMapEmail(input: { to: string; map: CareerMap; mapUrl: string }): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return false;

  const { subject, html, text } = buildCareerMapEmail(input);
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      from: fromAddress(),
      to: [input.to],
      subject,
      html,
      text,
    }),
  });

  return res.ok;
}
