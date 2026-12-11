import { LEGACY_CAREER_MAP_TITLES } from "../career-map-legacy";
import countsSnapshotJson from "./counts-snapshot.json";
import { AI_FAMILIES } from "./families/ai";
import { CREATIVE_FAMILIES } from "./families/creative";
import { CUSTOMER_FAMILIES } from "./families/customer";
import { EDUCATION_FAMILIES } from "./families/education";
import { ENGINEERING_FAMILIES } from "./families/engineering";
import { FINANCE_FAMILIES } from "./families/finance";
import { HEALTHCARE_FAMILIES } from "./families/healthcare";
import { HR_FAMILIES } from "./families/hr";
import { IT_DATA_FAMILIES } from "./families/it-data";
import { LEGAL_FAMILIES } from "./families/legal";
import { MARKETING_FAMILIES } from "./families/marketing";
import { OPERATIONS_FAMILIES } from "./families/operations";
import { PRODUCT_FAMILIES } from "./families/product";
import { PUBLIC_SECTOR_FAMILIES } from "./families/public-sector";
import { RETAIL_FAMILIES } from "./families/retail";
import { SALES_FAMILIES } from "./families/sales";
import { SUPPLY_CHAIN_FAMILIES } from "./families/supply-chain";
import { TRADES_FAMILIES } from "./families/trades";
import { CAREER_FIELDS, type CareerField, type CareerRoleFamily } from "./types";

export * from "./types";

/**
 * Role-family catalog (build spec §1, 2026-12-10). Pure data and pure
 * functions: no I/O at call time. Posting counts come from the generated
 * counts-snapshot.json (scripts/career-catalog/build-counts-snapshot.mjs).
 */

// ---------------------------------------------------------------------------
// Families
// ---------------------------------------------------------------------------

/** Every live family, in seed order (fields in CAREER_FIELDS order). */
export const CAREER_ROLE_FAMILIES: readonly CareerRoleFamily[] = [
  ...AI_FAMILIES,
  ...ENGINEERING_FAMILIES,
  ...PRODUCT_FAMILIES,
  ...MARKETING_FAMILIES,
  ...SALES_FAMILIES,
  ...CUSTOMER_FAMILIES,
  ...OPERATIONS_FAMILIES,
  ...SUPPLY_CHAIN_FAMILIES,
  ...FINANCE_FAMILIES,
  ...HR_FAMILIES,
  ...LEGAL_FAMILIES,
  ...HEALTHCARE_FAMILIES,
  ...EDUCATION_FAMILIES,
  ...PUBLIC_SECTOR_FAMILIES,
  ...IT_DATA_FAMILIES,
  ...CREATIVE_FAMILIES,
  ...TRADES_FAMILIES,
  ...RETAIL_FAMILIES,
];

/** Ids accepted for new maps. Retired ids resolve through resolveFamilyId() only. */
export const LIVE_FAMILY_IDS: readonly string[] = CAREER_ROLE_FAMILIES.map((family) => family.id);

const FAMILY_BY_ID = new Map(CAREER_ROLE_FAMILIES.map((family) => [family.id, family] as const));

export function getFamily(id: string): CareerRoleFamily | null {
  return FAMILY_BY_ID.get(id) ?? null;
}

// ---------------------------------------------------------------------------
// Legacy ids
// ---------------------------------------------------------------------------

export type ResolvedFamily = {
  family: CareerRoleFamily;
  /** True when the id was retired and now points at a replacement family. */
  retired: boolean;
  /** The old display title of a retired id (read from the old catalogs at module load). */
  legacyTitle?: string;
};

const LEGACY_TITLE_BY_ID = new Map(LEGACY_CAREER_MAP_TITLES.map((entry) => [entry.id, entry.title] as const));
const FAMILY_BY_LEGACY_ID = new Map<string, CareerRoleFamily>();
for (const family of CAREER_ROLE_FAMILIES) {
  for (const legacyId of family.legacyIds) {
    if (!FAMILY_BY_LEGACY_ID.has(legacyId)) FAMILY_BY_LEGACY_ID.set(legacyId, family);
  }
}

/**
 * Resolve any id a stored map may hold. A live family id is never retired (even
 * when it is also an old id); an old id resolves through `legacyIds` and carries
 * its old display title so old maps can say "'X' is shown as 'Y'".
 */
export function resolveFamilyId(anyId: string): ResolvedFamily | null {
  if (typeof anyId !== "string" || !anyId) return null;
  const live = FAMILY_BY_ID.get(anyId);
  if (live) return { family: live, retired: false };
  const replacement = FAMILY_BY_LEGACY_ID.get(anyId);
  if (!replacement) return null;
  const legacyTitle = LEGACY_TITLE_BY_ID.get(anyId);
  return legacyTitle ? { family: replacement, retired: true, legacyTitle } : { family: replacement, retired: true };
}

// ---------------------------------------------------------------------------
// Posting counts
// ---------------------------------------------------------------------------

export type CountsSnapshot = {
  /** YYYY-MM-DD. */
  checkedAt: string;
  /** What the count is and where it came from. */
  source: string;
  /** Title -> US postings in the last 30 days whose title contains these words. */
  counts: Record<string, number>;
};

export const COUNTS_SNAPSHOT: CountsSnapshot = countsSnapshotJson;

/** Below this, a title is never a headline (honesty rules). */
export const HEADLINE_MIN_POSTINGS = 25;
/** Below this, a posted-as string is not shown. */
export const POSTED_AS_MIN_POSTINGS = 10;
/** Headlines from 25 up to this count are flagged thin. */
export const THIN_MAX_POSTINGS = 99;

const countKey = (title: string) => title.toLowerCase().replace(/\s+/g, " ").trim();
const COUNT_BY_KEY = new Map(Object.entries(COUNTS_SNAPSHOT.counts).map(([title, count]) => [countKey(title), count] as const));
const LIVE_COUNT_BY_KEY = new Map<string, TitleCount>();

export type TitleCount = { count: number; checkedAt: string };

/** Snapshot count for an exact title (case- and spacing-insensitive), with its check date. */
export function getTitleCount(title: string): TitleCount | null {
  if (typeof title !== "string") return null;
  const key = countKey(title);
  const live = LIVE_COUNT_BY_KEY.get(key);
  if (live) return live;
  const count = COUNT_BY_KEY.get(key);
  return count === undefined ? null : { count, checkedAt: COUNTS_SNAPSHOT.checkedAt };
}

export type TitleCountOverlayEntry = { title: string; count: number; checkedAt: string };

/**
 * Newer counts than the bundled snapshot (the weekly count job writes them to
 * the database; the web app loads them and calls this). Every helper in this
 * module then reads the newer number. Entries that are not a non-negative
 * integer with a date are ignored, so a bad row can never blank a title.
 * Safe to call repeatedly: the latest call for a title wins.
 */
export function applyTitleCountOverlay(entries: readonly TitleCountOverlayEntry[]): number {
  let applied = 0;
  for (const entry of entries) {
    if (!entry || typeof entry.title !== "string" || !entry.title.trim()) continue;
    if (!Number.isInteger(entry.count) || entry.count < 0) continue;
    if (typeof entry.checkedAt !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(entry.checkedAt)) continue;
    LIVE_COUNT_BY_KEY.set(countKey(entry.title), { count: entry.count, checkedAt: entry.checkedAt.slice(0, 10) });
    applied += 1;
  }
  return applied;
}

/** Drops every overlay entry, so reads fall back to the bundled snapshot. For tests. */
export function clearTitleCountOverlay(): void {
  LIVE_COUNT_BY_KEY.clear();
}

export type PostedTitle = { title: string; count: number; isHeadline: boolean };

/**
 * The headline and the posted-as strings that meet `min` postings, each with its
 * count: headline first, the rest by count (highest first).
 */
export function postedTitles(family: CareerRoleFamily, options: { min?: number } = {}): PostedTitle[] {
  const min = options.min ?? POSTED_AS_MIN_POSTINGS;
  const out: PostedTitle[] = [];
  const headline = getTitleCount(family.headline);
  if (headline && headline.count >= min) out.push({ title: family.headline, count: headline.count, isHeadline: true });
  const others: PostedTitle[] = [];
  for (const title of family.alsoPostedAs) {
    const entry = getTitleCount(title);
    if (entry && entry.count >= min) others.push({ title, count: entry.count, isHeadline: false });
  }
  others.sort((a, b) => b.count - a.count);
  return [...out, ...others];
}

function headlineCount(family: CareerRoleFamily): number {
  return getTitleCount(family.headline)?.count ?? 0;
}

/** Headline has 25–99 postings: real but small; say so where it is shown. */
export function isThin(family: CareerRoleFamily): boolean {
  const count = headlineCount(family);
  return count >= HEADLINE_MIN_POSTINGS && count <= THIN_MAX_POSTINGS;
}

/**
 * The title to lead with. The family's headline while it still has at least 25
 * postings; otherwise the family's most-posted string that does; null when no
 * string in the family reaches 25 (the family is then not offered or listed as live).
 */
export function displayHeadline(family: CareerRoleFamily): string | null {
  if (headlineCount(family) >= HEADLINE_MIN_POSTINGS) return family.headline;
  const best = postedTitles(family, { min: HEADLINE_MIN_POSTINGS }).find((item) => !item.isHeadline);
  return best ? best.title : null;
}

/** Some posted string in the family has at least 25 postings, so it may be offered on a new map. */
export function isOfferable(family: CareerRoleFamily): boolean {
  return displayHeadline(family) !== null;
}

export type CareerCatalogTotals = {
  /** Offerable job families (each headed by one posted title). */
  families: number;
  /** Distinct posted titles across those families that meet the posted-as floor. */
  postedTitles: number;
  /** Fields those families are grouped into. */
  fields: number;
};

/**
 * The catalog's totals as they stand now (snapshot plus any fresher counts
 * loaded with applyTitleCountOverlay). Call it when the page renders: copy
 * must name each number for what it counts (families, posted titles, fields).
 */
export function careerCatalogTotals(families: readonly CareerRoleFamily[] = CAREER_ROLE_FAMILIES): CareerCatalogTotals {
  const offerable = families.filter(isOfferable);
  const titles = new Set<string>();
  for (const family of offerable) for (const { title } of postedTitles(family)) titles.add(countKey(title));
  return { families: offerable.length, postedTitles: titles.size, fields: new Set(offerable.map((family) => family.field)).size };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** "2026-12-10" -> "Dec 10, 2026" (the date format every count label uses). */
export function formatIsoDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return iso;
  const month = MONTHS[Number(match[2]) - 1];
  return month ? `${month} ${Number(match[3])}, ${match[1]}` : iso;
}

export type FormattedPostingCount = {
  count: number;
  checkedAt: string;
  /** "About 1,356 US postings had this title in the last 30 days (checked Dec 10, 2026)". */
  label: string;
  /** Whole days between the check date and `now`; null when `now` is not given. */
  ageDays: number | null;
};

/** The only way a count should reach a page: always with what it is and its date. */
export function formatPostingCount(title: string, options: { now?: Date } = {}): FormattedPostingCount | null {
  const entry = getTitleCount(title);
  if (!entry) return null;
  const label = `About ${entry.count.toLocaleString("en-US")} US postings had this title in the last 30 days (checked ${formatIsoDate(entry.checkedAt)})`;
  let ageDays: number | null = null;
  if (options.now) {
    const checked = Date.parse(`${entry.checkedAt}T00:00:00Z`);
    const now = options.now.getTime();
    if (Number.isFinite(checked) && Number.isFinite(now)) ageDays = Math.max(0, Math.floor((now - checked) / 86_400_000));
  }
  return { count: entry.count, checkedAt: entry.checkedAt, label, ageDays };
}

// ---------------------------------------------------------------------------
// Title matching
// ---------------------------------------------------------------------------

const LEVEL_WORDS = new Set(["senior", "junior", "lead", "i", "ii", "iii", "iv"]);
const ABBREVIATIONS: Record<string, string> = { sr: "senior", jr: "junior" };

function titleWords(title: string): string[] {
  return title
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .map((word) => ABBREVIATIONS[word] ?? word);
}

/** Exact-ish key: case, punctuation, "&"/"and" and Sr./Jr. folded; level words kept. */
function exactTitleKey(title: string): string {
  return titleWords(title).join(" ");
}

/**
 * Loose title key used to match a person's own title: case, punctuation,
 * "&" vs "and" folded and level words (Senior/Sr., Junior/Jr., Lead, I–IV) removed.
 */
export function normalizeTitle(title: string): string {
  if (typeof title !== "string") return "";
  return titleWords(title)
    .filter((word) => !LEVEL_WORDS.has(word))
    .join(" ");
}

const compactKey = (title: string) => normalizeTitle(title).replace(/ /g, "");

type TitleIndexEntry = { family: CareerRoleFamily; title: string };

function buildTitleIndex(keyOf: (title: string) => string): Map<string, TitleIndexEntry> {
  const index = new Map<string, TitleIndexEntry>();
  const rank = (entry: TitleIndexEntry) => (exactTitleKey(entry.title) === normalizeTitle(entry.title) ? 0 : entry.title === entry.family.headline ? 1 : 2);
  for (const family of CAREER_ROLE_FAMILIES) {
    for (const title of [family.headline, ...family.alsoPostedAs]) {
      const key = keyOf(title);
      if (!key) continue;
      const candidate = { family, title };
      const existing = index.get(key);
      // Prefer the string with no level words ("Product Manager" over "Senior Product Manager"), then the headline.
      if (!existing || (existing.family === family && rank(candidate) < rank(existing))) index.set(key, candidate);
    }
  }
  return index;
}

const EXACT_TITLE_INDEX = buildTitleIndex(exactTitleKey);
const LOOSE_TITLE_INDEX = buildTitleIndex(normalizeTitle);
const COMPACT_TITLE_INDEX = buildTitleIndex(compactKey);

export type FamilyTitleMatch = {
  family: CareerRoleFamily;
  /** The headline or posted-as string that matched, as the catalog spells it. */
  matched: string;
  /** Snapshot count of the matched string (may be under 10; callers decide whether to show it). */
  count: number | null;
};

/**
 * The family whose headline or posted-as strings match a person's own title.
 * Tries an exact match first ("Sr. Product Manager" -> "Senior Product Manager"),
 * then without level words, then ignoring spaces and hyphens ("Ecommerce" ->
 * "E-commerce"). Never matches by substring, so "Product Manager" stays with
 * product-manager and never becomes "AI Product Manager".
 */
export function findFamilyByTitle(rawTitle: string): FamilyTitleMatch | null {
  if (typeof rawTitle !== "string") return null;
  const exact = exactTitleKey(rawTitle);
  const loose = normalizeTitle(rawTitle);
  if (!loose) return null;
  const hit = EXACT_TITLE_INDEX.get(exact) ?? LOOSE_TITLE_INDEX.get(loose) ?? COMPACT_TITLE_INDEX.get(loose.replace(/ /g, ""));
  if (!hit) return null;
  return { family: hit.family, matched: hit.title, count: getTitleCount(hit.title)?.count ?? null };
}

// ---------------------------------------------------------------------------
// Keyword scorer
// ---------------------------------------------------------------------------

export type FamilyScore = {
  family: CareerRoleFamily;
  /** Rounded to 0.1. */
  score: number;
  /** Normalised signals and title strings found in the text. */
  matched: string[];
};

/** Lowercase, "&" and punctuation to spaces, padded so phrases match whole words. */
function normalizeText(text: string): string {
  return ` ${text.toLowerCase().replace(/&/g, " ").replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim()} `;
}

const PHRASE_PATTERNS = new Map<string, RegExp>();
function phrasePattern(normalizedPhrase: string): RegExp {
  let pattern = PHRASE_PATTERNS.get(normalizedPhrase);
  if (!pattern) {
    // Whole-word match with an optional plural / -ed / -ing tail on the last word.
    pattern = new RegExp(` ${normalizedPhrase}(?:s|es|ed|ing)? `);
    PHRASE_PATTERNS.set(normalizedPhrase, pattern);
  }
  return pattern;
}

/**
 * Weights: one of the family's own posted titles is the strongest evidence, then
 * multi-word signals and source-background titles, then single words. A posted
 * title outweighs a background so "Product Owner" lands on the family that posts
 * it, not on a family that lists it as where people come from.
 */
const WEIGHT_TITLE_PHRASE = 5;
const WEIGHT_PHRASE = 3;
const WEIGHT_WORD = 2;

/** `ownTitle`: the term is one of this family's own posted titles (headline or posted-as). */
type ScoringTerm = { term: string; weight: number; ownTitle: boolean };

function scoringTerms(family: CareerRoleFamily): ScoringTerm[] {
  const byTerm = new Map<string, { weight: number; ownTitle: boolean }>();
  const add = (raw: string, weight: number, ownTitle: boolean) => {
    const term = normalizeText(raw).trim();
    if (!term) return;
    const existing = byTerm.get(term);
    byTerm.set(term, { weight: Math.max(existing?.weight ?? 0, weight), ownTitle: ownTitle || (existing?.ownTitle ?? false) });
  };
  const isPhrase = (raw: string) => normalizeText(raw).trim().includes(" ");
  for (const signal of family.signals) add(signal, isPhrase(signal) ? WEIGHT_PHRASE : WEIGHT_WORD, false);
  for (const { title } of postedTitles(family)) add(title, isPhrase(title) ? WEIGHT_TITLE_PHRASE : WEIGHT_WORD, true);
  for (const background of family.sourceBackgrounds) {
    // Single-word backgrounds ("Teacher") are too broad as evidence on their own.
    const cleaned = background.replace(/\(.*?\)/g, "").split("/")[0]!.trim();
    if (isPhrase(cleaned)) add(cleaned, WEIGHT_PHRASE, false);
  }
  return [...byTerm.entries()].map(([term, { weight, ownTitle }]) => ({ term, weight, ownTitle }));
}

const round1 = (value: number) => Math.round(value * 10) / 10;

export type FamilyScorer = (text: string, options?: { limit?: number }) => FamilyScore[];

/**
 * Builds a deterministic keyword scorer over the offerable families of `families`
 * (pure: the term tables are computed once from the list given).
 *
 * Generic-term collapse, data-driven: a signal or background term that several
 * families list is weak evidence for any one of them, so its weight shrinks with
 * the number of families that list it (1–2 families: full weight; 5: half; 11: a
 * quarter). A match on one of a family's own posted titles is never shrunk: when
 * ten families list "Customer Service Representative" as a background, the family
 * that posts that title still gets its full title weight.
 */
export function createFamilyScorer(families: readonly CareerRoleFamily[]): FamilyScorer {
  const offerable = families.filter(isOfferable);
  const order = new Map(families.map((family, index) => [family.id, index] as const));
  const termsByFamily = new Map(offerable.map((family) => [family.id, scoringTerms(family)] as const));
  const familyCount = new Map<string, number>();
  for (const terms of termsByFamily.values()) {
    for (const { term } of terms) familyCount.set(term, (familyCount.get(term) ?? 0) + 1);
  }
  const specificity = (term: string) => Math.min(1, 3 / ((familyCount.get(term) ?? 1) + 1));

  return (text, options = {}) => {
    if (typeof text !== "string") return [];
    const normalized = normalizeText(text);
    if (!normalized.trim()) return [];
    const limit = Math.max(0, Math.floor(options.limit ?? 10));
    const results: FamilyScore[] = [];
    for (const family of offerable) {
      let score = 0;
      const matched: string[] = [];
      for (const { term, weight, ownTitle } of termsByFamily.get(family.id) ?? []) {
        if (!phrasePattern(term).test(normalized)) continue;
        score += ownTitle ? weight : weight * specificity(term);
        matched.push(term);
      }
      if (score > 0) results.push({ family, score: round1(score), matched });
    }
    results.sort((a, b) => b.score - a.score || order.get(a.family.id)! - order.get(b.family.id)!);
    return results.slice(0, limit);
  };
}

const DEFAULT_SCORER = createFamilyScorer(CAREER_ROLE_FAMILIES);

/**
 * Deterministic keyword scorer over every offerable family. Families with empty
 * signals (drafts) still score on their posted titles. Returns the best `limit`
 * (default 10) families with a positive score, best first, ties in catalog order.
 */
export function scoreFamilies(text: string, options: { limit?: number } = {}): FamilyScore[] {
  return DEFAULT_SCORER(text, options);
}

// ---------------------------------------------------------------------------
// Job search links
// ---------------------------------------------------------------------------

export type JobSearchLinks = { linkedin: string; indeed: string; google: string };

/** encodeURIComponent plus the characters it leaves alone (!'()*). */
function strictEncode(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

/** Form-style encoding (spaces as "+"), used for Google's q parameter. */
const formEncode = (value: string) => strictEncode(value).replace(/%20/g, "+");

const collapse = (value: string) => value.replace(/\s+/g, " ").trim();

/**
 * Exact-title job searches built in code (never from model-written strings):
 * LinkedIn keywords="<title>" in the last 30 days, Indeed title:("<title>"),
 * Google "<title>" jobs, each with an optional location.
 */
export function buildJobSearchLinks(title: string, options: { location?: string } = {}): JobSearchLinks {
  const quoted = `"${collapse(typeof title === "string" ? title : "")}"`;
  const location = collapse(typeof options.location === "string" ? options.location : "");
  const linkedin = `https://www.linkedin.com/jobs/search/?keywords=${strictEncode(quoted)}&f_TPR=r2592000${location ? `&location=${strictEncode(location)}` : ""}`;
  const indeed = `https://www.indeed.com/jobs?q=title%3A%28${strictEncode(quoted)}%29${location ? `&l=${strictEncode(location)}` : ""}`;
  const google = `https://www.google.com/search?q=${formEncode(`${quoted} jobs${location ? ` near ${location}` : ""}`)}`;
  return { linkedin, indeed, google };
}

// ---------------------------------------------------------------------------
// Grouping for pages
// ---------------------------------------------------------------------------

export type CareerFieldGroup = { field: CareerField; label: string; families: readonly CareerRoleFamily[] };

/** Every field in CAREER_FIELDS order with its families (catalog order). */
export function familiesByField(): CareerFieldGroup[] {
  return CAREER_FIELDS.map(({ id, label }) => ({
    field: id,
    label,
    families: CAREER_ROLE_FAMILIES.filter((family) => family.field === id),
  }));
}

/** Base family first, then families built on this one, then the rest of the same field. */
export function relatedFamilies(family: CareerRoleFamily): CareerRoleFamily[] {
  const out: CareerRoleFamily[] = [];
  const seen = new Set<string>([family.id]);
  const push = (candidate: CareerRoleFamily | null | undefined) => {
    if (!candidate || seen.has(candidate.id)) return;
    seen.add(candidate.id);
    out.push(candidate);
  };
  if (family.baseFamilyId) push(getFamily(family.baseFamilyId));
  for (const candidate of CAREER_ROLE_FAMILIES) if (candidate.baseFamilyId === family.id) push(candidate);
  for (const candidate of CAREER_ROLE_FAMILIES) if (candidate.field === family.field) push(candidate);
  return out;
}
