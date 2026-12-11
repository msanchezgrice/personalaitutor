import { CAREER_MAP_TITLE_IDS, getFamily, getTitleCount, postedTitles } from "@aitutor/shared";
import type { LandingStat } from "./landing-content";

/**
 * The landing page's catalog line, computed when the page renders: how many
 * posted job titles the catalog tracks, across how many role families, and the
 * date their US posting counts were last checked. It replaces the old
 * "170M new jobs" figure; nothing here is estimated or projected.
 */
export type LandingCatalogFacts = {
  titles: number;
  families: number;
  /** The most recent check date. */
  checkedAt: string | null;
  /** The oldest check date: counts are re-checked a batch at a time, so titles can carry different dates. */
  oldestCheckedAt?: string | null;
};

export function landingCatalogFacts(): LandingCatalogFacts {
  const titles = new Set<string>();
  let checkedAt: string | null = null;
  let oldestCheckedAt: string | null = null;
  for (const id of CAREER_MAP_TITLE_IDS) {
    const family = getFamily(id);
    if (!family) continue;
    for (const entry of postedTitles(family)) {
      titles.add(entry.title.toLowerCase());
      const date = getTitleCount(entry.title)?.checkedAt ?? null;
      if (date && (!checkedAt || date > checkedAt)) checkedAt = date;
      if (date && (!oldestCheckedAt || date < oldestCheckedAt)) oldestCheckedAt = date;
    }
  }
  return { titles: titles.size, families: CAREER_MAP_TITLE_IDS.length, checkedAt, oldestCheckedAt };
}

function formatLongDate(iso: string): string {
  return new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${iso.slice(0, 10)}T12:00:00Z`),
  );
}

/**
 * "<N> job titles tracked across <M> role families, each checked against US
 * postings on <date>." When the titles were checked on different days (the
 * counts job re-checks a batch per run), it gives the range instead, so the
 * line never claims a check that did not happen.
 */
export function landingCatalogSentence(facts: LandingCatalogFacts = landingCatalogFacts()): string {
  const newest = facts.checkedAt?.slice(0, 10) ?? null;
  const oldest = facts.oldestCheckedAt?.slice(0, 10) ?? newest;
  const checked = !newest
    ? ""
    : oldest && oldest !== newest
      ? `, each checked against US postings between ${formatLongDate(oldest)} and ${formatLongDate(newest)}`
      : `, each checked against US postings on ${formatLongDate(newest)}`;
  return `${facts.titles} job titles tracked across ${facts.families} role families${checked}.`;
}

/** The catalog line as a landing stat card (value, then the rest of the sentence). */
export function landingCatalogStat(facts: LandingCatalogFacts = landingCatalogFacts()): LandingStat {
  const sentence = landingCatalogSentence(facts);
  const value = String(facts.titles);
  return {
    value,
    label: sentence.slice(value.length).trim(),
    source: "Our job-title catalog: US postings from the last 30 days whose title contains these words, from one job index",
    tone: "new",
  };
}
