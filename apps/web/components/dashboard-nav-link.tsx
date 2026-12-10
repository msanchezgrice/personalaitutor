"use client";

import Link from "next/link";
import type { Route } from "next";
import type { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import { useRouter } from "next/navigation";
import type { ComponentProps, FocusEvent, MouseEvent } from "react";
import { useEffect } from "react";
import { resetDashboardRoutePrefetcher } from "@/components/dashboard-route-prefetcher";

/**
 * Sidebar links for the dashboard.
 *
 * Uses soft Next.js client navigation + full on-hover/focus prefetching
 * (`PrefetchKind.FULL`) instead of eagerly prefetching all 9 dynamic routes on
 * mount (which previously caused a 9-request thundering herd on every load) or
 * calling `router.prefetch(href)` without `kind: "full"` (which in Next 16.3.6
 * only prefetches up to `app/dashboard/loading.tsx` on dynamic routes).
 *
 * Data changes never call `router.refresh()`: a refresh while a dashboard page
 * is on screen lets React re-render server output over the DOM that
 * `gemini-runtime.js` filled in. Instead, when a real data-mutating API call
 * succeeds (streaming tutor chat included), `watchDataChanges()` invalidates
 * `gemini-runtime.js`'s client cache and marks the data dirty
 * (`window.__AITUTOR_DATA_CHANGED_AT`). While the data is dirty, every
 * navigation inside the dashboard is a full page load, as before client
 * navigation existed: sidebar clicks (`handleDirtyDashboardNavClick`), any
 * other same-origin link to /dashboard or /dashboard/* (one document-level
 * capture listener), and Back/Forward (a popstate reload). A full load resets
 * every client cache, and it is the only thing that clears the dirty mark.
 * While the data is clean, links keep client navigation and prefetching.
 */

declare global {
  interface Window {
    __AITUTOR_DATA_CHANGED_AT?: number;
    __AITUTOR_FETCH_WATCHED?: boolean;
    __AITUTOR_INVALIDATE_CACHE?: () => void;
    __AITUTOR_CLEAR_CACHES?: () => void;
  }
}

export type DashboardNavRouterLike = {
  prefetch: (href: Route, options?: { kind: PrefetchKind; onInvalidate?: () => void }) => void;
};

const FULL_PREFETCH_KIND = "full" as PrefetchKind;

const IGNORED_API_PREFIXES = [
  "/api/analytics",
  "/api/telemetry",
  "/api/vitals",
  // Background POSTs fired by gemini-runtime.js on boot. Neither changes the
  // dashboard summary, so neither may mark the data dirty:
  // - /api/news/recommendations is NOT read-only: it can rewrite the learner's
  //   saved personalised news list (news_insights). The page that asked for it
  //   renders the response itself.
  // - /api/social/drafts/ideas only reads and returns generated ideas.
  "/api/news/recommendations",
  "/api/social/drafts/ideas",
];

type DirtyNavClickEvent = {
  defaultPrevented?: boolean;
  button?: number;
  metaKey?: boolean;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  target?: unknown;
  preventDefault: () => void;
};

type AnchorLike = {
  getAttribute: (name: string) => string | null;
  hasAttribute: (name: string) => boolean;
};

const prefetchedOnIntent = new Set<string>();
let originalFetchRef: typeof window.fetch | null = null;
let dirtyNavListeners: { click: (event: Event) => void; popstate: (event: Event) => void } | null = null;
/** Path and query of the page that was on screen when the data last changed. */
let dirtyPathKey: string | null = null;

function currentPathKey() {
  return `${window.location.pathname}${window.location.search || ""}`;
}

export function resetDashboardNavPrefetchIntentForTests() {
  prefetchedOnIntent.clear();
  resetDashboardRoutePrefetcher();
  if (typeof window !== "undefined") {
    if (originalFetchRef) {
      window.fetch = originalFetchRef;
      originalFetchRef = null;
    }
    if (dirtyNavListeners) {
      window.document?.removeEventListener?.("click", dirtyNavListeners.click, true);
      window.removeEventListener?.("popstate", dirtyNavListeners.popstate, true);
    }
    window.__AITUTOR_FETCH_WATCHED = false;
    window.__AITUTOR_DATA_CHANGED_AT = undefined;
  }
  dirtyPathKey = null;
  dirtyNavListeners = null;
}

export function isDataChangingRequest(
  input: RequestInfo | URL,
  init?: RequestInit,
  origin: string = typeof window !== "undefined" ? window.location.origin : "https://www.myaiskilltutor.com",
) {
  try {
    const method = (init?.method || (typeof Request !== "undefined" && input instanceof Request ? input.method : "GET")).toUpperCase();
    if (method === "GET" || method === "HEAD" || method === "OPTIONS") return false;
    const rawUrl = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(rawUrl, origin);
    if (url.origin !== origin) return false;
    if (!url.pathname.startsWith("/api/")) return false;
    return !IGNORED_API_PREFIXES.some((prefix) => url.pathname.startsWith(prefix));
  } catch {
    return false;
  }
}

export function isDashboardPathname(pathname: string | null | undefined) {
  const path = String(pathname || "");
  return path === "/dashboard" || path.startsWith("/dashboard/");
}

export function isDashboardDataDirty() {
  return typeof window !== "undefined" && Boolean(window.__AITUTOR_DATA_CHANGED_AT);
}

function isPlainLeftClick(event: DirtyNavClickEvent) {
  return (event.button ?? 0) === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

/**
 * Sidebar click while the data is dirty: a full page load of the target
 * instead of a client navigation. Returns true when it took over the click.
 */
export function handleDirtyDashboardNavClick(input: {
  target: string;
  dataChangedAt: number | undefined;
  preventDefault: () => void;
  assign?: (href: string) => void;
}) {
  if (!input.dataChangedAt) return false;
  input.preventDefault();
  (input.assign ?? ((href: string) => window.location.assign(href)))(input.target);
  return true;
}

function closestAnchor(target: unknown): AnchorLike | null {
  const node = target as { closest?: (selector: string) => AnchorLike | null } | null;
  if (!node || typeof node.closest !== "function") return null;
  return node.closest("a[href]");
}

/**
 * Document-level (capture) click handler: while the data is dirty, any
 * same-origin link to /dashboard or /dashboard/* becomes a full page load.
 * Modified clicks, non-left buttons, target=_blank (or any other non-self
 * target), downloads and same-page hash links are left alone.
 */
export function handleDirtyDocumentClick(event: DirtyNavClickEvent) {
  if (typeof window === "undefined" || !isDashboardDataDirty()) return false;
  if (event.defaultPrevented || !isPlainLeftClick(event)) return false;
  const anchor = closestAnchor(event.target);
  if (!anchor) return false;
  const targetAttr = (anchor.getAttribute("target") || "").trim().toLowerCase();
  if (targetAttr && targetAttr !== "_self") return false;
  if (anchor.hasAttribute("download")) return false;
  const href = anchor.getAttribute("href");
  if (!href) return false;
  let url: URL;
  try {
    url = new URL(href, window.location.href);
  } catch {
    return false;
  }
  if (url.origin !== window.location.origin) return false;
  if (!isDashboardPathname(url.pathname)) return false;
  if (url.hash && url.pathname === window.location.pathname && url.search === (window.location.search || "")) {
    return false;
  }
  event.preventDefault();
  window.location.assign(url.pathname + url.search + url.hash);
  return true;
}

/**
 * Back/Forward while the data is dirty: reload the page the browser moved to.
 * Runs in the capture phase on window and stops the event so the Next.js
 * router never renders a cached payload first.
 */
export function handleDirtyPopState(event: { stopImmediatePropagation?: () => void }) {
  if (typeof window === "undefined" || !isDashboardDataDirty()) return false;
  // A same-page #fragment link also fires popstate. The page did not change,
  // so there is nothing to reload.
  if (dirtyPathKey !== null && currentPathKey() === dirtyPathKey) return false;
  event.stopImmediatePropagation?.();
  window.location.reload();
  return true;
}

function installDirtyNavigationGuards() {
  if (dirtyNavListeners || typeof window === "undefined") return;
  const click = (event: Event) => {
    handleDirtyDocumentClick(event as unknown as DirtyNavClickEvent);
  };
  const popstate = (event: Event) => {
    handleDirtyPopState(event);
  };
  window.document?.addEventListener?.("click", click, true);
  window.addEventListener?.("popstate", popstate, true);
  dirtyNavListeners = { click, popstate };
}

export function watchDataChanges() {
  if (typeof window === "undefined" || window.__AITUTOR_FETCH_WATCHED) return;
  window.__AITUTOR_FETCH_WATCHED = true;
  installDirtyNavigationGuards();
  const originalFetch = window.fetch.bind(window);
  originalFetchRef = window.fetch;
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const changing = isDataChangingRequest(input, init);
    const response = await originalFetch(input, init);
    if (changing && response.ok) {
      try {
        window.__AITUTOR_INVALIDATE_CACHE?.();
      } catch {
        // Ignore cache invalidation errors.
      }
      // Dirty until the next full page load: dashboard navigations become
      // full loads (see the guards above). Nothing refreshes the page here.
      window.__AITUTOR_DATA_CHANGED_AT = Date.now();
      dirtyPathKey = currentPathKey();
    }
    return response;
  };
}

export function prefetchDashboardHref(router: DashboardNavRouterLike | null, target: string) {
  if (!router) return false;
  // A dirty click is a full load, so a prefetch would be wasted.
  if (isDashboardDataDirty()) return false;
  if (!target.startsWith("/dashboard") || prefetchedOnIntent.has(target)) return false;
  prefetchedOnIntent.add(target);
  router.prefetch(target as Route, {
    kind: FULL_PREFETCH_KIND,
    onInvalidate: () => {
      prefetchedOnIntent.delete(target);
    },
  });
  return true;
}

function hrefToPath(href: ComponentProps<typeof Link>["href"]): string {
  if (typeof href === "string") return href;
  return String(href.pathname || "/dashboard");
}

function useOptionalRouter(): DashboardNavRouterLike | null {
  try {
    return useRouter() as unknown as DashboardNavRouterLike;
  } catch {
    return null;
  }
}

export function DashboardNavLink({ onClick, onMouseEnter, onFocus, href, ...props }: ComponentProps<typeof Link>) {
  const router = useOptionalRouter();

  useEffect(() => {
    watchDataChanges();
  }, []);

  const prefetchOnIntent = () => {
    prefetchDashboardHref(router, hrefToPath(href));
  };

  const handleMouseEnter = (event: MouseEvent<HTMLAnchorElement>) => {
    onMouseEnter?.(event);
    prefetchOnIntent();
  };

  const handleFocus = (event: FocusEvent<HTMLAnchorElement>) => {
    onFocus?.(event);
    prefetchOnIntent();
  };

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    handleDirtyDashboardNavClick({
      target: hrefToPath(href),
      dataChangedAt: window.__AITUTOR_DATA_CHANGED_AT,
      preventDefault: () => event.preventDefault(),
    });
  };

  return (
    <Link
      href={href}
      prefetch={false}
      onClick={handleClick}
      onMouseEnter={handleMouseEnter}
      onFocus={handleFocus}
      {...props}
    />
  );
}
