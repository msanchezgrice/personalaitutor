import { z } from "zod";
import {
  BROAD_CAREER_MAP_TITLES,
  BROAD_CAREER_TAXONOMY,
  buildBlsOewsUrl,
  buildCandidateRolesPromptBlock,
  buildRoleDiversityRules,
  getBroadCareerRole,
  selectCandidateRolesForBackground,
} from "./career-taxonomy-research";
import {
  CAREER_FIELDS,
  CAREER_ROLE_FAMILIES,
  POSTED_AS_MIN_POSTINGS,
  buildJobSearchLinks,
  displayHeadline,
  findFamilyByTitle,
  formatPostingCount,
  getFamily,
  isOfferable,
  isThin,
  postedTitles,
  resolveFamilyId,
  type CareerFamilyKind,
  type CareerFamilyReach,
  type CareerRoleFamily,
  type JobSearchLinks,
} from "./career-catalog";
import {
  LEGACY_CAREER_MAP_TITLES,
  LEGACY_CAREER_MAP_TITLE_IDS,
  LEGACY_CORE_CAREER_MAP_TITLES,
  getLegacyCareerMapTitle,
} from "./career-map-legacy";

export {
  BROAD_CAREER_MAP_TITLES,
  BROAD_CAREER_TAXONOMY,
  buildBlsOewsUrl,
  buildCandidateRolesPromptBlock,
  buildRoleDiversityRules,
  getBroadCareerRole,
  selectCandidateRolesForBackground,
};
export { LEGACY_CAREER_MAP_TITLES, LEGACY_CAREER_MAP_TITLE_IDS, LEGACY_CORE_CAREER_MAP_TITLES, getLegacyCareerMapTitle };

/**
 * Career Map contract (2026-11-25, upgraded 2026-12-09).
 *
 * A career map takes what a person did before (résumé text or a description of
 * their last job) and maps it to four distinct role families from the
 * real-title catalog (./career-catalog; 1 primary + 3 alternates), grounded
 * résumé quotes on every role card, grounded skill translations with optional
 * résumé-updater fields, the gaps to close and a three-piece proof plan (site,
 * tuned model, build log). Job-search links are built in code from the posted
 * title (describeCareerMapRole), never written by the model.
 *
 * This file is the shared contract: the title catalog, the zod schema for the
 * LLM output and the record/view types. Generation, persistence and UI live in
 * apps/web (lib/career-map/*, app/map/*).
 */

export const CAREER_MAP_LINES = [
  { id: "growth", label: "Growth", color: "#10B981" },
  { id: "product", label: "Product", color: "#0D9488" },
  { id: "evals", label: "Evals", color: "#047857" },
  { id: "operations", label: "Operations", color: "#0F766E" },
  { id: "creative", label: "Creative", color: "#059669" },
] as const;

export type CareerMapLineId = (typeof CAREER_MAP_LINES)[number]["id"];

export type CareerMapTitle = {
  id: string;
  title: string;
  line: CareerMapLineId;
  /** One plain sentence on what the job is. Shown on maps and Remapped pages. */
  blurb: string;
  /** Existing learning path (packages/shared matrix CAREER_PATHS id) that carries the weekly plan. */
  careerPathId: string;
};

function familyAsTitle(family: CareerRoleFamily): CareerMapTitle {
  return {
    id: family.id,
    title: displayHeadline(family) ?? family.headline,
    line: family.line,
    blurb: family.blurb,
    careerPathId: family.careerPathId,
  };
}

/**
 * Titles a new map may use: every live role family that is offerable (some
 * posted string has at least 25 postings), as `CareerMapTitle` entries whose
 * `title` is the family's display headline. Computed when the module loads;
 * `isCareerMapTitleIdAllowed` re-checks offerability at call time.
 */
export const CAREER_MAP_TITLES: readonly CareerMapTitle[] = CAREER_ROLE_FAMILIES.filter(isOfferable).map(familyAsTitle);

/** Ids valid for new maps (live, offerable role families). Old ids resolve through getCareerMapTitle only. */
export const CAREER_MAP_TITLE_IDS: readonly string[] = CAREER_MAP_TITLES.map((entry) => entry.id);

/**
 * How long a Career Map takes, as copy states it: typical, not guaranteed.
 * Rests on: 70 completed non-QA maps, Nov 26 to Dec 11 2026 (measured
 * 2026-12-11 from the browser's `seconds` on career_map_completed): median
 * 15 s, 10th to 90th percentile 9 to 24 s, 93% in 30 s or less, 97% in 60 s or
 * less, longest 70 s. Completed maps only, so abandoned slow runs are not in it.
 * Re-check after a model or prompt change, or monthly. Do not use it on error
 * states or anywhere it reads as a promise for one run. llms.txt and agents.md
 * carry the same words (tests/unit/map-page-wording.test.ts checks them).
 */
export const CAREER_MAP_TYPICAL_TIME = "usually 10 to 30 seconds";

/** CAREER_MAP_TYPICAL_TIME as a sentence of its own: "Usually 10 to 30 seconds." */
export const CAREER_MAP_TYPICAL_TIME_SENTENCE = `${CAREER_MAP_TYPICAL_TIME.charAt(0).toUpperCase()}${CAREER_MAP_TYPICAL_TIME.slice(1)}.`;

/** How many roles the Career Map chooses from. The one number copy should show. */
export const CAREER_MAP_ROLE_COUNT = CAREER_MAP_TITLE_IDS.length;
/** How many fields (AI, Engineering, Healthcare...) those roles are grouped into. */
export const CAREER_MAP_FIELD_COUNT = new Set(CAREER_MAP_TITLES.map((entry) => getFamily(entry.id)?.field ?? "")).size || CAREER_FIELDS.length;

/** True when `id` is a live, offerable role family (the only ids a new map may hold). */
export function isCareerMapTitleIdAllowed(id: unknown): id is string {
  if (typeof id !== "string") return false;
  const family = getFamily(id);
  return Boolean(family && isOfferable(family));
}

/**
 * The retired lists (33 coined core titles + 50 broad roles), kept so every id
 * a stored map can hold still resolves. Never offered for new maps.
 * @deprecated Use LEGACY_CAREER_MAP_TITLES; this name is kept for older imports.
 */
export const ALL_CAREER_MAP_TITLES: readonly CareerMapTitle[] = LEGACY_CAREER_MAP_TITLES;
/** @deprecated The 83 legacy ids. New maps use CAREER_MAP_TITLE_IDS. */
export const ALL_CAREER_MAP_TITLE_IDS: readonly string[] = LEGACY_CAREER_MAP_TITLE_IDS;

/**
 * What getCareerMapTitle returns. `familyId` and `retired` are always set by
 * getCareerMapTitle; they are typed optional only so existing code that
 * narrows results to plain `CareerMapTitle` keeps compiling.
 */
export type ResolvedCareerMapTitle = CareerMapTitle & {
  /** The live role family the id resolves to. */
  familyId?: string;
  /** True when the stored id was retired and now shows its replacement family. */
  retired?: boolean;
  /** The old (coined) display title of a retired id, for the "shown as" note. */
  legacyTitle?: string;
};

/**
 * Resolves any id a map can hold, old or new. A live family id returns the
 * family's display title and line. A retired id (one of the 83 old ids that is
 * not a live family) returns its replacement family's display title with
 * `retired: true` and the old `legacyTitle`. Unknown ids return null.
 */
export function getCareerMapTitle(id: string): ResolvedCareerMapTitle | null {
  const resolved = resolveFamilyId(id);
  if (!resolved) return null;
  const base = familyAsTitle(resolved.family);
  if (!resolved.retired) return { ...base, familyId: resolved.family.id, retired: false };
  const legacyTitle = resolved.legacyTitle ?? getLegacyCareerMapTitle(id)?.title;
  return { ...base, id, familyId: resolved.family.id, retired: true, ...(legacyTitle ? { legacyTitle } : {}) };
}

export function getCareerMapLine(id: CareerMapLineId) {
  return CAREER_MAP_LINES.find((entry) => entry.id === id) ?? CAREER_MAP_LINES[0];
}

export const CAREER_MAP_FITS = ["strong", "good", "stretch"] as const;
export type CareerMapFit = (typeof CAREER_MAP_FITS)[number];

export const CAREER_MAP_FIT_LABELS: Record<CareerMapFit, string> = {
  strong: "Strong fit",
  good: "Good fit",
  stretch: "Stretch",
};

export const CAREER_MAP_FIT_DESCRIPTIONS: Record<CareerMapFit, string> = {
  strong: "You've done most of this job under a different title.",
  good: "You've done the core of it. Two or three skills to add.",
  stretch: "Reachable, and worth it, but expect a longer runway.",
};

/** Hard limits on what a visitor can send. Enforced by the API and the UI. */
export const CAREER_MAP_INPUT_MIN_CHARS = 40;
export const CAREER_MAP_INPUT_MAX_CHARS = 20000;
/** Single-line inputs at or below this word count show an optional sharpen link after generating. */
export const CAREER_MAP_ONE_LINE_MAX_WORDS = 25;

export type CareerMapStarterChip = {
  id: string;
  label: string;
  prompt: string;
};

/** 1-tap starter descriptions for mobile visitors without a résumé on their clipboard. */
export const CAREER_MAP_STARTER_CHIPS: readonly CareerMapStarterChip[] = [
  {
    id: "ops-logistics",
    label: "Operations / Logistics",
    prompt: "Operations manager in logistics: team scheduling, vendor coordination, Excel tracking, and process improvements.",
  },
  {
    id: "project-program",
    label: "Project / Program Mgmt",
    prompt: "Project and program manager: cross-team launch planning, stakeholder updates, timelines, and blocker resolution.",
  },
  {
    id: "sales-cs",
    label: "Sales / Customer Success",
    prompt: "Account and customer success manager: client onboarding, renewal pipelines, escalations, and quarterly business reviews.",
  },
  {
    id: "marketing-comms",
    label: "Marketing / Comms",
    prompt: "Marketing and communications lead: campaign launches, lifecycle emails, copywriting, and audience growth reporting.",
  },
] as const;

/** Replaces empty or prior starter-chip drafts cleanly; appends when user already typed their own text. */
export function applyStarterChipPrompt(currentText: string, chipPrompt: string): string {
  const trimmed = currentText.trim();
  if (!trimmed || CAREER_MAP_STARTER_CHIPS.some((entry) => trimmed === entry.prompt.trim())) {
    return chipPrompt;
  }
  if (trimmed.includes(chipPrompt.trim())) return currentText;
  return `${trimmed}\n${chipPrompt}`;
}

function normalizeStarterText(text: string): string {
  return text.replace(/\s+/g, " ").trim().toLowerCase();
}

/**
 * True when the text is exactly one starter chip's sample description (after
 * collapsing whitespace and ignoring case), i.e. the visitor tapped a chip and
 * did not change it. Such a map is still made and still counted in our own
 * analytics (`starter_unchanged: true`), but it is not sent to the ad
 * platforms as a Lead: it says nothing about the visitor's own work.
 */
export function isUnchangedStarterText(text: string): boolean {
  const normalized = normalizeStarterText(text);
  if (!normalized) return false;
  return CAREER_MAP_STARTER_CHIPS.some((chip) => normalizeStarterText(chip.prompt) === normalized);
}

export const CAREER_MAP_FOLLOW_UP_QUESTIONS = [
  "What did you own week-to-week?",
  "What tool, workflow, or process did you improve or keep running?",
  "What is one concrete result or problem you solved that you are proud of?",
] as const;

/*
 * Length limits here are the hard ceilings the UI can lay out. The generation
 * prompt asks for noticeably shorter text (see JSON_SHAPE in
 * apps/web/lib/career-map/generate.ts), because models overshoot character
 * counts; a slightly long sentence should not fail a whole map.
 */
/** New maps accept live, offerable role-family ids only. Stored maps are never re-parsed, so old ids stay readable. */
const titleId = z.string().refine((value) => isCareerMapTitleIdAllowed(value), "UNKNOWN_TITLE_ID");
const trimmed = (min: number, max: number) => z.string().trim().min(min).max(max);

/**
 * How a role relates to the person's own title (build spec §2), set in code:
 *   same-title = the family that contains the title they hold now ("your title is still the title");
 *   new-title  = a family of kind "new" (a title that barely existed five years ago);
 *   adjacent   = everything else.
 */
export const CAREER_MAP_MOVE_TYPES = ["same-title", "adjacent", "new-title"] as const;
export type CareerMapMoveType = (typeof CAREER_MAP_MOVE_TYPES)[number];

export const CAREER_MAP_MOVE_TYPE_LABELS: Record<CareerMapMoveType, string> = {
  "same-title": "Same title, updated work",
  adjacent: "Adjacent move",
  "new-title": "New title",
};

/** The posted title a role card leads with (the family's headline or one of its posted-as strings). */
const postedTitle = trimmed(2, 90);

export const careerMapSearchQuerySchema = z.object({
  /** Clean suggested job-search query string (3-90 chars). Never claims scraped live openings. */
  query: trimmed(3, 90),
  /** Direct clickable LinkedIn Jobs search URL built from `query`. */
  linkedinUrl: z.string().url(),
  /** Direct clickable Indeed Jobs search URL built from `query`. */
  indeedUrl: z.string().url(),
});
export type CareerMapSearchQuery = z.infer<typeof careerMapSearchQuerySchema>;

export function buildLinkedInJobSearchUrl(query: string): string {
  return `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(query.trim())}`;
}

export function buildIndeedJobSearchUrl(query: string): string {
  return `https://www.indeed.com/jobs?q=${encodeURIComponent(query.trim())}`;
}

export function buildCareerMapSearchQuery(query: string): CareerMapSearchQuery {
  const cleaned = query.trim().replace(/\s+/g, " ");
  return {
    query: cleaned,
    linkedinUrl: buildLinkedInJobSearchUrl(cleaned),
    indeedUrl: buildIndeedJobSearchUrl(cleaned),
  };
}

export const careerMapTranslationSchema = z.object({
  /** What they did, in their own terms. Short, no invented numbers. */
  before: trimmed(4, 160),
  /** A verbatim quote from the input that backs `before`. Checked against the input text. */
  evidence: trimmed(4, 240),
  /**
   * The destination skill, as a gerund phrase ("Planning go-to-market launches").
   * Since 2026-12-10 it may not add a leadership/scale verb or an AI word the
   * evidence lacks. Older maps hold present-tense or AI-flavoured phrases.
   */
  now: trimmed(4, 90),
  /** One or two plain sentences on why the old work maps to the new skill. */
  explanation: trimmed(12, 420),
  /** Résumé updater (optional; absent on maps before 2026-12-10): what postings call this task now, from the chosen families' vocabulary. */
  postedAs: trimmed(3, 60).optional(),
  /**
   * Retired 2026-12-10: maps once carried the quoted line reworded in newer
   * vocabulary. Rewording old work for employers to read is misleading, so it
   * is no longer asked for, kept or shown. Stored maps may still hold it;
   * `withoutRewordedLines` drops it when they are read.
   */
  updatedBullet: z.undefined().optional(),
  /** Résumé updater: one tool or skill postings expect for this task, from the same vocabulary. An expectation, never a claim. */
  expectedTool: trimmed(2, 60).optional(),
});

export const careerMapSchema = z
  .object({
    person: z.object({
      displayName: trimmed(1, 80).nullable(),
      previousTitle: trimmed(2, 80),
      /** Label for the old line on the map, e.g. "Game Studio", "Agency", "Newsroom". */
      previousField: trimmed(2, 36),
      yearsExperience: trimmed(1, 24).nullable(),
    }),
    primary: z.object({
      titleId,
      fit: z.enum(CAREER_MAP_FITS),
      summary: trimmed(20, 480),
      /** Verbatim 3+ word lines/phrases (<= 240 chars) from the input that drove this role match. */
      whatCounted: z.array(trimmed(4, 240)).min(1).max(6),
      /** The posted title this card leads with (optional; maps before 2026-12-10 lack it). */
      postedTitle: postedTitle.optional(),
      /** Set in code (optional; maps before 2026-12-10 lack it). */
      moveType: z.enum(CAREER_MAP_MOVE_TYPES).optional(),
      /**
       * Model-written job-search queries: maps before 2026-12-10 only. New maps
       * never carry them; links are built in code (describeCareerMapRole).
       */
      searchQueries: z.array(careerMapSearchQuerySchema).min(2).max(3).optional(),
    }),
    alternates: z
      .array(
        z.object({
          titleId,
          fit: z.enum(CAREER_MAP_FITS).optional(),
          reason: trimmed(12, 400),
          /** Verbatim 3+ word lines/phrases (<= 240 chars) from the input that drove this role match. */
          whatCounted: z.array(trimmed(4, 240)).min(1).max(4),
          postedTitle: postedTitle.optional(),
          moveType: z.enum(CAREER_MAP_MOVE_TYPES).optional(),
          /** Maps before 2026-12-10 only (see primary.searchQueries). */
          searchQueries: z.array(careerMapSearchQuerySchema).min(2).max(3).optional(),
        }),
      )
      .length(3),
    translations: z.array(careerMapTranslationSchema).min(1).max(6),
    gaps: z.array(z.object({ gap: trimmed(8, 240), closeWith: trimmed(8, 320) })).min(2).max(4),
    proofPlan: z.object({
      site: z.object({ headline: trimmed(8, 140), summary: trimmed(12, 360) }),
      model: z.object({ name: trimmed(3, 40), sampleType: trimmed(3, 80), summary: trimmed(12, 360) }),
      buildLog: z.object({ firstPostTitle: trimmed(8, 160), summary: trimmed(12, 360) }),
    }),
    /**
     * Neighbouring old titles. No longer asked of the model or drawn on a
     * person's map (they read as the person's own history); kept so maps
     * stored before 2026-12-08 still parse. New maps carry an empty array.
     */
    neighbors: z.array(trimmed(2, 40)).max(3).default([]),
  })
  .superRefine((value, ctx) => {
    const ids = [value.primary.titleId, ...value.alternates.map((entry) => entry.titleId)];
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["alternates"], message: "DUPLICATE_TITLE_ID" });
    }
  });

/** Strict type guaranteed by `careerMapSchema` on every newly generated map. */
export type GeneratedCareerMap = z.infer<typeof careerMapSchema>;

/**
 * Runtime/display CareerMap type. New maps always satisfy `GeneratedCareerMap`
 * (4 roles, grounded `whatCounted` on every card, `postedTitle` and `moveType`
 * set in code); optional fields keep legacy stored maps (no whatCounted, model
 * search queries, retired title ids) backward-compatible in UI code.
 */
export type CareerMap = Omit<GeneratedCareerMap, "primary" | "alternates"> & {
  primary: Omit<GeneratedCareerMap["primary"], "whatCounted" | "searchQueries"> & {
    whatCounted?: string[];
    searchQueries?: CareerMapSearchQuery[];
  };
  alternates: Array<
    Omit<GeneratedCareerMap["alternates"][number], "whatCounted" | "searchQueries"> & {
      whatCounted?: string[];
      searchQueries?: CareerMapSearchQuery[];
    }
  >;
};
export type CareerMapTranslation = z.infer<typeof careerMapTranslationSchema>;

/**
 * A stored map without the retired `updatedBullet` field on its translations
 * (maps made before 2026-12-10 may have it). Returns the same object when there
 * is nothing to drop.
 */
export function withoutRewordedLines<T extends { translations?: unknown }>(map: T): T {
  if (!Array.isArray(map.translations) || !map.translations.some((row) => row && typeof row === "object" && "updatedBullet" in row)) return map;
  return {
    ...map,
    translations: map.translations.map((row) => {
      if (!row || typeof row !== "object" || !("updatedBullet" in row)) return row;
      const { updatedBullet: _dropped, ...rest } = row as Record<string, unknown>;
      return rest;
    }),
  };
}


// ---------------------------------------------------------------------------
// Role cards: one description per role, for new and old maps alike
// ---------------------------------------------------------------------------

/**
 * The posted title a card may lead with: the family's headline (while it is
 * the display headline, i.e. still has 25+ postings) or one of its posted-as
 * strings with 10+ postings. Anything else, including a missing value, becomes
 * the family's display headline. Case and spacing are folded; the catalog's
 * spelling is returned.
 */
export function resolveCareerMapPostedTitle(family: CareerRoleFamily, proposed: unknown): string {
  const display = displayHeadline(family) ?? family.headline;
  if (typeof proposed !== "string") return display;
  const key = proposed.replace(/\s+/g, " ").trim().toLowerCase();
  if (!key) return display;
  const allowed = postedTitles(family, { min: POSTED_AS_MIN_POSTINGS })
    .filter((entry) => !entry.isHeadline || entry.title === display)
    .map((entry) => entry.title);
  if (!allowed.includes(display)) allowed.unshift(display);
  return allowed.find((title) => title.toLowerCase() === key) ?? display;
}

/**
 * The move type, decided in code: same-title when the role's family is the
 * family of the person's own title, new-title only for families of kind "new",
 * adjacent otherwise.
 */
export function deriveCareerMapMoveType(family: Pick<CareerRoleFamily, "id" | "kind">, ownTitleFamilyId: string | null | undefined): CareerMapMoveType {
  if (ownTitleFamilyId && family.id === ownTitleFamilyId) return "same-title";
  return family.kind === "new" ? "new-title" : "adjacent";
}

/** The family the person's own title belongs to, or null ("Sr. Product Manager" -> product-manager). */
export function ownTitleFamilyId(previousTitle: unknown): string | null {
  if (typeof previousTitle !== "string") return null;
  return findFamilyByTitle(previousTitle)?.family.id ?? null;
}

export type CareerMapRoleSearchLinks = { title: string; links: JobSearchLinks };

export type CareerMapRoleDescription = {
  /** The id as stored on the map (may be a retired id). */
  titleId: string;
  /** The live family it resolves to. */
  familyId: string;
  /** The family's display title (display headline). */
  title: string;
  /** What the card leads with: the stored postedTitle when valid, else `title`. */
  postedTitle: string;
  /** Other posted strings with 10+ postings, with counts, most-posted first. Never includes `postedTitle`. */
  alsoPostedAs: Array<{ title: string; count: number }>;
  /** Posting count for `postedTitle`, with its date and honest label; null when there is no count. */
  count: { count: number; checkedAt: string; label: string } | null;
  kind: CareerFamilyKind;
  reach: CareerFamilyReach;
  /** One plain sentence for stretch/advanced families; null for open ones or when not authored yet. */
  barrier: string | null;
  /** Stored value when present; for old maps derived from `previousTitle` when given; else null. */
  moveType: CareerMapMoveType | null;
  moveTypeLabel: string | null;
  /** True when the stored id was retired and the card shows its replacement. */
  retired: boolean;
  /** The old coined title of a retired id. */
  legacyTitle: string | null;
  /** "Drawn with an older title list. 'X' is shown as 'Y', the title employers post." Null unless retired. */
  legacyNote: string | null;
  /** The headline has 25-99 postings: real but small. */
  thin: boolean;
  /** Exact-title searches for `postedTitle` and up to two more posted strings, built in code. */
  searchLinks: CareerMapRoleSearchLinks[];
  line: CareerMapLineId;
  blurb: string;
  careerPathId: string;
};

export function careerMapLegacyNote(legacyTitle: string, title: string): string {
  return `Drawn with an older title list. '${legacyTitle}' is shown as '${title}', the title employers post.`;
}

/**
 * Everything a role card needs, for one role of any map, old or new. Pure.
 * Unknown ids return null (the caller keeps today's behaviour for them).
 * Model-written `searchQueries` on old maps are ignored: links are rebuilt
 * from the posted title.
 */
export function describeCareerMapRole(
  role: { titleId: string; postedTitle?: string | null; moveType?: string | null },
  options: { previousTitle?: string | null } = {},
): CareerMapRoleDescription | null {
  if (!role || typeof role.titleId !== "string") return null;
  const resolved = resolveFamilyId(role.titleId);
  if (!resolved) return null;
  const family = resolved.family;
  const title = displayHeadline(family) ?? family.headline;
  const posted = resolveCareerMapPostedTitle(family, role.postedTitle);
  const others = postedTitles(family, { min: POSTED_AS_MIN_POSTINGS }).filter((entry) => entry.title !== posted);
  const formatted = formatPostingCount(posted);
  const storedMove = CAREER_MAP_MOVE_TYPES.find((value) => value === role.moveType) ?? null;
  const moveType =
    storedMove ?? (typeof options.previousTitle === "string" && options.previousTitle.trim() ? deriveCareerMapMoveType(family, ownTitleFamilyId(options.previousTitle)) : null);
  const legacyTitle = resolved.retired ? (resolved.legacyTitle ?? getLegacyCareerMapTitle(role.titleId)?.title ?? null) : null;
  const searchTitles = [posted, ...others.map((entry) => entry.title)].slice(0, 3);
  return {
    titleId: role.titleId,
    familyId: family.id,
    title,
    postedTitle: posted,
    alsoPostedAs: others.map((entry) => ({ title: entry.title, count: entry.count })),
    count: formatted ? { count: formatted.count, checkedAt: formatted.checkedAt, label: formatted.label } : null,
    kind: family.kind,
    reach: family.reach,
    barrier: family.reach !== "open" && family.barrier ? family.barrier : null,
    moveType,
    moveTypeLabel: moveType ? CAREER_MAP_MOVE_TYPE_LABELS[moveType] : null,
    retired: resolved.retired,
    legacyTitle,
    legacyNote: legacyTitle && legacyTitle !== posted ? careerMapLegacyNote(legacyTitle, posted) : null,
    thin: isThin(family),
    searchLinks: searchTitles.map((searchTitle) => ({ title: searchTitle, links: buildJobSearchLinks(searchTitle) })),
    line: family.line,
    blurb: family.blurb,
    careerPathId: family.careerPathId,
  };
}

/**
 * All four role cards of a map. The primary is null when its id is unknown;
 * unknown alternates are left out (today's behaviour). `previousTitle` from the
 * map fills in the move type of maps drawn before it was stored.
 */
export function describeCareerMapRoles(map: Pick<CareerMap, "person" | "primary" | "alternates">): {
  primary: CareerMapRoleDescription | null;
  alternates: CareerMapRoleDescription[];
} {
  const options = { previousTitle: map.person?.previousTitle ?? null };
  return {
    primary: describeCareerMapRole(map.primary, options),
    alternates: (map.alternates ?? [])
      .map((entry) => describeCareerMapRole(entry, options))
      .filter((entry): entry is CareerMapRoleDescription => entry !== null),
  };
}

export type CareerMapSource = "paste" | "upload" | "describe";
export type CareerMapStatus = "generating" | "completed" | "failed";

/** One stored map. `map` is null until generation completes. */
export type CareerMapRecord = {
  id: string;
  token: string;
  /** SHA-256 hash of the separate HttpOnly `mast_cm_owner` cookie key. Never exposed publicly. */
  ownerKeyHash?: string | null;
  status: CareerMapStatus;
  source: CareerMapSource;
  inputText: string;
  map: CareerMap | null;
  model: string | null;
  failureReason: string | null;
  email: string | null;
  emailCapturedAt: string | null;
  mapEmailSentAt: string | null;
  learnerProfileId: string | null;
  linkedAt: string | null;
  visitorId: string | null;
  ipHash: string | null;
  createdAt: string;
  updatedAt: string;
};

/** What the public result page and GET /api/career-map/[token] expose. Never includes inputText, email, ipHash or ownerKeyHash. */
export type CareerMapView = {
  token: string;
  status: CareerMapStatus;
  map: CareerMap | null;
  createdAt: string;
  hasEmail: boolean;
  linked: boolean;
};

export function toCareerMapView(record: CareerMapRecord): CareerMapView {
  return {
    token: record.token,
    status: record.status,
    map: record.map,
    createdAt: record.createdAt,
    hasEmail: Boolean(record.email),
    linked: Boolean(record.learnerProfileId),
  };
}

/**
 * The general proof plan shown to anyone but the map's owner, in place of the
 * person's own plan (whose headline, model name, sample type and first post
 * name their old field and role). It describes the three tools, not the
 * person. The /map/[token] page and GET /api/career-map/[token] both use it,
 * so they agree; the shape matches `CareerMap["proofPlan"]`.
 */
export const CAREER_MAP_VISITOR_PROOF_PLAN: CareerMap["proofPlan"] = {
  site: {
    headline: "A site of your own, with a working live proof tool",
    summary:
      "A public site with your new title, what you built, the skills you have had checked and your build log, at yourname.myaiskilltutor.app.",
  },
  model: {
    name: "A voice model",
    sampleType: "own writing",
    summary:
      "Paste 10 or more samples of writing from your work. It learns your voice, and visitors can try it on your site next to the untuned model.",
  },
  buildLog: {
    firstPostTitle: "A build log that shows the work",
    summary:
      "Short posts about what you built each week: the prompt, the setup, what broke. Your tutor drafts from your notes; you publish and share.",
  },
};

/**
 * The map as anyone but its owner may read it: the person's previous title,
 * previous field, the "then → posted as" translation rows and the neighbouring
 * old titles are private, so they come back empty, and the proof plan is the
 * general `CAREER_MAP_VISITOR_PROOF_PLAN`. Everything else (status, token,
 * roles, gaps) is unchanged, and the shape keeps its types.
 */
export function toCareerMapVisitorMap(map: CareerMap): CareerMap {
  return {
    ...map,
    person: { ...map.person, previousTitle: "", previousField: "" },
    translations: [],
    proofPlan: {
      site: { ...CAREER_MAP_VISITOR_PROOF_PLAN.site },
      model: { ...CAREER_MAP_VISITOR_PROOF_PLAN.model },
      buildLog: { ...CAREER_MAP_VISITOR_PROOF_PLAN.buildLog },
    },
    neighbors: [],
  };
}

/** `toCareerMapView` for a visitor (not the map's owner): see `toCareerMapVisitorMap`. */
export function toCareerMapVisitorView(record: CareerMapRecord): CareerMapView {
  const view = toCareerMapView(record);
  return { ...view, map: view.map ? toCareerMapVisitorMap(view.map) : null };
}

/**
 * Normalises text for the grounding check: lower case, straight quotes,
 * collapsed whitespace. A translation is grounded when its normalised
 * `evidence` is a substring of the normalised input.
 */
export function normalizeForGrounding(text: string): string {
  return text
    .toLowerCase()
    .replace(/[‘’‚‛]/g, "'")
    .replace(/[“”„‟]/g, '"')
    .replace(/[‐-―]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

export function isEvidenceGrounded(evidence: string, inputText: string): boolean {
  const needle = normalizeForGrounding(evidence).replace(/^["'\s.…]+|["'\s.…]+$/g, "");
  if (needle.length < 4) return false;
  return normalizeForGrounding(inputText).includes(needle);
}

/**
 * True when the visitor submitted a single brief line of <= 25 words
 * (for example "Detection & Investigative Analyst Sr., currently Security Professional")
 * rather than a multi-line résumé or fuller job description.
 */
export function isShortOneLineCareerMapInput(inputText: string): boolean {
  const lines = inputText
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length !== 1) return false;
  const words = lines[0].split(/\s+/).filter(Boolean);
  return words.length <= CAREER_MAP_ONE_LINE_MAX_WORDS;
}

/** The example used on the landing page, in tests and in the launch film. Fictional person and studio. */
export const EXAMPLE_CAREER_MAP_INPUT = [
  "Maya Ortiz",
  "Senior Marketing Manager",
  "Austin, TX",
  "",
  "Experience",
  "Kiteborne Games, 2018 - 2025",
  "Senior Marketing Manager, games publishing",
  "- Planned 4 global game launches",
  "- Wrote player emails to 12M players",
  "- Grew a 90k-member Discord community",
  "- Ran paid campaigns on 6 ad networks",
  "",
  "Skills",
  "Launch planning, Lifecycle email, Community, Paid acquisition",
].join("\n");

/**
 * Maya's map (2026-12-11, real titles). Her top match is Product Marketing
 * Manager, the posted title whose catalog family lists Marketing Manager as a
 * background, so the sample shows a different title the catalog backs for her
 * work. Her own title (Marketing Manager) stays on the map as one alternate,
 * "same title, updated work", because the engine keeps the own-title family on
 * every map. The other alternates are real posted titles her lines lean on. No
 * translation adds an AI word or a leadership verb her line does not have. The
 * first row's vocabulary fields (postedAs, expectedTool) are copied from
 * product-marketing-manager's authored taskVocabulary and pass
 * guardResumeUpdate and the engine's checks; a unit test re-checks them, so a
 * vocabulary edit that drops them fails loudly instead of showing stale words.
 */
export const EXAMPLE_CAREER_MAP: GeneratedCareerMap = {
  person: { displayName: "Maya Ortiz", previousTitle: "Senior Marketing Manager", previousField: "Game Studio", yearsExperience: "7 years" },
  primary: {
    titleId: "product-marketing-manager",
    fit: "strong",
    summary: "Employers post this job for marketing managers who run launches. Your launch planning and player email work are the core of it: positioning, messaging and the launch plan for each release.",
    whatCounted: ["Planned 4 global game launches", "Wrote player emails to 12M players"],
    postedTitle: "Product Marketing Manager",
    moveType: "adjacent",
  },
  alternates: [
    {
      titleId: "marketing-operations-manager",
      fit: "strong",
      reason: "Fits if you would rather own retention and email than the whole launch. Leans hardest on your player-email work.",
      whatCounted: ["Wrote player emails to 12M players"],
      postedTitle: "Lifecycle Marketing Manager",
      moveType: "adjacent",
    },
    {
      titleId: "marketing-manager",
      fit: "good",
      reason: "Your own title is still posted. Fits if you want to stay in the same job; what changed is the tooling postings now expect around it.",
      whatCounted: ["Ran paid campaigns on 6 ad networks"],
      postedTitle: "Marketing Manager",
      moveType: "same-title",
    },
    {
      titleId: "digital-marketing-manager",
      fit: "good",
      reason: "Fits if paid acquisition is the part you want more of. Leans on your campaigns across ad networks.",
      whatCounted: ["Ran paid campaigns on 6 ad networks"],
      postedTitle: "Performance Marketing Manager",
      moveType: "adjacent",
    },
  ],
  translations: [
    {
      before: "Planned 4 global game launches",
      evidence: "Planned 4 global game launches",
      now: "Planning go-to-market launches",
      explanation: "A launch plan is a sequence of briefs, assets and approvals. Postings now call that go-to-market planning, and it is the core of the job you are moving into.",
      postedAs: "go-to-market launch planning",
      expectedTool: "Asana",
    },
    {
      before: "Wrote player emails to 12M players",
      evidence: "Wrote player emails to 12M players",
      now: "Writing lifecycle email programs",
      explanation: "Postings group player emails under lifecycle marketing: the messages a customer gets from sign-up to renewal. Your writing is the groundwork for it.",
      postedAs: "email campaign execution",
      expectedTool: "HubSpot",
    },
    {
      before: "Grew a 90k-member Discord community",
      evidence: "Grew a 90k-member Discord community",
      now: "Growing community and social channels",
      explanation: "Moderation rules, FAQs and escalation paths are what community and social roles are measured on. Your Discord work carries over.",
    },
    {
      before: "Ran paid campaigns on 6 ad networks",
      evidence: "Ran paid campaigns on 6 ad networks",
      now: "Running paid media across channels",
      explanation: "Running campaigns on several networks is the daily work of performance marketing. Your campaign work is the groundwork for it.",
    },
  ],
  gaps: [
    { gap: "Lifecycle work in a marketing automation platform, shown somewhere a stranger can open", closeWith: "Rebuild one player email flow as a documented automation and write up how it works." },
    { gap: "A way to show results by channel: one campaign report a hiring manager can read in a minute", closeWith: "Publish a one-page readout of a past launch: goal, channels, what you would change." },
    { gap: "Anything public. Nothing in your résumé links to work a stranger can open.", closeWith: "Publish your site and your first build log post." },
  ],
  proofPlan: {
    site: { headline: "Product marketing manager for game launches", summary: "A public page with your title, the things you build and room for your first project." },
    model: { name: "maya-voice", sampleType: "launch emails", summary: "Paste 10 or more emails you wrote. Visitors compare it with the untuned model on your page." },
    buildLog: { firstPostTitle: "I rebuilt our launch email flow as one documented automation", summary: "Your first post: the brief, the flow and what broke. This is the lifecycle gap, closed in public." },
  },
  neighbors: ["Community Manager", "Producer", "QA Tester"],
};

/** httpOnly cookie that remembers the visitor's latest map token so it can be linked after sign-up. */
export const CAREER_MAP_COOKIE_NAME = "mast_cm";

/** Separate httpOnly cookie holding the random owner key required to delete or save email on a map. */
export const CAREER_MAP_OWNER_COOKIE_NAME = "mast_cm_owner";
