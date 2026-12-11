import React from "react";
import { withIndefiniteArticle } from "@/lib/indefinite-article";
import { formatCheckedDate, type RolePageView } from "@/lib/career-catalog/pages";
import { CountLine, CountList, Crumbs, FaqList, FamilySearchBlock, LocationForm, MapCta, MethodLine, VocabularyTable } from "./roles-parts";

/**
 * The body of /roles/[id]. Every section is omitted when its data is empty, so a
 * draft family never shows an empty heading.
 */
export function RolePageBody({ view }: { view: RolePageView }) {
  const head = view.postedAs.find((item) => item.isHeadline) ?? view.postedAs[0] ?? null;
  const others = view.postedAs.filter((item) => item !== head);
  const othersDate = others.reduce((latest, item) => (item.checkedAt > latest ? item.checkedAt : latest), others[0]?.checkedAt ?? view.checkedAt);
  const showReach = view.barrier !== null || view.baseFamily !== null;

  return (
    <main id="main" className="rm-page--read">
      <article>
        <header className="rm-container rm-catalog-hero">
          <Crumbs items={[{ href: "/roles", label: "Job titles" }, { href: `/roles#field-${view.family.field}`, label: view.fieldLabel }, { label: view.title }]} />
          <h1 className="rm-h1">{view.title}</h1>
          {view.blurb ? <p className="rm-lede">{view.blurb}</p> : null}
          <div className="rm-catalog-chips">
            <span className="rm-chip rm-chip--green" title={view.kindDescription}>
              {view.kindLabel}
            </span>
            <span className="rm-chip">{view.reachLabel}</span>
          </div>
          {head ? (
            <div className="rm-stack" style={{ gap: 6 }}>
              <CountLine view={head} />
              <MethodLine />
              {view.thinNote ? <p className="rm-p rm-catalog-note">{view.thinNote}</p> : null}
            </div>
          ) : null}
        </header>

        {others.length ? (
          <section className="rm-container rm-catalog-section" aria-labelledby="also-posted-heading">
            <h2 id="also-posted-heading" className="rm-h2">
              Also posted as
            </h2>
            <div className="rm-card rm-stack">
              <p className="rm-small">US postings in the last 30 days whose title contains these words, checked {formatCheckedDate(othersDate)}:</p>
              <CountList views={others} groupDate={othersDate} />
            </div>
          </section>
        ) : null}

        <section id="job-search" className="rm-band" aria-labelledby="job-search-heading">
          <div className="rm-container rm-catalog-section">
            <h2 id="job-search-heading" className="rm-h2">
              Search {view.title} jobs by exact title
            </h2>
            <p className="rm-p">One search per title employers use for this job. Add a place to narrow every link.</p>
            <LocationForm action={`/roles/${view.id}#job-search`} location={view.search.location} />
            {view.search.location ? <p className="rm-small">Links below include “{view.search.location}”.</p> : null}
            <FamilySearchBlock search={view.search} headingId="job-search-heading" />
          </div>
        </section>

        {view.sourceBackgrounds.length ? (
          <section className="rm-container rm-catalog-section" aria-labelledby="backgrounds-heading">
            <h2 id="backgrounds-heading" className="rm-h2">
              Backgrounds this title draws on
            </h2>
            <p className="rm-p">Titles our job-title catalog lists as backgrounds for {withIndefiniteArticle(view.title)} job:</p>
            <ul className="rm-catalog-chips" style={{ listStyle: "none", margin: "12px 0 0", padding: 0 }}>
              {view.sourceBackgrounds.map((background) => (
                <li key={background} className="rm-chip">
                  {background}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {showReach ? (
          <section className="rm-container rm-catalog-section" aria-labelledby="reach-heading">
            <h2 id="reach-heading" className="rm-h2">
              {view.reachLabel}: what employers usually want first
            </h2>
            {view.barrier ? <p className="rm-p rm-catalog-note">{view.barrier}</p> : null}
            {view.baseFamily ? (
              <p className="rm-p">
                Usually a step after <a href={view.baseFamily.url}>{view.baseFamily.title}</a>.
              </p>
            ) : null}
          </section>
        ) : null}

        {view.taskVocabulary.length ? (
          <section className="rm-container rm-catalog-section" aria-labelledby="vocabulary-heading">
            <h2 id="vocabulary-heading" className="rm-h2">
              The same work, then and now
            </h2>
            <p className="rm-p">How tasks in this job read on an older résumé, and the words postings use for them today.</p>
            <div className="rm-card">
              <VocabularyTable rows={view.taskVocabulary} caption={`${view.title}: tasks then and now`} />
            </div>
          </section>
        ) : null}

        {view.typicalGaps.length ? (
          <section className="rm-container rm-catalog-section" aria-labelledby="gaps-heading">
            <h2 id="gaps-heading" className="rm-h2">
              What to learn first
            </h2>
            <ul className="rm-catalog-list">
              {view.typicalGaps.map((gap) => (
                <li key={gap}>{gap}</li>
              ))}
            </ul>
          </section>
        ) : null}

        {view.honestObstacleNote ? (
          <section className="rm-container rm-catalog-section" aria-labelledby="obstacle-heading">
            <h2 id="obstacle-heading" className="rm-h2">
              What stays hard
            </h2>
            <p className="rm-p rm-catalog-note">{view.honestObstacleNote}</p>
          </section>
        ) : null}

        {view.faq.length ? (
          <section className="rm-band" aria-labelledby="faq-heading">
            <div className="rm-container rm-catalog-section">
              <h2 id="faq-heading" className="rm-h2">
                Questions about the {view.title} title
              </h2>
              <FaqList items={view.faq} />
            </div>
          </section>
        ) : null}

        {view.related.length ? (
          <section className="rm-container rm-catalog-section" aria-labelledby="related-heading">
            <h2 id="related-heading" className="rm-h2">
              Related job titles
            </h2>
            <ul className="rm-catalog-fieldnav">
              {view.related.map((link) => (
                <li key={link.id}>
                  <a href={link.url}>{link.title}</a>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </article>

      <section className="rm-container rm-catalog-section" aria-label="Map your own career">
        <MapCta
          title={`Does your work fit ${withIndefiniteArticle(view.title)} job?`}
          body="Paste your résumé or describe your last job. The free Career Map matches what you actually did to the titles employers post, with the résumé line behind every skill."
          testId="cta-map-career-role"
        />
        <p className="rm-small" style={{ marginTop: 16 }}>
          <a href="/roles">All job titles</a> · <a href="/tools">Free tools</a> · <a href="/roles.csv">Download the counts (CSV)</a>
        </p>
      </section>
    </main>
  );
}
