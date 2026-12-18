import { execFileSync } from "node:child_process";
import type { NextConfig } from "next";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("../../", import.meta.url));
execFileSync(process.execPath, ["prototypes/career-search/assets.cjs"], {cwd:repoRoot});
const repoEnv = fileURLToPath(new URL("../../.env", import.meta.url));

try {
  process.loadEnvFile(repoEnv);
} catch {
  // Local root-level env is optional.
}

// The build's commit, used as ?v= on hand-written /public files (lib/static-assets.ts).
const staticAssetVersion = (process.env.VERCEL_GIT_COMMIT_SHA || "").trim().slice(0, 12);

/**
 * /remapped slugs retired on 2026-12-10, when route destinations moved to job
 * titles employers post. Renamed routes go to their new slug; dropped routes go
 * to the route that ends at the job their old destination resolves to, or to
 * /remapped when no route does. Kept in step with
 * REMAPPED_REDIRECTS in lib/remapped/routes.ts (a unit test compares them);
 * written out here so the config imports no app code.
 */
const REMAPPED_SLUG_REDIRECTS: ReadonlyArray<readonly [from: string, to: string]> = [
  ["qa-tester-to-model-evaluator", "/remapped/qa-tester-to-ai-trainer"],
  ["concept-artist-to-ai-art-director", "/remapped/concept-artist-to-graphic-designer"],
  ["copywriter-to-ai-content-strategist", "/remapped/copywriter-to-content-manager"],
  ["support-lead-to-ai-support-operations-lead", "/remapped/support-lead-to-support-operations-specialist"],
  ["financial-analyst-to-finance-automation-analyst", "/remapped/financial-analyst-to-financial-systems-analyst"],
  ["account-executive-to-ai-sales-engineer", "/remapped/account-executive-to-sales-engineer"],
  ["project-manager-to-ai-operations-lead", "/remapped/project-manager-to-ai-specialist"],
  ["hr-business-partner-to-ai-enablement-lead", "/remapped/hr-business-partner-to-ai-enablement-manager"],
  ["marketing-manager-to-go-to-market-engineer", "/remapped/growth-marketing-manager-to-go-to-market-engineer"],
  ["game-designer-to-ai-environment-designer", "/remapped/qa-tester-to-ai-trainer"],
  ["community-manager-to-ai-community-lead", "/remapped/hr-business-partner-to-ai-enablement-manager"],
  ["brand-designer-to-generative-brand-designer", "/remapped/concept-artist-to-graphic-designer"],
  ["paralegal-to-legal-ai-operations-specialist", "/remapped"],
  ["product-manager-to-agent-operations-lead", "/remapped/project-manager-to-ai-specialist"],
];

const config: NextConfig = {
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  env: {
    NEXT_PUBLIC_STATIC_ASSET_VERSION: staticAssetVersion,
  },
  typedRoutes: true,
  outputFileTracingRoot: repoRoot,
  poweredByHeader: false,
  // Browser-only Next.js Client Router Cache (never shared/CDN): keep recently
  // visited dynamic dashboard pages instant on back/tab switches instead of
  // flashing DashboardSkeleton on every revisit. After a real mutation the
  // next dashboard navigation is a full page load (DashboardNavLink), which
  // drops this cache; sign-out performs a full reload.
  experimental: {
    staleTimes: {
      dynamic: 30,
      static: 180,
    },
  },
  // Résumé parsing (app/api/career-map/extract). unpdf loads its bundled pdf.js
  // through a dynamic self-import and mammoth is CommonJS with its own zip and
  // XML deps; both are required from node_modules at runtime instead of bundled.
  serverExternalPackages: ["unpdf", "mammoth"],
  async redirects() {
    return [
      ...REMAPPED_SLUG_REDIRECTS.map(([from, destination]) => ({
        source: `/remapped/${from}`,
        destination,
        permanent: true,
      })),
      // People type /app expecting the product; there is no page there.
      // Temporary (307) so the path stays free for later use.
      { source: "/app", destination: "/dashboard", permanent: false },
    ];
  },
  async headers() {
    // Development sessions use the project-specific Clerk frontend API.
    const pk = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim() || "";
    const host = pk.startsWith("pk_test_")
      ? Buffer.from(pk.slice(8), "base64").toString("utf8").replace(/\$$/, "")
      : "";
    const devApi = /^[a-z0-9-]+\.clerk\.accounts\.dev$/.test(host) ? " https://" + host : "";
    const csp = [
      "default-src 'self'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
      "object-src 'none'",
      "form-action 'self' https://www.facebook.com",
      "script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://*.posthog.com https://connect.facebook.net https://snap.licdn.com https://static.ads-twitter.com https://va.vercel-scripts.com https://*.clerk.com https://*.clerk.accounts.dev https://clerk.myaiskilltutor.com https://challenges.cloudflare.com https://www.googletagmanager.com https://googleads.g.doubleclick.net https://www.googleadservices.com https://www.google.com",
      "worker-src 'self' blob:",
      "style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://fonts.googleapis.com",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data: https://cdnjs.cloudflare.com https://fonts.gstatic.com",
      "connect-src 'self' https://api.openai.com https://api.resend.com https://api.linkedin.com https://www.linkedin.com https://api.twitter.com https://*.posthog.com https://www.facebook.com https://connect.facebook.net https://*.conversionsapigateway.com https://mpc-pilot-1-s6uit34pua-uc.a.run.app https://px.ads.linkedin.com https://analytics.twitter.com https://ads-twitter.com https://vitals.vercel-insights.com https://*.clerk.com https://clerk.myaiskilltutor.com https://www.google-analytics.com https://analytics.google.com https://stats.g.doubleclick.net https://www.googletagmanager.com https://www.google.com https://ad.doubleclick.net https://googleads.g.doubleclick.net https://www.googleadservices.com https://*.g.doubleclick.net" + devApi,
      "frame-src 'self' https://www.facebook.com https://*.clerk.com https://*.clerk.accounts.dev https://clerk.myaiskilltutor.com https://challenges.cloudflare.com https://share.synthesia.io https://app.synthesia.io https://td.doubleclick.net https://*.g.doubleclick.net",
    ].join("; ");

    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains; preload" },
        ],
      },
      // Versioned copies of the shared stylesheet and the dashboard runtime: the
      // ?v= value changes with every deploy, so they can be kept for a year.
      // Requests without ?v= keep Vercel's default revalidation.
      ...["/styles.css", "/gemini-runtime.js"].map((source) => ({
        source,
        has: [{ type: "query" as const, key: "v" }],
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      })),
      {
        // A map URL carries the token that opens the map. Leaving a map page
        // must not hand that URL on as the referrer, not even same-origin:
        // the next page's Meta pixel (rl) and Google tag (page_referrer)
        // would forward it. Overrides the global value (last match wins).
        source: "/map/:token",
        headers: [{ key: "Referrer-Policy", value: "strict-origin" }],
      },
    ];
  },
};

export default config;
