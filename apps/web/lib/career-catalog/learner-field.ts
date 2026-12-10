import {
  CAREER_FIELDS,
  describeCareerMapRole,
  resolveFamilyId,
  type CareerField,
} from "@aitutor/shared";
import {
  GENERAL_BRIEFING_ID,
  fieldBriefingKey,
  getCareerPathCategory,
  parseFieldBriefingKey,
} from "@aitutor/daily-content";

/**
 * Which news briefing a learner gets, and why (build spec §7, 2026-12-10).
 * Pure: the caller loads the latest Career Map and the profile path.
 *
 * Order:
 *  1. The field of the family of the learner's latest Career Map primary role
 *     (`resolveFamilyId(primary_title_id)`, so retired ids still resolve).
 *  2. Only when there is no map: the profile's learning path (as before).
 *  3. Neither: a general "AI and work" briefing, saying plainly that drawing a
 *     Career Map will tailor it. There is no silent product-management default.
 */

export type LearnerNewsBasis = "career_map" | "learning_path" | "general";

export type LearnerNewsTarget = {
  /** The `daily_briefings.career_path_id` key: "field:<id>", a path id, or "general". */
  key: string;
  basis: LearnerNewsBasis;
  fieldId: CareerField | null;
  /** "Marketing", "Healthcare", ... (null for the general briefing). */
  fieldLabel: string | null;
  /** The map's posted title for the primary role ("Digital Marketing Manager"). */
  mapTitle: string | null;
  /** The learning-path name when the basis is the path. */
  pathName: string | null;
  /** One plain line for the briefing header. */
  headline: string;
  /** Where the learner changes it: drawing a new Career Map. */
  changeHref: string;
  changeLabel: string;
};

export const NEWS_TARGET_CHANGE_HREF = "/map";

export function careerFieldLabel(fieldId: string | null | undefined): string | null {
  return CAREER_FIELDS.find((field) => field.id === fieldId)?.label ?? null;
}

export function resolveLearnerNewsTarget(input: {
  /** `career_maps.primary_title_id` (or `map.primary.titleId`) of the latest completed map. */
  mapPrimaryTitleId?: string | null;
  /** `map.primary.postedTitle`, when the map stored one. */
  mapPostedTitle?: string | null;
  /** Profile learning path first, then any other path candidates (assessment). */
  pathIds?: Array<string | null | undefined>;
}): LearnerNewsTarget {
  const mapId = typeof input.mapPrimaryTitleId === "string" ? input.mapPrimaryTitleId.trim() : "";
  const resolved = mapId ? resolveFamilyId(mapId) : null;
  if (resolved) {
    const fieldId = resolved.family.field;
    const fieldLabel = careerFieldLabel(fieldId) ?? fieldId;
    const role = describeCareerMapRole({ titleId: mapId, postedTitle: input.mapPostedTitle ?? null });
    const mapTitle = role?.postedTitle ?? resolved.family.headline;
    return {
      key: fieldBriefingKey(fieldId),
      basis: "career_map",
      fieldId,
      fieldLabel,
      mapTitle,
      pathName: null,
      headline: `For ${fieldLabel}, from your Career Map: ${mapTitle}`,
      changeHref: NEWS_TARGET_CHANGE_HREF,
      changeLabel: "Change it by drawing a new Career Map",
    };
  }

  for (const candidate of input.pathIds ?? []) {
    if (!candidate) continue;
    const category = getCareerPathCategory(candidate);
    if (!category) continue;
    return {
      key: category.id,
      basis: "learning_path",
      fieldId: category.fieldId ?? null,
      fieldLabel: careerFieldLabel(category.fieldId),
      mapTitle: null,
      pathName: category.name,
      headline: `For ${category.name}, from the learning path on your profile`,
      changeHref: NEWS_TARGET_CHANGE_HREF,
      changeLabel: "Draw a Career Map to tailor it to the job you are moving into",
    };
  }

  return {
    key: GENERAL_BRIEFING_ID,
    basis: "general",
    fieldId: null,
    fieldLabel: null,
    mapTitle: null,
    pathName: null,
    headline: "General AI and work news. It is not tailored to your field yet.",
    changeHref: NEWS_TARGET_CHANGE_HREF,
    changeLabel: "Draw a Career Map to tailor it to your field",
  };
}

/** The distinct field keys for a set of map primary title ids (old or new ids). */
export function fieldKeysForTitleIds(titleIds: Iterable<string | null | undefined>): string[] {
  const keys = new Set<string>();
  for (const id of titleIds) {
    if (!id) continue;
    const resolved = resolveFamilyId(id);
    if (resolved) keys.add(fieldBriefingKey(resolved.family.field));
  }
  return [...keys].sort();
}

/** "field:marketing" -> "Marketing"; path ids and "general" return null. */
export function fieldLabelForBriefingKey(key: string): string | null {
  return careerFieldLabel(parseFieldBriefingKey(key));
}
