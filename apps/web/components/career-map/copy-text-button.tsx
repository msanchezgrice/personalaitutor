"use client";

import React, { useEffect, useState } from "react";

/**
 * A small "Copy" button for one line of text (the résumé-updater line). Falls
 * back to a hidden textarea when the Clipboard API is unavailable, and tells
 * the reader to select the line by hand when both fail.
 */
function fallbackCopy(text: string): boolean {
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export function CopyTextButton({
  text,
  label = "Copy",
  className,
  testId,
}: {
  text: string;
  label?: string;
  className?: string;
  testId?: string;
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (state === "idle") return;
    const timer = window.setTimeout(() => setState("idle"), 2400);
    return () => window.clearTimeout(timer);
  }, [state]);

  async function copy() {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        setState("copied");
        return;
      }
    } catch {
      // Fall through to the legacy path.
    }
    setState(fallbackCopy(text) ? "copied" : "failed");
  }

  return (
    <>
      <button type="button" className={className} onClick={copy} data-testid={testId}>
        {state === "copied" ? "Copied" : state === "failed" ? "Select and copy" : label}
      </button>
      <span className="rm-sr-only" role="status" aria-live="polite">
        {state === "copied" ? "Line copied to your clipboard." : state === "failed" ? "Copying was blocked. Select the line and copy it." : ""}
      </span>
    </>
  );
}
