import React from "react";
import { CopyTextButton } from "@/components/career-map/copy-text-button";
import styles from "./resume-update.module.css";

/**
 * Résumé updater inside a map (build spec §4): for a translation row that has
 * the new optional fields, what postings call the task now, the line in current
 * wording (with a copy button) and what postings for the role often ask for.
 * The tool is always phrased as an expectation of postings, never as something
 * the person used. Rows without the fields render nothing here.
 */

export type ResumeUpdateFieldsView = {
  postedAs?: string | null;
  updatedBullet?: string | null;
  expectedTool?: string | null;
};

/** One sentence shown above a translation list that has résumé-updater rows. */
export const RESUME_UPDATE_INTRO =
  "Where a line below has a version in current wording, only the wording changed: it adds nothing you did not write. Any tool named is what postings for that role ask for.";

/** The free public lookup for more lines (what each task is called now; it does not rewrite them). */
export const RESUME_UPDATE_TOOL_HREF = "/tools/resume-updater";
export const RESUME_UPDATE_TOOL_LABEL = "Look up more résumé lines";

const clean = (value: string | null | undefined) => (typeof value === "string" && value.trim() ? value.trim() : null);

export function hasResumeUpdate(row: ResumeUpdateFieldsView): boolean {
  return Boolean(clean(row.postedAs) || clean(row.updatedBullet) || clean(row.expectedTool));
}

export function expectedToolSentence(tool: string): string {
  return `Postings for this role often ask for: ${tool}`;
}

export function ResumeUpdateBlock({ row, index }: { row: ResumeUpdateFieldsView; index: number }) {
  const postedAs = clean(row.postedAs);
  const bullet = clean(row.updatedBullet);
  const tool = clean(row.expectedTool);
  if (!postedAs && !bullet && !tool) return null;
  return (
    <div className={styles.block} data-testid="resume-update">
      {postedAs ? (
        <p className={styles.line}>
          <span className={styles.label}>What postings call it now: </span>
          <span data-testid="resume-update-posted-as">{postedAs}</span>
        </p>
      ) : null}
      {bullet ? (
        <div className={styles.bulletRow}>
          <span className={styles.label}>Your line, in current wording</span>
          <p className={styles.bullet} data-testid="resume-update-bullet">
            {bullet}
          </p>
          <CopyTextButton text={bullet} label="Copy line" className={styles.copy} testId={`resume-update-copy-${index}`} />
        </div>
      ) : null}
      {tool ? (
        <p className={styles.line} data-testid="resume-update-expected">
          {expectedToolSentence(tool)}
        </p>
      ) : null}
    </div>
  );
}

/** The intro sentence and the link to the free tool, shown once above a list with updater rows. */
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
