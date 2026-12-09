"use client";

import React, { useCallback, useEffect, useId, useMemo, useState } from "react";
import { SandboxPreviewFrame } from "@/components/proof/sandbox-preview-frame";
import {
  DEMO_SANDBOX_APP,
  SANDBOX_MAX_BYTES,
  SANDBOX_TEMPLATE_LIST,
  SANDBOX_THEMES,
  SANDBOX_TITLE_MAX,
  isSandboxTheme,
  renderSandboxTemplate,
  sanitizeSandboxHtml,
  validateSandboxHtml,
  type SandboxApp,
  type SandboxTemplateId,
} from "@/lib/proof/sandbox-templates";
import styles from "./sandbox-studio.module.css";

export type SandboxStudioProps = {
  /** The currently published app (from `getPublishedSandboxApp`). Omit to let the studio load it itself. */
  initialApp?: SandboxApp | null;
  /** The learner's public path, e.g. `/u/jane`. Omit to learn it from the API. */
  publicPath?: string | null;
  /** Pre-fills the "target role" box (e.g. the learner's career-map primary role). */
  targetRole?: string;
  /** Defaults to `/api/proof/sandbox-generate`. */
  endpoint?: string;
  /** Called after a successful publish. */
  onPublished?: (app: SandboxApp, publicPath: string) => void;
  /** Called after a successful unpublish. */
  onUnpublished?: () => void;
};

type ApiError = { code?: string; message?: string };
type CallResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };

async function callApi<T>(url: string, init: RequestInit): Promise<CallResult<T>> {
  try {
    const response = await fetch(url, {
      ...init,
      headers: { "content-type": "application/json", ...(init.headers ?? {}) },
      credentials: "same-origin",
    });
    const payload = (await response.json().catch(() => null)) as ({ ok?: boolean; error?: ApiError } & T) | null;
    if (!response.ok || !payload || payload.ok === false) {
      return { ok: false, error: payload?.error ?? { code: `HTTP_${response.status}`, message: "Something went wrong. Try again." } };
    }
    return { ok: true, data: payload };
  } catch {
    return { ok: false, error: { code: "NETWORK", message: "Could not reach the server. Check your connection and try again." } };
  }
}

const DEFAULT_ENDPOINT = "/api/proof/sandbox-generate";

export function SandboxStudio({ initialApp, publicPath: publicPathProp, targetRole, endpoint = DEFAULT_ENDPOINT, onPublished, onUnpublished }: SandboxStudioProps) {
  const formId = useId();
  const [draft, setDraft] = useState<SandboxApp>(initialApp ?? DEMO_SANDBOX_APP);
  const [published, setPublished] = useState<SandboxApp | null>(initialApp ?? null);
  const [publicPath, setPublicPath] = useState<string | null>(publicPathProp ?? null);
  const [prompt, setPrompt] = useState(initialApp?.prompt ?? "");
  const [role, setRole] = useState(initialApp?.role ?? targetRole ?? "");
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [busy, setBusy] = useState<"generate" | "publish" | "unpublish" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aiAvailable, setAiAvailable] = useState<boolean | null>(null);
  // The code box is edited freely; the preview only follows once the code passes validation.
  const [previewApp, setPreviewApp] = useState<SandboxApp>(draft);

  useEffect(() => {
    if (initialApp !== undefined && publicPathProp !== undefined) return;
    let cancelled = false;
    void callApi<{ published: SandboxApp | null; publicUrl?: string; aiAvailable?: boolean }>(endpoint, { method: "GET" }).then((result) => {
      if (cancelled || !result.ok) return;
      if (initialApp === undefined && result.data.published) {
        setPublished(result.data.published);
        setDraft(result.data.published);
        setPreviewApp(result.data.published);
        setPrompt(result.data.published.prompt ?? "");
        setRole((current) => current || result.data.published?.role || "");
      }
      if (publicPathProp === undefined && result.data.publicUrl) setPublicPath(result.data.publicUrl);
      setAiAvailable(Boolean(result.data.aiAvailable));
    });
    return () => {
      cancelled = true;
    };
  }, [endpoint, initialApp, publicPathProp]);

  const validation = useMemo(() => validateSandboxHtml(sanitizeSandboxHtml(draft.html).html), [draft.html]);

  useEffect(() => {
    if (!validation.ok) return undefined;
    const timer = window.setTimeout(() => setPreviewApp(draft), 250);
    return () => window.clearTimeout(timer);
  }, [draft, validation.ok]);

  const loadApp = useCallback((app: SandboxApp) => {
    setDraft(app);
    setPreviewApp(app);
  }, []);

  function chooseTemplate(id: SandboxTemplateId) {
    setError(null);
    setNotice(null);
    loadApp(renderSandboxTemplate(id, { role, prompt }));
  }

  async function generate() {
    setError(null);
    setNotice(null);
    if (prompt.trim().length < 8) {
      setError("Describe the tool you want in a sentence or two first.");
      return;
    }
    setBusy("generate");
    const result = await callApi<{ app: SandboxApp; source: "ai" | "template-remix"; notes?: string }>(endpoint, {
      method: "POST",
      body: JSON.stringify({
        prompt: prompt.trim(),
        role: role.trim() || undefined,
        title: draft.title.trim() || undefined,
        theme: draft.theme,
        ...(draft.templateId === "custom" && draft.html ? { currentHtml: draft.html } : {}),
      }),
    });
    setBusy(null);
    if (!result.ok) {
      setError(result.error.message ?? "Could not build that right now.");
      return;
    }
    loadApp({ ...result.data.app, theme: draft.theme });
    setNotice(result.data.notes ?? (result.data.source === "ai" ? "Generated. Preview it, tweak it, then publish." : "Started from the closest template."));
  }

  async function publish() {
    setError(null);
    setNotice(null);
    if (!validation.ok) {
      setError(validation.issues[0] ?? "Fix the code issues first.");
      return;
    }
    setBusy("publish");
    const result = await callApi<{ app: SandboxApp; publicUrl: string }>(endpoint, {
      method: "PUT",
      body: JSON.stringify({ app: { ...draft, prompt: prompt.trim() || undefined, role: role.trim() || undefined } }),
    });
    setBusy(null);
    if (!result.ok) {
      setError(result.error.message ?? "Could not publish right now.");
      return;
    }
    setPublished(result.data.app);
    setPublicPath(result.data.publicUrl);
    setNotice(`Published. Visitors can now use it on ${result.data.publicUrl}.`);
    onPublished?.(result.data.app, result.data.publicUrl);
  }

  async function unpublish() {
    setError(null);
    setNotice(null);
    setBusy("unpublish");
    const result = await callApi<{ unpublished: boolean }>(endpoint, { method: "DELETE" });
    setBusy(null);
    if (!result.ok) {
      setError(result.error.message ?? "Could not unpublish right now.");
      return;
    }
    setPublished(null);
    setNotice("Taken down. Your proof page no longer shows this app.");
    onUnpublished?.();
  }

  const dirty = !published || published.html !== draft.html || published.title !== draft.title || published.theme !== draft.theme;
  const sizeKb = Math.round(validation.sizeBytes / 100) / 10;

  return (
    <div className={styles.studio} data-testid="sandbox-studio">
      <div className={styles.intro}>
        <p className="rm-kicker">Proof Studio · Live app</p>
        <h2 className="rm-h2">Build something visitors can use</h2>
        <p className="rm-p">
          Start from a working template or describe the tool you want. It runs in a locked sandbox, so hiring managers can click it
          on your proof page without it touching anything else.
        </p>
      </div>

      <section className="rm-card" aria-label="Start from a template" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <h3 className="rm-h3">1. Pick a starting point</h3>
        <div className={styles.templates}>
          {SANDBOX_TEMPLATE_LIST.map((template) => (
            <button
              key={template.id}
              type="button"
              className={styles.template}
              aria-pressed={draft.templateId === template.id}
              onClick={() => chooseTemplate(template.id)}
              data-testid={`sandbox-template-${template.id}`}
            >
              <span className={styles.templateName}>{template.shortLabel}</span>
              <span className={styles.templateSummary}>{template.summary}</span>
            </button>
          ))}
        </div>
        <div className={styles.promptRow}>
          <div className={styles.field}>
            <label className="rm-label" htmlFor={`${formId}-prompt`}>Or describe the tool you want</label>
            <textarea
              id={`${formId}-prompt`}
              className="rm-textarea"
              rows={3}
              maxLength={800}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g. A claims intake checklist that scores how complete a file is and tells the adjuster what to ask for next."
            />
          </div>
          <div className={styles.field}>
            <label className="rm-label" htmlFor={`${formId}-role`}>Target role</label>
            <input id={`${formId}-role`} className="rm-input" maxLength={120} value={role} onChange={(e) => setRole(e.target.value)} placeholder="e.g. Claims Automation Lead" />
          </div>
        </div>
        <div className={styles.buttonRow}>
          <button type="button" className="rm-btn rm-btn--primary rm-btn--sm" onClick={generate} disabled={busy !== null} data-testid="sandbox-generate">
            {busy === "generate" ? "Building…" : draft.templateId === "custom" ? "Remix with AI" : "Generate"}
          </button>
          {aiAvailable === false ? <span className={styles.count}>AI isn&apos;t configured here, so Generate picks and retitles the closest template.</span> : null}
        </div>
      </section>

      <section className={styles.split} aria-label="Edit and preview">
        <div className={`rm-card ${styles.editPane}`}>
          <h3 className="rm-h3">2. Make it yours</h3>
          <div className={styles.metaRow}>
            <div className={styles.field}>
              <label className="rm-label" htmlFor={`${formId}-title`}>Title</label>
              <input
                id={`${formId}-title`}
                className="rm-input"
                maxLength={SANDBOX_TITLE_MAX}
                value={draft.title}
                onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
              />
            </div>
            <div className={styles.field}>
              <label className="rm-label" htmlFor={`${formId}-theme`}>Theme</label>
              <select
                id={`${formId}-theme`}
                className="rm-select"
                value={draft.theme}
                onChange={(e) => {
                  const next = e.target.value;
                  if (isSandboxTheme(next)) setDraft((d) => ({ ...d, theme: next }));
                }}
              >
                {SANDBOX_THEMES.map((theme) => (
                  <option key={theme.id} value={theme.id}>{theme.label}</option>
                ))}
              </select>
            </div>
          </div>
          <div className={styles.field}>
            <label className="rm-label" htmlFor={`${formId}-code`}>Code (HTML, CSS and JavaScript in one file)</label>
            <textarea
              id={`${formId}-code`}
              className={`rm-textarea ${styles.code}`}
              spellCheck={false}
              value={draft.html}
              onChange={(e) => setDraft((d) => ({ ...d, html: e.target.value }))}
              data-testid="sandbox-code"
            />
            <span className={styles.count}>{sizeKb}KB of {Math.round(SANDBOX_MAX_BYTES / 1000)}KB · no network, external files or storage</span>
          </div>
          {!validation.ok ? (
            <div className="rm-alert rm-alert--error" role="alert" data-testid="sandbox-issues">
              <strong>Fix before publishing</strong>
              <ul className={styles.issues}>
                {validation.issues.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <div className={`rm-card ${styles.previewPane}`}>
          <div className={styles.previewBar}>
            <h3 className="rm-h3">3. Try it</h3>
            <div className={styles.buttonRow} role="group" aria-label="Preview width">
              <button type="button" className="rm-btn rm-btn--secondary rm-btn--sm" aria-pressed={device === "desktop"} onClick={() => setDevice("desktop")}>Desktop</button>
              <button type="button" className="rm-btn rm-btn--secondary rm-btn--sm" aria-pressed={device === "mobile"} onClick={() => setDevice("mobile")}>Phone</button>
            </div>
          </div>
          <div className={`${styles.device} ${device === "mobile" ? styles.deviceMobile : ""}`}>
            <SandboxPreviewFrame app={previewApp} height={420} loading="eager" label={previewApp.title} />
          </div>
        </div>
      </section>

      <section className="rm-card" aria-label="Publish" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div className={styles.status}>
          <span className={published ? "rm-chip rm-chip--green" : "rm-chip"}>{published ? "Live on your proof page" : "Not published"}</span>
          {published && dirty ? <span className={styles.count}>You have changes that visitors can&apos;t see yet.</span> : null}
        </div>
        <div className={styles.buttonRow}>
          <button type="button" className="rm-btn rm-btn--primary rm-btn--sm" onClick={publish} disabled={busy !== null || !validation.ok || (Boolean(published) && !dirty)} data-testid="sandbox-publish">
            {busy === "publish" ? "Publishing…" : published ? "Publish changes" : "Publish to my proof page"}
          </button>
          {published ? (
            <button type="button" className="rm-btn rm-btn--secondary rm-btn--sm" onClick={unpublish} disabled={busy !== null} data-testid="sandbox-unpublish">
              {busy === "unpublish" ? "Taking down…" : "Unpublish"}
            </button>
          ) : null}
          {published && publicPath ? (
            <a className="rm-btn rm-btn--secondary rm-btn--sm" href={publicPath} target="_blank" rel="noreferrer">View my page</a>
          ) : null}
        </div>
        {notice ? <p className="rm-alert rm-alert--success" role="status">{notice}</p> : null}
        {error ? <p className="rm-alert rm-alert--error" role="alert">{error}</p> : null}
      </section>
    </div>
  );
}

export default SandboxStudio;
