import { StudioPrint } from "@/components/studio-print";
import type { Metadata } from "next";
import { RemapSiteFooter, RemapSiteHeader } from "@/components/remap/site-chrome";
import { catalogMetadata, firstParam } from "@/components/roles/metadata";
import { CountList, Crumbs, FamilySearchBlock, JsonLd, MapCta, MethodLine } from "@/components/roles/roles-parts";
import { buildJobSearchView, formatCheckedDate, jobSearchOptions, normalizeLocation } from "@/lib/career-catalog/pages";
import { ensureLiveTitleCounts } from "@/lib/career-catalog/live-counts";
import { buildBreadcrumbLd, buildWebApplicationLd } from "@/lib/seo-schema";

const PATH = "/tools/job-search";
const DESCRIPTION =
  "Pick a job and a place and get exact-title job searches on LinkedIn, Indeed and Google for every title employers post it under, plus one Indeed search that covers them all. Free, no account.";

type JobSearchProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: JobSearchProps): Promise<Metadata> {
  const query = await searchParams;
  const hasQuery = Boolean(firstParam(query.family) || firstParam(query.location));
  return catalogMetadata({ title: "Job search by exact title", description: DESCRIPTION, path: PATH, noindex: hasQuery });
}

export default async function JobSearchToolPage({ searchParams }: JobSearchProps) {
  const query = await searchParams;
  await ensureLiveTitleCounts();
  const groups = jobSearchOptions();
  const location = normalizeLocation(firstParam(query.location));
  const view = buildJobSearchView(firstParam(query.family), location);
  const appLd = buildWebApplicationLd({ name: "Job search by exact title", description: DESCRIPTION, path: PATH });
  const breadcrumbLd = buildBreadcrumbLd([
    { name: "Free tools", path: "/tools" },
    { name: "Job search by exact title", path: PATH },
  ]);

  return (
    <div className="rm">
      <RemapSiteHeader active="tools" />
      <main id="main" className="rm-page--read">
        <header className="rm-container rm-catalog-hero rm-catalog-hero--print">
          <Crumbs items={[{ href: "/tools", label: "Free tools" }, { label: "Job search by exact title" }]} />
          <StudioPrint kind="search" />
          <h1 className="rm-h1">Job search by exact title</h1>
          <p className="rm-lede">
            Pick a job to get searches for each of its titles on LinkedIn, Indeed and Google.
          </p>
          <form className="rm-catalog-form" method="get" action={`${PATH}#results`} aria-label="Build job searches">
            <div className="rm-catalog-field">
              <label className="rm-label" htmlFor="job-search-family">
                Job
              </label>
              <select className="rm-select" id="job-search-family" name="family" defaultValue={view?.family.id ?? ""} required>
                <option value="" disabled>
                  Choose a job
                </option>
                {groups.map((group) => (
                  <optgroup key={group.field} label={group.label}>
                    {group.options.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.title}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            <div className="rm-catalog-field">
              <label className="rm-label" htmlFor="job-search-location">
                City, state or ZIP (optional)
              </label>
              <input className="rm-input" id="job-search-location" name="location" type="text" defaultValue={location} maxLength={80} placeholder="e.g. Columbus, OH" />
            </div>
            <button type="submit" className="rm-btn rm-btn--primary" data-testid="job-search-submit">
              Build searches
            </button>
          </form>
        </header>

        <section id="results" className="rm-container rm-catalog-section" aria-label="Searches">
          {view ? (
            <div className="rm-stack">
              <h2 className="rm-h2">
                <a href={view.family.url} style={{ color: "inherit" }}>
                  {view.family.title}
                </a>
              </h2>
              <div className="rm-card rm-stack">
                <p className="rm-small">Posted as (US postings in the last 30 days, checked {formatCheckedDate(view.checkedAt)}):</p>
                <CountList views={view.postedAs} groupDate={view.checkedAt} />
                <MethodLine />
              </div>
              {view.search.location ? <p className="rm-small">Links below include “{view.search.location}”.</p> : null}
              <FamilySearchBlock search={view.search} />
              <p className="rm-p">
                <a className="rm-catalog-more" href={view.family.url}>
                  {view.family.title}: what the job is, how the tasks changed and what to learn first →
                </a>
              </p>
            </div>
          ) : (
            <p className="rm-p">
              Not sure which job to pick? Try the <a href="/tools/job-title-translator">job-title translator</a> or browse <a href="/roles">every job title</a>.
            </p>
          )}
        </section>

        <section className="rm-container rm-catalog-section" aria-label="Map your own career">
          <MapCta
            title="Not sure which job fits?"
            body="The free Career Map reads your résumé and matches your work to the titles employers post, with the line behind every skill."
            testId="cta-map-career-job-search"
          />
        </section>
      </main>
      <RemapSiteFooter />
      <JsonLd data={appLd} />
      <JsonLd data={breadcrumbLd} />
    </div>
  );
}
