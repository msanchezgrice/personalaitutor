"use client";

import React, { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import styles from "./website-builder.module.css";

export type WebsitePreviewDevice = "desktop" | "mobile";

export const WEBSITE_PREVIEW_WIDTHS: Record<WebsitePreviewDevice, number> = { desktop: 1200, mobile: 390 };
const PREVIEW_HEIGHTS: Record<WebsitePreviewDevice, number> = { desktop: 860, mobile: 780 };

const BLANK_DOCUMENT = '<!doctype html><html lang="en"><head><meta charset="utf-8"></head><body style="margin:0"></body></html>';

/**
 * Renders the learner's own proof page (trusted React, user copy as text) at a
 * real device width inside a same-origin preview iframe, so the page's media
 * queries see 1200px or 390px instead of the dashboard's width. The page's
 * stylesheets are mirrored into the frame; the desktop frame is scaled down to
 * fit the column (never causing horizontal overflow).
 *
 * This frame only ever holds our own components. Learner-authored HTML/JS
 * mini-apps inside it still run in their own `sandbox="allow-scripts"` frame.
 */
export function WebsitePreviewFrame({
  device,
  url,
  children,
}: {
  device: WebsitePreviewDevice;
  /** Shown in the fake address bar. */
  url: string;
  children: ReactNode;
}) {
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [mountNode, setMountNode] = useState<HTMLElement | null>(null);
  const [available, setAvailable] = useState<number>(0);

  const width = WEBSITE_PREVIEW_WIDTHS[device];
  const height = PREVIEW_HEIGHTS[device];
  const scale = available > 0 ? Math.min(1, available / width) : 1;

  useEffect(() => {
    const node = viewportRef.current;
    if (!node || typeof ResizeObserver === "undefined") {
      if (node) setAvailable(node.clientWidth);
      return undefined;
    }
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) setAvailable(Math.floor(entry.contentRect.width));
    });
    observer.observe(node);
    setAvailable(node.clientWidth);
    return () => observer.disconnect();
  }, []);

  const attach = useCallback(() => {
    const frame = frameRef.current;
    const doc = frame?.contentDocument;
    if (!doc || !doc.body) return undefined;

    const copied = new WeakSet<Node>();
    const mirror = (node: Node) => {
      if (copied.has(node)) return;
      if (node instanceof HTMLStyleElement || (node instanceof HTMLLinkElement && node.rel === "stylesheet")) {
        copied.add(node);
        doc.head.appendChild(node.cloneNode(true));
      }
    };
    document.head.querySelectorAll('style, link[rel="stylesheet"]').forEach(mirror);
    // Dev / route-level CSS can arrive later; keep the frame in sync.
    const observer = new MutationObserver((records) => {
      for (const record of records) record.addedNodes.forEach(mirror);
    });
    observer.observe(document.head, { childList: true });

    // Inherit the dashboard's font variables / root classes.
    doc.documentElement.className = document.documentElement.className;
    doc.body.className = document.body.className;
    doc.body.style.margin = "0";

    // Keep every click inside the preview: hash links scroll, everything else is inert.
    const onClick = (event: MouseEvent) => {
      const target = event.target as Element | null;
      const anchor = target?.closest ? target.closest("a") : null;
      if (!anchor) return;
      event.preventDefault();
      const href = anchor.getAttribute("href") ?? "";
      if (href.startsWith("#") && href.length > 1) {
        const el = doc.getElementById(decodeURIComponent(href.slice(1)));
        el?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    };
    doc.addEventListener("click", onClick, true);

    let root = doc.getElementById("proof-preview-root");
    if (!root) {
      root = doc.createElement("div");
      root.id = "proof-preview-root";
      doc.body.appendChild(root);
    }
    setMountNode(root);
    return () => {
      observer.disconnect();
      doc.removeEventListener("click", onClick, true);
    };
  }, []);

  const cleanupRef = useRef<(() => void) | undefined>(undefined);
  const onLoad = useCallback(() => {
    cleanupRef.current?.();
    cleanupRef.current = attach();
  }, [attach]);

  useEffect(() => {
    // srcDoc frames can finish loading before React attaches onLoad.
    const doc = frameRef.current?.contentDocument;
    if (doc?.readyState === "complete" && doc.body && !mountNode) onLoad();
    return undefined;
  }, [onLoad, mountNode]);

  useEffect(() => () => cleanupRef.current?.(), []);

  return (
    <div className={styles.browser} data-testid="website-preview" data-device={device}>
      <div className={styles.browserBar} aria-hidden="true">
        <span className={styles.browserDots}>
          <i />
          <i />
          <i />
        </span>
        <span className={styles.browserUrl}>{url}</span>
        <span className={styles.browserSize}>{width}px</span>
      </div>
      <div ref={viewportRef} className={styles.browserViewport} style={{ height: Math.round(height * scale) }}>
        <iframe
          ref={frameRef}
          title={`Website preview at ${width}px`}
          className={styles.previewFrame}
          srcDoc={BLANK_DOCUMENT}
          onLoad={onLoad}
          style={{
            width,
            height,
            transform: scale < 1 ? `scale(${scale})` : undefined,
            left: scale < 1 ? 0 : Math.max(0, Math.floor((available - width) / 2)),
          }}
        />
        {mountNode ? createPortal(children, mountNode) : null}
      </div>
    </div>
  );
}

export default WebsitePreviewFrame;
