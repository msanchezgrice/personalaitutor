import React from "react";
import { CAREER_ROLE_FAMILIES, displayHeadline, matchVocabularyTerm, resolveFamilyId, type CareerRoleFamily } from "@aitutor/shared";
import { CopyTextButton } from "@/components/career-map/copy-text-button";
import styles from "./resume-update.module.css";

/**
 * Résumé lookup inside a map, same rules as the free tool at /tools/resume-updater:
 * for a translation row that has the optional fields, what that task is called
 * in postings now (with the job title it belongs to) and, set apart, a tool
 * postings ask for. The person's line is shown as written by the row itself;
 * nothing here rewords it. The tool is always labelled as what employers ask
 * for, never as something the person did. Rows without the fields render nothing.
 *
 * Maps stored before 2026-12-10 may also carry `updatedBullet` (the line
 * reworded in newer vocabulary). It is ignored on purpose: rewording old work
 * for employers to read is misleading.
 */

export type ResumeUpdateFieldsView = {
  postedAs?: string | null;
  expectedTool?: string | null;
};

/** One sentence shown above a translation list that has résumé lookup rows. */
export const RESUME_UPDATE_INTRO =
  "Some lines below show what that task is called in postings now. Your line stays as you wrote it. A tool named is what employers ask for, not something you did.";

/** The free public lookup for more lines (what each task is called now; it does not rewrite them). */
export const RESUME_UPDATE_TOOL_HREF = "/tools/resume-updater";
export const RESUME_UPDATE_TOOL_LABEL = "Look up more résumé lines";

const clean = (value: string | null | undefined) => (typeof value === "string" && value.trim() ? value.trim() : null);

export function hasResumeUpdate(row: ResumeUpdateFieldsView): boolean {
  return Boolean(clean(row.postedAs) || clean(row.expectedTool));
}

export function expectedToolSentence(tool: string): string {
  return `Postings for this job often ask for ${tool}. Only put it on your résumé if you have used it.`;
}

function hasTask(family: CareerRoleFamily, postedAs: string): boolean {
  return Boolean(matchVocabularyTerm(postedAs, (family.taskVocabulary ?? []).map((entry) => entry.postedAs)));
}

/**
 * The job title a task name belongs to: the first of `titleIds` (the map's own
 * roles) whose vocabulary has it, else the first catalog family that does.
 */
export function taskJobTitle(postedAs: string, titleIds: readonly string[] = []): string | null {
  const preferred = titleIds.map((id) => resolveFamilyId(id)?.family).filter((family): family is CareerRoleFamily => Boolean(family));
  const family = preferred.find((entry) => hasTask(entry, postedAs)) ?? CAREER_ROLE_FAMILIES.find((entry) => hasTask(entry, postedAs));
  return family ? (displayHeadline(family) ?? family.headline) : null;
}

export function ResumeUpdateBlock({ row, index, titleIds }: { row: ResumeUpdateFieldsView; index: number; titleIds?: readonly string[] }) {
  const postedAs = clean(row.postedAs);
  const tool = clean(row.expectedTool);
  if (!postedAs && !tool) return null;
  const jobTitle = postedAs ? taskJobTitle(postedAs, titleIds) : null;
  return (
    <div className={styles.block} data-testid="resume-update">
      {postedAs ? (
        <div className={styles.termRow}>
          <span className={styles.label}>What this task is called now</span>
          <p className={styles.term} data-testid="resume-update-posted-as">
            {postedAs}
          </p>
          {jobTitle ? (
            <p className={styles.line} data-testid="resume-update-job">
              A task in postings for {jobTitle}.
            </p>
          ) : null}
          <CopyTextButton text={postedAs} label="Copy task name" className={styles.copy} testId={`resume-update-copy-${index}`} />
        </div>
      ) : null}
      {tool ? (
        <div className={styles.asks} data-testid="resume-update-expected">
          <span className={styles.label}>What employers ask for, not something you did</span>
          <p className={styles.line}>{expectedToolSentence(tool)}</p>
        </div>
      ) : null}
    </div>
  );
}

/** The intro sentence and the link to the free tool, shown once above a list with lookup rows. */
export function ResumeUpdateIntro({ show }: { show: boolean }) {
  return (
    <p className={styles.intro} data-testid="resume-update-intro">
      {show ? <>{RESUME_UPDATE_INTRO} </> : null}
      <a href={RESUME_UPDATE_TOOL_HREF} className={styles.toolLink} data-testid="resume-update-tool-link">
        {RESUME_UPDATE_TOOL_LABEL} <span aria-hidden="true">→</span>
      </a>
    </p>
  );
}
