import type { Route } from "next";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { RemapSiteFooter, RemapSiteHeader } from "@/components/remap/site-chrome";
import { catalogMetadata, firstParam } from "@/components/roles/metadata";
import { RolePageBody } from "@/components/roles/role-page-view";
import { JsonLd } from "@/components/roles/roles-parts";
import { buildFaqLd, buildOccupationLd, liveFamilies, resolveRolePage, roleDescription } from "@/lib/career-catalog/pages";
import { ensureLiveTitleCounts, getPreviousTitleCounts } from "@/lib/career-catalog/live-counts";
import { getSiteUrl } from "@/lib/site";

export const revalidate = 3600;

/** Every live family is prebuilt; retired ids still reach the page and redirect. */
export function generateStaticParams() {
  return liveFamilies().map((family) => ({ id: family.id }));
}

type RoleRouteProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: RoleRouteProps): Promise<Metadata> {
  const { id } = await params;
  await ensureLiveTitleCounts();
  const result = resolveRolePage(id);
  if (result.kind !== "page") return { title: "Job title not found", robots: { index: false, follow: false } };
  const { view } = result;
  return catalogMetadata({
    title: `${view.title}: also posted as, posting counts and job search`,
    description: roleDescription(view),
    path: view.url,
    // A family whose content is still being written stays out of search until it is ready.
    noindex: view.family.contentStatus !== "ready",
    type: "article",
  });
}

export default async function RolePage({ params, searchParams }: RoleRouteProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  await ensureLiveTitleCounts();
  const previous = await getPreviousTitleCounts();
  const location = firstParam(query.location) ?? "";
  const result = resolveRolePage(id, { previous, location });
  if (result.kind === "not-found") notFound();
  if (result.kind === "redirect") permanentRedirect(result.to as Route);
  const { view } = result;
  const siteUrl = getSiteUrl();
  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Job titles", item: `${siteUrl}/roles` },
      { "@type": "ListItem", position: 2, name: view.title, item: `${siteUrl}${view.url}` },
    ],
  };

  return (
    <div className="rm">
      <RemapSiteHeader />
      <RolePageBody view={view} />
      <RemapSiteFooter>
        <a href="/roles">Job titles</a>
        <a href="/tools">Free tools</a>
      </RemapSiteFooter>
      <JsonLd data={buildOccupationLd(view.family, siteUrl)} />
      {view.faq.length ? <JsonLd data={buildFaqLd(view.faq)} /> : null}
      <JsonLd data={breadcrumbLd} />
    </div>
  );
}
