import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse, type NextRequest } from "next/server";
import {
  LEARNER_SITE_HEADER,
  parseLearnerSiteHost,
  resolveLearnerSitePath,
  type LearnerSiteHost,
} from "@/lib/learner-sites";
import { getSiteUrl } from "@/lib/site";
import { hasGpcSignal } from "@/lib/privacy-signals";
import { proxyCookiesFor, qaRequestHeaderValue } from "@/lib/traffic-type";
import { QA_REQUEST_HEADER } from "@/lib/privacy-signals";

const isPublicRoute = createRouteMatcher([
  "/",
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/sso-callback(.*)",
  "/sign-out(.*)",
  "/onboarding(.*)",
  "/assessment(.*)",
  "/apply",
  "/application-examples",
  "/application-examples/(.*)",
  "/architecture(.*)",
  "/employers(.*)",
  "/gallery",
  "/pricing",
  "/learn(.*)",
  "/privacy",
  "/terms",
  "/tools",
  "/tools/career-remapping",
  // Role catalog pages and free tools (2026-12-10, build spec §6). "/roles(.*)"
  // also covers /roles.json and /roles.csv. /api/tools/* and /api/mcp are
  // anonymous, read-only or rate-limited inside their handlers.
  "/roles(.*)",
  "/careers-after(.*)",
  "/tools/job-title-translator",
  "/tools/job-search",
  "/tools/resume-updater",
  "/api/tools/(.*)",
  "/api/mcp",
  // Human docs page for the public MCP server.
  "/mcp",
  // Career Map + Proof Studio public surfaces (2026-11-25). Route handlers
  // under /api/career-map and /api/voice-models/public enforce their own
  // limits; anything owner-only checks auth inside the handler.
  "/map(.*)",
  "/workspace",
  "/portfolio/(.*)",
  "/api/workspace",
  "/api/workspace/(.*)",
  "/api/scheduler/workspace-emails",
  "/practice",
  "/api/practice/(.*)",
  // Interactive workplace vignettes (2026-12-09): free practice for visitors and learners.
  "/vignettes(.*)",
  "/api/vignettes/(.*)",
  "/train-your-own-model",
  // Ad landing pages, one per Model Lab ad (lib/ad-landings.ts).
  "/lp/(.*)",
  "/remapped(.*)",
  "/video/(.*)",
  "/api/career-map(.*)",
  "/api/voice-models/public/(.*)",
  // Model lab Python function (api/model_lab_river.py): called server-to-server
  // by /api/model-lab/* and checks its own shared secret.
  "/api/model_lab_river",
  // Agent-facing static files: the matcher does not skip .txt/.md/.json, so
  // they must be listed or signed-out agents get redirected to sign-in.
  "/llms.txt",
  "/agents.md",
  "/4e7a9c2b8f1d4a6e9b3c5d7f8a0e2b4c.txt",
  "/.well-known/(.*)",
  "/downloads/career-remapping-workbook.pdf",
  "/learning(.*)",
  "/generated/(.*)",
  "/u/(.*)",
  "/verify(.*)",
  "/api/badges/(.*)",
  "/api/auth/google/start(.*)",
  "/api/auth/clerk/diagnostics(.*)",
  "/api/auth/linkedin/start(.*)",
  "/api/auth/linkedin/callback(.*)",
  "/api/auth/x/start(.*)",
  "/api/auth/x/callback(.*)",
  "/api/onboarding/start(.*)",
  "/api/onboarding/draft(.*)",
  "/api/onboarding/complete(.*)",
  "/api/onboarding/resume-upload(.*)",
  "/api/onboarding/career-import(.*)",
  "/api/onboarding/situation(.*)",
  "/api/assessment/start(.*)",
  "/api/assessment/anonymous/(.*)",
  "/api/analytics/conversion(.*)",
  "/api/analytics/funnel(.*)",
  "/api/email/resend/webhook(.*)",
  "/api/billing/webhook(.*)",
  // Vercel cron invocations carry no Clerk session; the route handlers
  // themselves enforce CRON_SECRET (see lib/cron-auth.ts).
  "/api/scheduler/(.*)",
  "/api/og/(.*)",
  "/api/employers/talent(.*)",
  "/robots.txt",
  "/sitemap.xml",
]);
const isApiRoute = createRouteMatcher(["/api/(.*)"]);
// Only these areas need a session. Everything else that is not listed above
// falls through to the page or to app/not-found.tsx, so an unknown URL shows
// the 404 page instead of a sign-in wall. A private area that is also listed
// in isPublicRoute (the public /api routes) stays public.
const isPrivateRoute = createRouteMatcher([
  "/dashboard(.*)",
  "/emails(.*)",
  "/api/(.*)",
  "/trpc(.*)",
]);

/**
 * {handle}.myaiskilltutor.app (LEARNER_SITES_DOMAIN, lib/learner-sites.ts):
 * the learner's proof site at its own address. Only the public proof pages
 * are served there: "/" and "/projects|log/..." are rewritten to
 * /u/{handle}/..., the few public endpoints those pages call pass through,
 * and everything else (dashboard, sign-in, other /api routes, /map, ...) is
 * redirected to the same path on the main site. No session is read or passed
 * on: the subdomain never sets x-user-id, so owner previews stay on the main
 * site and an unpublished or unknown handle 404s like it does at /u/{handle}.
 */
function learnerSiteResponse(req: NextRequest, site: LearnerSiteHost) {
  const requestHeaders = new Headers(req.headers);
  requestHeaders.delete("x-user-id");
  requestHeaders.delete(LEARNER_SITE_HEADER);
  // QA flag on this hit (?pb_traffic_type=qa|off), for the layout's ad-tag gate
  // before the cookie exists. Never taken from the client.
  requestHeaders.delete(QA_REQUEST_HEADER);
  const qaFlag = qaRequestHeaderValue(req.nextUrl.searchParams);
  if (qaFlag) requestHeaders.set(QA_REQUEST_HEADER, qaFlag);

  if (site.kind === "invalid") {
    // No such learner can exist: a path no route serves, so app/not-found.tsx answers with a 404.
    const notFoundUrl = new URL(req.nextUrl.href);
    notFoundUrl.pathname = "/_learner-site-not-found";
    notFoundUrl.search = "";
    requestHeaders.set("x-pathname", notFoundUrl.pathname);
    return NextResponse.rewrite(notFoundUrl, { request: { headers: requestHeaders } });
  }

  const route = resolveLearnerSitePath(site.handle, req.nextUrl.pathname);
  if (route.action === "redirect-main") {
    const target = new URL(`${req.nextUrl.pathname}${req.nextUrl.search}`, getSiteUrl());
    return NextResponse.redirect(target, 307);
  }
  if (route.action === "redirect-site") {
    const target = new URL(req.nextUrl.href);
    target.pathname = route.pathname;
    return NextResponse.redirect(target, 308);
  }

  requestHeaders.set(LEARNER_SITE_HEADER, site.handle);
  if (route.action === "pass") {
    requestHeaders.set("x-pathname", req.nextUrl.pathname);
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  const rewriteUrl = new URL(req.nextUrl.href);
  rewriteUrl.pathname = route.pathname;
  requestHeaders.set("x-pathname", route.pathname);
  return NextResponse.rewrite(rewriteUrl, { request: { headers: requestHeaders } });
}

/**
 * First-party cookies set from the landing URL (lib/traffic-type.ts): the QA
 * flag (`?pb_traffic_type=qa`) and `_fbc` from `?fbclid=` when the pixel has
 * not set one. Pages only; API calls never carry these parameters.
 */
function withLandingCookies(req: NextRequest, res: NextResponse): NextResponse {
  if (isApiRoute(req)) return res;
  const cookies = proxyCookiesFor({
    searchParams: req.nextUrl.searchParams,
    cookieHeader: req.headers.get("cookie"),
    gpc: hasGpcSignal(req.headers),
  });
  for (const cookie of cookies) {
    res.cookies.set(cookie.name, cookie.value, {
      maxAge: cookie.maxAge,
      path: "/",
      sameSite: "lax",
      secure: req.nextUrl.protocol === "https:",
    });
  }
  return res;
}

export default clerkMiddleware(async (auth, req) => {
  // Learner subdomains first, before any session or private-route handling.
  const learnerSite = parseLearnerSiteHost(req.headers.get("host") ?? req.nextUrl.host);
  if (learnerSite) return learnerSiteResponse(req, learnerSite);

  const { userId } = await auth();
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-pathname", req.nextUrl.pathname);
  // x-user-id is set by this proxy only. Drop any client-supplied value so a
  // signed-out caller on a public route cannot impersonate another user
  // (route handlers fall back to this header via getUserId/getAuthUserId).
  requestHeaders.delete("x-user-id");
  // Likewise the learner-site marker: only set on requests rewritten above.
  requestHeaders.delete(LEARNER_SITE_HEADER);
  // The QA flag from the landing URL, so the first flagged page already renders without ad tags
  // (the cookie only exists from the next request). Set by this proxy only.
  requestHeaders.delete(QA_REQUEST_HEADER);
  const qaFlag = qaRequestHeaderValue(req.nextUrl.searchParams);
  if (qaFlag) requestHeaders.set(QA_REQUEST_HEADER, qaFlag);

  if (isPrivateRoute(req) && !isPublicRoute(req) && !userId) {
    if (isApiRoute(req)) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "UNAUTHENTICATED",
            message: "Sign in required",
          },
        },
        { status: 401 },
      );
    }

    const signInUrl = new URL("/sign-in", req.url);
    signInUrl.searchParams.set("redirect_url", req.url);
    return NextResponse.redirect(signInUrl);
  }

  if (!userId) {
    return withLandingCookies(
      req,
      NextResponse.next({
        request: {
          headers: requestHeaders,
        },
      }),
    );
  }

  requestHeaders.set("x-user-id", userId);
  return withLandingCookies(
    req,
    NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    }),
  );
});

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
