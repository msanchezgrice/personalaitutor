import { StudioPrint } from "@/components/studio-print";
import type { Metadata } from "next";
import { RemapSiteFooter, RemapSiteHeader } from "@/components/remap/site-chrome";
import { catalogMetadata, firstParam } from "@/components/roles/metadata";
import { CountLine, CountList, Crumbs, JsonLd, MapCta, MethodLine, SearchButtons } from "@/components/roles/roles-parts";
import { TITLE_INPUT_MAX, formatCheckedDate, normalizeTitleInput, translateJobTitle, type TranslatorResult } from "@/lib/career-catalog/pages";
import { ensureLiveTitleCounts } from "@/lib/career-catalog/live-counts";
import { buildBreadcrumbLd, buildWebApplicationLd } from "@/lib/seo-schema";

const PATH = "/tools/job-title-translator";
const DESCRIPTION =
  "Type a job title and see whether employers still post it, the other titles the same job is posted under, and how many US postings used each one in the last 30 days. Free, no account.";

type TranslatorProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: TranslatorProps): Promise<Metadata> {
  const query = await searchParams;
  // A result page for a typed title is not a page to index; the empty tool is.
  const typed = normalizeTitleInput(firstParam(query.title));
  return catalogMetadata({ title: "Job-title translator: what is my job called now?", description: DESCRIPTION, path: PATH, noindex: Boolean(typed) });
}

function latest(dates: string[]): string {
  return dates.reduce((max, date) => (date > max ? date : max), dates[0] ?? "");
}

function Result({ result }: { result: Exclude<TranslatorResult, { kind: "empty" }> }) {
  if (result.kind === "none") {
    return (
      <div className="rm-card rm-stack" data-testid="translator-none">
        <h2 className="rm-h3">We do not track that title yet</h2>
        <p className="rm-p">
          “{result.typed}” is not one of the titles we count, and no job in our list shares its words. Browse <a href="/roles">every job title we track</a>, or
          describe your work in the free Career Map.
        </p>
      </div>
    );
  }

  if (result.kind === "closest") {
    return (
      <div className="rm-stack" data-testid="translator-closest">
        <h2 className="rm-h3">Closest posted titles</h2>
        <p className="rm-p">
          “{result.typed}” is not a title we count. These jobs share words with it. This is a keyword match, not a verdict on what your job is.
        </p>
        <ul className="rm-catalog-grid">
          {result.families.map((family) => {
            const date = latest(family.postedAs.map((view) => view.checkedAt));
            return (
              <li key={family.id} className="rm-card rm-catalog-card">
                <h3 className="rm-h4 rm-catalog-title">
                  <a href={family.url}>{family.title}</a>
                </h3>
                <p className="rm-small">Posted as (US postings, last 30 days, checked {formatCheckedDate(date)}):</p>
                <CountList views={family.postedAs} groupDate={date} />
              </li>
            );
          })}
        </ul>
        <MethodLine />
      </div>
    );
  }

  const othersDate = latest(result.others.map((view) => view.checkedAt));
  return (
    <div className="rm-stack" data-testid="translator-match">
      <div className="rm-card rm-stack">
        {result.relation === "still-posted" && result.matched ? (
          <>
            <h2 className="rm-h3">Still posted as {result.matched.title}</h2>
            <CountLine view={result.matched} />
          </>
        ) : null}
        {result.relation === "level-removed" && result.matched ? (
          <>
            <h2 className="rm-h3">Posted as {result.matched.title}</h2>
            <p className="rm-p">
              We matched “{result.typed}” without its level word (such as Senior, Lead or II). The count for {result.matched.title} includes every posting whose
              title contains those words, at any level.
            </p>
            <CountLine view={result.matched} />
          </>
        ) : null}
        {result.relation === "now-posted" ? (
          <>
            <h2 className="rm-h3">Now posted as {result.family.title}</h2>
            <p className="rm-p">
              “{result.typed}” had fewer than 10 US postings when we last checked, so we list the same job under the titles employers use more often.
            </p>
          </>
        ) : null}
        <MethodLine />
      </div>

      {result.others.length ? (
        <div className="rm-card rm-stack">
          <h2 className="rm-h4">{result.relation === "now-posted" ? "Posted as" : "The same job is also posted as"}</h2>
          <p className="rm-small">US postings in the last 30 days, checked {formatCheckedDate(othersDate)}:</p>
          <CountList views={result.others} groupDate={othersDate} />
        </div>
      ) : null}

      {result.searches.length ? (
        <div className="rm-card rm-stack">
          <h2 className="rm-h4">Search by exact title</h2>
          <ul className="rm-catalog-search">
            {result.searches.map((search) => (
              <li key={search.title}>
                <span className="rm-catalog-title" style={{ fontWeight: 600 }}>
                  {search.title}
                </span>
                <SearchButtons search={search} />
              </li>
            ))}
          </ul>
          <p className="rm-small">LinkedIn links search the quoted title as keywords; Indeed links search the job title field.</p>
        </div>
      ) : null}

      <p className="rm-p">
        <a className="rm-catalog-more" href={result.family.url}>
          {result.family.title}: what the job is, how the tasks changed and what to learn first →
        </a>
      </p>
    </div>
  );
}

export default async function JobTitleTranslatorPage({ searchParams }: TranslatorProps) {
  const query = await searchParams;
  await ensureLiveTitleCounts();
  const typed = normalizeTitleInput(firstParam(query.title));
  const result = translateJobTitle(typed);
  const appLd = buildWebApplicationLd({ name: "Job-title translator", description: DESCRIPTION, path: PATH });
  const breadcrumbLd = buildBreadcrumbLd([
    { name: "Free tools", path: "/tools" },
    { name: "Job-title translator", path: PATH },
  ]);

  return (
    <div className="rm">
      <RemapSiteHeader active="tools" />
      <main id="main" className="rm-page--read">
        <header className="rm-container rm-catalog-hero rm-catalog-hero--print">
          <Crumbs items={[{ href: "/tools", label: "Free tools" }, { label: "Job-title translator" }]} />
          <StudioPrint kind="translate" />
          <h1 className="rm-h1">What is my job called now?</h1>
          <p className="rm-lede">
            Compare the names employers use for the same work. See how often each one appears in US postings.
          </p>
          <form className="rm-catalog-form" method="get" action={PATH} role="search" aria-label="Translate a job title">
            <div className="rm-catalog-field">
              <label className="rm-label" htmlFor="translator-title">
                Job title
              </label>
              <input
                className="rm-input"
                id="translator-title"
                name="title"
                type="text"
                defaultValue={typed}
                maxLength={TITLE_INPUT_MAX}
                autoComplete="organization-title"
                placeholder="e.g. Administrative Assistant"
                required
              />
            </div>
            <button type="submit" className="rm-btn rm-btn--primary" data-testid="translator-submit">
              Look it up
            </button>
          </form>
        </header>

        <section className="rm-container rm-catalog-section" aria-live="polite" aria-label="Result">
          {result.kind === "empty" ? (
            <p className="rm-p">
              Try your current or last title, as it appeared on your résumé. Or browse <a href="/roles">every job title we track</a>.
            </p>
          ) : (
            <Result result={result} />
          )}
        </section>

        <section className="rm-container rm-catalog-section" aria-label="Map your own career">
          <MapCta
            title="Your title is only part of it"
            body="The free Career Map reads what you actually did and matches it to the titles employers post, with the résumé line behind every skill."
            testId="cta-map-career-translator"
          />
        </section>
      </main>
      <RemapSiteFooter />
      <JsonLd data={appLd} />
      <JsonLd data={breadcrumbLd} />
    </div>
  );
}
