"use client";

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { SandboxPreviewFrame } from "@/components/proof/sandbox-preview-frame";
import {
  SANDBOX_REFINE_CAPABILITIES,
  SANDBOX_REFINE_INSTRUCTION_MAX,
  SANDBOX_REFINE_SUGGESTIONS,
  refineSandboxApp,
} from "@/lib/proof/sandbox-refine";
import {
  DEMO_SANDBOX_APP,
  pickSandboxTemplateForPrompt,
  SANDBOX_MAX_BYTES,
  SANDBOX_TEMPLATES,
  SANDBOX_TEMPLATE_LIST,
  SANDBOX_THEMES,
  SANDBOX_TITLE_MAX,
  isSandboxTheme,
  normalizeSandboxApp,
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
  /** Optional SSR flag indicating whether AI generation is configured; skips an extra mount GET when provided alongside initialApp + publicPath. */
  initialAiAvailable?: boolean;
  /** Defaults to `/api/proof/sandbox-generate`. */
  endpoint?: string;
  /** Version history API. Defaults to `/api/proof/sandbox-versions`; pass `null` to keep history on this device only. */
  versionsEndpoint?: string | null;
  /** Called after a successful publish. */
  onPublished?: (app: SandboxApp, publicPath: string) => void;
  /** Called after a successful unpublish. */
  onUnpublished?: () => void;
};

type ApiError = { code?: string; message?: string };
type CallResult<T> = { ok: true; data: T } | { ok: false; status: number; error: ApiError };

async function callApi<T>(url: string, init: RequestInit): Promise<CallResult<T>> {
  try {
    const response = await fetch(url, {
      ...init,
      headers: { "content-type": "application/json", ...(init.headers ?? {}) },
      credentials: "same-origin",
    });
    const payload = (await response.json().catch(() => null)) as ({ ok?: boolean; error?: ApiError } & T) | null;
    if (!response.ok || !payload || payload.ok === false) {
      return { ok: false, status: response.status, error: payload?.error ?? { code: `HTTP_${response.status}`, message: "Something went wrong. Try again." } };
    }
    return { ok: true, data: payload };
  } catch {
    return { ok: false, status: 0, error: { code: "NETWORK", message: "Could not reach the server. Check your connection and try again." } };
  }
}

const DEFAULT_ENDPOINT = "/api/proof/sandbox-generate";
const DEFAULT_VERSIONS_ENDPOINT = "/api/proof/sandbox-versions";
export const SANDBOX_HISTORY_STORAGE_KEY = "mast-sandbox-history-v1";
export const SANDBOX_HISTORY_MAX = 15;
const DEVICE_WIDTH = { desktop: 1200, mobile: 390 } as const;

type Device = keyof typeof DEVICE_WIDTH;
type RefineSource = "ai" | "rules" | "template-remix" | "offline";
type VersionOrigin = "template" | "generate" | "refine" | "save" | "restore" | "published";
type ClientVersion = { id: string; label: string; at: string; origin: VersionOrigin; app: SandboxApp };
type ServerVersion = { id: string; kind: "saved" | "published"; label: string; app: SandboxApp; createdAt: string };
type ChangeEntry = { id: string; instruction: string; applied: string[]; source: RefineSource };

const ORIGIN_LABEL: Record<VersionOrigin, string> = {
  template: "Template",
  generate: "Generated",
  refine: "Refined",
  save: "Saved",
  restore: "Restored",
  published: "Published",
};

const SOURCE_LABEL: Record<RefineSource, string> = {
  ai: "AI",
  rules: "Built-in",
  "template-remix": "Template",
  offline: "Offline",
};

function sameApp(a: SandboxApp, b: SandboxApp): boolean {
  return a.html === b.html && a.title === b.title && a.theme === b.theme;
}

function slug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function readLocalHistory(): ClientVersion[] {
  try {
    const raw = window.localStorage.getItem(SANDBOX_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out: ClientVersion[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const entry = item as Partial<ClientVersion>;
      const app = normalizeSandboxApp(entry.app);
      if (!app) continue;
      out.push({
        id: typeof entry.id === "string" ? entry.id.slice(0, 40) : `local-${out.length}`,
        label: typeof entry.label === "string" ? entry.label.slice(0, 90) : app.title,
        at: typeof entry.at === "string" ? entry.at.slice(0, 40) : new Date().toISOString(),
        origin: entry.origin && entry.origin in ORIGIN_LABEL ? entry.origin : "save",
        app,
      });
      if (out.length >= SANDBOX_HISTORY_MAX) break;
    }
    return out;
  } catch {
    return [];
  }
}

function writeLocalHistory(list: ClientVersion[]): void {
  try {
    window.localStorage.setItem(SANDBOX_HISTORY_STORAGE_KEY, JSON.stringify(list.slice(0, SANDBOX_HISTORY_MAX)));
  } catch {
    try {
      window.localStorage.setItem(SANDBOX_HISTORY_STORAGE_KEY, JSON.stringify(list.slice(0, 4)));
    } catch {
      /* storage full or blocked: history stays in memory for this session */
    }
  }
}

function resolveVersionsEndpoint(endpoint: string, versionsEndpoint: string | null | undefined): string | null {
  if (versionsEndpoint !== undefined) return versionsEndpoint;
  if (endpoint === DEFAULT_ENDPOINT) return DEFAULT_VERSIONS_ENDPOINT;
  return endpoint.includes("sandbox-generate") ? endpoint.replace("sandbox-generate", "sandbox-versions") : null;
}

export function SandboxStudio({
  initialApp,
  publicPath: publicPathProp,
  targetRole,
  initialAiAvailable,
  endpoint = DEFAULT_ENDPOINT,
  versionsEndpoint,
  onPublished,
  onUnpublished,
}: SandboxStudioProps) {
  const formId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const versionsUrl = resolveVersionsEndpoint(endpoint, versionsEndpoint);
  const [draft, setDraft] = useState<SandboxApp>(() => {
    if (initialApp) return initialApp;
    const role = targetRole?.trim();
    return role ? renderSandboxTemplate(pickSandboxTemplateForPrompt(role), { role }) : DEMO_SANDBOX_APP;
  });
  const [published, setPublished] = useState<SandboxApp | null>(initialApp ?? null);
  const [publicPath, setPublicPath] = useState<string | null>(publicPathProp ?? null);
  const [prompt, setPrompt] = useState(initialApp?.prompt ?? "");
  const [role, setRole] = useState(initialApp?.role ?? targetRole ?? "");
  const [instruction, setInstruction] = useState("");
  const [tab, setTab] = useState<"preview" | "code">("preview");
  const [device, setDevice] = useState<Device>("desktop");
  const [busy, setBusy] = useState<"generate" | "refine" | "publish" | "unpublish" | "save" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Which card shows the notice/error, so feedback appears next to the control that caused it. */
  const [messageArea, setMessageArea] = useState<"start" | "refine" | "history" | "publish">("publish");
  const [aiAvailable, setAiAvailable] = useState<boolean | null>(initialAiAvailable ?? null);
  const [changeLog, setChangeLog] = useState<ChangeEntry[]>([]);
  const [history, setHistory] = useState<ClientVersion[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [serverVersions, setServerVersions] = useState<ServerVersion[]>([]);
  // The code box is edited freely; the preview only follows once the code passes validation.
  const [previewApp, setPreviewApp] = useState<SandboxApp>(draft);
  const idSeq = useRef(0);
  const nextId = useCallback((prefix: string) => {
    idSeq.current += 1;
    return `${prefix}-${Date.now().toString(36)}-${idSeq.current}`;
  }, []);

  /* ---------------- version history ---------------- */

  const pushVersion = useCallback(
    (app: SandboxApp, label: string, origin: VersionOrigin) => {
      setHistory((prev) => {
        if (prev[0] && sameApp(prev[0].app, app) && origin !== "save") return prev;
        const entry: ClientVersion = { id: nextId("v"), label: label.replace(/\s+/g, " ").trim().slice(0, 90), at: new Date().toISOString(), origin, app };
        return [entry, ...prev].slice(0, SANDBOX_HISTORY_MAX);
      });
    },
    [nextId],
  );

  useEffect(() => {
    setHistory(readLocalHistory());
    setHistoryLoaded(true);
  }, []);

  useEffect(() => {
    if (historyLoaded) writeLocalHistory(history);
  }, [history, historyLoaded]);

  const loadServerVersions = useCallback(async () => {
    if (!versionsUrl) return;
    const result = await callApi<{ versions?: ServerVersion[] }>(versionsUrl, { method: "GET" });
    if (!result.ok || !Array.isArray(result.data.versions)) return;
    const safe: ServerVersion[] = [];
    for (const version of result.data.versions) {
      const app = normalizeSandboxApp(version?.app);
      if (!app) continue;
      safe.push({
        id: String(version.id ?? safe.length),
        kind: version.kind === "published" ? "published" : "saved",
        label: String(version.label ?? app.title).slice(0, 90),
        app,
        createdAt: String(version.createdAt ?? ""),
      });
    }
    setServerVersions(safe.slice(0, 12));
  }, [versionsUrl]);

  useEffect(() => {
    // When mounted inside a hidden ProofTabs panel, defer loading server
    // version history until the learner actually opens the Sandbox tab.
    const hiddenPanel = rootRef.current?.closest?.('[role="tabpanel"][hidden]');
    if (!hiddenPanel) {
      void loadServerVersions();
      return undefined;
    }
    let loaded = false;
    const observer = new MutationObserver(() => {
      if (loaded || hiddenPanel.hasAttribute("hidden")) return;
      loaded = true;
      observer.disconnect();
      void loadServerVersions();
    });
    observer.observe(hiddenPanel, { attributes: true, attributeFilter: ["hidden"] });
    return () => observer.disconnect();
  }, [loadServerVersions]);

  /* ---------------- initial load ---------------- */

  useEffect(() => {
    // Skip redundant GET when SSR already supplied the app, path, and AI flag.
    if (initialApp !== undefined && publicPathProp !== undefined && initialAiAvailable !== undefined) {
      return undefined;
    }
    let cancelled = false;
    void callApi<{ published: SandboxApp | null; publicUrl?: string; aiAvailable?: boolean }>(endpoint, { method: "GET" }).then((result) => {
      if (cancelled || !result.ok) return;
      if (initialApp === undefined && result.data.published) {
        const live = normalizeSandboxApp(result.data.published);
        if (live) {
          setPublished(live);
          setDraft(live);
          setPreviewApp(live);
          setPrompt(live.prompt ?? "");
          setRole((current) => current || live.role || "");
        }
      }
      if (publicPathProp === undefined && result.data.publicUrl) setPublicPath(result.data.publicUrl);
      setAiAvailable(Boolean(result.data.aiAvailable));
    });
    return () => {
      cancelled = true;
    };
  }, [endpoint, initialAiAvailable, initialApp, publicPathProp]);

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

  function resetMessages(area: "start" | "refine" | "history" | "publish") {
    setError(null);
    setNotice(null);
    setMessageArea(area);
  }

  function messages(area: "start" | "refine" | "history" | "publish") {
    if (messageArea !== area) return null;
    return (
      <>
        {notice ? <p className="rm-alert rm-alert--success" role="status">{notice}</p> : null}
        {error ? <p className="rm-alert rm-alert--error" role="alert">{error}</p> : null}
      </>
    );
  }

  /* ---------------- preview scaling ---------------- */

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [viewportWidth, setViewportWidth] = useState(0);
  const [stageHeight, setStageHeight] = useState(0);

  useEffect(() => {
    const viewport = viewportRef.current;
    const stage = stageRef.current;
    if (!viewport || !stage) return undefined;
    const update = () => {
      setViewportWidth(viewport.clientWidth);
      setStageHeight(stage.offsetHeight);
    };
    update();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", update);
      return () => window.removeEventListener("resize", update);
    }
    const observer = new ResizeObserver(update);
    observer.observe(viewport);
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  const deviceWidth = DEVICE_WIDTH[device];
  const measured = viewportWidth > 0 && stageHeight > 0;
  const scale = viewportWidth > 0 ? Math.min(1, viewportWidth / deviceWidth) : 1;
  const stageLeft = measured ? Math.max(0, Math.floor((viewportWidth - deviceWidth * scale) / 2)) : 0;
  const viewportStyle: React.CSSProperties | undefined = measured ? { height: Math.ceil(stageHeight * scale) } : undefined;
  const stageStyle: React.CSSProperties | undefined = viewportWidth > 0
    ? { position: "absolute", top: 0, left: stageLeft, width: deviceWidth, transform: scale < 1 ? `scale(${scale})` : undefined, transformOrigin: "top left" }
    : undefined;

  /* ---------------- actions ---------------- */

  function chooseTemplate(id: SandboxTemplateId) {
    resetMessages("start");
    const app = renderSandboxTemplate(id, { role, prompt });
    loadApp(app);
    pushVersion(app, `Template: ${SANDBOX_TEMPLATES[id].shortLabel}`, "template");
  }

  async function generate() {
    resetMessages("start");
    if (prompt.trim().length < 8) {
      setError("Describe the tool you want in a sentence or two first.");
      return;
    }
    setBusy("generate");
    const result = await callApi<{ app: SandboxApp; source: RefineSource; notes?: string }>(endpoint, {
      method: "POST",
      body: JSON.stringify({
        mode: "create",
        prompt: prompt.trim(),
        role: role.trim() || undefined,
        title: draft.title.trim() || undefined,
        theme: draft.theme,
      }),
    });
    setBusy(null);
    if (!result.ok) {
      setError(result.error.message ?? "Could not build that right now.");
      return;
    }
    const app = normalizeSandboxApp({ ...result.data.app, theme: draft.theme });
    if (!app) {
      setError("That build didn't pass the sandbox safety checks. Try again.");
      return;
    }
    loadApp(app);
    pushVersion(app, `Generated: ${prompt.trim().slice(0, 60)}`, "generate");
    setNotice(result.data.notes ?? (result.data.source === "ai" ? "Generated. Preview it, refine it, then publish." : "Started from the closest template."));
  }

  async function refine(raw: string) {
    resetMessages("refine");
    const text = raw.replace(/\s+/g, " ").trim().slice(0, SANDBOX_REFINE_INSTRUCTION_MAX);
    if (text.length < 2) {
      setError("Say what you want to change first, or tap a quick change.");
      return;
    }
    if (!validation.ok) {
      setError("Fix the code issues in Inspect / Edit code before refining.");
      setTab("code");
      return;
    }
    const base = draft;
    setBusy("refine");
    const result = await callApi<{ app: SandboxApp; source: RefineSource; applied?: string[]; notes?: string }>(endpoint, {
      method: "POST",
      body: JSON.stringify({
        mode: "refine",
        instruction: text,
        currentHtml: base.html,
        currentTitle: base.title.trim().slice(0, SANDBOX_TITLE_MAX) || undefined,
        templateId: base.templateId,
        theme: base.theme,
        role: role.trim() || undefined,
        prompt: prompt.trim().slice(0, 800) || undefined,
      }),
    });
    setBusy(null);

    let candidate: SandboxApp;
    let applied: string[];
    let source: RefineSource;
    let notes: string | undefined;
    if (result.ok) {
      candidate = result.data.app;
      applied = Array.isArray(result.data.applied) ? result.data.applied.filter((a) => typeof a === "string").slice(0, 8) : [];
      source = result.data.source;
      notes = result.data.notes;
    } else if (result.status === 400 || result.status === 422 || result.status === 429) {
      setError(result.error.message ?? "That change couldn't be applied.");
      return;
    } else {
      // Server unreachable or failing: the deterministic refiner is pure, so run it right here.
      const local = refineSandboxApp(base, text);
      candidate = local.app;
      applied = local.applied;
      source = "offline";
      notes = local.unmatched
        ? `Couldn't reach the server, and the built-in refiner didn't recognise that. It understands: ${SANDBOX_REFINE_CAPABILITIES}.`
        : "Applied on this device with the built-in refiner.";
    }

    if (!applied.length) {
      setNotice(notes ?? "Nothing changed. Try one of the quick changes.");
      return;
    }
    const next = normalizeSandboxApp({ ...candidate, prompt: candidate.prompt ?? base.prompt, role: candidate.role ?? base.role });
    if (!next) {
      setError("That change didn't pass the sandbox safety checks, so your app is unchanged.");
      return;
    }
    loadApp(next);
    setChangeLog((prev) => [{ id: nextId("c"), instruction: text, applied, source }, ...prev].slice(0, 30));
    pushVersion(next, `Refined: ${text}`, "refine");
    setInstruction("");
    setNotice(notes ?? "Change applied.");
  }

  function appPayload(app: SandboxApp) {
    return {
      templateId: app.templateId,
      title: app.title.trim().slice(0, SANDBOX_TITLE_MAX) || "Interactive proof",
      theme: app.theme,
      html: app.html,
      prompt: prompt.trim().slice(0, 800) || undefined,
      role: role.trim().slice(0, 120) || undefined,
    };
  }

  async function saveVersion() {
    resetMessages("history");
    if (!validation.ok) {
      setError(validation.issues[0] ?? "Fix the code issues first.");
      return;
    }
    pushVersion(draft, `Saved: ${draft.title}`, "save");
    if (!versionsUrl) {
      setNotice("Saved on this device.");
      return;
    }
    setBusy("save");
    const result = await callApi<{ version: ServerVersion }>(versionsUrl, {
      method: "POST",
      body: JSON.stringify({ app: appPayload(draft), label: `Saved: ${draft.title}`.slice(0, 80) }),
    });
    setBusy(null);
    if (!result.ok) {
      setNotice(`Saved on this device. Your account copy didn't save: ${result.error.message ?? "try again later"}.`);
      return;
    }
    const app = normalizeSandboxApp(result.data.version?.app);
    if (app) setServerVersions((prev) => [{ ...result.data.version, app }, ...prev].slice(0, 12));
    setNotice("Saved to your version history.");
  }

  function restore(app: SandboxApp, label: string) {
    resetMessages("history");
    const safe = normalizeSandboxApp(app);
    if (!safe) {
      setError("That version can't run in the sandbox any more.");
      return;
    }
    loadApp(safe);
    pushVersion(safe, `Restored: ${label}`.slice(0, 90), "restore");
    setNotice(`Restored "${label}". Publish to make it live.`);
  }

  async function publish() {
    resetMessages("publish");
    if (!validation.ok) {
      setError(validation.issues[0] ?? "Fix the code issues first.");
      return;
    }
    setBusy("publish");
    const result = await callApi<{ app: SandboxApp; publicUrl: string }>(endpoint, {
      method: "PUT",
      body: JSON.stringify({ app: appPayload(draft) }),
    });
    setBusy(null);
    if (!result.ok) {
      setError(result.error.message ?? "Could not publish right now.");
      return;
    }
    setPublished(result.data.app);
    setPublicPath(result.data.publicUrl);
    setNotice(`Published. Visitors can now use it on ${result.data.publicUrl}.`);
    void loadServerVersions();
    onPublished?.(result.data.app, result.data.publicUrl);
  }

  async function unpublish() {
    resetMessages("publish");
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

  function onTabKey(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight" && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    const next = event.key === "Home" ? "preview" : event.key === "End" ? "code" : tab === "preview" ? "code" : "preview";
    setTab(next);
    const el = document.getElementById(`${formId}-tab-${next}`);
    el?.focus();
  }

  const dirty = !published || published.html !== draft.html || published.title !== draft.title || published.theme !== draft.theme;
  const sizeKb = Math.round(validation.sizeBytes / 100) / 10;
  const disabled = busy !== null;

  return (
    <div ref={rootRef} className={styles.studio} data-testid="sandbox-studio">
      <div className={styles.intro}>
        <p className="rm-kicker">Proof Studio · Live app builder</p>
        <h2 className="rm-h2">Build something visitors can use</h2>
        <p className="rm-p">
          Start from a working template or describe the tool you want, then refine it one change at a time. It runs in a locked
          sandbox, so hiring managers can click it on your proof page without it touching anything else.
        </p>
      </div>

      <section className={`rm-card ${styles.card}`} aria-label="Start from a template">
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
            <label className="rm-label" htmlFor={`${formId}-prompt`}>Or describe what to build</label>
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
          <button type="button" className="rm-btn rm-btn--primary rm-btn--sm" onClick={generate} disabled={disabled} data-testid="sandbox-generate">
            {busy === "generate" ? "Building…" : "Generate"}
          </button>
          {aiAvailable === false ? <span className={styles.count}>AI isn&apos;t configured here, so Generate picks and retitles the closest template.</span> : null}
        </div>
        {messages("start")}
      </section>

      <div className={styles.workspace}>
        <section className={`rm-card ${styles.card} ${styles.refinePane}`} aria-label="Refine your app" data-testid="sandbox-refine">
          <h3 className="rm-h3">2. Refine it</h3>
          <p className={styles.help}>Say what to change. Each change is applied to your current app and keeps the rest working.</p>
          <form
            className={styles.refineForm}
            onSubmit={(e) => {
              e.preventDefault();
              void refine(instruction);
            }}
          >
            <label className="rm-label" htmlFor={`${formId}-refine`}>What should change?</label>
            <div className={styles.refineRow}>
              <input
                id={`${formId}-refine`}
                className="rm-input"
                maxLength={SANDBOX_REFINE_INSTRUCTION_MAX}
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
                placeholder='e.g. "Add CSV export" or "Rename to Claims Desk"'
                data-testid="sandbox-refine-input"
              />
              <button type="submit" className="rm-btn rm-btn--primary rm-btn--sm" disabled={disabled} data-testid="sandbox-refine-apply">
                {busy === "refine" ? "Applying…" : "Apply"}
              </button>
            </div>
          </form>
          <div className={styles.chips} role="group" aria-label="Quick changes">
            {SANDBOX_REFINE_SUGGESTIONS.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                className={styles.chip}
                onClick={() => void refine(suggestion)}
                disabled={disabled}
                data-testid={`sandbox-chip-${slug(suggestion)}`}
              >
                {suggestion}
              </button>
            ))}
          </div>
          {messages("refine")}
          {aiAvailable === false ? <p className={styles.count}>Built-in refiner (no AI key here). It understands {SANDBOX_REFINE_CAPABILITIES}.</p> : null}
          <div className={styles.log} data-testid="sandbox-changelog">
            <h4 className={styles.subhead}>Change log</h4>
            {changeLog.length ? (
              <ol className={styles.logList}>
                {changeLog.map((entry) => (
                  <li key={entry.id} className={styles.logItem}>
                    <div className={styles.logHead}>
                      <span className={styles.logInstruction}>{entry.instruction}</span>
                      <span className={styles.badge}>{SOURCE_LABEL[entry.source]}</span>
                    </div>
                    <ul className={styles.logApplied}>
                      {entry.applied.map((item, index) => (
                        <li key={`${entry.id}-${index}`}>{item}</li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ol>
            ) : (
              <p className={styles.count}>No changes yet. Try a quick change above.</p>
            )}
          </div>
        </section>

        <section className={`rm-card ${styles.card} ${styles.builderPane}`} aria-label="Preview and code">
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

          <div className={styles.toolbar}>
            <div className={styles.tabs} role="tablist" aria-label="Preview or code">
              <button
                type="button"
                role="tab"
                id={`${formId}-tab-preview`}
                aria-selected={tab === "preview"}
                aria-controls={`${formId}-panel-preview`}
                tabIndex={tab === "preview" ? 0 : -1}
                className={styles.tab}
                onClick={() => setTab("preview")}
                onKeyDown={onTabKey}
                data-testid="sandbox-tab-preview"
              >
                Live preview
              </button>
              <button
                type="button"
                role="tab"
                id={`${formId}-tab-code`}
                aria-selected={tab === "code"}
                aria-controls={`${formId}-panel-code`}
                tabIndex={tab === "code" ? 0 : -1}
                className={styles.tab}
                onClick={() => setTab("code")}
                onKeyDown={onTabKey}
                data-testid="sandbox-tab-code"
              >
                Inspect / Edit code
                {!validation.ok ? <span className={styles.issueDot} aria-label={`${validation.issues.length} issues`}>{validation.issues.length}</span> : null}
              </button>
            </div>
            <div className={styles.segmented} role="group" aria-label="Preview device" hidden={tab !== "preview"}>
              <button type="button" className={styles.segment} aria-pressed={device === "desktop"} onClick={() => setDevice("desktop")} data-testid="sandbox-device-desktop">
                Desktop <span className={styles.segmentHint}>1200px</span>
              </button>
              <button type="button" className={styles.segment} aria-pressed={device === "mobile"} onClick={() => setDevice("mobile")} data-testid="sandbox-device-mobile">
                Mobile <span className={styles.segmentHint}>390px</span>
              </button>
            </div>
          </div>

          <div role="tabpanel" id={`${formId}-panel-preview`} aria-labelledby={`${formId}-tab-preview`} hidden={tab !== "preview"} className={styles.panel}>
            {!validation.ok ? (
              <p className="rm-alert rm-alert--error" role="status">
                Preview paused: the code has {validation.issues.length} issue{validation.issues.length === 1 ? "" : "s"}.{" "}
                <button type="button" className={styles.linkButton} onClick={() => setTab("code")}>Open Inspect / Edit code</button>
              </p>
            ) : null}
            <div ref={viewportRef} className={styles.viewport} style={viewportStyle} data-device={device} data-testid="sandbox-viewport">
              <div ref={stageRef} className={styles.stage} style={stageStyle}>
                <SandboxPreviewFrame app={previewApp} height={device === "desktop" ? 640 : 560} maxHeight={1800} loading="eager" label={previewApp.title} />
              </div>
            </div>
            <p className={styles.count}>
              {device === "desktop" ? "Desktop, 1200px wide" : "Mobile, 390px wide"}
              {scale < 1 && viewportWidth > 0 ? `, shown at ${Math.round(scale * 100)}% to fit` : ""}. Fully interactive.
            </p>
          </div>

          <div role="tabpanel" id={`${formId}-panel-code`} aria-labelledby={`${formId}-tab-code`} hidden={tab !== "code"} className={styles.panel}>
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
        </section>

        <section className={`rm-card ${styles.card} ${styles.historyPane}`} aria-label="Version history" data-testid="sandbox-history">
          <div className={styles.historyHead}>
            <h3 className="rm-h3">Version history</h3>
            <button type="button" className="rm-btn rm-btn--secondary rm-btn--sm" onClick={saveVersion} disabled={disabled} data-testid="sandbox-save-version">
              {busy === "save" ? "Saving…" : "Save version"}
            </button>
          </div>
          {messages("history")}
          <p className={styles.help}>
            Every template, build and change is kept on this device (last {SANDBOX_HISTORY_MAX}). Save version also keeps a copy in your account.
          </p>
          {history.length ? (
            <ul className={styles.versionList}>
              {history.map((version, index) => (
                <li key={version.id} className={styles.versionItem}>
                  <div className={styles.versionText}>
                    <span className={styles.versionLabel}>{version.label}</span>
                    <span className={styles.count}>
                      {ORIGIN_LABEL[version.origin]} · {formatWhen(version.at)}
                      {index === 0 && sameApp(version.app, draft) ? " · current" : ""}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="rm-btn rm-btn--secondary rm-btn--sm"
                    onClick={() => restore(version.app, version.label)}
                    disabled={disabled || sameApp(version.app, draft)}
                    data-testid={`sandbox-restore-local-${index}`}
                  >
                    Restore
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.count}>No versions yet. Pick a template, generate or refine to start your history.</p>
          )}
          {serverVersions.length ? (
            <>
              <h4 className={styles.subhead}>In your account</h4>
              <ul className={styles.versionList} data-testid="sandbox-server-versions">
                {serverVersions.map((version, index) => (
                  <li key={`${version.kind}-${version.id}`} className={styles.versionItem}>
                    <div className={styles.versionText}>
                      <span className={styles.versionLabel}>{version.label}</span>
                      <span className={styles.count}>{version.kind === "published" ? "Published" : "Saved"} · {formatWhen(version.createdAt)}</span>
                    </div>
                    <button
                      type="button"
                      className="rm-btn rm-btn--secondary rm-btn--sm"
                      onClick={() => restore(version.app, version.label)}
                      disabled={disabled || sameApp(version.app, draft)}
                      data-testid={`sandbox-restore-server-${index}`}
                    >
                      Restore
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </section>
      </div>

      <section className={`rm-card ${styles.card}`} aria-label="Publish">
        <h3 className="rm-h3">3. Publish live</h3>
        <div className={styles.status}>
          <span className={published ? "rm-chip rm-chip--green" : "rm-chip"}>{published ? "Live on your proof page" : "Not published"}</span>
          {published && dirty ? <span className={styles.count}>You have changes that visitors can&apos;t see yet.</span> : null}
        </div>
        <div className={styles.buttonRow}>
          <button
            type="button"
            className="rm-btn rm-btn--primary rm-btn--sm"
            onClick={publish}
            disabled={disabled || !validation.ok || (Boolean(published) && !dirty)}
            data-testid="sandbox-publish"
          >
            {busy === "publish" ? "Publishing…" : published ? (dirty ? "Publish changes" : "Published") : "Publish live"}
          </button>
          {published ? (
            <button type="button" className="rm-btn rm-btn--secondary rm-btn--sm" onClick={unpublish} disabled={disabled} data-testid="sandbox-unpublish">
              {busy === "unpublish" ? "Taking down…" : "Unpublish"}
            </button>
          ) : null}
          {published && publicPath ? (
            <a className="rm-btn rm-btn--secondary rm-btn--sm" href={publicPath} target="_blank" rel="noreferrer" data-testid="sandbox-view-page">
              View page
            </a>
          ) : null}
        </div>
        {messages("publish")}
      </section>
    </div>
  );
}

export default SandboxStudio;
