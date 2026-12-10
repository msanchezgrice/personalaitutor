import type { FeedTier } from "./feeds";

/** A fetched, canonicalized feed item — the atom the whole pipeline works on. */
export type FeedItem = {
  /** Canonical URL (tracking params stripped, redirects unwrapped). */
  url: string;
  originalUrl: string;
  title: string;
  summary: string;
  source: string;
  tier: FeedTier;
  /** Raw published timestamp string (ISO8601 or RFC822), may be "". */
  published: string;
  contentHash: string;
  /** How many distinct feeds carried this story (set by dedupe). */
  trendingScore?: number;
};

export type RankedFeedItem = FeedItem & {
  score: number;
  /** Number of distinct briefing phrases the item matched (always >= 1 after ranking). */
  overlap: number;
  /** The briefing phrases found in the item's original feed title/summary. */
  matchedPhrases: string[];
};

export type FetchStats = {
  ok: number;
  fail: number;
  totalFeeds: number;
  totalItems: number;
  failures: Array<{ source: string; url: string; error: string }>;
};

export type BriefingStory = {
  headline: string;
  summary: string;
  source: string;
  url: string;
  published: string;
  trendingScore: number;
  /**
   * The briefing phrases the source item matched when it was selected
   * (absent on briefings stored before 2026-12-10).
   */
  matchedPhrases?: string[];
};

export type BriefingSource = {
  name: string;
  url: string;
};

export type DailyBriefing = {
  careerPathId: string;
  careerPathName: string;
  /** ISO date (yyyy-mm-dd) the briefing was built for. */
  date: string;
  dayOfWeek: number;
  dowTheme: string;
  dowBlurb: string;
  topStory: BriefingStory | null;
  quickHits: BriefingStory[];
  sources: BriefingSource[];
  /**
   * Curation-only blocks we cannot honestly derive from RSS: always null.
   * NEVER fabricated (ported behavior from MDD's build_briefing).
   */
  toolOfTheDay: null;
  byTheNumbers: null;
  fetchedCount: number;
  feedsOk: number;
  feedsFail: number;
  validated: boolean;
  /** "path" | "field" | "general" (absent on briefings stored before 2026-12-10). */
  categoryKind?: "path" | "field" | "general";
  /** How many stories a full briefing has (top story + quick hits). */
  storyTarget?: number;
  /** How many fetched stories matched at least one phrase. Fewer than storyTarget = a short briefing. */
  matchedStoryCount?: number;
  /**
   * The model that wrote the story summaries, or null when none was rewritten
   * (feed text passed through). Absent on briefings stored before 2026-12-10.
   */
  summaryModel?: string | null;
};
