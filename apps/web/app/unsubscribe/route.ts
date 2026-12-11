import {
  UNSUBSCRIBE_TOKEN_PARAM,
  isWellFormedUnsubscribeToken,
  lookupUnsubscribeToken,
  unsubscribeByToken,
} from "@aitutor/shared";
import { getUnsubscribeStore } from "@/lib/email-unsubscribe";
import { BRAND_NAME } from "@/lib/site";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET  /unsubscribe?t=<token>  a plain confirmation with one button. Never
 *      unsubscribes: mail security scanners open every link in an email.
 * POST /unsubscribe            unsubscribes. Takes the token from the query
 *      (RFC 8058 one-click: mail clients POST `List-Unsubscribe=One-Click` to
 *      the List-Unsubscribe URL) or from the form field `t`.
 * An unknown token gets the same neutral message on both. Nothing here logs
 * or shows an address.
 */

function escapeHtml(input: string) {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function page(status: number, title: string, body: string) {
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<title>${escapeHtml(title)} | ${escapeHtml(BRAND_NAME)}</title>
<style>
body{margin:0;font-family:Inter,system-ui,-apple-system,"Segoe UI",sans-serif;background:#f8fafc;color:#0f172a;padding:32px 16px}
.card{max-width:520px;margin:40px auto;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:28px}
.brand{font-size:14px;font-weight:700;color:#047857;margin:0 0 12px}
h1{font-size:22px;line-height:1.3;margin:0 0 12px}
p{font-size:15px;line-height:1.6;color:#475569;margin:0 0 16px}
button{background:#047857;color:#fff;border:0;border-radius:8px;padding:12px 18px;font-size:15px;font-weight:600;cursor:pointer}
a{color:#047857}
</style>
</head>
<body><main class="card"><p class="brand">${escapeHtml(BRAND_NAME)}</p>${body}</main></body>
</html>`;
  return new Response(html, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex, nofollow",
      "referrer-policy": "no-referrer",
    },
  });
}

const NEUTRAL = () =>
  page(
    200,
    "Unsubscribe",
    `<h1>This link is not active</h1><p>We could not find an email subscription for this link. If you keep getting emails you do not want, reply to one of them and we will remove you.</p>`,
  );

const UNAVAILABLE = () =>
  page(
    503,
    "Unsubscribe",
    `<h1>Something went wrong</h1><p>We could not update your email settings just now. Please try the link again in a few minutes, or reply to the email and we will remove you.</p>`,
  );

const DONE = () =>
  page(
    200,
    "Unsubscribed",
    `<h1>You are unsubscribed</h1><p>You will not get reminder, follow-up or report emails from ${escapeHtml(BRAND_NAME)} at this address any more. Emails you ask for yourself (such as a Career Map you request) and receipts can still arrive.</p><p><a href="/">Back to ${escapeHtml(BRAND_NAME)}</a></p>`,
  );

export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get(UNSUBSCRIBE_TOKEN_PARAM);
  if (!isWellFormedUnsubscribeToken(token)) return NEUTRAL();
  let state: Awaited<ReturnType<typeof lookupUnsubscribeToken>>;
  try {
    state = await lookupUnsubscribeToken(getUnsubscribeStore(), token);
  } catch (error) {
    console.error("[unsubscribe] lookup failed", error instanceof Error ? error.message.slice(0, 160) : "unknown");
    return UNAVAILABLE();
  }
  if (state === "unknown_token") return NEUTRAL();
  if (state === "unsubscribed") return DONE();
  return page(
    200,
    "Unsubscribe",
    `<h1>Unsubscribe from these emails?</h1><p>You will stop getting reminder, follow-up and report emails from ${escapeHtml(BRAND_NAME)} at this address.</p>
<form method="post" action="/unsubscribe"><input type="hidden" name="${UNSUBSCRIBE_TOKEN_PARAM}" value="${escapeHtml(token)}" /><button type="submit">Unsubscribe</button></form>`,
  );
}

export async function POST(req: Request) {
  const queryToken = new URL(req.url).searchParams.get(UNSUBSCRIBE_TOKEN_PARAM);
  let form: URLSearchParams | null = null;
  try {
    const contentType = req.headers.get("content-type") ?? "";
    if (contentType.includes("application/x-www-form-urlencoded") || contentType.includes("multipart/form-data")) {
      const data = await req.formData();
      form = new URLSearchParams();
      for (const [key, value] of data.entries()) if (typeof value === "string") form.set(key, value);
    } else {
      const text = await req.text();
      if (text) form = new URLSearchParams(text);
    }
  } catch {
    form = null;
  }
  const oneClick = form?.get("List-Unsubscribe") === "One-Click";
  const token = queryToken ?? form?.get(UNSUBSCRIBE_TOKEN_PARAM) ?? null;
  if (!isWellFormedUnsubscribeToken(token)) return NEUTRAL();

  let result: Awaited<ReturnType<typeof unsubscribeByToken>>;
  try {
    result = await unsubscribeByToken(getUnsubscribeStore(), token, { source: oneClick ? "one_click" : "link" });
  } catch (error) {
    console.error("[unsubscribe] update failed", error instanceof Error ? error.message.slice(0, 160) : "unknown");
    return UNAVAILABLE();
  }
  if (result === "unknown_token") return NEUTRAL();
  console.log(`[unsubscribe] ${result} source=${oneClick ? "one_click" : "link"}`);
  return DONE();
}
