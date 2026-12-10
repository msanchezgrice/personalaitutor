"use client";

import React, { useId, useState } from "react";
import { SITE_IMAGE_HEIGHT, SITE_IMAGE_MESSAGES, SITE_IMAGE_WIDTH, type SiteImage } from "@/lib/proof/site-image";
import { SITE_IMAGE_HINT_MAX } from "@/lib/proof/site-image-prompt";
import styles from "./website-builder.module.css";

/**
 * One generated-picture control in the Website Builder (the cover, or one
 * case study): Generate / Regenerate / Remove, an optional short note, an
 * honest busy state and plain error text. The picture goes into the unsaved
 * design through `onChange`; the learner publishes it with the rest.
 */

export type SiteImageRequest = {
  target: "cover" | "caseStudy";
  caseStudyIndex?: number;
  draft: Record<string, unknown>;
};

export type SiteImageFieldProps = {
  label: string;
  image: SiteImage | null | undefined;
  onChange: (image: SiteImage | null) => void;
  /** Builds the request at click time, so it carries the current draft. Null: cannot generate yet. */
  buildRequest: () => SiteImageRequest | null;
  /** Shown instead of the Generate button's action when the request cannot be built. */
  unavailableHint?: string;
  /** Another picture is being drawn: wait for it. */
  locked: boolean;
  onBusyChange: (busy: boolean) => void;
  onRemaining: (remainingToday: number) => void;
  endpoint?: string;
  testId: string;
};

type ApiPayload = {
  ok?: boolean;
  url?: string;
  alt?: string;
  remainingToday?: number;
  error?: { code?: string; message?: string; remainingToday?: number };
};

export function siteImageErrorText(payload: ApiPayload | null): string {
  const code = payload?.error?.code ?? "";
  if (code === "SITE_IMAGE_RATE_LIMITED" && payload?.error?.message) return payload.error.message;
  if (code in SITE_IMAGE_MESSAGES) return SITE_IMAGE_MESSAGES[code as keyof typeof SITE_IMAGE_MESSAGES];
  return payload?.error?.message ?? SITE_IMAGE_MESSAGES.SITE_IMAGE_FAILED;
}

export function SiteImageField({
  label,
  image,
  onChange,
  buildRequest,
  unavailableHint,
  locked,
  onBusyChange,
  onRemaining,
  endpoint = "/api/proof/site-image",
  testId,
}: SiteImageFieldProps) {
  const id = useId();
  const [hint, setHint] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canBuild = buildRequest() !== null;

  async function generate() {
    const request = buildRequest();
    if (!request) return;
    setBusy(true);
    onBusyChange(true);
    setError(null);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ ...request, ...(hint.trim() ? { hint: hint.trim() } : {}) }),
      });
      const payload = (await response.json().catch(() => null)) as ApiPayload | null;
      const remaining = payload?.remainingToday ?? payload?.error?.remainingToday;
      if (typeof remaining === "number") onRemaining(remaining);
      if (!response.ok || !payload || payload.ok === false || !payload.url || !payload.alt) {
        setError(siteImageErrorText(payload));
        return;
      }
      onChange({ url: payload.url, alt: payload.alt });
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
      onBusyChange(false);
    }
  }

  return (
    <div className={styles.imageField} data-testid={testId}>
      <span className="rm-label" id={`${id}-label`}>
        {label}
      </span>
      {image ? (
        <img
          className={styles.imagePreview}
          src={image.url}
          alt={image.alt}
          width={SITE_IMAGE_WIDTH}
          height={SITE_IMAGE_HEIGHT}
          loading="lazy"
          decoding="async"
        />
      ) : null}
      <input
        className="rm-input"
        aria-labelledby={`${id}-label`}
        aria-describedby={`${id}-help`}
        maxLength={SITE_IMAGE_HINT_MAX}
        value={hint}
        onChange={(e) => setHint(e.target.value)}
        placeholder="Optional note, e.g. a warehouse at dawn"
        disabled={busy}
      />
      <span className={styles.count} id={`${id}-help`}>
        {canBuild ? "An illustration of the kind of work. No text, logos, screenshots or real people." : unavailableHint}
      </span>
      <div className={styles.buttonRow}>
        <button type="button" className="rm-btn rm-btn--secondary rm-btn--sm" onClick={generate} disabled={busy || locked || !canBuild} data-testid={`${testId}-generate`}>
          {busy ? "Drawing…" : image ? "Regenerate" : "Generate"}
        </button>
        {image ? (
          <button type="button" className="rm-btn rm-btn--secondary rm-btn--sm" onClick={() => onChange(null)} disabled={busy} data-testid={`${testId}-remove`}>
            Remove
          </button>
        ) : null}
      </div>
      {busy ? (
        <p className={styles.count} role="status">
          Drawing… this can take a minute.
        </p>
      ) : null}
      {error ? (
        <p className="rm-alert rm-alert--error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
