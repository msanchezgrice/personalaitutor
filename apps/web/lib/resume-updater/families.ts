import {
  displayHeadline,
  findFamilyByTitle,
  formatPostingCount,
  scoreFamilies,
  type CareerRoleFamily,
  type TaskVocabularyEntry,
} from "@aitutor/shared";

/**
 * Which role families the résumé lookup may draw its vocabulary from. Pure.
 *
 * A typed job title that names a family's posted title comes first; the
 * keyword scorer over the lines (plus the title) fills the rest, up to three.
 * A family is only usable when it can be offered (some posted string has 25+
 * postings) and has task vocabulary to choose from.
 */

export const RESUME_UPDATER_MAX_FAMILIES = 3;

export const RESUME_UPDATER_NO_FAMILY_MESSAGE = "We could not tell what kind of work this is. Add your job title or a few more lines.";

export type ResumeUpdaterFamilyView = {
  id: string;
  /** The title we lead with (displayHeadline). */
  headline: string;
  /** `/roles/<id>`. */
  url: string;
  /** `/tools/job-search?family=<id>#results`: exact-title searches for this job. */
  searchUrl: string;
  /** "About 1,356 US postings had this title in the last 30 days (checked Dec 10, 2026)", or null when no count is on file. */
  countLabel: string | null;
};

function usable(family: CareerRoleFamily): boolean {
  return displayHeadline(family) !== null && Array.isArray(family.taskVocabulary) && family.taskVocabulary.length > 0;
}

export function pickResumeUpdaterFamilies(input: { lines: readonly string[]; title?: string | null }): CareerRoleFamily[] {
  const picked: CareerRoleFamily[] = [];
  const add = (family: CareerRoleFamily | null | undefined) => {
    if (!family || picked.length >= RESUME_UPDATER_MAX_FAMILIES) return;
    if (!usable(family) || picked.some((entry) => entry.id === family.id)) return;
    picked.push(family);
  };
  const title = input.title?.trim() || "";
  if (title) add(findFamilyByTitle(title)?.family);
  const text = [title, ...input.lines].filter(Boolean).join("\n");
  for (const { family } of scoreFamilies(text, { limit: 10 })) add(family);
  return picked;
}

/** Call after `ensureLiveTitleCounts()` so the count is the newest one. */
export function toFamilyView(family: CareerRoleFamily): ResumeUpdaterFamilyView {
  const headline = displayHeadline(family) ?? family.headline;
  return {
    id: family.id,
    headline,
    url: `/roles/${encodeURIComponent(family.id)}`,
    searchUrl: `/tools/job-search?family=${encodeURIComponent(family.id)}#results`,
    countLabel: formatPostingCount(headline)?.label ?? null,
  };
}

/** Every vocabulary entry of the chosen families, tagged with its family. */
export function chosenVocabulary(families: readonly CareerRoleFamily[]): Array<{ family: CareerRoleFamily; entry: TaskVocabularyEntry }> {
  return families.flatMap((family) => family.taskVocabulary.map((entry) => ({ family, entry })));
}
