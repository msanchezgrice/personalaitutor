/**
 * Small shared constants for the Career Map funnel. Safe to import from client
 * components (no secrets, no server-only imports).
 */

import { LANDING_PRICING } from "@/components/landing/landing-content";

/** The paid offer's one name, as /pricing shows it. Every result-page button uses it. */
export const CAREER_MAP_OFFER_NAME = LANDING_PRICING.paid.title;

/** The paid call to action with its price: "Get the 90-Day Career Switch — $99". */
export const CAREER_MAP_OFFER_CTA = LANDING_PRICING.paid.cta;

/** The renewal call to action once a pass has ended. */
export const CAREER_MAP_OFFER_RENEW_CTA = `Buy another ${CAREER_MAP_OFFER_NAME} — ${LANDING_PRICING.paid.price}`;

/** Both prices in one sentence. Prices and terms match /pricing; change them there and here together. */
export const CAREER_MAP_OFFER_PRICE_SENTENCE = `The ${CAREER_MAP_OFFER_NAME} is ${LANDING_PRICING.paid.price} once, with no subscription and a 7-day money-back guarantee, or you can pay $49.99 a month instead, starting with a 7-day free trial.`;

/** The claim route a map owner returns to after sign-up (app/api/career-map/claim/route.ts). */
export const CAREER_MAP_CLAIM_PATH = "/api/career-map/claim";

/**
 * Where "start building" sends a signed-out visitor. The sign-up page reads
 * `from=map` to adjust its copy. With a signed `claim` (minted only for the
 * map's owner), sign-up returns through the claim route, which links the map
 * to the new account before going on to /dashboard/proof.
 */
export function careerMapSignupHref(claim?: string | null): string {
  const redirect = claim ? `${CAREER_MAP_CLAIM_PATH}?claim=${encodeURIComponent(claim)}` : "/dashboard/proof";
  return `/sign-up?redirect_url=${encodeURIComponent(redirect)}&from=map`;
}

/**
 * Where the home page pricing button sends a signed-out visitor. `from=pricing`
 * gives sign-up a plan panel; `from=map` would claim a map was saved when the
 * visitor may never have drawn one.
 */
// Mirrors the monthly link: after sign-up the billing gate opens with the
// 90-day plan picked, then returns to Proof Studio. A bare /dashboard/proof
// would lose `plan=` (the dashboard layout redirects unpaid visitors first).
export const PRICING_SIGNUP_HREF =
  "/sign-up?redirect_url=%2Fdashboard%3Freturn_to%3D%252Fdashboard%252Fproof%26plan%3Dcareer_switch_90d&from=pricing&plan=career_switch_90d";

/** Where the monthly fallback pricing link sends a visitor. */
export const PRICING_MONTHLY_SIGNUP_HREF =
  "/sign-up?redirect_url=%2Fdashboard%3Freturn_to%3D%252Fdashboard%252Fproof%26plan%3Dmonth&from=pricing&plan=month";
export const PRICING_MONTHLY_SIGNED_IN_HREF = "/dashboard?return_to=%2Fdashboard%2Fproof&plan=month";

/** Where the same call to action sends a signed-in visitor. */
export const CAREER_MAP_SIGNED_IN_HREF = "/dashboard/proof";

/** The signed-in label for CAREER_MAP_SIGNED_IN_HREF ("Open Proof Studio"). */
export const CAREER_MAP_SIGNED_IN_LABEL = LANDING_PRICING.paid.ctaSignedIn;

/** The signed-in label for links to Model Lab (/dashboard/proof/lab). Ad pages describe it as the fine-tuning studio. */
export const MODEL_LAB_SIGNED_IN_LABEL = "Open the fine-tuning studio";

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
