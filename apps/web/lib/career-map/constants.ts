/**
 * Small shared constants for the Career Map funnel. Safe to import from client
 * components (no secrets, no server-only imports).
 */

/** Where "start building" sends a signed-out visitor. The sign-up page reads `from=map` to adjust its copy. */
export const CAREER_MAP_SIGNUP_HREF = "/sign-up?redirect_url=%2Fdashboard%2Fproof&from=map";

/**
 * Where the home page pricing button sends a signed-out visitor. `from=pricing`
 * gives sign-up a plan panel; `from=map` would claim a map was saved when the
 * visitor may never have drawn one.
 */
export const PRICING_SIGNUP_HREF = "/sign-up?redirect_url=%2Fdashboard%2Fproof&from=pricing";

/** Where the monthly fallback pricing link sends a visitor. */
export const PRICING_MONTHLY_SIGNUP_HREF =
  "/sign-up?redirect_url=%2Fdashboard%3Freturn_to%3D%252Fdashboard%252Fproof%26plan%3Dmonth&from=pricing&plan=month";
export const PRICING_MONTHLY_SIGNED_IN_HREF = "/dashboard?return_to=%2Fdashboard%2Fproof&plan=month";

/** Where the same call to action sends a signed-in visitor. */
export const CAREER_MAP_SIGNED_IN_HREF = "/dashboard/proof";

/**
 * sessionStorage key for a draft handed from the landing page hero to /map.
 * Value: JSON `{ "text": string, "source": "paste" | "describe" }`.
 * /map reads it on mount, clears it and, when the URL has `?from=home` and the
 * text is long enough, starts generating straight away.
 */
export const CAREER_MAP_DRAFT_STORAGE_KEY = "mast_cm_draft";

/** Public paths of the launch film. */
// v2 (2026-12-08): new logo, and the model scene shows a real fine-tune (loss curve, base vs tuned).
export const LAUNCH_FILM_SRC = "/video/the-missing-map-v2-720p.mp4";
export const LAUNCH_FILM_POSTER = "/video/the-missing-map-poster.jpg";
