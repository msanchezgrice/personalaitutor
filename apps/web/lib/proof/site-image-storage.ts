import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { SITE_IMAGE_FOLDER, isSiteImageUrl, siteImageBucket, siteImageOwnerUrlPrefix, siteImageUrlPrefixFromEnv } from "@/lib/proof/site-image";

/**
 * Stores generated proof-site pictures in the public proof bucket (the same
 * bucket project proof uploads use), at
 * `site-images/<owner folder>/<random>.<ext>`. The owner folder is a hash of
 * the learner profile id, so the public URL does not expose the id. The
 * returned URL always passes `isSiteImageUrl`, or the call fails.
 *
 * Supabase only: in memory mode (tests, local without storage) there is
 * nowhere public to put a file, so `siteImageStorageAvailable` is false.
 */

const MAX_BYTES = 10 * 1024 * 1024;
const BUCKET_MIME_TYPES = ["image/png", "image/jpeg", "image/webp", "application/pdf", "text/plain"];
const EXTENSIONS = { "image/webp": "webp", "image/png": "png", "image/jpeg": "jpg" } as const;

export type SiteImageMimeType = keyof typeof EXTENSIONS;

function hasSupabase(): boolean {
  if (process.env.PERSISTENCE_MODE?.trim().toLowerCase() === "memory") return false;
  return Boolean(
    (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) && (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY),
  );
}

export function siteImageStorageAvailable(): boolean {
  return hasSupabase() && Boolean(siteImageUrlPrefixFromEnv());
}

export function siteImageOwnerFolder(learnerProfileId: string): string {
  return createHash("sha256").update(`site-image:${learnerProfileId}`).digest("hex").slice(0, 24);
}

/** Where this learner's own pictures live; a saved design may only use pictures under it. Null: storage not configured. */
export function siteImageOwnerUrlPrefixFor(learnerProfileId: string): string | null {
  if (!learnerProfileId) return null;
  return siteImageOwnerUrlPrefix(siteImageUrlPrefixFromEnv(), siteImageOwnerFolder(learnerProfileId));
}

async function ensureBucketExists(bucket: string) {
  const supabase = getSupabaseAdminClient();
  const { data: buckets } = await supabase.storage.listBuckets();
  if ((buckets ?? []).some((entry) => entry.name === bucket)) return;
  const { error } = await supabase.storage.createBucket(bucket, {
    public: true,
    fileSizeLimit: `${MAX_BYTES}`,
    allowedMimeTypes: BUCKET_MIME_TYPES,
  });
  if (error && !/already exists/i.test(error.message)) throw new Error(`SITE_IMAGE_BUCKET_CREATE_FAILED:${error.message}`);
}

export async function storeSiteImage(input: { learnerProfileId: string; bytes: Buffer; mimeType: SiteImageMimeType }): Promise<{ url: string }> {
  const prefix = siteImageUrlPrefixFromEnv();
  if (!siteImageStorageAvailable() || !prefix) throw new Error("SITE_IMAGE_STORAGE_UNAVAILABLE");
  if (!input.learnerProfileId) throw new Error("SITE_IMAGE_STORE_FAILED:LEARNER_PROFILE_REQUIRED");
  if (!input.bytes.length || input.bytes.length > MAX_BYTES) throw new Error("SITE_IMAGE_STORE_FAILED:SIZE");
  const ext = EXTENSIONS[input.mimeType];
  if (!ext) throw new Error("SITE_IMAGE_STORE_FAILED:TYPE");

  const bucket = siteImageBucket();
  await ensureBucketExists(bucket);
  const supabase = getSupabaseAdminClient();
  const objectPath = `${SITE_IMAGE_FOLDER}/${siteImageOwnerFolder(input.learnerProfileId)}/${randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(bucket).upload(objectPath, input.bytes, {
    upsert: false,
    contentType: input.mimeType,
    cacheControl: "31536000",
  });
  if (error) throw new Error(`SITE_IMAGE_STORE_FAILED:${error.message}`);
  const url = supabase.storage.from(bucket).getPublicUrl(objectPath).data.publicUrl;
  if (!isSiteImageUrl(url, siteImageOwnerUrlPrefixFor(input.learnerProfileId))) {
    // Never hand back a URL the config would reject; the file stays orphaned rather than half-used.
    throw new Error("SITE_IMAGE_STORE_FAILED:URL_SHAPE");
  }
  return { url };
}
