import {
  CAREER_FIELDS,
  COUNTS_SNAPSHOT,
  HEADLINE_MIN_POSTINGS,
  POSTED_AS_MIN_POSTINGS,
  buildJobSearchLinks,
  displayHeadline,
  familiesByField,
  findFamilyByTitle,
  formatPostingCount,
  getFamily,
  getTitleCount,
  isOfferable,
  isThin,
  normalizeTitle,
  postedTitles,
  relatedFamilies,
  resolveFamilyId,
  scoreFamilies,
  type CareerFamilyKind,
  type CareerFamilyReach,
  type CareerField,
  type CareerRoleFamily,
  type JobSearchLinks,
  type TaskVocabularyEntry,
} from "@aitutor/shared";

/**
 * Pure data builders for the public catalog pages and free tools (build spec §6):
 * /roles, /roles/[id], /roles.json, /roles.csv, /tools/job-title-translator,
 * /tools/job-search and /careers-after/[origin].
 *
 * Everything here is deterministic from the catalog and the posting counts:
 * no model calls, no I/O. Pages await `ensureLiveTitleCounts()` first so the
 * counts read here are current; `previous` (from `getPreviousTitleCounts()`) is
 * passed in so a change is shown only when two dated counts exist.
 *
 * Reusable by the MCP server and the résumé tool: `familyTitle`, `liveFamilies`,
 * `postedCountViews`, `buildTitleSearches`, `buildIndeedAnyTitleQuery`,
 * `translateJobTitle`, `buildRolesJson`, `roleUrl`.
 */

// ---------------------------------------------------------------------------
// Labels and copy
// ---------------------------------------------------------------------------

/** One line of method; shown near every count. */
export const COUNT_METHOD_LINE =
  "Counts are US job postings from the last 30 days whose title contains these words, from one job index (Hirebase).";

export const KIND_LABELS: Record<CareerFamilyKind, string> = {
  new: "New title",
  reshaped: "Reshaped job",
  growth: "Growing job",
};

export const KIND_DESCRIPTIONS: Record<CareerFamilyKind, string> = {
  new: "A title that barely existed five years ago.",
  reshaped: "A long-standing title whose everyday tasks have changed.",
  growth: "A long-standing title employers keep posting.",
};

export const REACH_LABELS: Record<CareerFamilyReach, string> = {
  open: "Open to career changers",
  stretch: "A stretch",
  advanced: "Advanced",
};

const REACH_ORDER: Record<CareerFamilyReach, number> = { open: 0, stretch: 1, advanced: 2 };

/** Statement shown on /roles and in the Dataset JSON-LD. */
export const REUSE_STATEMENT = "Free to reuse with a link to this page.";

/** Cache header for /roles.json and /roles.csv: counts change at most daily. */
export const CATALOG_CACHE_CONTROL = "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400";

/** Longest title the translator accepts; longer input is cut. */
export const TITLE_INPUT_MAX = 100;
/** Longest location accepted by the search forms. */
export const LOCATION_INPUT_MAX = 80;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** "2026-12-10" -> "Dec 10, 2026" (same format as the catalog's count label). */
export function formatCheckedDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return iso;
  const month = MONTHS[Number(match[2]) - 1];
  return month ? `${month} ${Number(match[3])}, ${match[1]}` : iso;
}

const formatNumber = (value: number) => value.toLocaleString("en-US");

/** The title to show for a family everywhere: the display headline, else the seed headline. */
export function familyTitle(family: CareerRoleFamily): string {
  return displayHeadline(family) ?? family.headline;
}

/** Every family that may be shown as live (some posted string has 25+ postings), in catalog order. */
export function liveFamilies(): CareerRoleFamily[] {
  return familiesByField().flatMap((group) => group.families.filter(isOfferable));
}

export function fieldLabel(field: CareerField): string {
  return CAREER_FIELDS.find((entry) => entry.id === field)?.label ?? field;
}

export function roleUrl(id: string, baseUrl = ""): string {
  return `${baseUrl}/roles/${id}`;
}

/** Trim, collapse spaces, drop control characters, cap the length. */
function cleanInput(raw: unknown, max: number): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
    .trim();
}

/** A ?location= value made safe for links: plain text, capped. Empty when missing. */
export function normalizeLocation(raw: unknown): string {
  return cleanInput(Array.isArray(raw) ? raw[0] : raw, LOCATION_INPUT_MAX);
}

/** A ?title= value for the translator: plain text, capped at TITLE_INPUT_MAX. */
export function normalizeTitleInput(raw: unknown): string {
  return cleanInput(Array.isArray(raw) ? raw[0] : raw, TITLE_INPUT_MAX);
}

const nonEmpty = (value: string | undefined | null): value is string => typeof value === "string" && value.trim().length > 0;

// ---------------------------------------------------------------------------
// Counts
// ---------------------------------------------------------------------------

export type PreviousCounts = Record<string, { count: number; checkedAt: string }>;

export type CountChange = {
  previousCount: number;
  previousCheckedAt: string;
  delta: number;
  /** "Up 12 since Dec 3, 2026 (was 140)" / "Down 4 ..." / "No change since ...". */
  label: string;
};

export type PostedCountView = {
  title: string;
  count: number;
  checkedAt: string;
  isHeadline: boolean;
  /** The catalog's honest label: count, what it counts and the check date. */
  label: string;
  /** Present only when a previous count with an earlier date exists. */
  change: CountChange | null;
};

/** The change since the previous check, or null when there is no earlier dated count. */
export function countChange(current: { count: number; checkedAt: string }, previous: { count: number; checkedAt: string } | undefined): CountChange | null {
  if (!previous || !Number.isFinite(previous.count) || !nonEmpty(previous.checkedAt)) return null;
  if (previous.checkedAt.slice(0, 10) >= current.checkedAt.slice(0, 10)) return null;
  const delta = current.count - previous.count;
  const since = formatCheckedDate(previous.checkedAt);
  const label =
    delta === 0
      ? `No change since ${since} (${formatNumber(previous.count)})`
      : `${delta > 0 ? "Up" : "Down"} ${formatNumber(Math.abs(delta))} since ${since} (was ${formatNumber(previous.count)})`;
  return { previousCount: previous.count, previousCheckedAt: previous.checkedAt.slice(0, 10), delta, label };
}

function countView(title: string, isHeadline: boolean, previous: PreviousCounts): PostedCountView | null {
  const formatted = formatPostingCount(title);
  if (!formatted) return null;
  return {
    title,
    count: formatted.count,
    checkedAt: formatted.checkedAt,
    isHeadline,
    label: formatted.label,
    change: countChange(formatted, previous[title]),
  };
}

/**
 * The strings a family is shown under, each with its count: the display
 * headline first, then every other posted string with 10+ postings by count.
 */
export function postedCountViews(family: CareerRoleFamily, previous: PreviousCounts = {}): PostedCountView[] {
  const headline = familyTitle(family);
  const items = postedTitles(family);
  const ordered = [...items.filter((item) => item.title === headline), ...items.filter((item) => item.title !== headline)];
  const out: PostedCountView[] = [];
  for (const item of ordered) {
    const view = countView(item.title, item.title === headline, previous);
    if (view) out.push(view);
  }
  return out;
}

/** The most recent check date among the given counts (falls back to the snapshot date). */
function latestDate(views: readonly { checkedAt: string }[]): string {
  return views.reduce((latest, view) => (view.checkedAt > latest ? view.checkedAt : latest), views.length ? views[0]!.checkedAt : COUNTS_SNAPSHOT.checkedAt);
}

// ---------------------------------------------------------------------------
// Job search links
// ---------------------------------------------------------------------------

/**
 * One Indeed query that matches any of the titles: (title:"A" OR title:"B").
 * Double quotes inside a title would end the phrase, so they are dropped.
 */
export function buildIndeedAnyTitleQuery(titles: readonly string[]): string {
  const seen = new Set<string>();
  const parts: string[] = [];
  for (const raw of titles) {
    const title = raw.replace(/["“”]/g, "").replace(/\s+/g, " ").trim();
    const key = title.toLowerCase();
    if (!title || seen.has(key)) continue;
    seen.add(key);
    parts.push(`title:"${title}"`);
  }
  return parts.length ? `(${parts.join(" OR ")})` : "";
}

/** The Indeed search URL for the OR query, with an optional place. */
export function buildIndeedAnyTitleUrl(titles: readonly string[], location = ""): string {
  const query = buildIndeedAnyTitleQuery(titles);
  const place = normalizeLocation(location);
  const encode = (value: string) => encodeURIComponent(value).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
  return `https://www.indeed.com/jobs?q=${encode(query)}${place ? `&l=${encode(place)}` : ""}`;
}

export type TitleSearch = { title: string; links: JobSearchLinks };

/** Exact-title searches on LinkedIn (quoted keywords), Indeed (title:) and Google for each title. */
export function buildTitleSearches(titles: readonly string[], location = ""): TitleSearch[] {
  const place = normalizeLocation(location);
  return titles.map((title) => ({ title, links: buildJobSearchLinks(title, place ? { location: place } : {}) }));
}

export type FamilySearch = {
  location: string;
  titles: TitleSearch[];
  indeedAnyTitle: { query: string; url: string } | null;
};

/** Every shown posted string of a family, searchable on each board, plus the Indeed OR query. */
export function buildFamilySearch(family: CareerRoleFamily, location = ""): FamilySearch {
  const place = normalizeLocation(location);
  const titles = postedCountViews(family).map((view) => view.title);
  return {
    location: place,
    titles: buildTitleSearches(titles, place),
    indeedAnyTitle: titles.length > 1 ? { query: buildIndeedAnyTitleQuery(titles), url: buildIndeedAnyTitleUrl(titles, place) } : null,
  };
}

// ---------------------------------------------------------------------------
// /roles index
// ---------------------------------------------------------------------------

export type RoleIndexEntry = {
  id: string;
  url: string;
  title: string;
  field: CareerField;
  kind: CareerFamilyKind;
  kindLabel: string;
  reach: CareerFamilyReach;
  reachLabel: string;
  thin: boolean;
  postedAs: PostedCountView[];
  /** Latest check date among this family's counts. */
  checkedAt: string;
};

export type RolesIndex = {
  checkedAt: string;
  familyCount: number;
  titleCount: number;
  groups: { field: CareerField; label: string; families: RoleIndexEntry[] }[];
};

export function roleIndexEntry(family: CareerRoleFamily, previous: PreviousCounts = {}): RoleIndexEntry {
  const postedAs = postedCountViews(family, previous);
  return {
    id: family.id,
    url: roleUrl(family.id),
    title: familyTitle(family),
    field: family.field,
    kind: family.kind,
    kindLabel: KIND_LABELS[family.kind],
    reach: family.reach,
    reachLabel: REACH_LABELS[family.reach],
    thin: isThin(family),
    postedAs,
    checkedAt: latestDate(postedAs),
  };
}

/** Every offerable family grouped by field (empty fields left out), with totals computed from the data. */
export function buildRolesIndex(previous: PreviousCounts = {}): RolesIndex {
  const groups = familiesByField()
    .map((group) => ({
      field: group.field,
      label: group.label,
      families: group.families.filter(isOfferable).map((family) => roleIndexEntry(family, previous)),
    }))
    .filter((group) => group.families.length > 0);
  const entries = groups.flatMap((group) => group.families);
  return {
    checkedAt: latestDate(entries.map((entry) => ({ checkedAt: entry.checkedAt }))),
    familyCount: entries.length,
    titleCount: entries.reduce((sum, entry) => sum + entry.postedAs.length, 0),
    groups,
  };
}

/** The method paragraph for /roles and the JSON file. */
export function rolesMethodText(checkedAt: string): string {
  return (
    `Each count is the number of US job postings from the last 30 days whose title contains every word of the title, ` +
    `from one job index (Hirebase, queried through treg). Counts were last checked on ${formatCheckedDate(checkedAt)}. ` +
    `A title leads a role only with ${HEADLINE_MIN_POSTINGS} or more postings; other titles for the same job are listed from ${POSTED_AS_MIN_POSTINGS} postings. ` +
    `A posting is not a hire, and one opening can be posted more than once.`
  );
}

// ---------------------------------------------------------------------------
// /roles.csv and /roles.json
// ---------------------------------------------------------------------------

export const ROLES_CSV_COLUMNS = ["title", "family_id", "family_headline", "field", "kind", "postings_30d", "counted_on", "source"] as const;

/** RFC 4180 field: quoted when it holds a comma, quote, CR or LF; quotes doubled. */
export function csvEscape(value: string | number): string {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** One row per shown posted string of every offerable family. CRLF line endings. */
export function buildRolesCsv(): string {
  const rows: string[] = [ROLES_CSV_COLUMNS.join(",")];
  for (const family of liveFamilies()) {
    const headline = familyTitle(family);
    for (const view of postedCountViews(family)) {
      rows.push(
        [view.title, family.id, headline, family.field, family.kind, view.count, view.checkedAt, COUNTS_SNAPSHOT.source].map(csvEscape).join(","),
      );
    }
  }
  return `${rows.join("\r\n")}\r\n`;
}

export type RolesJsonFamily = {
  id: string;
  url: string;
  field: CareerField;
  headline: string;
  kind: CareerFamilyKind;
  reach: CareerFamilyReach;
  baseFamilyId: string | null;
  barrier: string | null;
  blurb: string | null;
  postedAs: { title: string; postings30d: number; checkedAt: string }[];
  searchLinks: { title: string; linkedin: string; indeed: string; google: string }[];
  indeedAnyTitleQuery: string | null;
};

export type RolesJson = {
  checkedAt: string;
  source: string;
  method: string;
  reuse: string;
  families: RolesJsonFamily[];
};

export function buildRolesJson(baseUrl: string): RolesJson {
  const families = liveFamilies().map((family): RolesJsonFamily => {
    const views = postedCountViews(family);
    const search = buildFamilySearch(family);
    return {
      id: family.id,
      url: roleUrl(family.id, baseUrl),
      field: family.field,
      headline: familyTitle(family),
      kind: family.kind,
      reach: family.reach,
      baseFamilyId: family.baseFamilyId && getFamily(family.baseFamilyId) ? family.baseFamilyId : null,
      barrier: nonEmpty(family.barrier) ? family.barrier : null,
      blurb: nonEmpty(family.blurb) ? family.blurb : null,
      postedAs: views.map((view) => ({ title: view.title, postings30d: view.count, checkedAt: view.checkedAt })),
      searchLinks: search.titles.map((entry) => ({ title: entry.title, ...entry.links })),
      indeedAnyTitleQuery: search.indeedAnyTitle?.query ?? null,
    };
  });
  const checkedAt = latestDate(families.flatMap((family) => family.postedAs));
  return {
    checkedAt,
    source: COUNTS_SNAPSHOT.source,
    method: rolesMethodText(checkedAt),
    reuse: `${REUSE_STATEMENT.replace("this page", `${baseUrl}/roles`)}`,
    families,
  };
}

// ---------------------------------------------------------------------------
// /roles/[id]
// ---------------------------------------------------------------------------

export type FaqItem = { question: string; answer: string };

function joinList(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

const ensureStop = (text: string) => (/[.!?]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`);

/** FAQ built only from catalog data. The visible list and the FAQPage JSON-LD both use this array. */
export function buildRoleFaq(family: CareerRoleFamily): FaqItem[] {
  const title = familyTitle(family);
  const views = postedCountViews(family);
  const head = views.find((view) => view.isHeadline) ?? views[0];
  const others = views.filter((view) => !view.isHeadline);
  const faq: FaqItem[] = [];

  if (others.length) {
    faq.push({
      question: `What else is a ${title} called?`,
      answer: `Employers also post the same job as ${joinList(others.map((view) => `${view.title} (about ${formatNumber(view.count)} postings)`))}. These are US postings from the last 30 days, checked ${formatCheckedDate(latestDate(others))}.`,
    });
  }

  if (head) {
    faq.push({
      question: `How many ${title} jobs are posted?`,
      answer: `About ${formatNumber(head.count)} US job postings had ${title} in the title in the last 30 days, in one job index (checked ${formatCheckedDate(head.checkedAt)}). The count includes every posting whose title contains these words.`,
    });
  }

  const kindAnswer: Record<CareerFamilyKind, string> = {
    new: `Yes. ${title} is a title that barely existed five years ago.`,
    reshaped: `No. ${title} is a long-standing title. What has changed is the everyday work under it and the tools postings name.`,
    growth: `No. ${title} is a long-standing title that employers keep posting.`,
  };
  faq.push({ question: `Is ${title} a new job title?`, answer: kindAnswer[family.kind] });

  const before: string[] = [];
  if (nonEmpty(family.barrier) && family.reach !== "open") before.push(ensureStop(family.barrier));
  const gaps = family.typicalGaps.filter(nonEmpty);
  if (gaps.length) before.push(`Things to learn first: ${joinList(gaps.map((gap) => gap.trim().replace(/[.]$/, "")))}.`);
  if (before.length) faq.push({ question: "What do I need before applying?", answer: before.join(" ") });

  return faq;
}

export function buildFaqLd(faq: readonly FaqItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };
}

export function buildOccupationLd(family: CareerRoleFamily, baseUrl: string) {
  const title = familyTitle(family);
  const alternateName = postedCountViews(family)
    .filter((view) => view.title !== title)
    .map((view) => view.title);
  return {
    "@context": "https://schema.org",
    "@type": "Occupation",
    name: title,
    ...(alternateName.length ? { alternateName } : {}),
    ...(nonEmpty(family.blurb) ? { description: family.blurb } : {}),
    ...(nonEmpty(family.blsSocCode) ? { occupationalCategory: family.blsSocCode } : {}),
    occupationLocation: { "@type": "Country", name: "United States" },
    mainEntityOfPage: roleUrl(family.id, baseUrl),
    url: roleUrl(family.id, baseUrl),
  };
}

export type RoleLink = { id: string; url: string; title: string };

const roleLink = (family: CareerRoleFamily): RoleLink => ({ id: family.id, url: roleUrl(family.id), title: familyTitle(family) });

export type RolePageView = {
  family: CareerRoleFamily;
  id: string;
  url: string;
  title: string;
  fieldLabel: string;
  kindLabel: string;
  kindDescription: string;
  reachLabel: string;
  blurb: string | null;
  postedAs: PostedCountView[];
  /** Latest check date on this page. */
  checkedAt: string;
  /** "Only N postings: a real but small title." when the headline has 25–99 postings. */
  thinNote: string | null;
  search: FamilySearch;
  sourceBackgrounds: string[];
  /** Shown for stretch and advanced families only. */
  barrier: string | null;
  /** "Usually a step after <base>" for families with a base family. */
  baseFamily: RoleLink | null;
  taskVocabulary: TaskVocabularyEntry[];
  typicalGaps: string[];
  honestObstacleNote: string | null;
  related: RoleLink[];
  faq: FaqItem[];
};

export type RolePageResult = { kind: "page"; view: RolePageView } | { kind: "redirect"; to: string } | { kind: "not-found" };

/** Resolve an id from the URL: live family -> page; retired id -> permanent redirect target; else 404. */
export function resolveRolePage(id: string, options: { previous?: PreviousCounts; location?: string } = {}): RolePageResult {
  const resolved = resolveFamilyId(id);
  if (!resolved || !isOfferable(resolved.family)) return { kind: "not-found" };
  if (resolved.retired || resolved.family.id !== id) {
    const place = normalizeLocation(options.location);
    return { kind: "redirect", to: `${roleUrl(resolved.family.id)}${place ? `?location=${encodeURIComponent(place)}` : ""}` };
  }
  return { kind: "page", view: buildRolePageView(resolved.family, options) };
}

export function buildRolePageView(family: CareerRoleFamily, options: { previous?: PreviousCounts; location?: string } = {}): RolePageView {
  const title = familyTitle(family);
  const postedAs = postedCountViews(family, options.previous ?? {});
  const head = postedAs.find((view) => view.isHeadline);
  const base = family.baseFamilyId ? getFamily(family.baseFamilyId) : null;
  return {
    family,
    id: family.id,
    url: roleUrl(family.id),
    title,
    fieldLabel: fieldLabel(family.field),
    kindLabel: KIND_LABELS[family.kind],
    kindDescription: KIND_DESCRIPTIONS[family.kind],
    reachLabel: REACH_LABELS[family.reach],
    blurb: nonEmpty(family.blurb) ? family.blurb.trim() : null,
    postedAs,
    checkedAt: latestDate(postedAs),
    thinNote: isThin(family) && head ? `Only ${formatNumber(head.count)} postings: a real but small title.` : null,
    search: buildFamilySearch(family, options.location ?? ""),
    sourceBackgrounds: family.sourceBackgrounds.filter(nonEmpty),
    barrier: family.reach !== "open" && nonEmpty(family.barrier) ? ensureStop(family.barrier) : null,
    baseFamily: base && isOfferable(base) ? roleLink(base) : null,
    taskVocabulary: family.taskVocabulary.filter((row) => nonEmpty(row.then) && nonEmpty(row.postedAs)),
    typicalGaps: family.typicalGaps.filter(nonEmpty),
    honestObstacleNote: nonEmpty(family.honestObstacleNote) ? family.honestObstacleNote.trim() : null,
    related: relatedFamilies(family).filter(isOfferable).slice(0, 6).map(roleLink),
    faq: buildRoleFaq(family),
  };
}

/** Meta description for a role page, built from data only. */
export function roleDescription(view: Pick<RolePageView, "title" | "blurb" | "postedAs">): string {
  const head = view.postedAs.find((item) => item.isHeadline);
  const others = view.postedAs.filter((item) => !item.isHeadline).map((item) => item.title);
  const parts = [
    view.blurb ?? `${view.title}: the job as employers post it.`,
    others.length ? `Also posted as ${joinList(others.slice(0, 3))}.` : "",
    head ? `About ${formatNumber(head.count)} US postings in the last 30 days (checked ${formatCheckedDate(head.checkedAt)}).` : "",
  ];
  return parts.filter(Boolean).join(" ");
}

// ---------------------------------------------------------------------------
// /tools/job-title-translator
// ---------------------------------------------------------------------------

function exactKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .map((word) => (word === "sr" ? "senior" : word === "jr" ? "junior" : word))
    .join(" ");
}

export type TranslatorResult =
  | { kind: "empty" }
  | {
      kind: "match";
      typed: string;
      family: RoleLink;
      /**
       * still-posted: the typed title is itself a shown posted string (10+ postings).
       * level-removed: matched after dropping level words (Senior, Lead, II).
       * now-posted: the typed title is in the catalog but under 10 postings, so the job is shown under its other titles.
       */
      relation: "still-posted" | "level-removed" | "now-posted";
      /** The catalog string that matched; shown only when it has 10+ postings. */
      matched: PostedCountView | null;
      /** The other strings the same job is posted under, with counts. */
      others: PostedCountView[];
      searches: TitleSearch[];
    }
  | { kind: "closest"; typed: string; families: (RoleLink & { postedAs: PostedCountView[] })[] }
  | { kind: "none"; typed: string };

/** Deterministic title lookup (no model call). Nothing typed is stored. */
export function translateJobTitle(raw: unknown): TranslatorResult {
  const typed = normalizeTitleInput(raw);
  if (!typed || !normalizeTitle(typed)) return { kind: "empty" };
  const hit = findFamilyByTitle(typed);
  if (hit && isOfferable(hit.family)) {
    const views = postedCountViews(hit.family);
    const matchedView = views.find((view) => view.title === hit.matched) ?? null;
    const exact = exactKey(typed) === exactKey(hit.matched);
    const relation: "still-posted" | "level-removed" | "now-posted" = !matchedView ? "now-posted" : exact ? "still-posted" : "level-removed";
    const others = views.filter((view) => view.title !== matchedView?.title);
    const searchTitles = matchedView ? [matchedView.title, ...others.map((view) => view.title)] : others.map((view) => view.title);
    return {
      kind: "match",
      typed,
      family: roleLink(hit.family),
      relation,
      matched: matchedView,
      others,
      searches: buildTitleSearches(searchTitles.slice(0, 4)),
    };
  }
  const scored = scoreFamilies(typed, { limit: 5 });
  if (scored.length) {
    return {
      kind: "closest",
      typed,
      families: scored.map(({ family }) => ({ ...roleLink(family), postedAs: postedCountViews(family).slice(0, 3) })),
    };
  }
  return { kind: "none", typed };
}

// ---------------------------------------------------------------------------
// /tools/job-search
// ---------------------------------------------------------------------------

export type JobSearchOptionGroup = { field: CareerField; label: string; options: { id: string; title: string }[] };

/** Grouped options for the family picker. */
export function jobSearchOptions(): JobSearchOptionGroup[] {
  return buildRolesIndex().groups.map((group) => ({
    field: group.field,
    label: group.label,
    options: group.families.map((entry) => ({ id: entry.id, title: entry.title })),
  }));
}

export type JobSearchView = {
  family: RoleLink;
  postedAs: PostedCountView[];
  checkedAt: string;
  search: FamilySearch;
};

/** The selected family (retired ids resolve to their live family), or null. */
export function buildJobSearchView(rawFamilyId: unknown, rawLocation: unknown): JobSearchView | null {
  const id = Array.isArray(rawFamilyId) ? rawFamilyId[0] : rawFamilyId;
  if (typeof id !== "string" || !id) return null;
  const resolved = resolveFamilyId(id.trim().slice(0, 80));
  if (!resolved || !isOfferable(resolved.family)) return null;
  const postedAs = postedCountViews(resolved.family);
  return {
    family: roleLink(resolved.family),
    postedAs,
    checkedAt: latestDate(postedAs),
    search: buildFamilySearch(resolved.family, normalizeLocation(rawLocation)),
  };
}

// ---------------------------------------------------------------------------
// /careers-after/[origin]
// ---------------------------------------------------------------------------

export type CareersAfterOrigin = {
  slug: string;
  /** "teacher" */
  label: string;
  /** "teachers": used in headings ("Jobs teachers often move into"). */
  plural: string;
  /** Exact sourceBackgrounds strings that count as this origin (case-insensitive). */
  backgrounds: readonly string[];
};

export const CAREERS_AFTER_ORIGINS: readonly CareersAfterOrigin[] = [
  { slug: "teacher", label: "teacher", plural: "teachers", backgrounds: ["Teacher"] },
  { slug: "customer-service-representative", label: "customer service representative", plural: "customer service representatives", backgrounds: ["Customer Service Representative"] },
  { slug: "administrative-assistant", label: "administrative assistant", plural: "administrative assistants", backgrounds: ["Administrative Assistant"] },
  { slug: "executive-assistant", label: "executive assistant", plural: "executive assistants", backgrounds: ["Executive Assistant"] },
  { slug: "accountant", label: "accountant", plural: "accountants", backgrounds: ["Accountant"] },
  { slug: "recruiter", label: "recruiter", plural: "recruiters", backgrounds: ["Recruiter"] },
  { slug: "paralegal", label: "paralegal", plural: "paralegals", backgrounds: ["Paralegal"] },
  { slug: "store-manager", label: "retail store manager", plural: "retail store managers", backgrounds: ["Store Manager"] },
  { slug: "journalist-editor", label: "journalist or editor", plural: "journalists and editors", backgrounds: ["Journalist", "Editor"] },
  { slug: "project-coordinator", label: "project coordinator", plural: "project coordinators", backgrounds: ["Project Coordinator"] },
  { slug: "cashier", label: "cashier", plural: "cashiers", backgrounds: ["Cashier"] },
  { slug: "retail-sales-associate", label: "retail sales associate", plural: "retail sales associates", backgrounds: ["Retail Sales Associate", "Sales Associate"] },
  { slug: "warehouse-associate", label: "warehouse associate", plural: "warehouse associates", backgrounds: ["Warehouse Associate"] },
  { slug: "delivery-driver", label: "delivery driver", plural: "delivery drivers", backgrounds: ["Delivery Driver"] },
];

/** A careers-after page is generated only when at least this many families list the origin. */
export const CAREERS_AFTER_MIN_FAMILIES = 3;

export function getCareersAfterOrigin(slug: string): CareersAfterOrigin | null {
  return CAREERS_AFTER_ORIGINS.find((origin) => origin.slug === slug) ?? null;
}

/** The family that is the origin job itself ("Staying a teacher"), when the catalog has one. */
export function originOwnFamily(origin: CareersAfterOrigin, families: readonly CareerRoleFamily[] = liveFamilies()): CareerRoleFamily | null {
  const live = new Set(families.map((family) => family.id));
  for (const background of origin.backgrounds) {
    const hit = findFamilyByTitle(background);
    if (hit && live.has(hit.family.id)) return hit.family;
  }
  return null;
}

/**
 * Offerable families whose sourceBackgrounds list the origin (case-insensitive,
 * exact string), excluding the origin's own family, ordered open -> stretch ->
 * advanced, then by headline count (highest first).
 */
export function careersAfterFamilies(origin: CareersAfterOrigin, families: readonly CareerRoleFamily[] = liveFamilies()): CareerRoleFamily[] {
  const wanted = new Set(origin.backgrounds.map((value) => value.toLowerCase().trim()));
  const own = originOwnFamily(origin, families);
  const count = (family: CareerRoleFamily) => getTitleCount(familyTitle(family))?.count ?? 0;
  return families
    .filter((family) => isOfferable(family) && family.id !== own?.id)
    .filter((family) => family.sourceBackgrounds.some((background) => wanted.has(background.toLowerCase().trim())))
    .sort((a, b) => REACH_ORDER[a.reach] - REACH_ORDER[b.reach] || count(b) - count(a));
}

/** Origins with at least CAREERS_AFTER_MIN_FAMILIES matching families, in list order. */
export function qualifyingCareersAfterOrigins(families: readonly CareerRoleFamily[] = liveFamilies()): CareersAfterOrigin[] {
  return CAREERS_AFTER_ORIGINS.filter((origin) => careersAfterFamilies(origin, families).length >= CAREERS_AFTER_MIN_FAMILIES);
}

export type CareersAfterEntry = {
  family: RoleLink;
  headline: PostedCountView | null;
  kindLabel: string;
  reachLabel: string;
  barrier: string | null;
  blurb: string | null;
  vocabulary: TaskVocabularyEntry[];
  search: TitleSearch | null;
};

export type CareersAfterView = {
  origin: CareersAfterOrigin;
  entries: CareersAfterEntry[];
  own: (RoleLink & { vocabulary: TaskVocabularyEntry[]; headline: PostedCountView | null }) | null;
  checkedAt: string;
};

function careersAfterEntry(family: CareerRoleFamily, previous: PreviousCounts): CareersAfterEntry {
  const views = postedCountViews(family, previous);
  const headline = views.find((view) => view.isHeadline) ?? null;
  return {
    family: roleLink(family),
    headline,
    kindLabel: KIND_LABELS[family.kind],
    reachLabel: REACH_LABELS[family.reach],
    barrier: family.reach !== "open" && nonEmpty(family.barrier) ? ensureStop(family.barrier) : null,
    blurb: nonEmpty(family.blurb) ? family.blurb.trim() : null,
    vocabulary: family.taskVocabulary.filter((row) => nonEmpty(row.then) && nonEmpty(row.postedAs)).slice(0, 3),
    search: headline ? buildTitleSearches([headline.title])[0] ?? null : null,
  };
}

/** The page for a slug, or null when the slug is unknown or fewer than three families list it. */
export function buildCareersAfterView(
  slug: string,
  options: { previous?: PreviousCounts; families?: readonly CareerRoleFamily[] } = {},
): CareersAfterView | null {
  const origin = getCareersAfterOrigin(slug);
  if (!origin) return null;
  const families = options.families ?? liveFamilies();
  const matches = careersAfterFamilies(origin, families);
  if (matches.length < CAREERS_AFTER_MIN_FAMILIES) return null;
  const previous = options.previous ?? {};
  const entries = matches.map((family) => careersAfterEntry(family, previous));
  const ownFamily = originOwnFamily(origin, families);
  const own = ownFamily
    ? {
        ...roleLink(ownFamily),
        vocabulary: ownFamily.taskVocabulary.filter((row) => nonEmpty(row.then) && nonEmpty(row.postedAs)).slice(0, 3),
        headline: postedCountViews(ownFamily, previous).find((view) => view.isHeadline) ?? null,
      }
    : null;
  const dated = [...entries.map((entry) => entry.headline), own?.headline].filter((view): view is PostedCountView => Boolean(view));
  return { origin, entries, own, checkedAt: latestDate(dated) };
}
