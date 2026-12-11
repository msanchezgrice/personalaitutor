import { headers } from "next/headers";
import { LEARNER_SITE_HEADER } from "@/lib/learner-sites";
import { learnerSiteSitemapUrls, learnerSiteSitemapXml } from "@/lib/learner-site-sitemap";

/**
 * sitemap.xml for https://{handle}.myaiskilltutor.app (proxy.ts rewrites
 * /sitemap.xml on a learner host here). Only answers on that learner's own
 * host: the marker header is set by the proxy alone, so
 * www.myaiskilltutor.com/u/{handle}/sitemap.xml is a 404.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const siteHandle = (await headers()).get(LEARNER_SITE_HEADER);
  if (!siteHandle || siteHandle !== handle.toLowerCase()) return new Response("Not found", { status: 404 });
  const urls = await learnerSiteSitemapUrls(siteHandle).catch(() => null);
  if (!urls) return new Response("Not found", { status: 404 });
  return new Response(learnerSiteSitemapXml(urls), {
    headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=0, s-maxage=3600" },
  });
}
