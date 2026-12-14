"use client";

import React, { useCallback, useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import { CAREER_MAP_INPUT_MAX_CHARS, CAREER_MAP_STARTER_CHIPS, applyStarterChipPrompt, isUnchangedStarterText, type CareerMapSource } from "@aitutor/shared";
import { trackAdCareerMapEmailSaved, trackAdContentView } from "@/lib/ad-conversions";
import { recordCareerMapCompleted } from "./completion-tracking";
import { captureAnalyticsEvent, getOrCreateFunnelVisitorId } from "@/lib/analytics";
import { deferPixelPageView, suppressPixelAutoPageViews } from "@/lib/fb-pixel";
import { CAREER_MAP_DRAFT_STORAGE_KEY } from "@/lib/career-map/constants";
import { isModelLabFrom, setModelLabIntentCookie } from "@/lib/model-lab/intent";
import {
  CAREER_MAP_UPLOAD_ACCEPT,
  careerMapLandingContext,
  careerMapProgressMessage,
  checkCareerMapInput,
  checkUploadFile,
  describeCareerMapEmailError,
  describeCareerMapError,
  formatCharacterCount,
  shortCareerMapInputHint,
  formatCount,
  isLikelyEmail,
  parseCareerMapDraft,
  shouldAutoStart,
  prefillStarterChip,
  type ApiErrorInput,
  type CareerMapErrorCopy,
} from "./input-helpers";
import { CareerMapProgressSteps } from "./progress-steps";
import styles from "./career-map.module.css";

/**
 * /map input flow: paste, upload (extract -> review -> edit) or describe
 * (including 1-tap mobile starter chips), two-phase prepare + POST /api/career-map
 * so wait-screen emails save immediately to Supabase, then redirect to /map/[token].
 */

type Phase = "form" | "extracting" | "generating" | "redirecting";

type ApiFailure = {
  ok: false;
  error?: {
    code?: string;
    message?: string;
    reason?: string;
    retryAfterSeconds?: number;
    recoveryAction?: string;
  };
};
type PrepareSuccess = { ok: true; prepared: true; token: string; canCaptureEmail?: boolean };
type GenerateSuccess = { ok: true; token: string; mapPath: string; view?: { map?: { primary?: { titleId?: string; fit?: string } } | null } };
type ExtractSuccess = { ok: true; text: string; chars: number; truncated: boolean };

const MODES: Array<{ id: CareerMapSource; label: string }> = [
  { id: "paste", label: "Paste résumé" },
  { id: "upload", label: "Upload a file" },
  { id: "describe", label: "Describe your last job" },
];

const PLACEHOLDERS: Record<CareerMapSource, string> = {
  paste: "Paste your résumé or describe a typical day at work.",
  upload: "",
  describe:
    "E.g. Operations manager at a logistics firm for 6 years — scheduling, Excel, vendor management...",
};

function retryAfterFrom(res: Response, body: ApiFailure | null): number | undefined {
  const fromBody = body?.error?.retryAfterSeconds;
  if (typeof fromBody === "number" && Number.isFinite(fromBody)) return fromBody;
  const header = Number(res.headers.get("retry-after"));
  return Number.isFinite(header) && header > 0 ? header : undefined;
}

async function readFailure(res: Response): Promise<ApiErrorInput> {
  const body = (await res.json().catch(() => null)) as ApiFailure | null;
  return {
    code: body?.error?.code ?? (res.status === 504 ? "TIMEOUT" : null),
    status: res.status,
    reason: body?.error?.reason ?? null,
    retryAfterSeconds: retryAfterFrom(res, body) ?? null,
  };
}

export type CareerMapInputProps = {
  /** `from` search param: "home" means the landing hero handed over a draft. */
  from?: string | null;
  /** `?upload=1` opens the upload flow. */
  startWithUpload?: boolean;
  /** `?lp=<ad id>`: the ad page that sent the visitor (analytics only). */
  lp?: string | null;
  /** `?chip=<starter chip id>`: pre-applied on mount when there is no hand-off draft (never with from=lp). */
  chip?: string | null;
  /** Paste-box placeholder for the ad landing page that sent the visitor (from=lp). */
  placeholder?: string | null;
};

export function CareerMapInput({ from = null, startWithUpload = false, lp = null, chip = null, placeholder = null }: CareerMapInputProps) {
  const landingContext = careerMapLandingContext({ lp, chip });
  const router = useRouter();
  const [mode, setMode] = useState<CareerMapSource>(startWithUpload ? "upload" : "paste");
  const [texts, setTexts] = useState<Record<CareerMapSource, string>>({ paste: "", upload: "", describe: "" });
  const [upload, setUpload] = useState<{ fileName: string; truncated: boolean } | null>(null);
  const [phase, setPhase] = useState<Phase>("form");
  const [error, setError] = useState<CareerMapErrorCopy | null>(null);
  const [touched, setTouched] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [retryAt, setRetryAt] = useState<number | null>(null);
  const reminder=useRef(false);
  const [waitEmail, setWaitEmail] = useState("");
  const [waitEmailBusy, setWaitEmailBusy] = useState(false);
  const [waitEmailError, setWaitEmailError] = useState<string | null>(null);
  const [waitEmailSaved, setWaitEmailSaved] = useState<string | null>(null);
  const [canWaitCaptureEmail, setCanWaitCaptureEmail] = useState(true);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const uploadButtonRef = useRef<HTMLButtonElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  const viewTracked = useRef(false);
  const preparedTokenRef = useRef<string | null>(null);
  const queuedWaitEmailRef = useRef<string | null>(null);

  useEffect(() => {
    if (viewTracked.current) return;
    viewTracked.current = true;
    trackAdContentView({ contentName: "career_map_input", source: from === "lp" ? "ad_landing" : from ? "home_handoff" : "map_page" });
    if (isModelLabFrom(from)) setModelLabIntentCookie();
  }, [from]);

  const text = texts[mode];
  const privacyLine =
    mode === "describe"
      ? "What you write is used to build your map. It isn't shared or sold, and you can delete it any time."
      : "Your résumé is used to build your map. It isn't shared or sold, and you can delete it any time.";
  const check = checkCareerMapInput(text);
  const shortHint = shortCareerMapInputHint(check);
  const showTextarea = mode !== "upload" || upload !== null;

  const setText = useCallback((value: string, target: CareerMapSource = mode) => {
    setTexts((current) => ({ ...current, [target]: value }));
  }, [mode]);

  const saveWaitEmail = useCallback(async (targetToken: string, trimmedEmail: string) => {
    setWaitEmailBusy(true);
    setWaitEmailError(null);
    try {
      const res = await fetch(`/api/career-map/${encodeURIComponent(targetToken)}/email`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email: trimmedEmail, reminder:reminder.current, intent: "map_only" }),
      });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; mapId?:string; emailed?: boolean; error?: { code?: string } };
      if (!res.ok || !body.ok) {
        setWaitEmailError(describeCareerMapEmailError({ code: body.error?.code ?? null, status: res.status }));
        return;
      }
      setWaitEmailSaved(trimmedEmail);
      captureAnalyticsEvent("career_map_email_captured", {
        career_map_id: body.mapId,
        reminder:reminder.current,
        emailed: Boolean(body.emailed),
        placement: "generating_wait",
        intent: "map_only",
      });
      trackAdCareerMapEmailSaved({ emailed: Boolean(body.emailed) });
    } catch {
      setWaitEmailError(describeCareerMapEmailError({ code: "NETWORK_ERROR" }));
    } finally {
      setWaitEmailBusy(false);
    }
  }, []);

  const generate = useCallback(
    async (inputText: string, source: CareerMapSource) => {
      if (started.current) return;
      const local = checkCareerMapInput(inputText);
      if (!local.ok) {
        setTouched(true);
        setError(null);
        return;
      }
      started.current = true;
      preparedTokenRef.current = null;
      queuedWaitEmailRef.current = null;
      setCanWaitCaptureEmail(true);
      setWaitEmailBusy(false);
      setWaitEmailError(null);
      setWaitEmailSaved(null);
      setError(null);
      setPhase("generating");
      setElapsed(0);
      const startedAt = Date.now();
      const trimmedInput = inputText.trim();
      const visitorId = getOrCreateFunnelVisitorId() ?? undefined;
      captureAnalyticsEvent("career_map_started", {
        source,
        chars: local.chars,
        from: from ?? null,
        lp: landingContext.lp,
        chip: landingContext.chip,
        starter_unchanged: isUnchangedStarterText(trimmedInput),
      });

      let failure: ApiErrorInput | null = null;
      try {
        const prepRes = await fetch("/api/career-map", {
          method: "POST",
          headers: { "content-type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ text: trimmedInput, source, visitorId, mode: "prepare" }),
        });
        if (!prepRes.ok) {
          failure = await readFailure(prepRes);
        } else {
          const prepData = (await prepRes.json().catch(() => null)) as PrepareSuccess | ApiFailure | null;
          if (!prepData || !prepData.ok || typeof prepData.token !== "string") {
            failure = { code: (prepData as ApiFailure | null)?.error?.code ?? null, status: prepRes.status };
          } else {
            preparedTokenRef.current = prepData.token;
            const allowWaitEmail = prepData.canCaptureEmail ?? true;
            setCanWaitCaptureEmail(allowWaitEmail);
            if (queuedWaitEmailRef.current) {
              const queued = queuedWaitEmailRef.current;
              queuedWaitEmailRef.current = null;
              if (allowWaitEmail) {
                void saveWaitEmail(prepData.token, queued);
              } else {
                setWaitEmailBusy(false);
              }
            }

            const res = await fetch("/api/career-map", {
              method: "POST",
              headers: { "content-type": "application/json" },
              credentials: "same-origin",
              body: JSON.stringify({ text: trimmedInput, source, visitorId, preparedToken: prepData.token }),
            });
            if (res.ok) {
              const data = (await res.json().catch(() => null)) as GenerateSuccess | ApiFailure | null;
              if (data && data.ok && typeof data.mapPath === "string" && data.mapPath.startsWith("/map/")) {
                // career_map_completed always; the ad Lead only for the visitor's own text.
                recordCareerMapCompleted({
                  text: trimmedInput,
                  source,
                  chars: local.chars,
                  seconds: Math.round((Date.now() - startedAt) / 1000),
                  titleId: data.view?.map?.primary?.titleId ?? null,
                  fit: data.view?.map?.primary?.fit ?? null,
                });
                suppressPixelAutoPageViews();
                deferPixelPageView();
                setPhase("redirecting");
                router.push(data.mapPath as Route);
                return;
              }
              failure = { code: (data as ApiFailure | null)?.error?.code ?? null, status: res.status };
            } else {
              failure = await readFailure(res);
            }
          }
        }
      } catch {
        // Mobile browsers often drop an idle 24s fetch when the screen locks or
        // app backgrounds; recover into /map/[token] if the server draft is running or done.
        if (preparedTokenRef.current) {
          const recoveryToken = preparedTokenRef.current;
          try {
            const checkRes = await fetch(`/api/career-map/${encodeURIComponent(recoveryToken)}`, {
              credentials: "same-origin",
            });
            if (checkRes.ok) {
              const checkData = (await checkRes.json().catch(() => null)) as {
                ok?: boolean;
                view?: { status?: string };
              } | null;
              const status = checkData?.view?.status;
              if (status === "completed" || status === "generating") {
                // If that map page then fails, its "Try again" link returns to
                // /map; keep the text so the person does not retype it.
                try {
                  window.sessionStorage.setItem(
                    CAREER_MAP_DRAFT_STORAGE_KEY,
                    JSON.stringify({ text: trimmedInput, source: source === "describe" ? "describe" : "paste" }),
                  );
                } catch {
                  // Storage can be unavailable (private mode); recovery still works.
                }
                suppressPixelAutoPageViews();
                deferPixelPageView();
                setPhase("redirecting");
                router.push(`/map/${encodeURIComponent(recoveryToken)}` as Route);
                return;
              }
            }
          } catch {
            // Fall through to NETWORK_ERROR if offline completely.
          }
        }
        failure = { code: "NETWORK_ERROR", status: null };
      }

      const copy = describeCareerMapError(failure);
      captureAnalyticsEvent("career_map_failed", { source, chars: local.chars, code: copy.code, status: failure.status ?? null, seconds: Math.round((Date.now() - startedAt) / 1000) });
      started.current = false;
      preparedTokenRef.current = null;
      queuedWaitEmailRef.current = null;
      setWaitEmailBusy(false);
      setError(copy);
      setRetryAt(copy.retryAfterSeconds ? Date.now() + copy.retryAfterSeconds * 1000 : null);
      setPhase("form");
    },
    [router, from, saveWaitEmail, landingContext.lp, landingContext.chip],
  );

  // Hero hand-off: read once, clear, maybe start.
  useEffect(() => {
    let raw: string | null = null;
    try {
      raw = window.sessionStorage.getItem(CAREER_MAP_DRAFT_STORAGE_KEY);
      window.sessionStorage.removeItem(CAREER_MAP_DRAFT_STORAGE_KEY);
    } catch {
      raw = null;
    }
    const draft = parseCareerMapDraft(raw);
    if (!draft) {
      // A ?chip= link pre-fills the matching starter description, except from an
      // ad landing page (from=lp): that visitor came to map their own work, so
      // the box stays empty with the page's own placeholder and the chips stay
      // one tap away.
      const starter = prefillStarterChip({ chip, from, startWithUpload });
      if (starter) {
        setTexts((current) => ({ ...current, paste: applyStarterChipPrompt(current.paste, starter.prompt) }));
        captureAnalyticsEvent("career_map_starter_chip_selected", { chip: starter.id, label: starter.label, location: "map_prefill", lp: landingContext.lp });
        return;
      }
      if (startWithUpload) uploadButtonRef.current?.focus();
      return;
    }
    setMode(draft.source);
    setTexts((current) => ({ ...current, [draft.source]: draft.text }));
    if (shouldAutoStart(draft, from)) {
      void generate(draft.text, draft.source);
    } else {
      setTouched(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on mount
  }, []);

  // Elapsed timer while generating.
  useEffect(() => {
    if (phase !== "generating" && phase !== "redirecting") return;
    const startedAt = Date.now();
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1000)), 1000);
    progressRef.current?.focus();
    return () => window.clearInterval(timer);
  }, [phase]);

  // Clock for the rate-limit countdown.
  useEffect(() => {
    if (!retryAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, [retryAt]);

  function chooseMode(next: CareerMapSource) {
    setMode(next);
    setTouched(false);
    if (error && error.action !== "wait") setError(null);
  }

  function applyStarterChip(chip: (typeof CAREER_MAP_STARTER_CHIPS)[number]) {
    const targetMode: CareerMapSource = mode === "upload" && !upload ? "describe" : mode;
    if (targetMode !== mode) setMode(targetMode);
    setText(applyStarterChipPrompt(texts[targetMode], chip.prompt), targetMode);
    setError(null);
    setTouched(false);
    captureAnalyticsEvent("career_map_starter_chip_selected", { chip: chip.id, label: chip.label, location: "map_page" });
    window.setTimeout(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      const end = el.value.length;
      el.setSelectionRange(end, end);
    }, 0);
  }

  function onWaitEmailSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (waitEmailBusy || waitEmailSaved || !canWaitCaptureEmail) return;
    const trimmed = waitEmail.trim();
    if (!isLikelyEmail(trimmed)) {
      setWaitEmailError(describeCareerMapEmailError({ code: "INVALID_BODY" }));
      return;
    }
    setWaitEmailError(null);
    const token = preparedTokenRef.current;
    if (!token) {
      queuedWaitEmailRef.current = trimmed;
      setWaitEmailBusy(true);
      return;
    }
    void saveWaitEmail(token, trimmed);
  }

  async function extract(file: File) {
    const pre = checkUploadFile(file);
    if (!pre.ok) {
      setError(describeCareerMapError({ code: pre.code }));
      return;
    }
    setError(null);
    setPhase("extracting");
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/career-map/extract", { method: "POST", body: form, credentials: "same-origin" });
      if (!res.ok) {
        const failure = await readFailure(res);
        setError(describeCareerMapError(failure));
        setPhase("form");
        return;
      }
      const data = (await res.json().catch(() => null)) as ExtractSuccess | ApiFailure | null;
      if (!data || !data.ok || typeof data.text !== "string") {
        setError(describeCareerMapError({ code: (data as ApiFailure | null)?.error?.code ?? null, status: res.status }));
        setPhase("form");
        return;
      }
      setTexts((current) => ({ ...current, upload: data.text }));
      setUpload({ fileName: file.name, truncated: Boolean(data.truncated) });
      setTouched(true);
      setPhase("form");
      window.setTimeout(() => textareaRef.current?.focus(), 0);
    } catch {
      setError(describeCareerMapError({ code: "NETWORK_ERROR" }));
      setPhase("form");
    }
  }

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) void extract(file);
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void extract(file);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTouched(true);
    if (retryAt && Date.now() < retryAt) return;
    void generate(text, mode);
  }

  function runErrorAction(copy: CareerMapErrorCopy) {
    switch (copy.action) {
      case "retry":
      case "wait":
        void generate(text, mode);
        return;
      case "edit":
        setError(null);
        textareaRef.current?.focus();
        return;
      case "upload":
        setError(null);
        setMode("upload");
        setUpload(null);
        window.setTimeout(() => fileInputRef.current?.click(), 0);
        return;
      case "paste":
        setError(null);
        setMode("paste");
        window.setTimeout(() => textareaRef.current?.focus(), 0);
        return;
      case "start-over":
        setError(null);
        setTexts({ paste: "", upload: "", describe: "" });
        setUpload(null);
        return;
    }
  }

  if (phase === "generating" || phase === "redirecting") {
    return (
      <div className={styles.formCard}>
        <div className={styles.progress} ref={progressRef} tabIndex={-1} aria-busy="true" data-testid="career-map-progress">
          <p className={styles.kicker}>Drawing your map</p>
          <div className={styles.progressTrack} aria-hidden="true">
            <span className={styles.progressDot} />
            <span className={styles.progressLine} />
            <span className={`${styles.progressDot} ${styles.progressDotNew}`} />
          </div>
          <p className={styles.progressMessage} role="status" aria-live="polite">
            {phase === "redirecting" ? "Your map is ready. Opening it now." : careerMapProgressMessage(elapsed)}
          </p>
          <CareerMapProgressSteps elapsed={elapsed} redirecting={phase === "redirecting"} />
          <p className={styles.progressMeta}>
            {elapsed} s so far · usually ~20 seconds.
          </p>

          {canWaitCaptureEmail ? (
            waitEmailSaved ? (
              <div className={styles.waitEmailSaved} role="status" data-testid="career-map-wait-email-saved">
                <p className={styles.waitEmailSavedTitle}>Got it — we&apos;ll email {waitEmailSaved} when your map is ready (~20s).</p>
                <p className="rm-small">Stay here to open it live, or close this tab anytime.</p>
              </div>
            ) : (
              <form className={styles.waitEmailCard} onSubmit={onWaitEmailSubmit} noValidate data-testid="career-map-wait-email-form">
                <label htmlFor="career-map-wait-email" className={styles.waitEmailLabel}>
                  Where should we email your 4-role map when it finishes in ~20s?
                </label>
                <div className={styles.waitEmailRow}>
                  <input
                    id="career-map-wait-email"
                    name="waitEmail"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    className="rm-input"
                    placeholder="you@example.com"
                    value={waitEmail}
                    onChange={(event) => setWaitEmail(event.target.value)}
                    disabled={waitEmailBusy}
                    data-testid="career-map-wait-email-input"
                  />
                  <button
                    type="submit"
                    className="rm-btn rm-btn--primary"
                    disabled={waitEmailBusy}
                    data-testid="career-map-wait-email-submit"
                  >
                    {waitEmailBusy ? "Saving…" : "Email my map"}
                  </button>
                </div>
                <label className="rm-small"><input type="checkbox" disabled={waitEmailBusy} onChange={e=>{reminder.current=e.target.checked}} /> Email me one more free task in a day or two.</label>
                {waitEmailError ? (
                  <p className="rm-small" style={{ color: "var(--rm-danger)" }} role="alert">
                    {waitEmailError}
                  </p>
                ) : (
                  <p className="rm-small">Optional · zero spam · link to all 4 roles + search strings.</p>
                )}
              </form>
            )
          ) : null}

          <p className={styles.privacy}>{privacyLine}</p>
        </div>
      </div>
    );
  }

  const waiting = Boolean(retryAt && now < retryAt);
  const counterClass = check.ok ? styles.counterOk : check.reason === "long" ? styles.counterOver : "";
  const fieldLabel = mode === "describe" ? "Describe your last job" : mode === "upload" ? "Check the text we pulled from your file" : "Your résumé or job background";
  const textareaId = `career-map-text-${mode}`;
  const hintId = `${textareaId}-hint`;

  return (
    <form className={styles.formCard} onSubmit={onSubmit} noValidate data-testid="career-map-form">
      <fieldset className={styles.modes}>
        <legend className="rm-sr-only">How do you want to start?</legend>
        <div className={styles.modeList}>
          {MODES.map((entry) => (
            <span className={styles.mode} key={entry.id}>
              <input
                type="radio"
                name="career-map-mode"
                id={`career-map-mode-${entry.id}`}
                className={styles.modeInput}
                value={entry.id}
                checked={mode === entry.id}
                onChange={() => chooseMode(entry.id)}
                data-testid={`career-map-mode-${entry.id}`}
              />
              <label htmlFor={`career-map-mode-${entry.id}`} className={styles.modeLabel}>
                {entry.label}
              </label>
            </span>
          ))}
        </div>
      </fieldset>

      {error ? (
        <div className={`rm-alert rm-alert--error ${styles.errorBox}`} role="alert" data-testid="career-map-error" data-error-code={error.code}>
          <p className={styles.errorTitle}>{error.title}</p>
          <p className={styles.errorText}>{error.message}</p>
          <div className={styles.errorActions}>
            <button type="button" className="rm-btn rm-btn--secondary rm-btn--sm" onClick={() => runErrorAction(error)} disabled={error.action === "wait" && waiting}>
              {error.action === "wait" && waiting && retryAt
                ? `Try again after ${new Date(retryAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`
                : error.actionLabel}
            </button>
            {error.action === "upload" ? (
              <button type="button" className={styles.linkButton} onClick={() => runErrorAction({ ...error, action: "paste" })}>
                Paste the text instead
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      <input ref={fileInputRef} type="file" accept={CAREER_MAP_UPLOAD_ACCEPT} className="rm-sr-only" tabIndex={-1} aria-hidden="true" onChange={onFileChange} data-testid="career-map-file" />

      {mode === "upload" && !upload ? (
        <div
          className={`${styles.dropzone} ${dragging ? styles.dropzoneActive : ""}`}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <h2 className={styles.fieldTitle}>Upload your résumé</h2>
          <p className="rm-p">PDF, Word (.docx) or plain text, up to 4 MB. We pull out the text and show it to you before anything else happens.</p>
          <button
            ref={uploadButtonRef}
            type="button"
            className="rm-btn rm-btn--secondary"
            onClick={() => fileInputRef.current?.click()}
            disabled={phase === "extracting"}
            data-testid="career-map-choose-file"
          >
            {phase === "extracting" ? "Reading your file" : "Choose a file"}
          </button>
          <p className="rm-small" role="status" aria-live="polite">
            {phase === "extracting" ? "Pulling the text out of your file. This takes a few seconds." : "Or drag a file here."}
          </p>
        </div>
      ) : null}

      {showTextarea ? (
        <div>
          <div className={styles.fieldHead}>
            <label htmlFor={textareaId} className={styles.fieldTitle}>
              {fieldLabel}
            </label>
            {mode === "upload" && upload ? (
              <button
                type="button"
                className={styles.linkButton}
                onClick={() => {
                  setUpload(null);
                  setText("", "upload");
                  window.setTimeout(() => fileInputRef.current?.click(), 0);
                }}
              >
                Use a different file
              </button>
            ) : null}
          </div>
          {mode !== "upload" ? (
            <div className={styles.starterBlock}>
              <span className={styles.starterLabel}>Need a starting point? Pick a field.</span>
              <div className={styles.starterChipsRow} data-testid="career-map-starter-chips">
                {CAREER_MAP_STARTER_CHIPS.map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    className={styles.starterChip}
                    onClick={() => applyStarterChip(chip)}
                    data-testid={`starter-chip-${chip.id}`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          {mode === "upload" && upload ? (
            <p className={styles.fileNote} style={{ marginBottom: 12 }}>
              From <strong>{upload.fileName}</strong>. Fix anything that came through wrong, and remove anything you would rather not send.
              {upload.truncated ? ` The file was longer than ${formatCount(CAREER_MAP_INPUT_MAX_CHARS)} characters, so we kept the first part.` : ""}
            </p>
          ) : null}
          <textarea
            ref={textareaRef}
            id={textareaId}
            className={`rm-textarea ${styles.textarea}`}
            value={text}
            onChange={(event) => setText(event.target.value)}
            onBlur={() => setTouched(true)}
            placeholder={mode === "paste" && placeholder ? placeholder : PLACEHOLDERS[mode]}
            rows={mode === "describe" ? 7 : 8}
            spellCheck={mode === "describe"}
            aria-describedby={hintId}
            aria-invalid={touched && !check.ok ? true : undefined}
            data-testid="career-map-text"
          />
          <div className={styles.counterRow} id={hintId}>
            <span data-testid="career-map-input-hint">
              {touched && !check.ok
                ? check.message
                : (shortHint ?? (mode === "describe" ? "Mention a task you did often." : "A sentence or two is enough."))}
            </span>
            <span className={counterClass} aria-live="polite">
              {formatCharacterCount(check.chars)}
            </span>
          </div>
        </div>
      ) : null}

      <div className={styles.formFooter}>
        <button type="submit" className={`rm-btn rm-btn--primary rm-btn--lg ${styles.submitBtn}`} disabled={!showTextarea || phase === "extracting" || waiting} data-testid="career-map-submit" data-agent-action="generate-career-map">
          Get my free map
        </button>
        <p className={styles.privacy}>Free. No account needed. {privacyLine}</p>
      </div>
    </form>
  );
}
