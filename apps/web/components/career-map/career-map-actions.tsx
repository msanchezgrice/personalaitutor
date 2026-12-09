"use client";

import React, { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import {
  trackAdCareerMapEmailSaved,
  trackAdCareerMapSignupClicked,
  trackAdPrivatePageView,
} from "@/lib/ad-conversions";
import { captureAnalyticsEvent } from "@/lib/analytics";
import { CAREER_MAP_SIGNUP_HREF } from "@/lib/career-map/constants";
import { suppressPixelAutoPageViews, takeDeferredPixelPageView } from "@/lib/fb-pixel";
import {
  careerMapProgressMessage,
  describeCareerMapEmailError,
  isLikelyEmail,
} from "./input-helpers";
import { CareerMapProgressSteps } from "./progress-steps";
import styles from "./career-map.module.css";

/**
 * Client islands for the map result page. The page itself is a server
 * component; these are the only parts that need the browser.
 */

export type CareerMapViewer = "owner" | "visitor";

/**
 * While a /map/{token} page is open the Meta pixel's pushState auto-PageView
 * stays off (it would send the token URL). If the browser PageView for this
 * page was skipped (layout bootstrap on a direct load, or the /map input flow
 * before its redirect), one PageView goes through the server relay with the
 * URL redacted to /map/:token. Ad-platform side only; no map data is sent.
 */
export function useCareerMapPixelGuard() {
  useEffect(() => {
    const restore = suppressPixelAutoPageViews();
    if (takeDeferredPixelPageView()) trackAdPrivatePageView({ source: "career_map_page" });
    return restore;
  }, []);
}

export function CareerMapViewTracking({ mapId, titleId, fit, viewer, signedIn }: { mapId: string; titleId: string; fit: string; viewer: CareerMapViewer; signedIn: boolean }) {
  const sent = useRef(false);
  useCareerMapPixelGuard();
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    captureAnalyticsEvent("career_map_viewed", { career_map_id: mapId, title_id: titleId, fit, viewer, signed_in: signedIn });
  }, [mapId, titleId, fit, viewer, signedIn]);
  return null;
}

export function CareerMapCtaLink({
  href,
  label,
  mapId,
  titleId,
  placement,
  className,
  testId,
}: {
  href: string;
  label: string;
  mapId: string;
  titleId: string;
  placement: "proof_plan" | "header";
  className?: string;
  testId?: string;
}) {
  return (
    <a
      href={href}
      className={className}
      data-testid={testId}
      data-agent-action="start-proof-studio"
      onClick={() => {
        captureAnalyticsEvent("career_map_signup_clicked", { career_map_id: mapId, title_id: titleId, placement, href });
        trackAdCareerMapSignupClicked({ placement });
      }}
    >
      {label}
    </a>
  );
}

function legacyCopy(text: string): boolean {
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "-1000px";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export function CopyLinkButton({ url, className }: { url: string; className?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (state === "manual") inputRef.current?.select();
    if (state !== "copied") return;
    const timer = window.setTimeout(() => setState("idle"), 2400);
    return () => window.clearTimeout(timer);
  }, [state]);

  async function copy() {
    const absolute = url.startsWith("http") ? url : `${window.location.origin}${url}`;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(absolute);
        setState("copied");
        return;
      }
    } catch {
      // Fall through to the legacy path.
    }
    setState(legacyCopy(absolute) ? "copied" : "manual");
  }

  return (
    <span className={styles.copyWrap}>
      <button type="button" className={className ?? "rm-btn rm-btn--secondary rm-btn--sm"} onClick={copy} data-testid="career-map-copy-link">
        {state === "copied" ? "Link copied" : "Copy link"}
      </button>
      <span className="rm-sr-only" role="status" aria-live="polite">
        {state === "copied" ? "Link copied to your clipboard." : ""}
      </span>
      {state === "manual" ? (
        <span className={styles.copyFallback}>
          <label className="rm-small" htmlFor="career-map-share-url">
            Your browser blocked copying. Select the link and copy it.
          </label>
          <input ref={inputRef} id="career-map-share-url" className="rm-input" readOnly value={url} onFocus={(event) => event.currentTarget.select()} />
          <button type="button" className="rm-btn rm-btn--secondary rm-btn--sm" onClick={() => setState("idle")}>
            Close
          </button>
        </span>
      ) : null}
    </span>
  );
}

export function CopyTextButton({ value, label = "Copy", testId }: { value: string; label?: string; testId?: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(value);
        setCopied(true);
        return;
      }
    } catch {
      // Fallback below
    }
    if (legacyCopy(value)) setCopied(true);
  }

  return (
    <button type="button" className={styles.copyInlineBtn} onClick={copy} data-testid={testId}>
      {copied ? "Copied" : label}
    </button>
  );
}

type EmailResponse = { ok?: boolean; emailed?: boolean; error?: { code?: string } };

export type CareerMapEmailFormProps = {
  token: string;
  mapId: string;
  topRoleTitle?: string;
  signupHref?: string;
  placement?: "top" | "proof_plan";
  inputId?: string;
  testId?: string;
  heading?: string;
  description?: string;
  buttonVariant?: "primary" | "ink";
};

export function CareerMapEmailForm({
  token,
  mapId,
  topRoleTitle = "your top match",
  signupHref = CAREER_MAP_SIGNUP_HREF,
  placement = "top",
  inputId = "save-email",
  testId = "career-map-email-form",
  heading,
  description,
  buttonVariant = "primary",
}: CareerMapEmailFormProps) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<"trial" | "map_only" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ emailed: boolean; intent: "trial" | "map_only" } | null>(null);
  const syncEventName = `aitutor:career-map-email:${mapId}`;
  const errorId = `${inputId}-error`;
  const emailInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onSynced = (event: Event) => {
      const detail = (event as CustomEvent<{ emailed?: boolean; intent?: "trial" | "map_only" }>).detail;
      if (detail) {
        setResult({ emailed: Boolean(detail.emailed), intent: detail.intent === "trial" ? "trial" : "map_only" });
      }
    };
    window.addEventListener(syncEventName, onSynced);
    return () => window.removeEventListener(syncEventName, onSynced);
  }, [syncEventName]);

  async function saveEmailRequest(intent: "trial" | "map_only"): Promise<{ ok: boolean; emailed: boolean }> {
    const res = await fetch(`/api/career-map/${encodeURIComponent(token)}/email`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ email: email.trim(), intent }),
    });
    const data = (await res.json().catch(() => ({}))) as EmailResponse;
    if (!res.ok || !data.ok) {
      if (intent === "trial" && data.error?.code === "CAREER_MAP_EMAIL_LOCKED") {
        return { ok: true, emailed: false };
      }
      setError(describeCareerMapEmailError({ code: data.error?.code ?? null, status: res.status }));
      return { ok: false, emailed: false };
    }
    const emailed = Boolean(data.emailed);
    captureAnalyticsEvent("career_map_email_captured", { career_map_id: mapId, emailed, placement, intent });
    trackAdCareerMapEmailSaved({ emailed });
    return { ok: true, emailed };
  }

  async function submitTrial(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (placement === "proof_plan") {
      await submitMapOnly();
      return;
    }
    if (!isLikelyEmail(email)) {
      setError(describeCareerMapEmailError({ code: "INVALID_BODY" }));
      emailInputRef.current?.focus();
      return;
    }
    setBusy("trial");
    setError(null);
    try {
      const saved = await saveEmailRequest("trial");
      if (!saved.ok) return;
      captureAnalyticsEvent("career_map_signup_clicked", { career_map_id: mapId, placement: "save_card_trial", href: signupHref });
      trackAdCareerMapSignupClicked({ placement: "save_card_trial" });
      if (typeof window !== "undefined") {
        window.location.assign(signupHref);
      }
    } catch {
      setError(describeCareerMapEmailError({ code: "NETWORK_ERROR" }));
    } finally {
      setBusy(null);
    }
  }

  async function submitMapOnly() {
    if (busy) return;
    if (!isLikelyEmail(email)) {
      setError(describeCareerMapEmailError({ code: "INVALID_BODY" }));
      emailInputRef.current?.focus();
      return;
    }
    setBusy("map_only");
    setError(null);
    try {
      const saved = await saveEmailRequest("map_only");
      if (!saved.ok) return;
      setResult({ emailed: saved.emailed, intent: "map_only" });
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent(syncEventName, { detail: { emailed: saved.emailed, intent: "map_only" } }));
      }
    } catch {
      setError(describeCareerMapEmailError({ code: "NETWORK_ERROR" }));
    } finally {
      setBusy(null);
    }
  }

  const cardClassName =
    placement === "proof_plan"
      ? `${styles.saveCard} ${styles.proofEmailCard}`
      : `${styles.saveCard} ${styles.saveCardPrimary}`;
  const btnClassName = buttonVariant === "ink" ? "rm-btn rm-btn--ink" : "rm-btn rm-btn--primary";
  const resolvedHeading =
    heading ??
    (placement === "proof_plan"
      ? "Not ready for the trial? Email me my map"
      : `Keep this map — and start on ${topRoleTitle}.`);
  const resolvedDescription =
    description ??
    (placement === "proof_plan"
      ? "Keep your free map link in your inbox so you can revisit your route, gaps and proof plan anytime."
      : "Save your results, unlock the two-week skill checklist, and build the live project from this map with tailored AI feedback. Or just email yourself a copy.");

  if (result) {
    return (
      <div className={cardClassName} role="status" data-testid="career-map-email-confirmed">
        <div className={styles.saveCopy}>
          <h2 className={styles.h3}>{result.emailed ? "Check your inbox" : "Saved"}</h2>
          <p className="rm-p">
            {result.emailed
              ? "We sent the link to this map — no external lookups, no spam."
              : "We saved your email with this map, but the email did not go out just now. Bookmark this page so you have the link."}
          </p>
        </div>
        {placement === "top" ? (
          <a href={signupHref} className="rm-btn rm-btn--primary rm-btn--sm">
            Start my free 7 days →
          </a>
        ) : null}
      </div>
    );
  }

  return (
    <form className={cardClassName} onSubmit={submitTrial} noValidate data-testid={testId} data-email-placement={placement}>
      <div className={styles.saveCopy}>
        <h2 className={styles.h3}>{resolvedHeading}</h2>
        <p className="rm-p">{resolvedDescription}</p>
        <p className="rm-small" data-testid={placement === "top" ? "career-map-email-note" : "career-map-email-note-proof"}>
          We use your email to send your map and your login. That&apos;s it. We don&apos;t sell or share it, no outside contact lookups run, and you can unsubscribe in one click.{" "}
          <a href="/privacy#career-map">Privacy Policy</a>
        </p>
      </div>

      <div className={styles.saveInputRow}>
        <div className={styles.saveField}>
          <label htmlFor={inputId} className="rm-label">
            Email address
          </label>
          <input
            ref={emailInputRef}
            id={inputId}
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            className="rm-input"
            placeholder="you@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            required
          />
        </div>
        <button
          type="submit"
          className={`${btnClassName} ${styles.saveButton}`}
          disabled={Boolean(busy)}
          data-testid={placement === "top" ? "career-map-email-trial-submit" : "career-map-email-submit-proof"}
        >
          {placement === "proof_plan"
            ? busy
              ? "Sending"
              : "Email me my map"
            : busy === "trial"
              ? "Saving & continuing…"
              : "Email my map + start my free 7 days →"}
        </button>
      </div>

      {placement === "top" ? (
        <div className={styles.saveExtras}>
          <p className="rm-small" data-testid="career-map-save-trial-terms">
            Free for 7 days, then $49.99/month (or $299/year). Card required. Cancel any time before day 7 and you pay nothing. We&apos;ll send a reminder before your trial ends (around day 5).
          </p>
          <div className={styles.saveBenefitBox}>
            <span className={styles.saveBenefitTitle}>What your 7 days cover</span>
            <ul className={styles.saveBenefitList}>
              <li>Build one real proof project in your field (live mini-tool, audit, or case study + verified skill badge)</li>
              <li>Work through your targeted two-week checklist (only what you&apos;re missing — about 30 min each)</li>
              <li>Get tailored feedback on your résumé rewrites, voice model, and interview answers</li>
            </ul>
          </div>
          <button
            type="button"
            className={styles.saveMapOnlyBtn}
            onClick={submitMapOnly}
            disabled={Boolean(busy)}
            data-testid="career-map-email-submit"
          >
            {busy === "map_only" ? "Emailing your map…" : "Just want the map? Email it to me without the trial"}
          </button>
        </div>
      ) : null}

      {error ? (
        <p id={errorId} className={`rm-alert rm-alert--error ${styles.saveStatus}`} role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}

export function DeleteCareerMapButton({ token, mapId }: { token: string; mapId: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function performDelete() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/career-map/${encodeURIComponent(token)}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        setError(body?.error?.message ?? "Could not delete this map right now. Try again in a moment.");
        setBusy(false);
        return;
      }
      captureAnalyticsEvent("career_map_deleted", { career_map_id: mapId });
      router.push("/map" as Route);
    } catch {
      setError("Network error while deleting. Check your connection and try again.");
      setBusy(false);
    }
  }

  return (
    <div id="delete-map" className={styles.deleteWrap} data-testid="career-map-delete-box">
      {!confirming ? (
        <button
          type="button"
          className={styles.deleteTriggerBtn}
          onClick={() => setConfirming(true)}
          data-testid="career-map-delete-trigger"
        >
          Delete my map and résumé
        </button>
      ) : (
        <div className={styles.deleteConfirmRow}>
          <span className="rm-small">Permanently remove this map and stored text?</span>
          <button
            type="button"
            className={styles.deleteConfirmBtn}
            onClick={performDelete}
            disabled={busy}
            data-testid="career-map-delete-confirm"
          >
            {busy ? "Deleting…" : "Confirm delete"}
          </button>
          <button type="button" className={styles.copyInlineBtn} onClick={() => setConfirming(false)} disabled={busy}>
            Cancel
          </button>
        </div>
      )}
      {error ? <p className="rm-small" style={{ color: "var(--rm-danger)" }}>{error}</p> : null}
    </div>
  );
}

/** Re-renders the server page every few seconds while a map is still generating. */
export function CareerMapAutoRefresh({ intervalMs = 4000, maxMs = 150000 }: { intervalMs?: number; maxMs?: number }) {
  const router = useRouter();
  useCareerMapPixelGuard();
  const [gaveUp, setGaveUp] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const started = Date.now();
    const clock = window.setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000);
    const timer = window.setInterval(() => {
      if (Date.now() - started > maxMs) {
        window.clearInterval(timer);
        setGaveUp(true);
        return;
      }
      router.refresh();
    }, intervalMs);
    return () => {
      window.clearInterval(clock);
      window.clearInterval(timer);
    };
  }, [router, intervalMs, maxMs]);

  return (
    <div className={styles.autoRefreshWrap}>
      <p className={styles.progressMessage} role="status" aria-live="polite">
        {careerMapProgressMessage(elapsed)}
      </p>
      <CareerMapProgressSteps elapsed={elapsed} />
      <p className="rm-small" role="status" aria-live="polite">
        {gaveUp
          ? "This is taking much longer than it should. Reload the page, or draw the map again."
          : `${elapsed} s so far. This page checks again every few seconds. You can leave it open.`}
      </p>
    </div>
  );
}
