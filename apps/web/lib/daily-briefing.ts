import "server-only";

import {
  CAREER_PATH_CATEGORIES,
  buildBriefing,
  buildBriefingsForPaths,
  getBriefingCategory,
  getCareerPathCategory,
  matchPhrases,
  type BriefingStory,
  type DailyBriefing,
} from "@aitutor/daily-content";
import { resolveOpenAiFastModel } from "@aitutor/shared";
import {
  getDailyBriefing,
  getLatestDailyBriefing,
  listLatestMapPrimaryTitleIds,
  persistDailyBriefing,
  todayBriefingDate,
  type DailyBriefingRecord,
} from "@/lib/daily-briefing-store";
import { getLatestCareerMapForProfile } from "@/lib/career-map/store";
import {
  fieldKeysForTitleIds,
  resolveLearnerNewsTarget,
  type LearnerNewsTarget,
} from "@/lib/career-catalog/learner-field";
import { feedBriefingsToMdd } from "@/lib/mdd-briefing-feed";

/**
 * Daily landscape briefing service (rebuild Phase 3.1/3.2; re-keyed by field
 * 2026-12-10, build spec §7).
 *
 * The dashboard's daily AI news reads today's briefing for the learner's
 * briefing key from the store (generated on demand on a cache miss) — real
 * fetched stories with citation URLs, guardrail-validated, never fabricated.
 * The key is the field of the learner's latest Career Map, else the learning
 * path on their profile, else the general "AI and work" briefing
 * (lib/career-catalog/learner-field.ts).
 */

/**
 * Learning-path default for the daily re-scoring pass and the weekly email
 * (daily-action.ts, weekly-report.ts), which work on path briefings. The news
 * feed does NOT use this default: it resolves a learner target instead.
 */
const DEFAULT_BRIEFING_PATH = "product-management";

export function resolveBriefingPathId(candidates: Array<string | null | undefined>): string {
  for (const candidate of candidates) {
    if (candidate && getCareerPathCategory(candidate)) return candidate;
  }
  return DEFAULT_BRIEFING_PATH;
}

type BriefingBuildFn = (careerPathId: string, now: Date) => Promise<DailyBriefing>;

/** `deadlineAt` (epoch ms): past it, stories keep the feed text instead of a summary. */
function defaultBriefingBuild(deadlineAt?: number): BriefingBuildFn {
  return (careerPathId: string, at: Date) => buildBriefing({ careerPathId, now: at, deadlineAt });
}

/**
 * The model that wrote the briefing's summaries (daily_briefings.model), as
 * the engine recorded it. Null when no summary was rewritten: the stories
 * are the feeds' own text. Briefings built before the engine recorded it
 * fall back to the background model when a key is set.
 */
function briefingModel(briefing: DailyBriefing): string | null {
  if (briefing.summaryModel !== undefined) return briefing.summaryModel;
  return process.env.OPENAI_API_KEY?.trim() ? resolveOpenAiFastModel() : null;
}

export async function getOrGenerateDailyBriefing(input: {
  careerPathId: string;
  now?: Date;
  /** Injectable for tests; defaults to the real engine (network fetch). */
  build?: BriefingBuildFn;
  /** The request's deadline (epoch ms) for the summary calls; see aiDeadlineFor. */
  deadlineAt?: number;
}): Promise<DailyBriefingRecord> {
  const now = input.now ?? new Date();
  const briefingDate = todayBriefingDate(now);

  const cached = await getDailyBriefing({ careerPathId: input.careerPathId, briefingDate });
  if (cached) return cached;

  const build = input.build ?? defaultBriefingBuild(input.deadlineAt);
  const briefing = await build(input.careerPathId, now);

  return persistDailyBriefing({
    careerPathId: input.careerPathId,
    briefingDate,
    briefing,
    model: briefingModel(briefing),
  });
}

// --- serving chain (live E2E finding #1, 2026-07-07) ---------------------------
//
// Root cause of the "global_cache" regression: briefings are keyed by UTC
// calendar date, so just past UTC midnight (e.g. ~9pm CT) the exact-match
// lookup for "today" misses even though yesterday's perfectly good briefing
// exists — and the caller then fell back to legacy global stories. Serving
// order is now: today's row → latest row (with a background regeneration when
// it is stale >24h) → blocking on-demand generation only when the path has no
// rows at all.

const STALE_BRIEFING_MS = 24 * 60 * 60 * 1000;

/** In-flight background regenerations keyed by `${path}:${date}` (idempotent). */
const backgroundBriefingBuilds = new Map<string, Promise<void>>();

/** Test hook: awaits all in-flight background regenerations. Never rejects. */
export async function waitForBackgroundBriefingBuilds(): Promise<void> {
  await Promise.all(Array.from(backgroundBriefingBuilds.values()));
}

function briefingIsStale(record: DailyBriefingRecord, now: Date): boolean {
  const createdAtMs = Date.parse(record.createdAt);
  if (Number.isFinite(createdAtMs) && now.getTime() - createdAtMs > STALE_BRIEFING_MS) {
    return true;
  }
  // Date heuristic: a row 2+ calendar days behind is always >24h old.
  const yesterday = todayBriefingDate(new Date(now.getTime() - STALE_BRIEFING_MS));
  return record.briefingDate < yesterday;
}

function triggerBackgroundBriefingRefresh(input: {
  careerPathId: string;
  briefingDate: string;
  now: Date;
  build: BriefingBuildFn;
}): void {
  const key = `${input.careerPathId}:${input.briefingDate}`;
  if (backgroundBriefingBuilds.has(key)) return;
  const task = (async () => {
    try {
      const briefing = await input.build(input.careerPathId, input.now);
      await persistDailyBriefing({
        careerPathId: input.careerPathId,
        briefingDate: input.briefingDate,
        briefing,
        model: briefingModel(briefing),
      });
    } catch (error) {
      // Background refresh is best-effort: the caller already served the
      // latest stored briefing; the daily cron remains the durable refresher.
      console.warn(
        `[daily-briefing] background refresh failed for ${key}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    } finally {
      backgroundBriefingBuilds.delete(key);
    }
  })();
  backgroundBriefingBuilds.set(key, task);
}

/**
 * Resolve the briefing to serve right now: today's row → latest row →
 * blocking on-demand generation (only when the path has no rows at all).
 * Serving a non-today row that is stale >24h kicks a background regeneration
 * of today's briefing without blocking the response.
 */
export async function resolveServableDailyBriefing(input: {
  careerPathId: string;
  now?: Date;
  build?: BriefingBuildFn;
}): Promise<{ record: DailyBriefingRecord; isToday: boolean }> {
  const now = input.now ?? new Date();
  const briefingDate = todayBriefingDate(now);
  const build = input.build ?? defaultBriefingBuild();

  const today = await getDailyBriefing({ careerPathId: input.careerPathId, briefingDate });
  if (today) return { record: today, isToday: true };

  const latest = await getLatestDailyBriefing({ careerPathId: input.careerPathId });
  if (latest) {
    if (briefingIsStale(latest, now)) {
      triggerBackgroundBriefingRefresh({ careerPathId: input.careerPathId, briefingDate, now, build });
    }
    return { record: latest, isToday: latest.briefingDate === briefingDate };
  }

  const briefing = await build(input.careerPathId, now);
  const record = await persistDailyBriefing({
    careerPathId: input.careerPathId,
    briefingDate,
    briefing,
    model: briefingModel(briefing),
  });
  return { record, isToday: true };
}

/**
 * Daily cron refresh: build today's briefing for every learning path plus
 * every field that at least one learner's latest Career Map falls in (one
 * career_maps query), from a SINGLE feed-fetch pass, and persist them. Other
 * fields and the general briefing are built on demand at first read. Per-key
 * failures are isolated and reported, never swallowed.
 */
export async function refreshAllDailyBriefings(options: {
  now?: Date;
  /** Injectable for tests; defaults to one career_maps query. */
  listMapTitleIds?: () => Promise<string[]>;
  /** Injectable for tests; defaults to the real engine (one fetch pass). */
  buildMany?: typeof buildBriefingsForPaths;
  /** The request's deadline (epoch ms) for the summary calls; see aiDeadlineFor. */
  deadlineAt?: number;
} = {}): Promise<{
  refreshed: string[];
  failures: Array<{ careerPathId: string; error: string }>;
  feedsOk: number;
  feedsFail: number;
  fieldKeys: string[];
}> {
  const now = options.now ?? new Date();
  const briefingDate = todayBriefingDate(now);
  const pathIds = CAREER_PATH_CATEGORIES.map((category) => category.id);

  let fieldKeys: string[] = [];
  const keyFailures: Array<{ careerPathId: string; error: string }> = [];
  try {
    fieldKeys = fieldKeysForTitleIds(await (options.listMapTitleIds ?? listLatestMapPrimaryTitleIds)());
  } catch (error) {
    // Path briefings still refresh; field briefings fall back to on-demand builds.
    keyFailures.push({
      careerPathId: "field:*",
      error: error instanceof Error ? error.message : String(error),
    });
  }

  const buildMany = options.buildMany ?? buildBriefingsForPaths;
  const { briefings, failures, stats } = await buildMany([...pathIds, ...fieldKeys], { now, deadlineAt: options.deadlineAt });

  const refreshed: string[] = [];
  const persistFailures: Array<{ careerPathId: string; error: string }> = [];
  for (const briefing of briefings) {
    try {
      await persistDailyBriefing({
        careerPathId: briefing.careerPathId,
        briefingDate,
        briefing,
        model: briefingModel(briefing),
      });
      refreshed.push(briefing.careerPathId);
    } catch (error) {
      persistFailures.push({
        careerPathId: briefing.careerPathId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  // Approved decision I: mirror the successfully-persisted briefings into
  // MDD's Supabase so its career hubs' "latest briefing" stays fresh.
  // Best-effort and fully isolated — an MDD failure NEVER fails the MAST
  // refresh; missing MDD envs skip with one log line.
  try {
    // MDD only knows learning paths; field briefings stay in MAST.
    const persisted = briefings.filter(
      (briefing) => refreshed.includes(briefing.careerPathId) && getCareerPathCategory(briefing.careerPathId),
    );
    const mddResult = await feedBriefingsToMdd(persisted);
    if (mddResult.skipped) {
      console.log(`[mdd-feed] skipped: ${mddResult.reason}`);
    } else {
      console.log(
        `[mdd-feed] wrote ${mddResult.written.length} MDD career briefings` +
          (mddResult.failures.length ? ` (${mddResult.failures.length} failures)` : ""),
      );
      for (const failure of mddResult.failures) {
        console.warn(`[mdd-feed] ${failure.careerId} failed: ${failure.error}`);
      }
    }
  } catch (error) {
    console.warn("[mdd-feed] feed failed", error instanceof Error ? error.message : "unknown");
  }

  return {
    refreshed,
    failures: [...keyFailures, ...failures, ...persistFailures],
    feedsOk: stats.ok,
    feedsFail: stats.fail,
    fieldKeys,
  };
}

// --- dashboard news mapping ----------------------------------------------------

export type BriefingNewsStory = {
  title: string;
  url: string;
  summary: string;
  category: "capabilities" | "tools" | "job_displacement" | "policy" | "workflow";
  /**
   * The briefing phrases this story matched when it was selected. This is the
   * only relevance signal shown ("Matched: prior authorization"); there is no
   * relevance percentage.
   */
  matchedPhrases: string[];
  whyRelevant: string;
  recommendedAction: string;
  impact: "high" | "medium" | "low";
  source: string | null;
  publishedAt: string;
};

function storyPublishedAt(story: BriefingStory, fallbackIso: string): string {
  if (story.published) {
    const parsed = Date.parse(story.published);
    if (!Number.isNaN(parsed)) return new Date(parsed).toISOString();
  }
  return fallbackIso;
}

/**
 * The phrases a story matched. Briefings built since 2026-12-10 store them per
 * story; for older rows they are recomputed with the same whole-phrase
 * matcher against the category's phrases (the selection signal of today's
 * engine), which may honestly come back empty.
 */
function storyMatchedPhrases(story: BriefingStory, phrases: readonly string[]): string[] {
  if (Array.isArray(story.matchedPhrases)) return story.matchedPhrases.filter((entry) => typeof entry === "string");
  return matchPhrases(`${story.headline}\n${story.summary}`, phrases);
}

export function formatMatchedPhrases(phrases: readonly string[], max = 3): string {
  return phrases.length ? `Matched: ${phrases.slice(0, max).join(", ")}` : "";
}

function toStory(
  story: BriefingStory,
  input: { isTop: boolean; rank: number; fallbackIso: string; phrases: readonly string[] },
): BriefingNewsStory {
  // whyRelevant/recommendedAction are per-story and derived ONLY from real
  // signals: the phrases the story matched and the persisted cross-feed
  // trending count. No invented facts, names, URLs or scores.
  const matchedPhrases = storyMatchedPhrases(story, input.phrases);
  const trendingFeeds = Math.max(1, Math.round(story.trendingScore ?? 1));
  const whyParts: string[] = [];
  const matchedLine = formatMatchedPhrases(matchedPhrases);
  if (matchedLine) whyParts.push(`${matchedLine}.`);
  if (trendingFeeds > 1) whyParts.push(`${trendingFeeds} news feeds ran it today.`);

  const sourceName = story.source ? `the ${story.source} piece` : "it";
  const actionVariants = [
    `Read ${sourceName} and write down one task in your work it could change.`,
    `Skim ${sourceName} and decide whether it affects a tool or step you use this week.`,
    `Read ${sourceName} and note one question it raises for your team.`,
  ];
  const recommendedAction = actionVariants[input.rank % actionVariants.length];

  return {
    title: story.headline,
    url: story.url,
    summary: story.summary || `Reported by ${story.source}.`,
    category: "workflow",
    matchedPhrases,
    whyRelevant: whyParts.join(" "),
    recommendedAction,
    impact: input.isTop ? "high" : "medium",
    source: story.source || null,
    publishedAt: storyPublishedAt(story, input.fallbackIso),
  };
}

/**
 * Map a validated briefing to the dashboard's personalized-news story shape.
 * Every URL comes from the briefing (guardrail-validated fetched set).
 */
export function briefingToNewsStories(briefing: DailyBriefing, maxStories: number): BriefingNewsStory[] {
  const fallbackIso = `${briefing.date}T00:00:00.000Z`;
  const phrases = getBriefingCategory(briefing.careerPathId)?.phrases ?? [];
  const stories: BriefingNewsStory[] = [];
  if (briefing.topStory) {
    stories.push(toStory(briefing.topStory, { isTop: true, rank: 0, fallbackIso, phrases }));
  }
  for (const [index, hit] of briefing.quickHits.entries()) {
    stories.push(toStory(hit, { isTop: false, rank: index + 1, fallbackIso, phrases }));
  }
  return stories.slice(0, Math.max(1, maxStories));
}

/** The header shown above the briefing, and the target it was built for. */
export type BriefingFor = {
  key: string;
  basis: LearnerNewsTarget["basis"];
  fieldId: string | null;
  fieldLabel: string | null;
  mapTitle: string | null;
  headline: string;
  changeHref: string;
  changeLabel: string;
  /** Plain note when fewer stories matched than a full briefing holds; else null. */
  shortNote: string | null;
};

/** Plain note for a short briefing, or null when it is full (or an old row without counts). */
export function shortBriefingNote(briefing: DailyBriefing, shownCount: number, topicLabel: string): string | null {
  const target = briefing.storyTarget;
  const matched = briefing.matchedStoryCount;
  if (typeof target !== "number" || typeof matched !== "number" || matched >= target) return null;
  const count = Math.min(shownCount, matched);
  return `Only ${count} ${count === 1 ? "story" : "stories"} today matched ${topicLabel} topics. We left the rest out rather than show unrelated news.`;
}

function briefingFor(target: LearnerNewsTarget, briefing: DailyBriefing, shownCount: number): BriefingFor {
  const topicLabel = target.fieldLabel ?? target.pathName ?? "AI and work";
  return {
    key: target.key,
    basis: target.basis,
    fieldId: target.fieldId,
    fieldLabel: target.fieldLabel,
    mapTitle: target.mapTitle,
    headline: target.headline,
    changeHref: target.changeHref,
    changeLabel: target.changeLabel,
    shortNote: shortBriefingNote(briefing, shownCount, topicLabel),
  };
}

function selectionRationale(target: LearnerNewsTarget, categoryName: string): string {
  const topic = target.basis === "general" ? "general AI and work" : categoryName;
  return (
    `A story is kept only when its title or summary contains one of the ${topic} phrases from our role catalog, ` +
    "as a whole phrase; stories with no match are left out. Kept stories are ordered by how many phrases they match, " +
    "how many feeds ran them, the type of source and how recent they are. Every link comes from a feed we fetched."
  );
}

export type BriefingNewsResult =
  | {
      ok: true;
      source: "briefing" | "briefing_stale";
      careerPathId: string;
      briefingDate: string;
      focusSummary: string;
      selectionRationale: string;
      briefingFor: BriefingFor;
      stories: BriefingNewsStory[];
    }
  | { ok: false; errorCode: string };

/**
 * Serve the briefing for a resolved learner target via the chain today's row
 * → latest row → on-demand generation, and return grounded stories. A
 * non-today row is served immediately (source `briefing_stale`). Failure is
 * explicit — there is NO fabricated-story fallback.
 */
export async function briefingNewsForTarget(input: {
  target: LearnerNewsTarget;
  maxStories: number;
  now?: Date;
  build?: (careerPathId: string, now: Date) => Promise<DailyBriefing>;
}): Promise<BriefingNewsResult> {
  const { target } = input;
  try {
    const { record, isToday } = await resolveServableDailyBriefing({
      careerPathId: target.key,
      now: input.now,
      build: input.build,
    });
    const stories = briefingToNewsStories(record.briefing, input.maxStories);
    if (!stories.length) {
      return { ok: false, errorCode: "BRIEFING_EMPTY" };
    }
    const name = record.briefing.careerPathName;
    const when = isToday ? "Today's" : `The latest (${record.briefingDate})`;
    return {
      ok: true,
      source: isToday ? "briefing" : "briefing_stale",
      careerPathId: target.key,
      briefingDate: record.briefingDate,
      focusSummary: `${when} briefing for ${name}: ${stories.length} ${
        stories.length === 1 ? "story" : "stories"
      } that mention ${name} topics, picked from ${record.briefing.fetchedCount} stories across ${record.briefing.feedsOk} live feeds.`,
      selectionRationale: selectionRationale(target, name),
      briefingFor: briefingFor(target, record.briefing, stories.length),
      stories,
    };
  } catch (error) {
    return {
      ok: false,
      errorCode: error instanceof Error ? error.message.slice(0, 120) : "BRIEFING_FAILED",
    };
  }
}

/**
 * Learning-path entry point (kept for callers and tests that key by path):
 * resolves the first valid path id, else the general briefing — never a
 * silent product-management default.
 */
export async function briefingNewsForPath(input: {
  careerPathId: string | null | undefined;
  recommendedPathIds?: string[];
  maxStories: number;
  now?: Date;
  build?: (careerPathId: string, now: Date) => Promise<DailyBriefing>;
}): Promise<BriefingNewsResult> {
  const target = resolveLearnerNewsTarget({
    pathIds: [input.careerPathId, ...(input.recommendedPathIds ?? [])],
  });
  return briefingNewsForTarget({ target, maxStories: input.maxStories, now: input.now, build: input.build });
}

/**
 * The learner's news target: their latest Career Map's field, else their
 * profile path(s), else general. A map read failure is isolated (logged) and
 * falls through to the path, so news never breaks on the map store.
 */
export async function loadLearnerNewsTarget(input: {
  learnerProfileId: string;
  pathIds: Array<string | null | undefined>;
}): Promise<LearnerNewsTarget> {
  let mapPrimaryTitleId: string | null = null;
  let mapPostedTitle: string | null = null;
  try {
    const record = await getLatestCareerMapForProfile(input.learnerProfileId);
    const map = record?.status === "completed" ? record.map : null;
    if (map?.primary?.titleId) {
      mapPrimaryTitleId = map.primary.titleId;
      mapPostedTitle = typeof map.primary.postedTitle === "string" ? map.primary.postedTitle : null;
    }
  } catch (error) {
    console.warn(
      `[daily-briefing] career map read failed: ${error instanceof Error ? error.message.slice(0, 120) : "unknown"}`,
    );
  }
  return resolveLearnerNewsTarget({ mapPrimaryTitleId, mapPostedTitle, pathIds: input.pathIds });
}

/** The general "AI and work" target, used as the plainly-labelled fallback. */
export function generalNewsTarget(): LearnerNewsTarget {
  return resolveLearnerNewsTarget({});
}
