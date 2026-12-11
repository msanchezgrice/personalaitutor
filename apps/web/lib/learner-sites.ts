/**
 * Learner sites: each learner's public proof site also lives at
 * `https://{handle}.{LEARNER_SITES_DOMAIN}` (default myaiskilltutor.app).
 * The subdomain serves the same pages as `/u/{handle}` on the main site;
 * proxy.ts rewrites the request before Clerk's route checks.
 *
 * Deliberately import-free: proxy.ts, server pages and the dashboard's
 * client editor all import it.
 */

export const DEFAULT_LEARNER_SITES_DOMAIN = "myaiskilltutor.app";

/**
 * Set by proxy.ts on requests it rewrote from a learner subdomain (value: the
 * handle). Any client-supplied value is dropped first.
 */
export const LEARNER_SITE_HEADER = "x-learner-site";

/** Labels under the learner-sites domain that are never a learner's site. The apex is handled separately. */
const RESERVED_SUBDOMAIN_LABELS = new Set(["www"]);

/** DNS allows 63 characters per label. Handles are 3 to 40 today; older ones may carry a short suffix. */
const MAX_LABEL_LENGTH = 63;

/**
 * Same shape as the existing handle rules (lib/proof/site-profile.ts
 * normalizeProfileHandle / validateProfileHandleFormat): lower-case letters,
 * digits and single dashes, no leading or trailing dash. Length is checked
 * against the DNS limit rather than 3 to 40 so handles created before the
 * editor's limits still get an address; an unknown handle 404s on the page.
 */
const HANDLE_LABEL_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isLearnerSiteHandle(value: string | null | undefined): value is string {
  if (typeof value !== "string") return false;
  if (!value || value.length > MAX_LABEL_LENGTH) return false;
  if (RESERVED_SUBDOMAIN_LABELS.has(value)) return false;
  return HANDLE_LABEL_PATTERN.test(value);
}

/** Lower case, no scheme, no port, no path, no leading "*." or trailing dot. */
export function normalizeLearnerSitesDomain(input: string | null | undefined): string {
  let value = (input ?? "").trim().toLowerCase();
  value = value.replace(/^[a-z][a-z0-9+.-]*:\/\//, "");
  value = value.split("/")[0] ?? "";
  value = value.replace(/^\*\./, "").replace(/^\.+/, "").replace(/\.+$/, "");
  value = stripPort(value);
  return value || DEFAULT_LEARNER_SITES_DOMAIN;
}

/** The base domain for learner sites, from LEARNER_SITES_DOMAIN (server side only). */
export function getLearnerSitesDomain(env: Record<string, string | undefined> = process.env): string {
  return normalizeLearnerSitesDomain(env.LEARNER_SITES_DOMAIN);
}

/** `https://{handle}.{domain}` with an optional path (`/log/my-post`). */
export function learnerSiteUrl(handle: string, domain: string = getLearnerSitesDomain(), path = ""): string {
  const suffix = path && path !== "/" ? (path.startsWith("/") ? path : `/${path}`) : "";
  return `https://${handle.toLowerCase()}.${normalizeLearnerSitesDomain(domain)}${suffix}`;
}

function stripPort(host: string): string {
  // Hostnames here are never IPv6 literals; drop a trailing :port.
  return host.replace(/:\d+$/, "");
}

export type LearnerSiteHost =
  /** A learner subdomain whose label has the shape of a handle. Whether the handle exists is up to the page. */
  | { kind: "learner"; handle: string }
  /** Under the learner-sites domain but cannot be a handle (bad characters, nested labels): 404. */
  | { kind: "invalid" };

/**
 * Classifies a Host header. Returns null for anything that is not a learner
 * subdomain: the main site, other domains, and the learner-sites apex and
 * `www` (the apex already redirects to www.myaiskilltutor.com in Vercel).
 */
export function parseLearnerSiteHost(
  rawHost: string | null | undefined,
  domain: string = getLearnerSitesDomain(),
): LearnerSiteHost | null {
  if (typeof rawHost !== "string") return null;
  const host = stripPort(rawHost.trim().toLowerCase()).replace(/\.+$/, "");
  const base = normalizeLearnerSitesDomain(domain);
  if (!host || host === base) return null;
  const suffix = `.${base}`;
  if (!host.endsWith(suffix)) return null;
  const label = host.slice(0, -suffix.length);
  if (!label) return null;
  if (RESERVED_SUBDOMAIN_LABELS.has(label)) return null;
  if (!isLearnerSiteHandle(label)) return { kind: "invalid" };
  return { kind: "learner", handle: label };
}

/**
 * Paths a learner subdomain passes through untouched: what the public proof
 * page itself calls from the browser (the voice model "try it" box, funnel
 * analytics) and its share images. Every other /api route stays on the main
 * site.
 */
const PASS_THROUGH_PREFIXES = [
  "/api/voice-models/public/",
  "/api/og/",
  "/api/analytics/funnel",
  "/api/analytics/conversion",
  "/_next/",
] as const;
const PASS_THROUGH_EXACT = new Set(["/favicon.ico"]);

/** The host's own robots.txt and sitemap.xml (app/u/[handle]/robots.txt and sitemap.xml route handlers). */
const SITE_FILES = new Set(["/robots.txt", "/sitemap.xml"]);

/** Sub-pages of a proof site, as served under `/u/{handle}`. */
const SITE_SUBPATH_PREFIXES = ["/projects/", "/log/"] as const;

export type LearnerSiteRoute =
  /** Serve this internal path (`/u/{handle}...`) at the subdomain URL. */
  | { action: "rewrite"; pathname: string }
  /** Redirect to this path on the same learner subdomain. */
  | { action: "redirect-site"; pathname: string }
  /** Redirect to the same path on the main site (dashboard, sign-in, /map, every other page). */
  | { action: "redirect-main" }
  /** Let the request through unchanged. */
  | { action: "pass" };

/** Where a path on `{handle}.{domain}` goes. */
export function resolveLearnerSitePath(handle: string, rawPathname: string): LearnerSiteRoute {
  const pathname = rawPathname || "/";
  if (pathname === "/") return { action: "rewrite", pathname: `/u/${handle}` };
  if (SITE_FILES.has(pathname)) return { action: "rewrite", pathname: `/u/${handle}${pathname}` };

  if (PASS_THROUGH_EXACT.has(pathname) || PASS_THROUGH_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return { action: "pass" };
  }

  if (SITE_SUBPATH_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return { action: "rewrite", pathname: `/u/${handle}${pathname}` };
  }

  // Links inside the page point at /u/{handle}/...: keep them on the subdomain.
  const ownPrefix = `/u/${handle}`;
  if (pathname === ownPrefix || pathname === `${ownPrefix}/`) return { action: "redirect-site", pathname: "/" };
  if (pathname.startsWith(`${ownPrefix}/`)) {
    const rest = pathname.slice(ownPrefix.length);
    if (SITE_SUBPATH_PREFIXES.some((prefix) => rest.startsWith(prefix))) return { action: "redirect-site", pathname: rest };
  }

  return { action: "redirect-main" };
}
