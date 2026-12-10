export type MemoryRefreshCandidate = {
  id: string;
  updatedAt: string | null;
};

export const DEFAULT_MEMORY_REFRESH_MIN_INTERVAL_MS = 6 * 60 * 60 * 1000;

/**
 * A candidate whose last refresh is older than this is refreshed even when no
 * change was detected: chat and job activity are not change signals, and the
 * batched change queries are row-limited, so some changes are never seen.
 */
export const DEFAULT_MEMORY_REFRESH_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** Parses a non-negative millisecond setting; anything else falls back. */
export function parseNonNegativeMs(raw: string | undefined, fallback: number): number {
  // An empty or blank value is "not set": Number("") is 0, which would turn an
  // interval off by accident.
  if (raw === undefined || raw.trim() === "") return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function toEpochMs(iso: string | null | undefined): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function maxTimestampByProfileId(
  rows: Array<{ learner_profile_id: string | null; updated_at?: string | null; refreshed_at?: string | null }>,
  field: "updated_at" | "refreshed_at" = "updated_at",
): Map<string, number> {
  const map = new Map<string, number>();
  for (const row of rows) {
    const profileId = row.learner_profile_id;
    if (!profileId) continue;
    const ts = toEpochMs(field === "refreshed_at" ? row.refreshed_at : row.updated_at);
    if (!ts) continue;
    const prev = map.get(profileId) ?? 0;
    if (ts > prev) {
      map.set(profileId, ts);
    }
  }
  return map;
}

/**
 * Picks which learner profiles genuinely need a scheduled `memory.refresh` job.
 *
 * A profile is skipped when:
 *  - it already has an active (`queued`/`claimed`/`running`) `memory.refresh` job; or
 *  - it had a `memory.refresh` job created less than `minIntervalMs` ago,
 *    whatever that job's outcome (so a job that keeps failing, or completes
 *    without writing `refresh_slot`, cannot cause one new job per tick); or
 *  - its `refresh_slot` memory was refreshed less than `minIntervalMs` ago; or
 *  - it was refreshed less than `maxAgeMs` ago and nothing about the learner
 *    (profile, projects, skills, assessments) has changed since.
 *
 * Profiles that have never been refreshed (no `refresh_slot` row yet) are
 * queued unless one of the job checks above applies.
 */
export function selectProfilesNeedingMemoryRefresh(input: {
  profiles: MemoryRefreshCandidate[];
  activeJobProfileIds: ReadonlySet<string>;
  /** Profiles with a memory.refresh job created within minIntervalMs, any status. */
  recentJobProfileIds?: ReadonlySet<string>;
  lastRefreshedAtByProfile: ReadonlyMap<string, number>;
  latestProjectUpdatedAtByProfile: ReadonlyMap<string, number>;
  latestSkillUpdatedAtByProfile: ReadonlyMap<string, number>;
  latestAssessmentUpdatedAtByProfile: ReadonlyMap<string, number>;
  nowMs?: number;
  minIntervalMs?: number;
  maxAgeMs?: number;
}): string[] {
  const nowMs = input.nowMs ?? Date.now();
  const minIntervalMs = Math.max(0, input.minIntervalMs ?? DEFAULT_MEMORY_REFRESH_MIN_INTERVAL_MS);
  const maxAgeMs = Math.max(0, input.maxAgeMs ?? DEFAULT_MEMORY_REFRESH_MAX_AGE_MS);
  const selected: string[] = [];

  for (const profile of input.profiles) {
    if (!profile.id) continue;
    if (input.activeJobProfileIds.has(profile.id)) continue;
    if (input.recentJobProfileIds?.has(profile.id)) continue;

    const lastRefreshedAt = input.lastRefreshedAtByProfile.get(profile.id) ?? 0;
    if (lastRefreshedAt > 0) {
      const ageMs = nowMs - lastRefreshedAt;
      if (ageMs < minIntervalMs) {
        continue;
      }
      if (ageMs >= maxAgeMs) {
        selected.push(profile.id);
        continue;
      }
      const latestChangeAt = Math.max(
        toEpochMs(profile.updatedAt),
        input.latestProjectUpdatedAtByProfile.get(profile.id) ?? 0,
        input.latestSkillUpdatedAtByProfile.get(profile.id) ?? 0,
        input.latestAssessmentUpdatedAtByProfile.get(profile.id) ?? 0,
      );
      if (latestChangeAt <= lastRefreshedAt) {
        continue;
      }
    }

    selected.push(profile.id);
  }

  return selected;
}
