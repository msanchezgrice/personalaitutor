import { listPublishedBuildLogPosts } from "@/lib/build-log/store";
import { learnerSiteCanonical } from "@/lib/learner-site-canonical";
import { getLearnerSitesDomain, learnerSiteUrl } from "@/lib/learner-sites";
import { runtimeFindUserByHandle, runtimeListProjectsByUser } from "@/lib/runtime";

/**
 * robots.txt and sitemap.xml for a learner's own address
 * (`https://{handle}.myaiskilltutor.app`). The sitemap lists only that
 * learner's own public pages whose canonical is on that host (the same
 * learnerSiteCanonical rule the pages use): the profile, each project and each
 * published build log post. Null when the learner's pages are not canonical
 * there (unknown, unpublished, test or example handles).
 */
export async function learnerSiteSitemapUrls(rawHandle: string, domain: string = getLearnerSitesDomain()): Promise<string[] | null> {
  const handle = rawHandle.trim().toLowerCase();
  const profile = await runtimeFindUserByHandle(handle);
  if (!profile || !profile.published) return null;
  const home = learnerSiteCanonical({ handle: profile.handle, isPublic: true }, domain);
  if (!home) return null;

  const urls = new Set<string>([home]);
  const [projects, posts] = await Promise.all([
    runtimeListProjectsByUser(profile.id).catch(() => []),
    listPublishedBuildLogPosts(profile.id).catch(() => []),
  ]);
  for (const project of projects) {
    const url = learnerSiteCanonical({ handle: profile.handle, isPublic: true, path: `/projects/${project.slug}` }, domain);
    if (url) urls.add(url);
  }
  for (const post of posts) {
    const url = learnerSiteCanonical({ handle: profile.handle, isPublic: true, path: `/log/${encodeURIComponent(post.slug)}` }, domain);
    if (url) urls.add(url);
  }
  return [...urls];
}

function escapeXml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

export function learnerSiteSitemapXml(urls: string[]): string {
  const entries = urls.map((url) => `  <url>\n    <loc>${escapeXml(url)}</loc>\n  </url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

/** The learner host's robots.txt; the Sitemap line only when that host has a sitemap. */
export function learnerSiteRobotsTxt(handle: string, hasSitemap: boolean, domain: string = getLearnerSitesDomain()): string {
  const lines = ["User-Agent: *", "Allow: /", "Disallow: /api/"];
  if (hasSitemap) lines.push("", `Sitemap: ${learnerSiteUrl(handle, domain, "/sitemap.xml")}`);
  return `${lines.join("\n")}\n`;
}
