import React from "react";
import { REUSE_STATEMENT, formatCheckedDate, rolesMethodText, type RolesIndex } from "@/lib/career-catalog/pages";
import { CountList, Crumbs, MapCta } from "./roles-parts";

/** The body of /roles: method, downloads, then every live family grouped by field. */
export function RolesIndexBody({ index, siteUrl }: { index: RolesIndex; siteUrl: string }) {
  const checked = formatCheckedDate(index.checkedAt);
  return (
    <main id="main">
      <header className="rm-container rm-catalog-hero">
        <Crumbs items={[{ href: "/tools", label: "Free tools" }, { label: "Job titles" }]} />
        <h1 className="rm-h1">Job titles employers post, with counts</h1>
        <p className="rm-lede">
          {index.familyCount.toLocaleString("en-US")} jobs and the {index.titleCount.toLocaleString("en-US")} titles they are posted under, grouped by field.
          Each job shows the title we lead with, the other titles the same job is posted as, and how many US postings used each one.
        </p>
      </header>

      <section className="rm-container" aria-labelledby="method-heading">
        <div className="rm-card rm-stack">
          <h2 id="method-heading" className="rm-h4">
            How these numbers are counted
          </h2>
          <p className="rm-p" data-testid="roles-method">
            {rolesMethodText(index.checkedAt)}
          </p>
          <div className="rm-catalog-links">
            <a className="rm-btn rm-btn--secondary rm-btn--sm" href="/roles.csv" download data-testid="roles-download-csv">
              Download CSV
            </a>
            <a className="rm-btn rm-btn--secondary rm-btn--sm" href="/roles.json" data-testid="roles-download-json">
              JSON
            </a>
          </div>
          <p className="rm-small" id="reuse">
            Cite as: {`“Job titles employers post, with counts”, My AI Skill Tutor, checked ${checked}, ${siteUrl}/roles.`}{" "}
            {REUSE_STATEMENT}
          </p>
        </div>
      </section>

      <nav className="rm-container rm-catalog-section" aria-label="Fields">
        <ul className="rm-catalog-fieldnav">
          {index.groups.map((group) => (
            <li key={group.field}>
              <a href={`#field-${group.field}`}>{group.label}</a>
            </li>
          ))}
        </ul>
      </nav>

      {index.groups.map((group) => (
        <section key={group.field} id={`field-${group.field}`} className="rm-container rm-catalog-section" aria-labelledby={`field-${group.field}-heading`}>
          <h2 id={`field-${group.field}-heading`} className="rm-h2">
            {group.label}
          </h2>
          <ul className="rm-catalog-grid">
            {group.families.map((entry) => (
              <li key={entry.id} className="rm-card rm-catalog-card" data-testid="roles-index-family">
                <h3 className="rm-h4 rm-catalog-title">
                  <a href={entry.url}>{entry.title}</a>
                </h3>
                <div className="rm-catalog-chips">
                  <span className="rm-chip rm-chip--green">{entry.kindLabel}</span>
                  <span className="rm-chip">{entry.reachLabel}</span>
                </div>
                <p className="rm-small">Posted as (US postings, last 30 days, checked {formatCheckedDate(entry.checkedAt)}):</p>
                <CountList views={entry.postedAs} groupDate={entry.checkedAt} />
                <a className="rm-catalog-more" href={entry.url} aria-label={`${entry.title}: role page`}>
                  Role page, task changes and job search →
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <section className="rm-container rm-catalog-section" aria-label="Map your own career">
        <MapCta
          title="Which of these titles fits your work?"
          body="Paste your résumé or describe your last job. The free Career Map matches what you did to the titles above, with the résumé line behind every skill."
          testId="cta-map-career-roles"
        />
      </section>
    </main>
  );
}
