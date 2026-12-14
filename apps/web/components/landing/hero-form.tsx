"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { CAREER_MAP_STARTER_CHIPS, applyStarterChipPrompt } from "@aitutor/shared";
import { captureAnalyticsEvent } from "@/lib/analytics";
import { CAREER_MAP_DRAFT_STORAGE_KEY } from "@/lib/career-map/constants";
import { LANDING_HERO } from "./landing-content";
import styles from "./landing.module.css";

export const HERO_MAP_PATH = "/workspace?step=new";
export const HERO_MAP_FROM_HOME_PATH = "/workspace?from=home";
export const HERO_UPLOAD_PATH = "/map?upload=1";

/**
 * Where the hero form sends the visitor, and what it leaves in sessionStorage
 * for /map to pick up. Exported for tests.
 *
 * Empty text goes to /map. Otherwise the draft is stored under
 * CAREER_MAP_DRAFT_STORAGE_KEY and the visitor goes to /map?from=home, which
 * starts generating straight away. If storage is unavailable (some private
 * modes), the visitor still lands on /map, without the auto-start.
 */
export function submitHeroDraft(rawText: string, storage: Pick<Storage, "setItem"> | null): string {
  const text = rawText.trim();
  if (!text) return HERO_MAP_PATH;
  if (!storage) return HERO_MAP_PATH;
  try {
    // The box takes either; a few lines of prose is a description, not a résumé, and the result page words itself accordingly.
    const lines = text.split("\n").filter((line) => line.trim().length > 0).length;
    storage.setItem(CAREER_MAP_DRAFT_STORAGE_KEY, JSON.stringify({ text, source: lines >= 5 ? "paste" : "describe" }));
    return HERO_MAP_FROM_HOME_PATH;
  } catch {
    return HERO_MAP_PATH;
  }
}

function sessionStorageOrNull(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function HeroForm() {
  const [text, setText] = useState("");
  const [leaving, setLeaving] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Coming back with the browser's back button can restore this page from the
  // back/forward cache with the button still in its "leaving" state.
  useEffect(() => {
    const onPageShow = () => setLeaving(false);
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  function applyChip(chip: (typeof CAREER_MAP_STARTER_CHIPS)[number]) {
    setText((current) => applyStarterChipPrompt(current, chip.prompt));
    captureAnalyticsEvent("career_map_starter_chip_selected", { chip: chip.id, label: chip.label, location: "hero" });
    window.setTimeout(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      const end = el.value.length;
      el.setSelectionRange(end, end);
    }, 0);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (leaving) return;
    setLeaving(true);
    // A full navigation on purpose: /map reads the draft on mount, and this
    // keeps the landing page free of router state it does not need.
    window.location.assign(submitHeroDraft(text, sessionStorageOrNull()));
  }

  return (
    // Without JS the form still works: GET /map, and the textarea has no name, so
    // résumé text never ends up in a URL.
    <form id="map" action={HERO_MAP_PATH} method="get" className={styles.heroForm} onSubmit={onSubmit} data-testid="hero-map-form">
      <label htmlFor="hero-background" className={styles.heroFormLabel}>
        {LANDING_HERO.formLabel}
      </label>
      <div className={styles.composer}>
      <textarea
        ref={textareaRef}
        id="hero-background"
        className={`rm-textarea ${styles.heroTextarea}`}
        rows={3}
        placeholder={LANDING_HERO.placeholder}
        value={text}
        onChange={(event) => setText(event.target.value)}
        autoComplete="off"
        spellCheck={false}
        aria-describedby="hero-form-note"
      />
      <div className={styles.heroActions}>
        <a
          href={HERO_UPLOAD_PATH}
          title="Choose a PDF, Word or text file"
          className={`rm-btn ${styles.upload}`}
          data-testid="cta-upload-resume-hero"
          data-agent-action="upload-resume"
          data-cta-location="hero"
        >
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="m20.2 11.4-8.6 8.5A6 6 0 0 1 3 11.5l9.4-9.1a4 4 0 0 1 5.7 5.7L9 17a2 2 0 1 1-2.8-2.9l8.4-8.3" />
          </svg>
          {LANDING_HERO.uploadLabel}
        </a>
        <button
          type="submit"
          className={`rm-btn rm-btn--primary ${styles.submit}`}
          data-testid="cta-map-career-hero"
          data-agent-action="start-career-map"
          data-cta-location="hero"
          data-cta-destination={HERO_MAP_FROM_HOME_PATH}
          disabled={leaving}
        >
          {leaving ? "Opening your map…" : LANDING_HERO.submitLabel}
        </button>
      </div>
      </div>
      <div className={styles.heroNoteRow}>
        <p id="hero-form-note" className="rm-small">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/>
          </svg>
          {LANDING_HERO.note}
        </p>
        <details className={styles.inspiration}>
          <summary>Help me start</summary>
      <div className={styles.heroStarterChips} data-testid="hero-starter-chips">
        {CAREER_MAP_STARTER_CHIPS.map((chip) => (
          <button
            key={chip.id}
            type="button"
            className={styles.heroStarterChip}
            onClick={(event) => {
              event.currentTarget.closest("details")?.removeAttribute("open");
              applyChip(chip);
            }}
            data-testid={`hero-starter-chip-${chip.id}`}
          >
            {chip.label}
          </button>
        ))}
      </div>
        </details>
      </div>
      <div className={styles.heroLinks}>
        <a href="#film" data-testid="tour-link" className={styles.tourLink}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="10.5" stroke="currentColor" strokeWidth="1.6"/><path d="m10 7.5 7 4.5-7 4.5z" fill="currentColor"/>
          </svg>
          Watch the tour
        </a>
        <a href="#example" data-testid="cta-sample-map-hero" data-cta-location="hero">{LANDING_HERO.sampleLabel}</a>
      </div>
    </form>
  );
}
