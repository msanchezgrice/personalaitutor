import type { NextConfig } from "next";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("../../", import.meta.url));
const repoEnv = fileURLToPath(new URL("../../.env", import.meta.url));

try {
  process.loadEnvFile(repoEnv);
} catch {
  // Local root-level env is optional.
}

// The build's commit, used as ?v= on hand-written /public files (lib/static-assets.ts).
const staticAssetVersion = (process.env.VERCEL_GIT_COMMIT_SHA || "").trim().slice(0, 12);

const config: NextConfig = {
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  env: {
    NEXT_PUBLIC_STATIC_ASSET_VERSION: staticAssetVersion,
  },
  typedRoutes: true,
  outputFileTracingRoot: repoRoot,
  poweredByHeader: false,
  // Résumé parsing (app/api/career-map/extract). unpdf loads its bundled pdf.js
  // through a dynamic self-import and mammoth is CommonJS with its own zip and
  // XML deps; both are required from node_modules at runtime instead of bundled.
  serverExternalPackages: ["unpdf", "mammoth"],
  async headers() {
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
      "connect-src 'self' https://api.openai.com https://api.resend.com https://api.linkedin.com https://www.linkedin.com https://api.twitter.com https://*.posthog.com https://www.facebook.com https://connect.facebook.net https://*.conversionsapigateway.com https://mpc-pilot-1-s6uit34pua-uc.a.run.app https://px.ads.linkedin.com https://analytics.twitter.com https://ads-twitter.com https://vitals.vercel-insights.com https://*.clerk.com https://clerk.myaiskilltutor.com https://www.google-analytics.com https://analytics.google.com https://stats.g.doubleclick.net https://www.googletagmanager.com https://www.google.com https://ad.doubleclick.net https://googleads.g.doubleclick.net https://www.googleadservices.com https://*.g.doubleclick.net",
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
