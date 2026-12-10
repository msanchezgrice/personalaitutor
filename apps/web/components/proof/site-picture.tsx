"use client";

import React, { useEffect, useRef, useState } from "react";

/**
 * A generated picture on the public proof page. If the file cannot be loaded
 * (removed from storage, blocked), the picture is taken out instead of
 * leaving a broken-image icon and its alt text in the layout.
 */
export function SitePicture({
  src,
  alt,
  width,
  height,
  className,
  priority = false,
  testId,
}: {
  src: string;
  alt: string;
  width: number;
  height: number;
  className?: string;
  /** The cover: loaded first. Others load lazily. */
  priority?: boolean;
  testId?: string;
}) {
  const ref = useRef<HTMLImageElement | null>(null);
  const [failed, setFailed] = useState(false);

  // A picture that failed before the page became interactive never fires onError.
  useEffect(() => {
    const el = ref.current;
    if (el && el.complete && el.naturalWidth === 0) setFailed(true);
  }, []);

  if (failed) return null;
  return (
    <img
      ref={ref}
      className={className}
      src={src}
      alt={alt}
      width={width}
      height={height}
      decoding="async"
      loading={priority ? undefined : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      onError={() => setFailed(true)}
      data-testid={testId}
    />
  );
}
