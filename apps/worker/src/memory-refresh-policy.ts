export type MemoryRefreshCandidate = {
  id: string;
  updatedAt: string | null;
};

export const DEFAULT_MEMORY_REFRESH_MIN_INTERVAL_MS = 6 * 60 * 60 * 1000;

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
 *  - its `refresh_slot` memory was refreshed less than `minIntervalMs` ago; or
 *  - nothing about the learner (profile, projects, skills, assessments) has
 *    changed since `lastRefreshedAt`.
 *
 * Profiles that have never been refreshed (no `refresh_slot` row yet) are
 * queued once as long as no active refresh job is already in flight.
 */
export function selectProfilesNeedingMemoryRefresh(input: {
  profiles: MemoryRefreshCandidate[];
  activeJobProfileIds: ReadonlySet<string>;
  lastRefreshedAtByProfile: ReadonlyMap<string, number>;
  latestProjectUpdatedAtByProfile: ReadonlyMap<string, number>;
  latestSkillUpdatedAtByProfile: ReadonlyMap<string, number>;
  latestAssessmentUpdatedAtByProfile: ReadonlyMap<string, number>;
  nowMs?: number;
  minIntervalMs?: number;
}): string[] {
  const nowMs = input.nowMs ?? Date.now();
  const minIntervalMs = Math.max(0, input.minIntervalMs ?? DEFAULT_MEMORY_REFRESH_MIN_INTERVAL_MS);
  const selected: string[] = [];

  for (const profile of input.profiles) {
    if (!profile.id) continue;
    if (input.activeJobProfileIds.has(profile.id)) continue;

    const lastRefreshedAt = input.lastRefreshedAtByProfile.get(profile.id) ?? 0;
    if (lastRefreshedAt > 0) {
      if (nowMs - lastRefreshedAt < minIntervalMs) {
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
