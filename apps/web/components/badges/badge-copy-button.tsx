"use client";

import React, { useEffect, useRef, useState } from "react";

export function BadgeCopyButton({
  value,
  label = "Copy verification link",
  copiedLabel = "Link copied",
  className = "rm-btn rm-btn--secondary rm-btn--sm",
  testId,
}: {
  value: string;
  label?: string;
  copiedLabel?: string;
  className?: string;
  testId?: string;
}) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setStatus("idle"), 2400);
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={className}
      data-testid={testId}
    >
      <span aria-live="polite">
        {status === "copied"
          ? copiedLabel
          : status === "failed"
            ? "Select link to copy"
            : label}
      </span>
    </button>
  );
}
