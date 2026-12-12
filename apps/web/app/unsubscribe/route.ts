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
@font-face{font-family:"DM Sans";src:url(/fonts/dm-sans.woff2) format("woff2");font-weight:100 1000;font-display:swap}
@font-face{font-family:"Bricolage Grotesque";src:url(/fonts/bricolage-grotesque.woff2) format("woff2");font-weight:200 800;font-display:swap}
body{margin:0;font-family:"DM Sans",system-ui,sans-serif;background:#f1f4fb;color:#13172b;padding:32px 16px}
.card{max-width:500px;margin:6vh auto;background:#fff;border:1px solid #dde3f2;border-radius:16px;padding:clamp(22px,5vw,44px)}
.brand{display:flex;align-items:center;gap:10px;font:700 20px/1.1 "Bricolage Grotesque",Arial,sans-serif;letter-spacing:-.03em;color:#13172b;margin:0 0 36px}
h1{font:710 clamp(31px,6vw,42px)/1.04 "Bricolage Grotesque",Arial,sans-serif;letter-spacing:-.04em;margin:0 0 16px}
p{font-size:17px;line-height:1.55;color:#4a5268;margin:0 0 20px}
button{background:#2245e8;color:#fff;border:0;border-radius:10px;padding:14px 20px;font-size:16px;font-weight:700;line-height:1.25;font-family:inherit;cursor:pointer}
a{color:#2245e8}
button:hover{background:#1932aa}
:focus-visible{outline:3px solid #2245e8;outline-offset:3px}
</style>
</head>
<body><main class="card"><p class="brand"><img src="/assets/branding/icon-192.png" width="36" height="36" alt="">${escapeHtml(BRAND_NAME)}</p>${body}</main></body>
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
