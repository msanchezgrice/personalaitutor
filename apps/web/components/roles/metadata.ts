import type { Metadata } from "next";
import {
  BRAND_NAME,
  BRAND_X_HANDLE,
  DEFAULT_OG_IMAGE_ALT,
  DEFAULT_OG_IMAGE_HEIGHT,
  DEFAULT_OG_IMAGE_PATH,
  DEFAULT_OG_IMAGE_WIDTH,
} from "@/lib/site";

/** Title, description, canonical, Open Graph and Twitter card for a catalog page. */
export function catalogMetadata(input: { title: string; description: string; path: string; noindex?: boolean; type?: "website" | "article" }): Metadata {
  const title = `${input.title} | ${BRAND_NAME}`;
  return {
    title,
    description: input.description,
    alternates: { canonical: input.path },
    ...(input.noindex ? { robots: { index: false, follow: true } } : {}),
    openGraph: {
      title,
      description: input.description,
      url: input.path,
      type: input.type ?? "website",
      siteName: BRAND_NAME,
      images: [{ url: DEFAULT_OG_IMAGE_PATH, width: DEFAULT_OG_IMAGE_WIDTH, height: DEFAULT_OG_IMAGE_HEIGHT, alt: DEFAULT_OG_IMAGE_ALT, type: "image/png" }],
    },
    twitter: {
      card: "summary_large_image",
      site: BRAND_X_HANDLE,
      title,
      description: input.description,
      images: [DEFAULT_OG_IMAGE_PATH],
    },
  };
}

/** First value of a search param. */
export function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
