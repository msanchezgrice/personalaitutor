import { tools as applicationTools } from "@/lib/application-workbench";
import { guides } from "./application-examples/guides";
import { DEMO_PROOF_SITE_HANDLE, EXAMPLE_PROFILE_HANDLES } from "@/components/proof/example-profile";
import type { MetadataRoute } from "next";
import {
  runtimeFindUserByHandle,
  runtimeListProjectsByUser,
  runtimeListTalent,
} from "@/lib/runtime";
import { getLearnArticles } from "@/lib/learn-content";
import { isSyntheticOrQaHandle } from "@/lib/handle-hygiene";
import { mainSiteSitemapListsLearner } from "@/lib/learner-site-canonical";
import { listRemappedRoutes } from "@/lib/remapped/routes";
import { liveFamilies, qualifyingCareersAfterOrigins } from "@/lib/career-catalog/pages";
import { getSiteUrl } from "@/lib/site";
import { VIGNETTES } from "@/lib/vignettes/catalog";

const appBaseUrl = getSiteUrl();

// Rebuilt daily so each Monday's Remapped route appears without a deploy.
export const revalidate = 86400;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const learnArticles = getLearnArticles().filter((article) => !article.draft);
  const learnLastModified = new Map(
    learnArticles.map((article) => [`${appBaseUrl}/learn/${article.slug}`, new Date(`${article.updatedAt}T12:00:00Z`)]),
  );
  const remappedRoutes = listRemappedRoutes(now);
  const remappedLastModified = new Map(
    remappedRoutes.map((route) => [`${appBaseUrl}/remapped/${route.slug}`, new Date(`${route.publishAt}T00:00:00Z`)]),
  );
  const urls = new Set<string>([
    `${appBaseUrl}/`,
    `${appBaseUrl}/apply`,
    `${appBaseUrl}/application-examples`,
    ...guides.map(g=>`${appBaseUrl}/application-examples/${g.slug}`),
    `${appBaseUrl}/map`,
    `${appBaseUrl}/pricing`,
    `${appBaseUrl}/remapped`,
    `${appBaseUrl}/gallery`,
    `${appBaseUrl}/employers`,
    `${appBaseUrl}/employers/talent`,
    `${appBaseUrl}/learn`,
    `${appBaseUrl}/tools`,
    `${appBaseUrl}/tools/career-remapping`,
    `${appBaseUrl}/tools/resume-updater`,
    `${appBaseUrl}/tools/job-title-translator`,
    `${appBaseUrl}/tools/job-search`,
    ...applicationTools.map(t=>`${appBaseUrl}/tools/${t.slug}`),
    `${appBaseUrl}/roles`,
    `${appBaseUrl}/mcp`,
    `${appBaseUrl}/careers-after`,
    `${appBaseUrl}/privacy`,
    `${appBaseUrl}/terms`,
    // Worked examples of finished proof pages (fictional people, labelled as examples).
    ...EXAMPLE_PROFILE_HANDLES.map((handle) => `${appBaseUrl}/u/${handle}`),
    // The live proof demo (fictional, indexable, canonical on this site).
    `${appBaseUrl}/u/${DEMO_PROOF_SITE_HANDLE}`,
  ]);

  for (const route of remappedRoutes) {
    urls.add(`${appBaseUrl}/remapped/${route.slug}`);
  }

  // Role pages whose content is ready (drafts are noindexed until then), and
  // careers-after pages that at least three families support.
  for (const family of liveFamilies()) {
    if (family.contentStatus === "ready") urls.add(`${appBaseUrl}/roles/${family.id}`);
  }
  for (const origin of qualifyingCareersAfterOrigins()) {
    urls.add(`${appBaseUrl}/careers-after/${origin.slug}`);
  }

  // Free interactive workplace vignettes: public, indexable, canonical on this site.
  urls.add(`${appBaseUrl}/vignettes`);
  for (const vignette of VIGNETTES) {
    urls.add(`${appBaseUrl}/vignettes/${vignette.slug}`);
  }

  for (const article of learnArticles) {
    urls.add(`${appBaseUrl}/learn/${article.slug}`);
  }

  // The older example (/u/alex-chen-ai) is noindexed and left out; Maya is the promoted example.

  try {
    const talentRows = await runtimeListTalent({ realOnly: true });
    const handles = [...new Set(talentRows.map((row) => row.handle).filter((handle) => Boolean(handle) && !isSyntheticOrQaHandle(handle)))].slice(0, 200);
    // A learner's pages are listed here only while their canonical stays on this
    // site. Published learners with their own address ({handle}.myaiskilltutor.app)
    // are canonical there and listed in that host's sitemap.xml instead
    // (app/u/[handle]/sitemap.xml/route.ts); Google skips a URL whose canonical
    // points elsewhere.
    await Promise.all(
      handles.map(async (handle) => {
        const publishedProfile = await runtimeFindUserByHandle(handle);
        if (!publishedProfile || !mainSiteSitemapListsLearner({ handle, published: publishedProfile.published })) return;
        urls.add(`${appBaseUrl}/u/${handle}`);
        const projects = await runtimeListProjectsByUser(publishedProfile.id);
        for (const project of projects) {
          urls.add(`${appBaseUrl}/u/${handle}/projects/${project.slug}`);
        }
      }),
    );
  } catch {
    // Keep base routes if runtime-backed sitemap expansion fails.
  }

  const remappedIndexModified = remappedRoutes[0] ? new Date(`${remappedRoutes[0].publishAt}T00:00:00Z`) : now;

  return [...urls].map((url) => ({
    url,
    lastModified:
      learnLastModified.get(url) ??
      remappedLastModified.get(url) ??
      (url === `${appBaseUrl}/remapped` ? remappedIndexModified : now),
    changeFrequency: url.includes("/u/") ? "daily" : "weekly",
    priority: sitemapPriority(url),
  }));
}

function sitemapPriority(url: string): number {
  if (url === `${appBaseUrl}/`) return 1;
  if (url === `${appBaseUrl}/map`) return 0.9;
  if (url === `${appBaseUrl}/pricing`) return 0.85;
  if (url === `${appBaseUrl}/learn` || url === `${appBaseUrl}/remapped`) return 0.8;
  if (url.startsWith(`${appBaseUrl}/learn/`) || url.startsWith(`${appBaseUrl}/remapped/`)) return 0.75;
  if (url === `${appBaseUrl}/roles` || url === `${appBaseUrl}/tools`) return 0.75;
  return 0.7;
}
