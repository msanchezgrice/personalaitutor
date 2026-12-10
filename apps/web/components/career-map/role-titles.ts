import { describeCareerMapRole, describeCareerMapRoles, type CareerMap, type CareerMapRoleDescription } from "@aitutor/shared";

/**
 * Titles of a map as a person sees them, for old and new maps alike: the
 * posted title each role card leads with (never a raw id, never a retired
 * coined title). Used by the result page, dashboard, email, OG image, page
 * metadata and the proof-site draft. Pure.
 */

type MapRoles = Pick<CareerMap, "person" | "primary" | "alternates">;

/** The primary role's posted title, or null when its stored id is unknown to every catalog. */
export function careerMapPrimaryTitle(map: Pick<CareerMap, "person" | "primary">): string | null {
  return describeCareerMapRole(map.primary, { previousTitle: map.person?.previousTitle ?? null })?.postedTitle ?? null;
}

/** Every resolvable role of a map, primary first. Unknown ids are left out. */
export function careerMapRoleList(map: MapRoles): CareerMapRoleDescription[] {
  const { primary, alternates } = describeCareerMapRoles(map);
  return primary ? [primary, ...alternates] : alternates;
}

/** The alternates' posted titles (unknown ids left out). */
export function careerMapAlternateTitles(map: MapRoles): string[] {
  return describeCareerMapRoles(map).alternates.map((role) => role.postedTitle);
}

/** One note per retired role on the map ("Drawn with an older title list. ..."), in card order. */
export function careerMapLegacyNotes(map: MapRoles): string[] {
  return careerMapRoleList(map)
    .map((role) => role.legacyNote)
    .filter((note): note is string => Boolean(note));
}
