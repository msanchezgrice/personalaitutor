import { BRAND_NAME, getSiteUrl } from "@/lib/site";

export type BreadcrumbItem = {
  name: string;
  path: string;
};

export function toSafeJsonLd(payload: Record<string, unknown>): string {
  return JSON.stringify(payload).replace(/</g, "\\u003c");
}

export function buildBreadcrumbLd(items: readonly BreadcrumbItem[]) {
  const baseUrl = getSiteUrl();
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.path === "/" ? baseUrl : `${baseUrl}${item.path}`,
    })),
  };
}

export function buildWebApplicationLd(input: {
  name: string;
  description: string;
  path: string;
  featureList?: readonly string[];
}) {
  const baseUrl = getSiteUrl();
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: input.name,
    description: input.description,
    url: `${baseUrl}${input.path}`,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    browserRequirements: "Requires JavaScript",
    isAccessibleForFree: true,
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
    provider: {
      "@type": "Organization",
      name: BRAND_NAME,
      url: baseUrl,
    },
    ...(input.featureList?.length ? { featureList: [...input.featureList] } : {}),
  };
}
