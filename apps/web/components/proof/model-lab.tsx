"use client";

import React, { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { captureAnalyticsEvent } from "@/lib/analytics";
import { MODEL_LAB_COMPARE_PROMPT_MAX } from "@/lib/model-lab/config";
import {
  lossCurvePoints,
  MODEL_LAB_MODULES,
  modelLabModuleDone,
  nextModelLabModule,
  type ModelLabProgressInput,
} from "@/lib/model-lab/modules";
import type { ModelLabCompare, ModelLabRunView } from "@/lib/model-lab/types";
import styles from "./model-lab.module.css";

/**
 * Model lab (/dashboard/proof/lab): five training modules, a real LoRA
 * fine-tune on River from the learner's voice model samples, the loss curve,
 * a held-out test and a side-by-side comparison with the base model.
 */

export type ModelLabVoiceModelOption = { id: string; name: string; sampleCount: number };

export type ModelLabPlan = {
  baseModel: string;
  loraRank: number;
  learningRate: number;
  maxSteps: number;
  runsPerMonth: number;
};

export type ModelLabProps = {
  enabled: boolean;
  voiceModels: ModelLabVoiceModelOption[];
  initialRuns: ModelLabRunView[];
  initialRunsLeft: number;
  plan: ModelLabPlan;
};

type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; code: string | null; message: string | null };

async function callApi<T>(path: string, init?: { method?: string; body?: unknown }): Promise<ApiResult<T>> {
  try {
    const response = await fetch(path, {
      method: init?.method ?? "GET",
      headers: init?.body !== undefined ? { "content-type": "application/json" } : undefined,
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
    });
    const json = (await response.json().catch(() => null)) as
      | ({ ok: true } & T)
      | { ok: false; error?: { code?: string; message?: string } }
      | null;
    if (!response.ok || !json || !json.ok) {
      const failure = json && !json.ok ? json.error : undefined;
      return { ok: false, status: response.status, code: failure?.code ?? null, message: failure?.message ?? null };
    }
    return { ok: true, data: json as T };
  } catch {
    return { ok: false, status: 0, code: null, message: null };
  }
}

function errorText(result: { status: number; message: string | null }, fallback: string): string {
  if (result.status === 0) return "You seem to be offline. Try again.";
  return result.message ?? fallback;
}

const STATUS_LABEL: Record<ModelLabRunView["status"], string> = {
  preparing: "Preparing training data",
  training: "Training on River",
  ready: "Trained",
  failed: "Failed",
};

function formatWhen(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  return date.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function LossCurve({ losses }: { losses: Array<number | null> }) {
  const width = 320;
  const height = 120;
  const points = lossCurvePoints(losses, width, height);
  const numbers = losses.filter((value): value is number => typeof value === "number");
  if (!points || numbers.length === 0) return <p className="rm-small">No loss values were reported for this run.</p>;
  const first = numbers[0]!;
  const last = numbers[numbers.length - 1]!;
  return (
    <figure className={styles.chart}>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Loss went from ${first} to ${last} over ${losses.length} steps`}>
        <line x1="8" y1={height - 8} x2={width - 8} y2={height - 8} className={styles.axis} />
        <polyline points={points} className={styles.curve} />
        {points.split(" ").map((point) => {
          const [x, y] = point.split(",");
          return <circle key={point} cx={x} cy={y} r="3" className={styles.dot} />;
        })}
      </svg>
      <figcaption className="rm-small">
        Loss by step: {first} at step 1, {last} at step {losses.length}.{" "}
        {last < first ? "It fell, so the model fit your training pairs more closely." : "It did not fall; more steps or more samples may help."}
      </figcaption>
    </figure>
  );
}

function ModuleTrack({ progress }: { progress: ModelLabProgressInput }) {
  const next = nextModelLabModule(progress);
  const [open, setOpen] = useState<string | null>(next);
  return (
    <section className={styles.block} aria-labelledby="lab-modules">
      <h2 id="lab-modules" className="rm-h3">
        Model training modules
      </h2>
      <p className="rm-p">Five short lessons. Each one finishes when you do its step in the lab below.</p>
      <ol className={styles.modules}>
        {MODEL_LAB_MODULES.map((module) => {
          const done = modelLabModuleDone(module.id, progress);
          const expanded = open === module.id;
          return (
            <li key={module.id} className={`rm-card ${styles.module}`}>
              <button
                type="button"
                className={styles.moduleHead}
                aria-expanded={expanded}
                onClick={() => setOpen(expanded ? null : module.id)}
              >
                <span className={`rm-dot ${done ? "rm-dot--arrived" : module.id === next ? "rm-dot--new" : "rm-dot--closed"}`} aria-hidden="true" />
                <span className={styles.moduleTitle}>
                  {module.number}. {module.title}
                </span>
                <span className="rm-small">{done ? "Done" : module.id === next ? "Up next" : ""}</span>
              </button>
              {expanded ? (
                <div className={styles.moduleBody}>
                  {module.idea.map((paragraph) => (
                    <p key={paragraph.slice(0, 32)} className="rm-p">
                      {paragraph}
                    </p>
                  ))}
                  <dl className={styles.terms}>
                    {module.terms.map((term) => (
                      <div key={term.term}>
                        <dt>{term.term}</dt>
                        <dd>{term.meaning}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="rm-small">
                    <strong>Your step:</strong> {module.doIt}
                  </p>
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export function ModelLab(props: ModelLabProps) {
  const [runs, setRuns] = useState<ModelLabRunView[]>(props.initialRuns);
  const [runsLeft, setRunsLeft] = useState(props.initialRunsLeft);
  const trainable = props.voiceModels.filter((model) => model.sampleCount >= 5);
  const [voiceModelId, setVoiceModelId] = useState(trainable[0]?.id ?? "");
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(props.initialRuns[0]?.id ?? null);
  const [evalBusy, setEvalBusy] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [prompt, setPrompt] = useState("");
  const [comparing, setComparing] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [compares, setCompares] = useState<Array<ModelLabCompare & { copiedSpan: string | null }>>([]);

  const run = runs.find((item) => item.id === selectedRunId) ?? runs[0] ?? null;
  const active = runs.some((item) => item.status === "preparing" || item.status === "training");

  const refresh = useCallback(async () => {
    const result = await callApi<{ runs: ModelLabRunView[]; runsLeft: number }>("/api/model-lab/runs");
    if (result.ok) {
      setRuns(result.data.runs);
      setRunsLeft(result.data.runsLeft);
    }
  }, []);

  useEffect(() => {
    captureAnalyticsEvent("model_lab_viewed", {
      funnel: "model_lab",
      enabled: props.enabled,
      voice_models: props.voiceModels.length,
      runs: props.initialRuns.length,
    });
    // Once per page load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => void refresh(), 5000);
    return () => window.clearInterval(timer);
  }, [active, refresh]);

  const progress: ModelLabProgressInput = useMemo(
    () => ({
      maxSampleCount: Math.max(0, ...props.voiceModels.map((model) => model.sampleCount)),
      hasTrainingPairs: runs.some((item) => item.trainingPairs.length > 0),
      hasReadyRun: runs.some((item) => item.status === "ready"),
      hasEval: runs.some((item) => item.eval !== null),
      hasCompare: compares.length > 0,
    }),
    [props.voiceModels, runs, compares.length],
  );

  async function startRun(event: FormEvent) {
    event.preventDefault();
    if (!voiceModelId || starting) return;
    setStarting(true);
    setError(null);
    const result = await callApi<{ run: ModelLabRunView; runsLeft: number }>("/api/model-lab/runs", {
      method: "POST",
      body: { voiceModelId },
    });
    setStarting(false);
    if (!result.ok) {
      setError(errorText(result, "The training run did not start. Try again."));
      return;
    }
    setRuns((current) => [result.data.run, ...current]);
    setRunsLeft(result.data.runsLeft);
    setSelectedRunId(result.data.run.id);
  }

  async function runEval() {
    if (!run || evalBusy) return;
    setEvalBusy(true);
    setEvalError(null);
    const result = await callApi<{ run: ModelLabRunView }>(`/api/model-lab/runs/${run.id}/eval`, { method: "POST" });
    setEvalBusy(false);
    if (!result.ok) {
      setEvalError(errorText(result, "The held-out test did not run. Try again in a minute."));
      return;
    }
    setRuns((current) => current.map((item) => (item.id === result.data.run.id ? result.data.run : item)));
  }

  async function compare(event: FormEvent) {
    event.preventDefault();
    if (!run || comparing || prompt.trim().length < 3) return;
    setComparing(true);
    setCompareError(null);
    const result = await callApi<{ compare: ModelLabCompare; copiedSpan: string | null }>(
      `/api/model-lab/runs/${run.id}/compare`,
      { method: "POST", body: { prompt: prompt.trim() } },
    );
    setComparing(false);
    if (!result.ok) {
      setCompareError(errorText(result, "The comparison did not run. Try again in a minute."));
      return;
    }
    setCompares((current) => [{ ...result.data.compare, copiedSpan: result.data.copiedSpan }, ...current]);
  }

  const modelName = (id: string) => props.voiceModels.find((model) => model.id === id)?.name ?? "Voice model";

  return (
    <div className={`rm-container ${styles.lab}`}>
      <header className={styles.block}>
        <p className="rm-kicker">Proof Studio · Model lab</p>
        <h1 className="rm-h2">Fine-tune a model on your writing</h1>
        <p className="rm-lede">
          Train a small open model on your own samples with LoRA, watch it learn, then test it against the untouched base
          model. This is real fine-tuning, run on River, not a prompt.
        </p>
      </header>

      <ModuleTrack progress={progress} />

      <section className={styles.block} aria-labelledby="lab-train">
        <h2 id="lab-train" className="rm-h3">
          Train
        </h2>
        {!props.enabled ? (
          <p className="rm-alert">The model lab is not switched on yet. You can read the modules in the meantime.</p>
        ) : trainable.length === 0 ? (
          <p className="rm-alert">
            You need a voice model with at least 5 writing samples. <a href="/dashboard/proof/model">Add samples to a voice model</a>.
          </p>
        ) : (
          <form className={`rm-card ${styles.trainCard}`} onSubmit={startRun}>
            <label className="rm-label" htmlFor="lab-voice-model">
              Train on the samples of
            </label>
            <select
              id="lab-voice-model"
              className="rm-select"
              value={voiceModelId}
              onChange={(event) => setVoiceModelId(event.target.value)}
            >
              {trainable.map((model) => (
                <option key={model.id} value={model.id}>
                  {model.name} ({model.sampleCount} samples)
                </option>
              ))}
            </select>
            <dl className={styles.facts}>
              <div>
                <dt>Base model</dt>
                <dd>{props.plan.baseModel}</dd>
              </div>
              <div>
                <dt>Method</dt>
                <dd>LoRA, rank {props.plan.loraRank}</dd>
              </div>
              <div>
                <dt>Steps</dt>
                <dd>Up to {props.plan.maxSteps}</dd>
              </div>
              <div>
                <dt>Runs left</dt>
                <dd>
                  {runsLeft} of {props.plan.runsPerMonth} in 30 days
                </dd>
              </div>
            </dl>
            <p className="rm-small">A run takes a few minutes. You can leave this page; it keeps going.</p>
            <div>
              <button type="submit" className="rm-btn rm-btn--primary" disabled={starting || active || runsLeft <= 0}>
                {starting ? "Starting…" : active ? "Training…" : "Start a training run"}
              </button>
            </div>
            {error ? <p className="rm-alert rm-alert--error">{error}</p> : null}
          </form>
        )}
      </section>

      {runs.length > 0 ? (
        <section className={styles.block} aria-labelledby="lab-runs">
          <h2 id="lab-runs" className="rm-h3">
            Your runs
          </h2>
          {runs.length > 1 ? (
            <div className={styles.runPicker}>
              {runs.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`rm-btn rm-btn--sm ${item.id === run?.id ? "rm-btn--ink" : "rm-btn--secondary"}`}
                  onClick={() => setSelectedRunId(item.id)}
                >
                  {modelName(item.voiceModelId)} · {formatWhen(item.createdAt)}
                </button>
              ))}
            </div>
          ) : null}
          {run ? (
            <article className={`rm-card ${styles.run}`}>
              <p className={styles.runStatus}>
                <span
                  className={`rm-dot ${run.status === "ready" ? "rm-dot--arrived" : run.status === "failed" ? "rm-dot--closed" : "rm-dot--new"}`}
                  aria-hidden="true"
                />
                <strong>{STATUS_LABEL[run.status]}</strong>
                <span className="rm-small">
                  {modelName(run.voiceModelId)} · {run.baseModel} · {formatWhen(run.createdAt)}
                </span>
              </p>
              {run.status === "failed" ? (
                <p className="rm-alert rm-alert--error">
                  {run.errorMessage ?? "The run failed."} {run.tokensTrained === 0 ? "It did not count toward your runs." : ""}
                </p>
              ) : null}
              {run.status === "preparing" || run.status === "training" ? (
                <p className="rm-small" aria-live="polite">
                  {run.status === "preparing"
                    ? "Writing a request for each of your samples (module 2)."
                    : `Training a LoRA adapter on ${run.exampleCount} examples (module 3). This page updates by itself.`}
                </p>
              ) : null}

              {run.status === "ready" ? (
                <>
                  <dl className={styles.facts}>
                    <div>
                      <dt>Examples trained on</dt>
                      <dd>{run.exampleCount}</dd>
                    </div>
                    <div>
                      <dt>Steps</dt>
                      <dd>{run.steps}</dd>
                    </div>
                    <div>
                      <dt>Tokens trained</dt>
                      <dd>{run.tokensTrained.toLocaleString()}</dd>
                    </div>
                    {run.estCostUsd !== null ? (
                      <div>
                        <dt>Estimated training cost</dt>
                        <dd>${run.estCostUsd.toFixed(2)} (estimate)</dd>
                      </div>
                    ) : null}
                  </dl>
                  <LossCurve losses={run.losses} />
                </>
              ) : null}

              {run.trainingPairs.length > 0 ? (
                <details className={styles.pairs}>
                  <summary>Training pairs ({run.trainingPairs.length})</summary>
                  <ol>
                    {run.trainingPairs.map((pair, index) => (
                      <li key={`${run.id}-${index}`}>
                        <p className="rm-small">
                          <strong>Request:</strong> {pair.task}
                        </p>
                        <p className={styles.sampleText}>{pair.text}</p>
                      </li>
                    ))}
                  </ol>
                  {run.holdout ? (
                    <p className="rm-small">One more sample was held back from training for the held-out test.</p>
                  ) : (
                    <p className="rm-small">With fewer than 6 samples, nothing is held back, so there is no held-out test.</p>
                  )}
                </details>
              ) : null}

              {run.status === "ready" && run.holdout ? (
                <div className={styles.evalBlock}>
                  <h3 className="rm-h4">Held-out test</h3>
                  {run.eval ? (
                    <>
                      <p className="rm-small">
                        <strong>Request:</strong> {run.eval.task}
                      </p>
                      <div className={styles.columns3}>
                        <div>
                          <p className="rm-label">Your real text</p>
                          <p className={styles.sampleText}>{run.eval.real}</p>
                        </div>
                        <div>
                          <p className="rm-label">Base model</p>
                          <p className={styles.sampleText}>{run.eval.base}</p>
                        </div>
                        <div>
                          <p className="rm-label">Your fine-tuned model</p>
                          <p className={styles.sampleText}>{run.eval.tuned}</p>
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="rm-small">
                        Ask both models for the sample the training never saw, and read them beside your real text.
                      </p>
                      <div>
                        <button type="button" className="rm-btn rm-btn--secondary" onClick={() => void runEval()} disabled={evalBusy}>
                          {evalBusy ? "Running the test…" : "Run the held-out test"}
                        </button>
                      </div>
                    </>
                  )}
                  {evalError ? <p className="rm-alert rm-alert--error">{evalError}</p> : null}
                </div>
              ) : null}

              {run.status === "ready" ? (
                <form className={styles.evalBlock} onSubmit={compare}>
                  <h3 className="rm-h4">Side by side</h3>
                  <label className="rm-label" htmlFor="lab-prompt">
                    Your request
                  </label>
                  <textarea
                    id="lab-prompt"
                    className="rm-textarea"
                    rows={3}
                    maxLength={MODEL_LAB_COMPARE_PROMPT_MAX}
                    value={prompt}
                    onChange={(event) => setPrompt(event.target.value)}
                    placeholder="Something your samples never covered, so you see the style and not a memory."
                  />
                  <div>
                    <button type="submit" className="rm-btn rm-btn--primary" disabled={comparing || prompt.trim().length < 3}>
                      {comparing ? "Asking both models…" : "Compare"}
                    </button>
                  </div>
                  {compareError ? <p className="rm-alert rm-alert--error">{compareError}</p> : null}
                  {compares
                    .filter((item) => item.runId === run.id)
                    .map((item) => (
                      <div key={item.id} className={styles.compare}>
                        <p className="rm-small">
                          <strong>Request:</strong> {item.prompt}
                        </p>
                        <div className={styles.columns2}>
                          <div>
                            <p className="rm-label">Base model</p>
                            <p className={styles.sampleText}>{item.baseOutput ?? "No answer."}</p>
                          </div>
                          <div>
                            <p className="rm-label">Your fine-tuned model</p>
                            <p className={styles.sampleText}>{item.tunedOutput ?? "No answer."}</p>
                          </div>
                        </div>
                        {item.copiedSpan ? (
                          <p className="rm-alert">
                            The fine-tuned answer repeats a passage from your samples word for word: “{item.copiedSpan}”. That is
                            overfitting (module 4): with few samples the model memorised some of them.
                          </p>
                        ) : null}
                      </div>
                    ))}
                </form>
              ) : null}
            </article>
          ) : null}
        </section>
      ) : null}

      <p className="rm-small">
        Training and answers run on River (river.ai) using {props.plan.baseModel}, an open model. Outputs are written by AI.
      </p>
    </div>
  );
}
