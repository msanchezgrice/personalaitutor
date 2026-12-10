import { CAREER_MAP_TITLE_IDS, getFamily, getTitleCount, postedTitles } from "@aitutor/shared";
import type { LandingStat } from "./landing-content";

/**
 * The landing page's catalog line, computed when the page renders: how many
 * posted job titles the catalog tracks, across how many role families, and the
 * date their US posting counts were last checked. It replaces the old
 * "170M new jobs" figure; nothing here is estimated or projected.
 */
export type LandingCatalogFacts = { titles: number; families: number; checkedAt: string | null };

export function landingCatalogFacts(): LandingCatalogFacts {
  const titles = new Set<string>();
  let checkedAt: string | null = null;
  for (const id of CAREER_MAP_TITLE_IDS) {
    const family = getFamily(id);
    if (!family) continue;
    for (const entry of postedTitles(family)) {
      titles.add(entry.title.toLowerCase());
      const date = getTitleCount(entry.title)?.checkedAt ?? null;
      if (date && (!checkedAt || date > checkedAt)) checkedAt = date;
    }
  }
  return { titles: titles.size, families: CAREER_MAP_TITLE_IDS.length, checkedAt };
}

function formatLongDate(iso: string): string {
  return new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${iso.slice(0, 10)}T12:00:00Z`),
  );
}

/** "<N> job titles tracked across <M> role families, each checked against US postings on <date>." */
export function landingCatalogSentence(facts: LandingCatalogFacts = landingCatalogFacts()): string {
  const checked = facts.checkedAt ? `, each checked against US postings on ${formatLongDate(facts.checkedAt)}` : "";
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
