/**
 * Remembers that a visitor came in through a Model Lab ad page, so the free
 * Career Map and sign-up can keep the Model Lab framing instead of the generic
 * map story. Client-safe: no secrets, no server-only imports.
 *
 * Set by ModelLabIntentMarker on /lp/* and /train-your-own-model, and by the
 * map input when it is opened with ?from=model_lab. Read on the map result.
 */
export const MODEL_LAB_INTENT_COOKIE = "mast_intent";
export const MODEL_LAB_INTENT_VALUE = "model_lab";
/** 30 days, the length of a typical ad-to-trial window. */
export const MODEL_LAB_INTENT_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

/** Signed-out trial entry: sign up (Model Lab panel), then the billing gate, then Model Lab. */
export const MODEL_LAB_TRIAL_HREF = "/sign-up?redirect_url=%2Fdashboard%2Fproof%2Flab&from=model_lab";
export const MODEL_LAB_SIGNED_IN_HREF = "/dashboard/proof/lab";

export function isModelLabFrom(value: string | string[] | undefined | null): boolean {
  const first = Array.isArray(value) ? value[0] : value;
  return typeof first === "string" && first.trim().toLowerCase() === MODEL_LAB_INTENT_VALUE;
}

export function setModelLabIntentCookie(): void {
  if (typeof document === "undefined") return;
  try {
    document.cookie = `${MODEL_LAB_INTENT_COOKIE}=${MODEL_LAB_INTENT_VALUE}; Max-Age=${MODEL_LAB_INTENT_MAX_AGE_SECONDS}; Path=/; SameSite=Lax; Secure`;
  } catch {
    // Cookies blocked: the map simply keeps its default copy.
  }
}

/**
 * Drops the Model Lab intent. Career-map and offer ad pages call it on mount,
 * so an earlier Model Lab visit does not switch a later map result's buttons
 * to Model Lab.
 */
export function clearModelLabIntentCookie(): void {
  if (typeof document === "undefined") return;
  try {
    document.cookie = `${MODEL_LAB_INTENT_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax; Secure`;
  } catch {
    // Cookies blocked: nothing was set either.
  }
}
