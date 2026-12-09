import { headers } from "next/headers";
import { RemapBrand } from "@/components/remap/site-chrome";
import { parseLearnerSiteHost } from "@/lib/learner-sites";
import { getSiteUrl } from "@/lib/site";

/**
 * 404 on the rm system: brand, a short message and the site's own primary
 * and secondary buttons. Plain <a> tags because the targets may be on another
 * origin (see below), which typedRoutes would reject on <Link>.
 */
export default async function NotFoundPage() {
  // On a learner subdomain ({handle}.myaiskilltutor.app) "/" is that learner's
  // site, so a missing handle would send "Go home" back to this page. Point the
  // links at the main site there instead.
  const requestHeaders = await headers();
  const onLearnerSite = parseLearnerSiteHost(requestHeaders.get("host")) !== null;
  const base = onLearnerSite ? getSiteUrl() : "";

  return (
    <div className="rm" style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: "48px 24px" }}>
      <main
        id="main"
        className="rm-card rm-card--raised"
        style={{ width: "100%", maxWidth: 640, textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 18 }}
      >
        <RemapBrand href={`${base}/`} />
        <p className="rm-kicker" style={{ marginTop: 12 }}>Error 404</p>
        <h1 className="rm-h2">Page not found</h1>
        <p className="rm-p" style={{ maxWidth: "32em" }}>
          The page you asked for does not exist or has moved. Start from the home page, or map your own career for free.
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 12, marginTop: 8 }}>
          <a href={`${base}/`} className="rm-btn rm-btn--primary">
            Go home
          </a>
          <a href={`${base}/map`} className="rm-btn rm-btn--secondary">
            Map your career
          </a>
          <a href={`${base}/learn`} className="rm-btn rm-btn--secondary">
            Read the guides
          </a>
        </div>
      </main>
    </div>
  );
}
