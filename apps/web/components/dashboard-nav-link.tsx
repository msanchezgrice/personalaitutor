"use client";

import Link from "next/link";
import type { ComponentProps, MouseEvent } from "react";
import { useEffect } from "react";

/**
 * Sidebar links for the dashboard.
 *
 * Every tab is prefetched in full (`prefetch`), so switching tabs shows the
 * page at once instead of waiting about a second for the server. A prefetched
 * page is a snapshot from when the dashboard loaded, so once the learner saves
 * or changes anything (any same-origin POST, PUT, PATCH or DELETE to /api/),
 * the next tab switch falls back to a normal full load and shows fresh data.
 */

declare global {
  interface Window {
    __AITUTOR_DATA_CHANGED_AT?: number;
    __AITUTOR_FETCH_WATCHED?: boolean;
  }
}

const IGNORED_API_PREFIXES = ["/api/analytics", "/api/telemetry", "/api/vitals"];

function isDataChangingRequest(input: RequestInfo | URL, init?: RequestInit) {
  try {
    const method = (init?.method || (typeof Request !== "undefined" && input instanceof Request ? input.method : "GET")).toUpperCase();
    if (method === "GET" || method === "HEAD" || method === "OPTIONS") return false;
    const rawUrl = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(rawUrl, window.location.href);
    if (url.origin !== window.location.origin) return false;
    if (!url.pathname.startsWith("/api/")) return false;
    return !IGNORED_API_PREFIXES.some((prefix) => url.pathname.startsWith(prefix));
  } catch {
    return false;
  }
}

function watchDataChanges() {
  if (typeof window === "undefined" || window.__AITUTOR_FETCH_WATCHED) return;
  window.__AITUTOR_FETCH_WATCHED = true;
  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const changing = isDataChangingRequest(input, init);
    const response = await originalFetch(input, init);
    if (changing && response.ok) {
      window.__AITUTOR_DATA_CHANGED_AT = Date.now();
    }
    return response;
  };
}

export function DashboardNavLink({ onClick, href, ...props }: ComponentProps<typeof Link>) {
  useEffect(() => {
    watchDataChanges();
  }, []);

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!window.__AITUTOR_DATA_CHANGED_AT) return;
    // Data changed since the tabs were prefetched: load the tab fresh.
    event.preventDefault();
    window.location.assign(typeof href === "string" ? href : String(href.pathname || "/dashboard"));
  };

  return <Link href={href} prefetch onClick={handleClick} {...props} />;
}
