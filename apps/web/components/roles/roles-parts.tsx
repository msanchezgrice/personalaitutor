import React, { type ReactNode } from "react";
import {
  COUNT_METHOD_LINE,
  formatCheckedDate,
  type FamilySearch,
  type FaqItem,
  type PostedCountView,
  type TitleSearch,
} from "@/lib/career-catalog/pages";
import type { TaskVocabularyEntry } from "@aitutor/shared";

/**
 * Shared pieces for the role catalog pages (/roles, /roles/[id], /tools/*,
 * /careers-after). Server components, no client JS. Plain <a> tags: typedRoutes
 * would reject the dynamic hrefs on <Link>.
 */

export function JsonLd({ data }: { data: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

export function MethodLine({ className = "rm-small" }: { className?: string }) {
  return <p className={className}>{COUNT_METHOD_LINE}</p>;
}

/** The count with what it counts and its date, plus the change since the previous check when one exists. */
export function CountLine({ view }: { view: PostedCountView }) {
  return (
    <p className="rm-p" data-testid="role-count-line">
      {view.label}.{view.change ? <span className="rm-small"> {view.change.label}.</span> : null}
    </p>
  );
}

/** A compact list of posted strings with numbers. The caller shows the date and method beside it. */
export function CountList({ views, groupDate }: { views: readonly PostedCountView[]; groupDate: string }) {
  if (!views.length) return null;
  return (
    <ul className="rm-catalog-counts">
      {views.map((view) => (
        <li key={view.title}>
          <span>{view.title}</span>
          <span className="rm-catalog-num">
            {view.count.toLocaleString("en-US")}
            {view.checkedAt !== groupDate ? <span className="rm-small"> (checked {formatCheckedDate(view.checkedAt)})</span> : null}
          </span>
          {view.change ? <span className="rm-catalog-change">{view.change.label}</span> : null}
        </li>
      ))}
    </ul>
  );
}

export function SearchButtons({ search }: { search: TitleSearch }) {
  return (
    <div className="rm-catalog-links">
      <a className="rm-btn rm-btn--secondary rm-btn--sm" href={search.links.linkedin} rel="noopener nofollow" target="_blank" data-testid="job-search-linkedin">
        LinkedIn (quoted keyword search)
      </a>
      <a className="rm-btn rm-btn--secondary rm-btn--sm" href={search.links.indeed} rel="noopener nofollow" target="_blank" data-testid="job-search-indeed">
        Indeed (title search)
      </a>
      <a className="rm-btn rm-btn--secondary rm-btn--sm" href={search.links.google} rel="noopener nofollow" target="_blank" data-testid="job-search-google">
        Google
      </a>
    </div>
  );
}

/** Exact-title searches for each posted string, and the Indeed string that ORs them. */
export function FamilySearchBlock({ search, headingId }: { search: FamilySearch; headingId?: string }) {
  if (!search.titles.length) return null;
  return (
    <div className="rm-stack">
      <ul className="rm-catalog-search" aria-labelledby={headingId}>
        {search.titles.map((entry) => (
          <li key={entry.title}>
            <span className="rm-h4 rm-catalog-title">{entry.title}</span>
            <SearchButtons search={entry} />
          </li>
        ))}
      </ul>
      <p className="rm-small">
        LinkedIn has no title-only search we can link to, so its links search the quoted title as keywords. Indeed links search the job title field. All
        links open the board&apos;s own results; we do not see what you search.
      </p>
      {search.indeedAnyTitle ? (
        <div className="rm-stack" style={{ gap: 8 }}>
          <p className="rm-p">
            <strong>Every title at once on Indeed.</strong> Copy this into Indeed&apos;s search box, or open it directly:
          </p>
          <code className="rm-catalog-code" data-testid="indeed-or-string">
            {search.indeedAnyTitle.query}
          </code>
          <div className="rm-catalog-links">
            <a className="rm-btn rm-btn--secondary rm-btn--sm" href={search.indeedAnyTitle.url} rel="noopener nofollow" target="_blank" data-testid="job-search-indeed-any">
              Search all these titles on Indeed
            </a>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** A plain GET form: the page re-renders the links server-side with ?location=. */
export function LocationForm({ action, location, hidden = {} }: { action: string; location: string; hidden?: Record<string, string> }) {
  return (
    <form className="rm-catalog-form" method="get" action={action} role="search" aria-label="Add a place to the job searches">
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div className="rm-catalog-field">
        <label className="rm-label" htmlFor="job-search-location">
          City, state or ZIP (optional)
        </label>
        <input className="rm-input" id="job-search-location" name="location" type="text" defaultValue={location} maxLength={80} autoComplete="address-level2" placeholder="e.g. Columbus, OH" />
      </div>
      <button type="submit" className="rm-btn rm-btn--primary">
        Update links
      </button>
    </form>
  );
}

export function VocabularyTable({ rows, caption }: { rows: readonly TaskVocabularyEntry[]; caption?: string }) {
  if (!rows.length) return null;
  const showTools = rows.some((row) => row.expectedTools.length > 0);
  const showChanged = rows.some((row) => row.whatChanged.trim().length > 0);
  return (
    <table className="rm-catalog-table">
      {caption ? <caption className="rm-sr-only">{caption}</caption> : null}
      <thead>
        <tr>
          <th scope="col">How it read on an older résumé</th>
          <th scope="col">What postings call it now</th>
          {showTools ? <th scope="col">Tools postings name</th> : null}
          {showChanged ? <th scope="col">What changed</th> : null}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={`${row.then}|${row.postedAs}`}>
            <td data-label="On an older résumé">{row.then}</td>
            <td data-label="What postings call it now">{row.postedAs}</td>
            {showTools ? <td data-label="Tools postings name">{row.expectedTools.length ? row.expectedTools.join(", ") : "None named"}</td> : null}
            {showChanged ? <td data-label="What changed">{row.whatChanged}</td> : null}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function FaqList({ items }: { items: readonly FaqItem[] }) {
  if (!items.length) return null;
  return (
    <dl className="rm-catalog-faq">
      {items.map((item) => (
        <React.Fragment key={item.question}>
          <dt>{item.question}</dt>
          <dd>{item.answer}</dd>
        </React.Fragment>
      ))}
    </dl>
  );
}

/** Breadcrumbs for catalog pages: the shared site component. */
export { Breadcrumbs as Crumbs } from "@/components/remap/breadcrumbs";

/** The call to action to the free Career Map that ends every catalog page. */
export function MapCta({
  title,
  body,
  testId,
  href = "/map",
  ctaLocation,
}: {
  title: string;
  body: ReactNode;
  testId: string;
  /** Defaults to /map; a page may add ?from=&lp= so the map step can be split by page. */
  href?: string;
  /** `data-cta-location` for landing_cta_clicked (HomePageTracking). */
  ctaLocation?: string;
}) {
  return (
    <div className="rm-card rm-card--accent rm-stack">
      <h2 className="rm-h3">{title}</h2>
      <p className="rm-p">{body}</p>
      <div className="rm-row">
        <a
          href={href}
          className="rm-btn rm-btn--primary rm-btn--lg"
          data-testid={testId}
          data-agent-action="start-career-map"
          data-cta-location={ctaLocation}
        >
          Draw my free Career Map
        </a>
        <span className="rm-small">No account needed.</span>
      </div>
    </div>
  );
}
