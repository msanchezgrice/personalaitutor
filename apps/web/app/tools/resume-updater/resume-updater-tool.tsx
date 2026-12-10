"use client";

import React, { useEffect, useRef, useState, type FormEvent } from "react";
import { captureAnalyticsEvent } from "@/lib/analytics";
import type { ResumeUpdaterRow } from "@/lib/resume-updater/evaluate";
import type { ResumeUpdaterFamilyView } from "@/lib/resume-updater/families";
import {
  RESUME_UPDATER_MAX_INPUT_CHARS,
  RESUME_UPDATER_MAX_LINES,
  RESUME_UPDATER_MAX_TITLE_CHARS,
} from "@/lib/resume-updater/input";
import styles from "./resume-updater.module.css";

type ToolResult =
  | { kind: "result"; rows: ResumeUpdaterRow[]; families: ResumeUpdaterFamilyView[] }
  | { kind: "no-family"; message: string; rows: []; families: [] };

const PLACEHOLDER = [
  "Answered 60+ customer calls a day and logged each one",
  "Processed returns and refunds at the front desk",
  "Kept the weekly schedule in a shared spreadsheet",
].join("\n");

function countLines(text: string): number {
  return text.split(/\r\n|\r|\n/).filter((line) => line.trim()).length;
}

function CopyButton({ text, index }: { text: string; index: number }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
      // No résumé text in analytics: only which row's task name was copied.
      captureAnalyticsEvent("resume_updater_term_copied", { line_index: index });
    } catch {
      setState("failed");
    }
  }
  return (
    <button type="button" className={`rm-btn rm-btn--secondary rm-btn--sm ${styles.copy}`} onClick={copy} data-testid={`resume-updater-copy-${index}`}>
      {state === "copied" ? "Copied" : state === "failed" ? "Copy failed: select the text" : "Copy"}
      <span className="rm-sr-only"> the task name for line {index}</span>
    </button>
  );
}

function RowCard({ row }: { row: ResumeUpdaterRow }) {
  const match = row.match;
  return (
    <li className={`rm-card ${styles.row}`} data-testid="resume-updater-row">
      <p className={styles.label}>You wrote</p>
      <p className={`rm-p ${styles.original}`}>
        {row.original}
        {row.truncated ? <span className="rm-small"> (cut at 300 characters)</span> : null}
      </p>
      {match ? (
        <>
          <p className={styles.label}>What this task is called now</p>
          <div className={styles.term}>
            <p className={`rm-p ${styles.postedAs}`} data-testid="resume-updater-posted-as">
              {match.postedAs}
            </p>
            <CopyButton text={match.postedAs} index={row.index} />
          </div>
          <p className="rm-small" data-testid="resume-updater-job">
            A task in postings for <a href={match.family.url}>{match.family.headline}</a>
            {match.family.countLabel ? <>. {match.family.countLabel}.</> : "."}
          </p>
          <p className={styles.label}>How this work has changed</p>
          <p className="rm-p">{match.whatChanged}</p>

          {match.expectedTool ? (
            <div className={styles.asks} data-testid="resume-updater-asks">
              <p className={styles.label}>What employers ask for, not something you did</p>
              <p className="rm-p">
                Postings for this job often ask for <strong>{match.expectedTool}</strong>. Only put it on your résumé if you have used it.
              </p>
            </div>
          ) : null}

          {match.family.searchUrl ? (
            <p className="rm-small">
              <a href={match.family.searchUrl}>Search postings for {match.family.headline}</a>
            </p>
          ) : null}
        </>
      ) : (
        <p className="rm-p" data-testid="resume-updater-no-match">
          No clear match. None of the tasks we track for this kind of work fits this line. Add a little more detail (what you did, for whom, with what) and try
          again.
        </p>
      )}
    </li>
  );
}

export function ResumeUpdaterTool() {
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ToolResult | null>(null);
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const lineCount = countLines(text);
  const tooMany = lineCount > RESUME_UPDATER_MAX_LINES;

  useEffect(() => {
    if (result) resultsHeading.current?.focus();
  }, [result]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (working) return;
    if (!lineCount) {
      setError("Paste at least one line from your résumé, one line per task.");
      return;
    }
    if (tooMany) {
      setError(`Paste up to ${RESUME_UPDATER_MAX_LINES} lines at a time. You pasted ${lineCount}.`);
      return;
    }
    setWorking(true);
    setError(null);
    setResult(null);
    // No résumé text in analytics: only how many lines and whether a title was given.
    captureAnalyticsEvent("resume_updater_submitted", { lines: lineCount, has_title: Boolean(title.trim()) });
    try {
      const res = await fetch("/api/tools/resume-updater", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text, title: title.trim() || undefined }),
      });
      const body = (await res.json().catch(() => null)) as { ok?: boolean; result?: ToolResult; error?: { message?: string } } | null;
      if (!res.ok || !body?.ok || !body.result) {
        setError(body?.error?.message ?? "We could not look up these lines right now. Try again in a minute.");
        return;
      }
      setResult(body.result);
    } catch {
      setError("We could not reach the server. Check your connection and try again.");
    } finally {
      setWorking(false);
    }
  }

  const matchedFamilies = result?.kind === "result" ? result.families : [];

  return (
    <div className={styles.tool}>
      <form className={`rm-card rm-stack ${styles.form}`} onSubmit={submit} aria-describedby="resume-updater-privacy" noValidate>
        <div className="rm-stack">
          <label className="rm-label" htmlFor="resume-updater-lines">
            Lines from your résumé, one per line
          </label>
          <textarea
            id="resume-updater-lines"
            className={`rm-textarea ${styles.textarea}`}
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={RESUME_UPDATER_MAX_INPUT_CHARS}
            rows={7}
            placeholder={PLACEHOLDER}
            aria-describedby="resume-updater-lines-hint"
            data-testid="resume-updater-lines"
          />
          <p id="resume-updater-lines-hint" className={`rm-small ${tooMany ? styles.warn : ""}`}>
            {lineCount} of {RESUME_UPDATER_MAX_LINES} lines. Up to 300 characters each.
          </p>
        </div>
        <div className="rm-stack">
          <label className="rm-label" htmlFor="resume-updater-title">
            Your job title then (optional)
          </label>
          <input
            id="resume-updater-title"
            className="rm-input"
            type="text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={RESUME_UPDATER_MAX_TITLE_CHARS}
            autoComplete="organization-title"
            placeholder="e.g. Customer Service Representative"
            data-testid="resume-updater-title"
          />
        </div>
        <div className={styles.actions}>
          <button type="submit" className="rm-btn rm-btn--primary" disabled={working} aria-busy={working} data-testid="resume-updater-submit">
            {working ? "Looking up your lines…" : "Look up my lines"}
          </button>
          {working ? (
            <span className="rm-small" role="status">
              Reading your lines and matching them to current postings.
            </span>
          ) : null}
        </div>
        {error ? (
          <p className="rm-alert rm-alert--error" role="alert" data-testid="resume-updater-error">
            {error}
          </p>
        ) : null}
      </form>

      <section className={styles.results} aria-live="polite" aria-label="Results" data-testid="resume-updater-results">
        {result?.kind === "no-family" ? (
          <p className="rm-card rm-p" data-testid="resume-updater-no-family">
            {result.message}
          </p>
        ) : null}
        {result?.kind === "result" ? (
          <div className="rm-stack">
            <h2 className="rm-h3" ref={resultsHeading} tabIndex={-1}>
              What your lines are called in postings now
            </h2>
            <p className="rm-small">
              This is a reference for you, so you can spot your work in job postings and search for it. Your résumé should still say what you did, in your
              own words.
            </p>
            <ol className={styles.rows}>
              {result.rows.map((row) => (
                <RowCard key={row.index} row={row} />
              ))}
            </ol>

            <div className="rm-card rm-card--accent rm-stack">
              <h2 className="rm-h3">See where your whole background fits</h2>
              <p className="rm-p">The free Career Map reads your full résumé and matches it to the job titles employers post, with the line behind every skill.</p>
              <div className="rm-row">
                <a href="/map" className="rm-btn rm-btn--primary" data-testid="resume-updater-cta-map" data-agent-action="start-career-map">
                  Draw my free Career Map
                </a>
              </div>
            </div>

            <nav className="rm-stack" aria-label="Related pages">
              {matchedFamilies.length ? (
                <>
                  <p className="rm-p">The kinds of work these lines matched:</p>
                  <ul className={styles.links}>
                    {matchedFamilies.map((family) => (
                      <li key={family.id}>
                        <a href={family.url}>{family.headline}</a>
                        {family.countLabel ? <span className="rm-small"> {family.countLabel}.</span> : null}
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
              <p className="rm-p">
                <a href="/tools/job-search">Find postings for these titles</a>
              </p>
            </nav>
          </div>
        ) : null}
      </section>
    </div>
  );
}
