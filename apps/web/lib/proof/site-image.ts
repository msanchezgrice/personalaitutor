/**
 * Generated pictures on a learner's proof site: one cover image and one image
 * per case study, each `{ url, alt }`.
 *
 * Pure module (no server-only, no React): the config normalizer, the builder,
 * the API route and the public page share it.
 *
 * A stored URL is accepted only when it points into our own public storage
 * bucket under `site-images/`, with the exact shape the upload route writes
 * (`<prefix><folder>/<random>.<ext>`). So a saved design can never point an
 * `<img>` at another host. The prefix comes from the server environment
 * (SUPABASE_URL and the proof bucket name); the browser gets it as a prop
 * from the server page because those variables are not public.
 *
 * Alt text is written by code from the title fields, never by the model.
 */

export type SiteImage = {
  url: string;
  alt: string;
};

export const SITE_IMAGE_ALT_MAX = 160;
export const SITE_IMAGE_URL_MAX = 600;
/** Pixel size every generated picture has (landscape). */
export const SITE_IMAGE_WIDTH = 1536;
export const SITE_IMAGE_HEIGHT = 1024;
/** Folder inside the bucket. */
export const SITE_IMAGE_FOLDER = "site-images";
export const DEFAULT_SITE_IMAGE_BUCKET = "project-proof-artifacts";

/** What the builder shows for each error code of POST /api/proof/site-image. */
export const SITE_IMAGE_MESSAGES = {
  SITE_IMAGE_BLOCKED: "That description was blocked. Try describing the work differently.",
  SITE_IMAGE_NOT_ENABLED: "Image generation is not switched on for this account yet.",
  SITE_IMAGE_UNAVAILABLE: "Image generation is not set up here yet.",
  SITE_IMAGE_FAILED: "The picture could not be drawn just now. Try again in a minute.",
  SITE_IMAGE_STORE_FAILED: "The picture was drawn but could not be saved. Try again.",
  CASE_STUDY_NOT_FOUND: "Give this case study a title and one filled-in field first.",
} as const;

export type SiteImageErrorCode = keyof typeof SITE_IMAGE_MESSAGES | "SITE_IMAGE_RATE_LIMITED";

function env(name: string): string | undefined {
  if (typeof process === "undefined" || !process.env) return undefined;
  const value = process.env[name];
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

/**
 * The off switch. Pictures can be generated unless PROOF_SITE_IMAGES is set to
 * "off" (also "0" or "false"). Pictures already on a site keep showing either
 * way; only the builder's controls and the generate route are switched off.
 */
export function siteImagesSwitchedOn(): boolean {
  const value = env("PROOF_SITE_IMAGES")?.toLowerCase();
  return !(value === "off" || value === "0" || value === "false");
}

export function siteImageBucket(): string {
  return env("SUPABASE_PROJECT_PROOF_BUCKET") ?? DEFAULT_SITE_IMAGE_BUCKET;
}

/**
 * `https://<project>.supabase.co/storage/v1/object/public/<bucket>/site-images/`,
 * or null when storage is not configured in this runtime (then no image is valid).
 */
export function siteImageUrlPrefixFromEnv(): string | null {
  const base = env("SUPABASE_URL") ?? env("NEXT_PUBLIC_SUPABASE_URL");
  if (!base) return null;
  let origin: string;
  try {
    const parsed = new URL(base);
    if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && /^(localhost|127\.0\.0\.1)$/.test(parsed.hostname))) return null;
    origin = parsed.origin;
  } catch {
    return null;
  }
  return `${origin}/storage/v1/object/public/${encodeURIComponent(siteImageBucket())}/${SITE_IMAGE_FOLDER}/`;
}

/** The part after the bucket prefix: `<owner folder>/<random name>.<ext>`, nothing else. */
const OBJECT_TAIL = /^[a-f0-9]{16,64}\/[a-z0-9-]{16,80}\.(webp|png|jpg)$/;
/** The part after an owner prefix: `<random name>.<ext>`. */
const OBJECT_NAME = /^[a-z0-9-]{16,80}\.(webp|png|jpg)$/;
const OWNER_FOLDER = /^[a-f0-9]{16,64}$/;
const OWNER_PREFIX_END = /\/site-images\/[a-f0-9]{16,64}\/$/;

/**
 * The bucket prefix narrowed to one learner's folder (`.../site-images/<folder>/`).
 * Saving a design checks pictures against this, so a design can only use the
 * learner's own pictures. Null when storage is not configured.
 */
export function siteImageOwnerUrlPrefix(prefix: string | null, ownerFolder: string): string | null {
  if (!prefix || !OWNER_FOLDER.test(ownerFolder)) return null;
  return `${prefix}${ownerFolder}/`;
}

/** `prefix` is the bucket prefix (any learner's folder) or an owner prefix (that learner's folder only). */
export function isSiteImageUrl(value: unknown, prefix: string | null): value is string {
  if (!prefix || typeof value !== "string" || value.length > SITE_IMAGE_URL_MAX) return false;
  if (!value.startsWith(prefix)) return false;
  const tail = value.slice(prefix.length);
  return OWNER_PREFIX_END.test(prefix) ? OBJECT_NAME.test(tail) : OBJECT_TAIL.test(tail);
}

export function cleanSiteImageAlt(value: unknown): string {
  if (typeof value !== "string") return "";
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, "").replace(/\s+/g, " ").trim().slice(0, SITE_IMAGE_ALT_MAX).trim();
}

/** A bounded `{ url, alt }`, or null when the URL is not one of ours or there is no alt text. */
export function normalizeSiteImage(raw: unknown, prefix: string | null): SiteImage | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (!isSiteImageUrl(obj.url, prefix)) return null;
  const alt = cleanSiteImageAlt(obj.alt);
  if (!alt) return null;
  return { url: obj.url, alt };
}

/** "Illustration for <title>", capped. Built from public title fields only. */
export function siteImageAlt(subject: string): string {
  const title = cleanSiteImageAlt(subject);
  return cleanSiteImageAlt(title ? `Illustration for ${title}` : "Illustration");
}
