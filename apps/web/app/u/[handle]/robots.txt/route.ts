import { headers } from "next/headers";
import { LEARNER_SITE_HEADER } from "@/lib/learner-sites";
import { learnerSiteRobotsTxt, learnerSiteSitemapUrls } from "@/lib/learner-site-sitemap";

/**
 * robots.txt for https://{handle}.myaiskilltutor.app (proxy.ts rewrites
 * /robots.txt on a learner host here), pointing at that host's own
 * sitemap.xml. Only answers on that learner's own host.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const siteHandle = (await headers()).get(LEARNER_SITE_HEADER);
  if (!siteHandle || siteHandle !== handle.toLowerCase()) return new Response("Not found", { status: 404 });
  const urls = await learnerSiteSitemapUrls(siteHandle).catch(() => null);
  return new Response(learnerSiteRobotsTxt(siteHandle, Boolean(urls)), {
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=0, s-maxage=3600" },
  });
}
