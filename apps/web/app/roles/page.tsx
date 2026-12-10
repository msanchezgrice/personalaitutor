import type { Metadata } from "next";
import { RemapSiteFooter, RemapSiteHeader } from "@/components/remap/site-chrome";
import { catalogMetadata } from "@/components/roles/metadata";
import { JsonLd } from "@/components/roles/roles-parts";
import { RolesIndexBody } from "@/components/roles/roles-index-view";
import { buildRolesIndex, REUSE_STATEMENT, rolesMethodText } from "@/lib/career-catalog/pages";
import { ensureLiveTitleCounts, getPreviousTitleCounts } from "@/lib/career-catalog/live-counts";
import { BRAND_NAME, getSiteUrl } from "@/lib/site";

// Counts change at most daily; rebuild hourly so a new count shows the same day.
export const revalidate = 3600;

const PATH = "/roles";

export async function generateMetadata(): Promise<Metadata> {
  await ensureLiveTitleCounts();
  const index = buildRolesIndex();
  return catalogMetadata({
    title: "Job titles employers post, with posting counts",
    description: `${index.familyCount} jobs and the ${index.titleCount} titles employers post them under, each with its count of US postings from the last 30 days. Free CSV and JSON download.`,
    path: PATH,
  });
}

export default async function RolesIndexPage() {
  await ensureLiveTitleCounts();
  const previous = await getPreviousTitleCounts();
  const index = buildRolesIndex(previous);
  const siteUrl = getSiteUrl();
  const pageUrl = `${siteUrl}${PATH}`;

  const itemListLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Job titles employers post",
    url: pageUrl,
    numberOfItems: index.familyCount,
    itemListElement: index.groups
      .flatMap((group) => group.families)
      .map((entry, position) => ({ "@type": "ListItem", position: position + 1, name: entry.title, url: `${siteUrl}${entry.url}` })),
  };
  const datasetLd = {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name: "Job titles employers post, with US posting counts",
    description: `${index.titleCount} job titles in ${index.familyCount} role families, each with the number of US job postings from the last 30 days whose title contains its words. ${rolesMethodText(index.checkedAt)}`,
    url: pageUrl,
    dateModified: index.checkedAt,
    isAccessibleForFree: true,
    spatialCoverage: { "@type": "Place", name: "United States" },
    creator: { "@type": "Organization", name: BRAND_NAME, url: siteUrl },
    license: { "@type": "CreativeWork", name: REUSE_STATEMENT, url: `${pageUrl}#reuse` },
    creditText: `${BRAND_NAME}, ${pageUrl}`,
    distribution: [
      { "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: `${siteUrl}/roles.csv` },
      { "@type": "DataDownload", encodingFormat: "application/json", contentUrl: `${siteUrl}/roles.json` },
    ],
  };

  return (
    <div className="rm">
      <RemapSiteHeader />
      <RolesIndexBody index={index} siteUrl={siteUrl} />
      <RemapSiteFooter>
        <a href="/tools">Free tools</a>
      </RemapSiteFooter>
      <JsonLd data={itemListLd} />
      <JsonLd data={datasetLd} />
    </div>
  );
}
