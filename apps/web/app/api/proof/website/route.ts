import { NextRequest } from "next/server";
import { z } from "zod";
import { jsonError, jsonOk } from "@aitutor/shared";
import { resolveProofSiteAccess } from "@/lib/proof/site-access";
import { revalidatePublicProfile } from "@/lib/proof/site-api";
import {
  PROOF_WEBSITE_LIMITS,
  PROOF_WEBSITE_THEME_IDS,
  defaultProofWebsiteConfig,
  normalizeProofWebsiteConfig,
} from "@/lib/proof/website-config";
import { getProofWebsiteConfig, saveProofWebsiteConfig } from "@/lib/proof/website-store";
import { SITE_IMAGE_ALT_MAX, SITE_IMAGE_URL_MAX } from "@/lib/proof/site-image";
import { siteImageOwnerUrlPrefixFor } from "@/lib/proof/site-image-storage";

/**
 * Proof Website Builder API (same access rules as the proof site: signed in + active plan).
 *  GET -> { config, saved, publicUrl }
 *  PUT -> save { config } and refresh /u/{handle}
 *
 * The schema rejects grossly oversized bodies; `normalizeProofWebsiteConfig`
 * then trims, bounds and drops anything unknown before it is stored.
 */

const text = (max: number) => z.string().max(max * 2).optional();

/** A generated picture. Only URLs in our own storage survive normalizeProofWebsiteConfig. */
const imageSchema = z
  .object({ url: z.string().max(SITE_IMAGE_URL_MAX), alt: z.string().max(SITE_IMAGE_ALT_MAX * 2) })
  .nullable()
  .optional();

const caseStudySchema = z.object({
  id: z.string().max(80).optional(),
  title: text(PROOF_WEBSITE_LIMITS.caseTitle),
  context: text(PROOF_WEBSITE_LIMITS.caseContext),
  approach: text(PROOF_WEBSITE_LIMITS.caseApproach),
  outcome: text(PROOF_WEBSITE_LIMITS.caseOutcome),
  metric: text(PROOF_WEBSITE_LIMITS.caseMetric),
  image: imageSchema,
});

const configSchema = z.object({
  theme: z.enum(PROOF_WEBSITE_THEME_IDS as [string, ...string[]]).optional(),
  // Unknown values fall back to the defaults in normalizeProofWebsiteConfig rather than failing the save.
  style: z.string().max(20).optional(),
  accent: z.string().max(20).optional(),
  heroHeadline: text(PROOF_WEBSITE_LIMITS.heroHeadline),
  targetTitle: text(PROOF_WEBSITE_LIMITS.targetTitle),
  story: text(PROOF_WEBSITE_LIMITS.story),
  coverImage: imageSchema,
  caseStudies: z.array(caseStudySchema).max(PROOF_WEBSITE_LIMITS.caseStudies * 2).optional(),
  sections: z
    .object({
      tool: z.boolean().optional(),
      sandbox: z.boolean().optional(),
      badges: z.boolean().optional(),
      translations: z.boolean().optional(),
    })
    .optional(),
});

const putSchema = z.object({ config: configSchema });

export async function GET(req: NextRequest) {
  try {
    const access = await resolveProofSiteAccess(req);
    if (!access.ok) return access.response;
    const saved = await getProofWebsiteConfig(access.profile.id);
    return jsonOk({
      config: saved ?? defaultProofWebsiteConfig(),
      saved: Boolean(saved),
      publicUrl: `/u/${access.profile.handle}`,
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "UNKNOWN";
    return jsonError("PROOF_WEBSITE_LOAD_FAILED", "Unable to load your website design right now.", 500, { reason: reason.slice(0, 300) });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const access = await resolveProofSiteAccess(req);
    if (!access.ok) return access.response;
    const parsed = putSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return jsonError("INVALID_BODY", parsed.error.issues[0]?.message ?? "Please check your website design and try again.", 400, {
        issues: parsed.error.issues.slice(0, 5),
      });
    }
    const config = await saveProofWebsiteConfig({
      learnerProfileId: access.profile.id,
      // Pictures must sit in this learner's own storage folder.
      config: normalizeProofWebsiteConfig(parsed.data.config, { imageUrlPrefix: siteImageOwnerUrlPrefixFor(access.profile.id) }),
    });
    await revalidatePublicProfile([access.profile.handle]);
    return jsonOk({ config, saved: true, publicUrl: `/u/${access.profile.handle}`, published: Boolean(access.profile.published) });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "UNKNOWN";
    return jsonError("PROOF_WEBSITE_SAVE_FAILED", "Unable to save your website design right now.", 500, { reason: reason.slice(0, 300) });
  }
}
