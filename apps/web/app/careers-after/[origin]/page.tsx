import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HomePageTracking } from "@/components/home-page-tracking";
import { RemapSiteFooter, RemapSiteHeader } from "@/components/remap/site-chrome";
import { catalogMetadata } from "@/components/roles/metadata";
import { CountLine, Crumbs, JsonLd, MapCta, MethodLine, SearchButtons, VocabularyTable } from "@/components/roles/roles-parts";
import { buildCareersAfterView, qualifyingCareersAfterOrigins } from "@/lib/career-catalog/pages";
import { ensureLiveTitleCounts, getPreviousTitleCounts } from "@/lib/career-catalog/live-counts";
import { withIndefiniteArticle } from "@/lib/indefinite-article";
import { getSiteUrl } from "@/lib/site";

export const revalidate = 3600;
// Only origins that at least three families list get a page (a data check at build time).
export const dynamicParams = false;

export function generateStaticParams() {
  return qualifyingCareersAfterOrigins().map((origin) => ({ origin: origin.slug }));
}

type OriginProps = { params: Promise<{ origin: string }> };

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export async function generateMetadata({ params }: OriginProps): Promise<Metadata> {
  const { origin: slug } = await params;
  await ensureLiveTitleCounts();
  const view = buildCareersAfterView(slug);
  if (!view) return { title: "Page not found", robots: { index: false, follow: false } };
  const titles = view.entries.slice(0, 3).map((entry) => entry.family.title);
  return catalogMetadata({
    title: `Jobs ${view.origin.plural} often move into, with posting counts`,
    description: `${view.entries.length} posted job titles that list ${withIndefiniteArticle(view.origin.label)} as a common background, including ${titles.join(", ")}. Each with its US posting count, what employers want first and how the work is described now.`,
    path: `/careers-after/${view.origin.slug}`,
  });
}

export default async function CareersAfterOriginPage({ params }: OriginProps) {
  const { origin: slug } = await params;
  await ensureLiveTitleCounts();
  const previous = await getPreviousTitleCounts();
  const view = buildCareersAfterView(slug, { previous });
  if (!view) notFound();
  const siteUrl = getSiteUrl();
  const path = `/careers-after/${view.origin.slug}`;
  const listLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `Jobs ${view.origin.plural} often move into`,
    url: `${siteUrl}${path}`,
    itemListElement: view.entries.map((entry, position) => ({ "@type": "ListItem", position: position + 1, name: entry.family.title, url: `${siteUrl}${entry.family.url}` })),
  };

  return (
    <div className="rm">
      {/* landing_page_viewed + landing_cta_clicked (the teacher ad lands here). */}
      <HomePageTracking location={`careers_after_${view.origin.slug}`} variant={`careers_after_${view.origin.slug}`} />
      <RemapSiteHeader />
      <main id="main" className="rm-page--read">
        <header className="rm-container rm-catalog-hero">
          <Crumbs items={[{ href: "/careers-after", label: "Careers after" }, { label: capitalize(view.origin.label) }]} />
          <h1 className="rm-h1">Jobs {view.origin.plural} often move into</h1>
          <p className="rm-lede">
            {view.entries.length} job titles employers post that list {withIndefiniteArticle(view.origin.label)} among the backgrounds people commonly come from.
            Jobs you can move into directly come first, then the ones that usually need more first.
          </p>
          <MethodLine />
        </header>

        <section className="rm-container rm-catalog-section" aria-label="Job titles">
          <ol className="rm-stack" style={{ listStyle: "none", margin: 0, padding: 0, gap: 20 }}>
            {view.entries.map((entry) => (
              <li key={entry.family.id} className="rm-card rm-stack" data-testid="careers-after-entry">
                <h2 className="rm-h3 rm-catalog-title">
                  <a href={entry.family.url}>{entry.family.title}</a>
                </h2>
                <div className="rm-catalog-chips">
                  <span className="rm-chip rm-chip--green">{entry.kindLabel}</span>
                  <span className="rm-chip">{entry.reachLabel}</span>
                </div>
                {entry.blurb ? <p className="rm-p">{entry.blurb}</p> : null}
                {entry.headline ? <CountLine view={entry.headline} /> : null}
                {entry.barrier ? <p className="rm-p rm-catalog-note">{entry.barrier}</p> : null}
                {entry.vocabulary.length ? <VocabularyTable rows={entry.vocabulary} caption={`${entry.family.title}: tasks then and now`} /> : null}
                {entry.search ? <SearchButtons search={entry.search} /> : null}
                <a className="rm-catalog-more" href={entry.family.url}>
                  {entry.family.title}: every title it is posted as, and what to learn first →
                </a>
              </li>
            ))}
          </ol>
        </section>

        {view.own ? (
          <section className="rm-band" aria-labelledby="staying-heading">
            <div className="rm-container rm-catalog-section">
              <h2 id="staying-heading" className="rm-h2">
                Staying {withIndefiniteArticle(view.own.title)}: how the work is described now
              </h2>
              {view.own.headline ? <CountLine view={view.own.headline} /> : null}
              {view.own.vocabulary.length ? <VocabularyTable rows={view.own.vocabulary} caption={`${view.own.title}: tasks then and now`} /> : null}
              <p className="rm-p">
                <a className="rm-catalog-more" href={view.own.url}>
                  The {view.own.title} role page →
                </a>
              </p>
            </div>
          </section>
        ) : null}

        <section className="rm-container rm-catalog-section" aria-label="Map your own career">
          <MapCta
            title="Which of these fits your own work?"
            body="Every job is different. The free Career Map reads your résumé and matches what you actually did to the titles employers post."
            testId="cta-map-career-careers-after"
            href={`/map?from=careers_after&lp=careers-after-${view.origin.slug}`}
            ctaLocation="careers_after"
          />
        </section>
      </main>
      <RemapSiteFooter />
      <JsonLd data={listLd} />
    </div>
  );
}
