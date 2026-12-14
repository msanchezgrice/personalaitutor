/** Inbox HTML must also work when CSS, web fonts and remote images are blocked.
 * All strings are escaped here except contentHtml, which belongs to the trusted
 * template. Escape user, model and third-party data before building that slot.
 */
export const EMAIL_BRAND = "My AI Skill Tutor";
export const EMAIL_MARK = "https://www.myaiskilltutor.com/assets/branding/icon-192.png";

export function emailText(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

export function emailButton(label: string, url: string) {
  const copy = emailText(label);
  if (!/^https?:\/\/[^\s]+$/i.test(url)) return copy;
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="max-width:100%;margin:20px 0;">
    <tr><td align="center" bgcolor="#2245e8" style="background:#2245e8;border-radius:10px;mso-padding-alt:13px 20px;">
    <a href="${emailText(url)}" style="display:inline-block;padding:13px 20px;line-height:22px;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;">${copy}</a>
    </td></tr></table>`;
}

export function emailParagraph(value: string) {
  return `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#414a62;">${emailText(value)}</p>`;
}

export function tutorEmail(input: { category: string; title: string; preview: string; contentHtml: string }) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">
  <title>${emailText(input.title)} | ${EMAIL_BRAND}</title>
  <style>
    body {margin:0;padding:0;-webkit-text-size-adjust:100%}
    a {color:#2245e8}
    @media (max-width:520px) {
      .gutter {padding:8px !important}
      .copy {padding:24px 18px !important}
      .heading {font-size:27px !important;line-height:1.14 !important}
      .brand {font-size:19px !important}
    }
  </style>
</head>
<body bgcolor="#f1f4fb" style="margin:0;background:#f1f4fb;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${emailText(input.preview)}</div>
  <table role="presentation" cellspacing="0" cellpadding="0" width="100%" bgcolor="#f1f4fb" style="table-layout:fixed;background:#f1f4fb;">
    <tr><td class="gutter" align="center" style="padding:28px 12px;">
      <!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
      <table role="presentation" cellspacing="0" cellpadding="0" width="100%" bgcolor="#ffffff" style="width:100%;max-width:600px;table-layout:fixed;background:#ffffff;border:1px solid #dde3f2;border-radius:16px;">
        <tr><td class="copy" style="padding:32px 36px;color:#13172b;font:16px/1.55 Arial,Helvetica,sans-serif;overflow-wrap:anywhere;word-break:break-word;">
          <table role="presentation" cellspacing="0" cellpadding="0" width="100%" style="margin-bottom:24px;">
            <tr><td width="47" valign="middle"><img width="36" height="36" alt="" src="${EMAIL_MARK}" style="display:block;border-radius:9px;border:0;"></td>
            <td class="brand" valign="middle" style="font:700 21px/1.25 Arial,Helvetica,sans-serif;color:#13172b;letter-spacing:-.6px;">${EMAIL_BRAND}</td></tr>
          </table>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
            <tr><td width="72" height="4" bgcolor="#2245e8"></td><td width="22" height="4" bgcolor="#ffbd17"></td><td height="4" bgcolor="#e5ebff"></td></tr>
          </table>
          <p style="margin:26px 0 10px;font-size:14px;line-height:1.4;color:#1932aa;font-weight:700;">${emailText(input.category)}</p>
          <h1 class="heading" style="font:700 33px/1.12 Arial,Helvetica,sans-serif;letter-spacing:-1px;color:#13172b;margin:0 0 18px;">${emailText(input.title)}</h1>
          ${input.contentHtml}
        </td></tr>
      </table>
      <!--[if mso]></td></tr></table><![endif]-->
    </td></tr>
  </table>
</body></html>`;
}

export function buildWorkspaceWelcome(input: {name: string; dashboardUrl: string}) {
  const title = `Welcome, ${input.name.trim() || "there"}.`;
  const practice = new URL("/workspace?utm_source=email&utm_medium=lifecycle&utm_campaign=workspace_welcome",input.dashboardUrl).toString();
  const message = "Your free workspace is ready. Start with a task you know. Course teaches you a skill, Projects holds your drafts and Chat tutor gives feedback. Your work stays private until you choose to publish.";
  return {
    subject: `Welcome to ${EMAIL_BRAND}`,
    html: tutorEmail({
      category: "Getting started", title, preview: "Start a project or continue a saved draft.",
      contentHtml: emailParagraph(message) + emailButton("Open my workspace", practice),
    }),
    text: [title, message, `Open my workspace: ${practice}`].join("\n\n"),
  };
}

export function buildAssessmentMessage(input: {name: string; headline: string; score: number; reportUrl: string}) {
  const title = "Your AI-readiness report is ready.";
  const summary = "See your strengths, the skills to practice next and a 30-day plan to get started.";
  const subject = `Your AI-Readiness Score: ${input.score}/100`;
  const intro = `Hi ${input.name}, ${input.headline}`;
  return {
    subject,
    html: tutorEmail({
      category: "Skills assessment", title, preview:summary,
      contentHtml: `<div style="padding:16px 20px;background:#eff3ff;border-radius:12px;color:#1932aa;margin:0 0 20px;font-weight:700;">
        <span style="font-size:42px;line-height:1.2;">${emailText(String(input.score))}</span> / 100
      </div>` + emailParagraph(intro) + emailParagraph(summary) + emailButton("Open my report",input.reportUrl),
    }),
    text: [title, `Score: ${input.score}/100`, intro, summary, `Full report: ${input.reportUrl}`].join("\n\n"),
  };
}

export function buildTrialNotice(input: { greeting: string; trialDays: number | null; trialEndLabel: string; priceLabel: string | null; dashboardUrl: string }) {
  const {greeting, trialDays, trialEndLabel, priceLabel, dashboardUrl} = input;
  const length = trialDays ? `${trialDays}-day ` : "";
  const subject = `Reminder: your ${length}${EMAIL_BRAND} trial ends on ${trialEndLabel}`;
  const title = `Your ${length}free trial ends on ${trialEndLabel}.`;
  const renewal = priceLabel ? `If you stay subscribed, your plan renews at ${priceLabel}.` : `If you stay subscribed, paid billing begins on ${trialEndLabel}.`;
  const notice = `Cancel before ${trialEndLabel} and you pay nothing.`;
  const action = "Manage or cancel subscription";
  return {
    subject,
    html: tutorEmail({
      category:"Subscription reminder", title, preview: renewal + " " + notice,
      contentHtml:[greeting,renewal,notice].map(emailParagraph).join("") + emailButton(action,dashboardUrl),
    }),
    text:[greeting,title,renewal,notice,`${action}: ${dashboardUrl}`].join("\n\n"),
  };
}
