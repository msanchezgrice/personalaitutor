import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/site";

const appBaseUrl = getSiteUrl();

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/employers", "/employers/talent", "/u/", "/map", "/pricing", "/remapped", "/roles", "/tools", "/careers-after"],
        // "/map/" holds tokenised personal career maps; "/map" itself (the input page) stays crawlable.
        disallow: ["/dashboard", "/onboarding", "/sign-in", "/sign-up", "/api/", "/map/", "/emails"],
      },
    ],
    sitemap: `${appBaseUrl}/sitemap.xml`,
  };
}
