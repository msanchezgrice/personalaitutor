/**
 * Versioned URLs for the hand-written files in /public that every dashboard
 * load asks for (/styles.css, /gemini-runtime.js). Vercel serves /public with
 * `max-age=0, must-revalidate`, so each page load revalidated them, and
 * /styles.css is render-blocking. With the build's commit in the query the URL
 * changes on every deploy, so next.config.ts can let browsers keep `?v=` URLs
 * for a year without ever serving a stale file. Without a version (local dev)
 * the plain path is used and the default caching applies.
 */
const STATIC_ASSET_VERSION = process.env.NEXT_PUBLIC_STATIC_ASSET_VERSION?.trim() || "";

export function versionedAsset(path: string): string {
  return STATIC_ASSET_VERSION ? `${path}?v=${encodeURIComponent(STATIC_ASSET_VERSION)}` : path;
}
