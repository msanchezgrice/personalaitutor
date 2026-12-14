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
  placement: "proof_plan" | "header" | "save_card_step2" | "verdict" | "mobile_bar";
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
        captureAnalyticsEvent("career_map_signup_clicked", { career_map_id: mapId, title_id: titleId, placement });
        trackAdCareerMapSignupClicked({ placement });
      }}
    >
      {label}
    </a>
  );
}

/**
 * The fixed practice bar on phones. It stays hidden (data-visible="false",
 * CSS slides it off-screen) until the element `revealAfterId` has scrolled
 * fully above the viewport, so the first screens show evidence, not a price.
 * Fixed position, so showing it never shifts the layout.
 */
export function CareerMapMobileBar({ revealAfterId, children }: { revealAfterId: string; children: React.ReactNode }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const target = document.getElementById(revealAfterId);
    if (!target || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry) setVisible(!entry.isIntersecting && entry.boundingClientRect.top < 0);
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, [revealAfterId]);

  return (
    <div
      className={styles.mobileStickyBar}
      role="region"
      aria-label="Quick actions"
      data-testid="career-map-mobile-bar"
      data-visible={visible ? "true" : "false"}
      data-sticky-reveal-after={revealAfterId}
    >
      {children}
    </div>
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

type EmailResponse = { ok?: boolean; emailed?: boolean; error?: { code?: string } };

export type CareerMapEmailFormProps = {
  token: string;
  mapId: string;
  topRoleId?: string;
  topRoleTitle?: string;
  totalRolesCount?: number;
  signupHref?: string;
  placement?: "top" | "proof_plan";
  inputId?: string;
  testId?: string;
  heading?: string;
  description?: string;
  buttonVariant?: "primary" | "ink";
};

/** Map delivery and a separate, optional practice reminder. */
export function CareerMapEmailForm({
  token,
  mapId,
  topRoleTitle = "your target role",
  totalRolesCount = 4,
  placement = "top",
  inputId = "save-email",
  testId = "career-map-email-form",
  heading,
  description,
  buttonVariant = "primary",
}: CareerMapEmailFormProps) {
  const [reminder,setReminder]=useState(false);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ emailed: boolean; savedEmail: string } | null>(null);
  const syncEventName = `aitutor:career-map-email:${mapId}`;
  const errorId = `${inputId}-error`;
  const emailInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onSynced = (event: Event) => {
      const detail = (event as CustomEvent<{ emailed?: boolean; savedEmail?: string }>).detail;
      if (detail) {
        setResult({
          emailed: Boolean(detail.emailed),
          savedEmail: typeof detail.savedEmail === "string" ? detail.savedEmail : "",
        });
      }
    };
    window.addEventListener(syncEventName, onSynced);
    return () => window.removeEventListener(syncEventName, onSynced);
  }, [syncEventName]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const trimmed = email.trim();
    if (!isLikelyEmail(trimmed)) {
      setError(describeCareerMapEmailError({ code: "INVALID_BODY" }));
      emailInputRef.current?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/career-map/${encodeURIComponent(token)}/email`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email: trimmed, reminder, intent: "map_only" }),
      });
      const data = (await res.json().catch(() => ({}))) as EmailResponse;
      if (!res.ok || !data.ok) {
        setError(describeCareerMapEmailError({ code: data.error?.code ?? null, status: res.status }));
        return;
      }
      const emailed = Boolean(data.emailed);
      setResult({ emailed, savedEmail: trimmed });
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent(syncEventName, { detail: { emailed, savedEmail: trimmed } }));
      }
      captureAnalyticsEvent("career_map_email_captured", { career_map_id: mapId, emailed, placement, reminder, intent: "map_only" });
      trackAdCareerMapEmailSaved({ emailed });
    } catch {
      setError(describeCareerMapEmailError({ code: "NETWORK_ERROR" }));
    } finally {
      setBusy(false);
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
      ? "Want a copy of your map in your inbox?"
      : `Keep this map for ${topRoleTitle}`);
  const resolvedDescription =
    description ??
    `We'll email you the link to your ${totalRolesCount}-role Career Map (with quoted lines and search strings) so you never lose it. No card required.`;

  if (result) {
    return (
      <div className={cardClassName} role="status" data-testid="career-map-email-confirmed">
        <div className={styles.saveCopy}>
          <h2 className={styles.h3}>
            {result.emailed ? "Check your inbox — Career Map sent" : "Career Map saved"}
          </h2>
          <p className="rm-p">
            {result.emailed
              ? `We emailed your Career Map link${result.savedEmail ? ` to ${result.savedEmail}` : ""}. No outside contact lookups, no spam.`
              : "We saved your email with this map, though the email could not go out just now. Bookmark this page so you keep the link."}
          </p>
        </div>
        {placement === "top" && <a href="/workspace?step=goal" className="rm-btn rm-btn--primary">Choose my first lesson</a>}
      </div>
    );
  }

  return (
    <form className={cardClassName} onSubmit={submit} noValidate data-testid={testId} data-email-placement={placement}>
      <div className={styles.saveCopy}>
        <h2 className={styles.h3}>{resolvedHeading}</h2>
        <p className="rm-p">{resolvedDescription}</p>
        <label className="rm-small" style={{display:"block",marginBlock:10}}><input type="checkbox" checked={reminder} onChange={e=>setReminder(e.target.checked)} /> Email me one more free task in a day or two.</label>
        <p className="rm-small" data-testid={placement === "top" ? "career-map-email-note" : "career-map-email-note-proof"}>
          We send your map and any reminder you request. No card required, no outside contact lookups run, and we don&apos;t sell or share your email.{" "}
          <a href="/privacy#career-map" className={styles.privacyLink}>
            Privacy Policy
          </a>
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
          disabled={busy}
          data-testid={placement === "top" ? "career-map-email-submit" : "career-map-email-submit-proof"}
        >
          {busy ? "Sending…" : "Send my Career Map"}
        </button>
      </div>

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

export function PracticeLaunch({roles,mapId,viewer}:{roles:{id:string;title:string}[];mapId:string;viewer:CareerMapViewer}) {
  const [role,setRole]=useState(roles[0].id);
  const offered=useRef(false);
  useEffect(()=>{
    if(offered.current)return;
    offered.current=true;
    captureAnalyticsEvent("practice_offered",{career_map_id:mapId,viewer,title_id:roles[0].id});
  },[mapId,viewer,roles]);
  return <div className={styles.practice} id="practice">
    <div>
      <strong>Can you spot the mistake in an AI draft?</strong>
      <p className="rm-small">Try a sample from work. Free, no signup or card.</p>
      <label>Practice as{" "}
        <select value={role} onChange={e=>{
          setRole(e.target.value);
          captureAnalyticsEvent("practice_role_changed",{career_map_id:mapId,title_id:e.target.value,suggested:roles[0].id,viewer});
        }}>{roles.map(r=><option key={r.id} value={r.id}>{r.title}</option>)}</select>
      </label>
    </div>
    <a href={"/practice?role="+encodeURIComponent(role)+"&task=1&from=map"} className="rm-btn rm-btn--primary" data-testid="career-map-cta-verdict" data-agent-action="practice"
      onClick={()=>captureAnalyticsEvent("practice_launched",{career_map_id:mapId,viewer,title_id:role,changed:role!==roles[0].id})}>Try a 90-second task →</a>
  </div>;
}
