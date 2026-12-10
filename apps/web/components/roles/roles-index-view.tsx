import React from "react";
import { REUSE_STATEMENT, formatCheckedDate, rolesMethodText, type RoleIndexEntry, type RolesIndex } from "@/lib/career-catalog/pages";
import { Crumbs, MapCta } from "./roles-parts";
import { RolesFilter } from "./roles-filter";
import { roleSearchText } from "./roles-filter-logic";

const LIST_ID = "roles-list";

function CheckedNote({ date, indexDate }: { date: string; indexDate: string }) {
  if (!date || date.slice(0, 10) === indexDate.slice(0, 10)) return null;
  return <small>checked {formatCheckedDate(date)}</small>;
}

/** One compact row: title and headline count, kind and reach, then every other posted title with its count. */
function RoleRow({ entry, groupLabel, indexDate }: { entry: RoleIndexEntry; groupLabel: string; indexDate: string }) {
  const headline = entry.postedAs.find((view) => view.isHeadline) ?? null;
  const others = entry.postedAs.filter((view) => view !== headline);
  const search = roleSearchText([entry.title, groupLabel, entry.kindLabel, ...entry.postedAs.map((view) => view.title)]);
  return (
    <li className="rm-roles-row" data-testid="roles-index-family" data-role-row={entry.id} data-role-field={entry.field} data-role-search={search}>
      <h3 className="rm-roles-row__title">
        <a href={entry.url}>{entry.title}</a>
      </h3>
      {headline ? (
        <span className="rm-roles-row__count">
          {headline.count.toLocaleString("en-US")}
          <CheckedNote date={headline.checkedAt} indexDate={indexDate} />
        </span>
      ) : null}
      <p className="rm-roles-row__meta">
        {entry.kindLabel} · {entry.reachLabel}
        {headline?.change ? ` · ${headline.change.label}` : ""}
      </p>
      {others.length ? (
        <div className="rm-roles-row__also">
          Posted as:{" "}
          <ul>
            {others.map((view) => (
              <li key={view.title}>
                {view.title} <span className="rm-catalog-num">{view.count.toLocaleString("en-US")}</span>
                {view.checkedAt.slice(0, 10) !== indexDate.slice(0, 10) ? ` (checked ${formatCheckedDate(view.checkedAt)})` : ""}
                {view.change ? ` (${view.change.label})` : ""}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </li>
  );
}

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

      <section className="rm-container rm-roles-tools" aria-label="Find a job">
        <RolesFilter listId={LIST_ID} total={index.familyCount} />
        <nav aria-label="Fields">
          <ul className="rm-catalog-fieldnav">
            {index.groups.map((group) => (
              <li key={group.field}>
                <a href={`#field-${group.field}`}>
                  {group.label} <span className="rm-catalog-fieldnav__count">{group.families.length}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </section>

      <div className="rm-container" id={LIST_ID}>
        {index.groups.map((group) => (
          <section
            key={group.field}
            id={`field-${group.field}`}
            className="rm-roles-group"
            aria-labelledby={`field-${group.field}-heading`}
            data-role-group={group.field}
          >
            <div className="rm-roles-group__head">
              <h2 id={`field-${group.field}-heading`} className="rm-h2">
                {group.label}
              </h2>
              <p className="rm-small">US postings, last 30 days, checked {checked}</p>
            </div>
            <ul className="rm-roles-list">
              {group.families.map((entry) => (
                <RoleRow key={entry.id} entry={entry} groupLabel={group.label} indexDate={index.checkedAt} />
              ))}
            </ul>
          </section>
        ))}
        <p className="rm-p rm-roles-empty" data-role-empty hidden>
          No job title matches that filter. Try fewer words.
        </p>
      </div>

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
