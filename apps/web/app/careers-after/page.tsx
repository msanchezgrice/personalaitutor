import { StudioPrint } from "@/components/studio-print";
import type { Metadata } from "next";
import { RemapSiteFooter, RemapSiteHeader } from "@/components/remap/site-chrome";
import { catalogMetadata } from "@/components/roles/metadata";
import { Crumbs, MapCta } from "@/components/roles/roles-parts";
import { careersAfterFamilies, qualifyingCareersAfterOrigins } from "@/lib/career-catalog/pages";
import { ensureLiveTitleCounts } from "@/lib/career-catalog/live-counts";

export const revalidate = 3600;

const PATH = "/careers-after";

export const metadata: Metadata = catalogMetadata({
  title: "Careers after your current job: posted titles that list it as a background",
  description: "For starting jobs such as teacher and cashier, the job titles employers post that list it as a background in our catalog, with posting counts and what employers want first.",
  path: PATH,
});

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export default async function CareersAfterIndexPage() {
  await ensureLiveTitleCounts();
  const origins = qualifyingCareersAfterOrigins();

  return (
    <div className="rm">
      <RemapSiteHeader />
      <main id="main">
        <header className="rm-container rm-catalog-hero rm-catalog-hero--print">
          <Crumbs items={[{ href: "/roles", label: "Job titles" }, { label: "Careers after" }]} />
          <h1 className="rm-h1">Careers after your current job</h1>
          <p className="rm-lede">Choose a starting role to see job titles that draw on similar skills and how often they appeared in US postings.</p>
          <StudioPrint kind="route" />
        </header>
        <section className="rm-container rm-catalog-section" aria-label="Starting jobs">
          {origins.length ? (
            <ul className="rm-catalog-grid rm-origins-grid">
              {origins.map((origin) => (
                <li key={origin.slug} className="rm-catalog-card">
                  <h2 className="rm-h4 rm-catalog-title">
                    <a href={`/careers-after/${origin.slug}`}>{capitalize(origin.label)}</a>
                  </h2>
                  <p className="rm-small">{careersAfterFamilies(origin).length} posted job titles</p>
                  <span aria-hidden="true">→</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rm-p">
              These pages are being written. Meanwhile, browse <a href="/roles">every job title we track</a>.
            </p>
          )}
          <p className="rm-p" style={{ marginTop: 20 }}>
            Don&apos;t see your job? Try the <a href="/tools/job-title-translator">job-title translator</a>.
          </p>
        </section>
        <section className="rm-container rm-catalog-section" aria-label="Map your own career">
          <MapCta
            title="Map your own route"
            body="Paste your résumé or describe your last job. The free Career Map matches what you did to the titles employers post."
            testId="cta-map-career-careers-after-index"
          />
        </section>
      </main>
      <RemapSiteFooter />
    </div>
  );
}
