"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  SANDBOX_HEIGHT_MESSAGE,
  SANDBOX_IFRAME_SANDBOX,
  prepareSandboxDocument,
  type SandboxRenderable,
} from "@/lib/proof/sandbox-templates";
import styles from "./sandbox-preview-frame.module.css";

export type SandboxPreviewFrameProps = {
  /** The app to run. A published `SandboxApp` satisfies this; so does `DEMO_SANDBOX_APP`. */
  app: SandboxRenderable;
  /** Initial / minimum iframe height in px. Default 480. */
  height?: number;
  /** Largest height the frame will grow to when `autoHeight` is on. Default 1400. */
  maxHeight?: number;
  /** Grow/shrink to the app's content height (the app reports it via postMessage). Default true. */
  autoHeight?: boolean;
  /** Show the small title bar ("Interactive proof · runs in a locked sandbox"). Default true. */
  showChrome?: boolean;
  /** Label for the title bar; defaults to `app.title`. */
  label?: string;
  /** Lazy-load the iframe below the fold on public pages. Default "lazy". */
  loading?: "lazy" | "eager";
  className?: string;
};

/**
 * Runs a learner's single-file proof app in a locked-down iframe.
 *
 * Security guarantees (do not weaken):
 *  - `sandbox="allow-scripts"` only: no `allow-same-origin` (opaque origin: no cookies, storage or
 *    parent DOM), no top navigation, no popups, no forms, no downloads.
 *  - The document starts with a strict CSP meta (default-src 'none'; inline style/script; data: images).
 *  - The HTML is re-sanitized and re-validated here before rendering, even if it came from storage.
 *  - Heights from the frame are accepted only when `event.source` is this iframe's window.
 */
export function SandboxPreviewFrame({
  app,
  height = 480,
  maxHeight = 1400,
  autoHeight = true,
  showChrome = true,
  label,
  loading = "lazy",
  className,
}: SandboxPreviewFrameProps) {
  const prepared = useMemo(
    () => prepareSandboxDocument({ title: app.title, theme: app.theme, html: app.html, autoHeight }),
    [app.title, app.theme, app.html, autoHeight],
  );
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const [measured, setMeasured] = useState<number | null>(null);

  useEffect(() => {
    if (!autoHeight) return undefined;
    function onMessage(event: MessageEvent) {
      const frame = frameRef.current;
      if (!frame || event.source !== frame.contentWindow) return;
      const data = event.data as { type?: unknown; height?: unknown } | null;
      if (!data || data.type !== SANDBOX_HEIGHT_MESSAGE || typeof data.height !== "number" || !Number.isFinite(data.height)) return;
      const next = Math.min(maxHeight, Math.max(height, Math.ceil(data.height)));
      setMeasured((prev) => (prev !== null && Math.abs(prev - next) < 3 ? prev : next));
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [autoHeight, height, maxHeight]);

  const documentKey = prepared.ok ? prepared.document : null;
  useEffect(() => {
    setMeasured(null);
  }, [documentKey]);

  const frameHeight = autoHeight && measured !== null ? measured : height;

  return (
    <div className={[styles.shell, className].filter(Boolean).join(" ")} data-sandbox-frame>
      {showChrome ? (
        <div className={styles.chrome}>
          <span className={styles.chromeTitle}>{label ?? app.title}</span>
          <span className={styles.badge}>Interactive proof &middot; runs in a locked sandbox</span>
        </div>
      ) : null}
      {prepared.ok ? (
        <iframe
          ref={frameRef}
          className={styles.frame}
          title={`${label ?? app.title} (interactive proof)`}
          sandbox={SANDBOX_IFRAME_SANDBOX}
          srcDoc={prepared.document}
          referrerPolicy="no-referrer"
          loading={loading}
          style={{ height: frameHeight }}
        />
      ) : (
        <div className={styles.blocked} role="alert">
          This app can&apos;t run because it breaks the sandbox rules:
          <ul>
            {prepared.issues.slice(0, 6).map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default SandboxPreviewFrame;
