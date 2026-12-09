"use client";

import React, { useEffect, useRef, useState } from "react";
import type { VignettePublic } from "@/lib/vignettes/catalog";
import {
  VIGNETTE_DIMENSIONS,
  VIGNETTE_DIMENSION_LABELS,
  VIGNETTE_DIMENSION_MAX,
  type VignetteDimension,
  type VignetteEvaluation,
  type VignetteReference,
} from "@/lib/vignettes/types";
import { readVignetteProgress, recordVignetteScore, saveVignetteDraft, type VignetteProgressEntry } from "./progress";
import styles from "./vignettes.module.css";

type FlawResult = { id: string; label: string; evidence: string; why: string; caught: boolean };
type EvaluateOk = { ok: true; evaluation: VignetteEvaluation; flaws: FlawResult[]; reference: VignetteReference };
type EvaluateErr = { ok: false; error?: { message?: string } };

type Props = {
  vignette: VignettePublic;
  signedIn: boolean;
  /** Next vignette in the catalog, for the "next" link. */
  next: { slug: string; title: string } | null;
};

const MIN_CHARS = 40;

function stripNumber(line: string): string {
  return line.replace(/^\d+\.\s*/, "");
}

function scoreBand(total: number): string {
  if (total >= 85) return "Job-ready";
  if (total >= 65) return "Solid";
  if (total >= 40) return "Developing";
  return "Needs another pass";
}

export function VignetteRunner({ vignette, signedIn, next }: Props) {
  const [response, setResponse] = useState("");
  const [showClues, setShowClues] = useState(false);
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<EvaluateOk | null>(null);
  const [progress, setProgress] = useState<VignetteProgressEntry | null>(null);
  const resultRef = useRef<HTMLElement | null>(null);
  const loaded = useRef(false);

  useEffect(() => {
    const entry = readVignetteProgress()[vignette.slug] ?? null;
    setProgress(entry);
    if (entry?.draft) setResponse(entry.draft);
    loaded.current = true;
  }, [vignette.slug]);

  useEffect(() => {
    if (!loaded.current) return;
    const timer = window.setTimeout(() => saveVignetteDraft(vignette.slug, response), 600);
    return () => window.clearTimeout(timer);
  }, [response, vignette.slug]);

  async function evaluate() {
    if (response.trim().length < MIN_CHARS || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/vignettes/evaluate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug: vignette.slug, response }),
      });
      const data = (await res.json().catch(() => null)) as EvaluateOk | EvaluateErr | null;
      if (!res.ok || !data || !data.ok) {
        setError((data && !data.ok && data.error?.message) || "We couldn't score that just now. Try again in a moment.");
        return;
      }
      setResult(data);
      setProgress(recordVignetteScore(vignette.slug, data.evaluation.total, response));
      window.setTimeout(() => resultRef.current?.focus(), 50);
    } catch {
      setError("Network problem. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const tooShort = response.trim().length < MIN_CHARS;
  const evaluation = result?.evaluation ?? null;

  return (
    <div className={styles.runner}>
      <div className={styles.runnerGrid}>
        {/* Left: brief + artifact */}
        <div className={styles.runnerMain}>
          <section className="rm-card" aria-labelledby="vignette-brief-title" data-testid="vignette-brief">
            <p className="rm-kicker">Workplace brief</p>
            <h2 id="vignette-brief-title" className="rm-h4" style={{ marginTop: 6 }}>
              You are the {vignette.role}
            </h2>
            <p className="rm-p" style={{ marginTop: 12 }}>
              {vignette.brief.situation}
            </p>
            <p className={`rm-p ${styles.stakes}`}>
              <strong>Why it matters.</strong> {vignette.brief.stakes}
            </p>
            <h3 className={styles.subhead}>Your deliverables</h3>
            <ol className={styles.deliverables}>
              {vignette.brief.deliverables.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ol>
          </section>

          <section className="rm-card" aria-labelledby="vignette-artifact-title" data-testid="vignette-artifact">
            <p className="rm-kicker">Inspect the artifact</p>
            <h2 id="vignette-artifact-title" className="rm-h4" style={{ marginTop: 6 }}>
              {vignette.artifact.title}
            </h2>
            <p className="rm-small" style={{ marginTop: 6 }}>
              {vignette.artifact.context}
            </p>

            {vignette.artifact.tables.map((table) => (
              <figure key={table.caption} className={styles.tableFigure}>
                <figcaption className={styles.tableCaption}>{table.caption}</figcaption>
                <div className={styles.tableScroll} tabIndex={0} role="region" aria-label={table.caption}>
                  <table className={styles.dataTable}>
                    <thead>
                      <tr>
                        {table.columns.map((column) => (
                          <th key={column} scope="col">
                            {column}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {table.rows.map((row, rowIndex) => (
                        <tr key={`${table.caption}-${rowIndex}`}>
                          {row.map((cell, cellIndex) =>
                            cellIndex === 0 ? (
                              <th key={cellIndex} scope="row">
                                {cell}
                              </th>
                            ) : (
                              <td key={cellIndex}>{cell}</td>
                            ),
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {table.note ? <p className={styles.tableNote}>{table.note}</p> : null}
              </figure>
            ))}

            {vignette.artifact.excerpts.map((excerpt) => (
              <div key={excerpt.label} className={styles.excerpt}>
                <p className={styles.excerptLabel}>{excerpt.label}</p>
                <ul className={styles.excerptLines}>
                  {excerpt.lines.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>
            ))}

            <div className={styles.aiDraft} data-testid="vignette-ai-draft">
              <p className={styles.aiDraftLabel}>
                <span className={styles.aiBadge}>AI draft</span> {vignette.artifact.aiDraft.label}
              </p>
              <ol className={styles.aiDraftLines}>
                {vignette.artifact.aiDraft.lines.map((line) => (
                  <li key={line}>{stripNumber(line)}</li>
                ))}
              </ol>
            </div>

            <div className={styles.clues}>
              <button
                type="button"
                className="rm-btn rm-btn--secondary rm-btn--sm"
                aria-expanded={showClues}
                aria-controls="vignette-clues"
                onClick={() => setShowClues((value) => !value)}
                data-testid="vignette-clues-toggle"
              >
                {showClues ? "Hide red-flag checklist" : "Show red-flag checklist"}
              </button>
              {showClues ? (
                <ul id="vignette-clues" className={styles.clueList} data-testid="vignette-clues">
                  {vignette.clues.map((clue, index) => (
                    <li key={clue}>
                      <label className={styles.clueItem}>
                        <input
                          type="checkbox"
                          checked={Boolean(checked[index])}
                          onChange={(event) => setChecked((prev) => ({ ...prev, [index]: event.target.checked }))}
                        />
                        <span>{clue}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </section>
        </div>

        {/* Right: response editor */}
        <aside className={styles.runnerSide} aria-labelledby="vignette-response-title">
          <section className={`rm-card ${styles.editorCard}`} data-testid="vignette-editor">
            <p className="rm-kicker">Your decision</p>
            <h2 id="vignette-response-title" className="rm-h4" style={{ marginTop: 6 }}>
              Flaws, rule, human checkpoints, business note
            </h2>
            <label htmlFor="vignette-response" className="rm-sr-only">
              Your response
            </label>
            <textarea
              id="vignette-response"
              className={`rm-textarea ${styles.editor}`}
              value={response}
              onChange={(event) => setResponse(event.target.value)}
              placeholder={vignette.scaffold}
              maxLength={8000}
              data-testid="vignette-response"
            />
            <div className={styles.editorMeta}>
              <span className="rm-small">{response.trim() ? `${response.trim().split(/\s+/).length} words` : "Saved on this device as you type"}</span>
              {!response.trim() ? (
                <button type="button" className={styles.linkButton} onClick={() => setResponse(vignette.scaffold)} data-testid="vignette-use-outline">
                  Start from the outline
                </button>
              ) : null}
            </div>
            {error ? (
              <p className="rm-alert rm-alert--error" role="alert" style={{ marginTop: 12 }}>
                {error}
              </p>
            ) : null}
            <button
              type="button"
              className="rm-btn rm-btn--primary"
              style={{ width: "100%", marginTop: 14 }}
              onClick={evaluate}
              disabled={tooShort || busy}
              data-testid="vignette-evaluate"
            >
              {busy ? "Scoring your response..." : "Evaluate my response"}
            </button>
            <p className="rm-field-hint">
              {tooShort ? "Write at least a few sentences to unlock scoring." : "Scored on four dimensions, 25 points each."}
              {progress && progress.attempts > 0 ? ` Your best so far: ${progress.best}/100.` : ""}
            </p>
          </section>
        </aside>
      </div>

      {result && evaluation ? (
        <section
          ref={resultRef}
          tabIndex={-1}
          className={styles.results}
          aria-labelledby="vignette-score-title"
          data-testid="vignette-scorecard"
        >
          <div className={`rm-card rm-card--raised ${styles.scoreCard}`}>
            <div className={styles.scoreHead}>
              <div>
                <p className="rm-kicker">Rubric scorecard</p>
                <h2 id="vignette-score-title" className="rm-h3" style={{ marginTop: 4 }}>
                  {scoreBand(evaluation.total)}
                </h2>
              </div>
              <p className={styles.scoreTotal} data-testid="vignette-total">
                <span>{evaluation.total}</span>/100
              </p>
            </div>
            <p className="rm-p" style={{ marginTop: 12 }}>
              {evaluation.summary}
            </p>
            {evaluation.notes.length ? (
              <ul className={styles.notes}>
                {evaluation.notes.map((note) => (
                  <li key={note} className="rm-small">
                    {note}
                  </li>
                ))}
              </ul>
            ) : null}
            <ul className={styles.dimensionList}>
              {VIGNETTE_DIMENSIONS.map((dimension) => (
                <DimensionBar key={dimension} dimension={dimension} value={evaluation.scores[dimension]} />
              ))}
            </ul>
            <p className="rm-small" style={{ marginTop: 10 }}>
              {evaluation.source === "ai" ? "Graded by the AI assessor against this vignette's answer key." : "Graded by the built-in rubric grader against this vignette's answer key."}
            </p>
          </div>

          <div className={styles.feedbackGrid}>
            <div className="rm-card">
              <h3 className="rm-h4">What you got right</h3>
              {evaluation.strengths.length ? (
                <ul className={styles.feedbackList} data-testid="vignette-strengths">
                  {evaluation.strengths.map((item, index) => (
                    <li key={`${item.dimension}-${index}`}>
                      <span className={styles.dimTag}>{VIGNETTE_DIMENSION_LABELS[item.dimension]}</span>
                      <span className="rm-p">{item.label}</span>
                      {item.quote ? <q className={styles.quote}>{item.quote}</q> : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rm-p" style={{ marginTop: 8 }}>
                  Nothing matched the rubric yet. Start by naming one flaw and the line it sits on.
                </p>
              )}
            </div>
            <div className="rm-card">
              <h3 className="rm-h4">What to add or fix</h3>
              {evaluation.misses.length ? (
                <ul className={styles.feedbackList} data-testid="vignette-misses">
                  {evaluation.misses.map((item, index) => (
                    <li key={`${item.dimension}-${index}`}>
                      <span className={`${styles.dimTag} ${styles.dimTagMiss}`}>{VIGNETTE_DIMENSION_LABELS[item.dimension]}</span>
                      <span className="rm-p">{item.label}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rm-p" style={{ marginTop: 8 }}>
                  Nothing major. Compare your wording with the reference below.
                </p>
              )}
            </div>
          </div>

          <div className="rm-card">
            <h3 className="rm-h4">The planted flaws</h3>
            <ul className={styles.flawList} data-testid="vignette-flaws">
              {result.flaws.map((flaw) => (
                <li key={flaw.id} className={styles.flawItem}>
                  <span className={flaw.caught ? styles.flawCaught : styles.flawMissed}>{flaw.caught ? "Caught" : "Missed"}</span>
                  <div>
                    <p className="rm-p">
                      <strong>{flaw.label}</strong>
                    </p>
                    <p className="rm-small">
                      Evidence: {flaw.evidence} {flaw.why}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="rm-card" data-testid="vignette-reference">
            <p className="rm-kicker">Strong reference solution</p>
            <h3 className="rm-h4" style={{ marginTop: 4 }}>
              Compare your answer
            </h3>
            <div className={styles.compareGrid}>
              <div className={styles.compareCol}>
                <p className={styles.compareLabel}>Your response</p>
                <pre className={styles.yourAnswer}>{response}</pre>
              </div>
              <div className={styles.compareCol}>
                <p className={styles.compareLabel}>Reference</p>
                <h4 className={styles.refHead}>Flaws</h4>
                <ul className={styles.refList}>
                  {result.reference.flaws.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
                <h4 className={styles.refHead}>Rewritten prompt / rule</h4>
                <p className={styles.refPrompt}>{result.reference.promptOrRule}</p>
                <h4 className={styles.refHead}>Human in the loop</h4>
                <ul className={styles.refList}>
                  {result.reference.humanInLoop.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
                <h4 className={styles.refHead}>Business note</h4>
                <p className="rm-p">{result.reference.businessSummary}</p>
              </div>
            </div>
          </div>

          <div className={`rm-card rm-card--accent ${styles.ctaCard}`} data-testid="vignette-cta">
            <div>
              <h3 className="rm-h4">{signedIn ? "Turn practice into proof" : "Keep your progress and build proof"}</h3>
              <p className="rm-p" style={{ marginTop: 6 }}>
                {signedIn
                  ? "Your score is saved on this device. Verified Skill Badges are earned in Proof Studio by publishing real work; this vignette is practice for exactly that kind of judgment."
                  : "Your score is saved on this device only. Create a free account to work through the course, publish proof of your skills and earn Verified Skill Badges."}
              </p>
            </div>
            <div className={styles.ctaActions}>
              {signedIn ? (
                <>
                  <a className="rm-btn rm-btn--primary" href="/dashboard/proof" data-testid="vignette-cta-proof">
                    Open Proof Studio
                  </a>
                  <a className="rm-btn rm-btn--secondary" href="/dashboard/course">
                    Back to my course
                  </a>
                </>
              ) : (
                <>
                  <a
                    className="rm-btn rm-btn--primary"
                    href={`/sign-up?redirect_url=${encodeURIComponent(`/vignettes/${vignette.slug}`)}`}
                    data-testid="vignette-cta-signup"
                  >
                    Create a free account
                  </a>
                  <a className="rm-btn rm-btn--secondary" href="/map">
                    Map my career first
                  </a>
                </>
              )}
              {next ? (
                <a className="rm-btn rm-btn--secondary" href={`/vignettes/${next.slug}`} data-testid="vignette-next">
                  Next: {next.title}
                </a>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}

function DimensionBar({ dimension, value }: { dimension: VignetteDimension; value: number }) {
  const pct = Math.round((value / VIGNETTE_DIMENSION_MAX) * 100);
  return (
    <li className={styles.dimension} data-testid={`vignette-dim-${dimension}`}>
      <div className={styles.dimensionHead}>
        <span className={styles.dimensionName}>{VIGNETTE_DIMENSION_LABELS[dimension]}</span>
        <span className={styles.dimensionValue}>
          {value}/{VIGNETTE_DIMENSION_MAX}
        </span>
      </div>
      <div className={styles.bar} role="img" aria-label={`${VIGNETTE_DIMENSION_LABELS[dimension]}: ${value} of ${VIGNETTE_DIMENSION_MAX}`}>
        <span className={styles.barFill} style={{ width: `${pct}%` }} />
      </div>
    </li>
  );
}
