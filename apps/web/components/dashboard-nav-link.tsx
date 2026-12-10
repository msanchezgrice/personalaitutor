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
 * When any real data-mutating API call succeeds, `watchDataChanges()`
 * invalidates `gemini-runtime.js`'s client cache at once and schedules one
 * `router.refresh()` (invalidating Next.js's Segment Cache + BFCache across all
 * routes, including plain `<Link>`s). Mutations within
 * `DATA_CHANGE_REFRESH_COALESCE_MS` share that one refresh, and it only runs
 * while the page is under /dashboard. Streaming calls (the tutor chat) never
 * trigger it: they only invalidate the client cache and mark the data dirty,
 * so the next sidebar click refreshes before navigating.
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
  push: (href: Route) => void;
  refresh: () => void;
  prefetch: (href: Route, options?: { kind: PrefetchKind; onInvalidate?: () => void }) => void;
};

const FULL_PREFETCH_KIND = "full" as PrefetchKind;

const IGNORED_API_PREFIXES = [
  "/api/analytics",
  "/api/telemetry",
  "/api/vitals",
  // Background POSTs fired by gemini-runtime.js on boot. Neither changes the
  // dashboard summary, so neither may force a reload:
  // - /api/news/recommendations is NOT read-only: it can rewrite the learner's
  //   saved personalised news list (news_insights). The page that asked for it
  //   renders the response itself, so no refresh is needed.
  // - /api/social/drafts/ideas only reads and returns generated ideas.
  "/api/news/recommendations",
  "/api/social/drafts/ideas",
];

// Calls that stream their answer: refreshing the route while the body streams
// re-renders the page under the reply and throws away prefetched tabs, so they
// only invalidate the client cache and mark the data dirty.
const STREAMING_API_PREFIXES = ["/api/tutor/chat"];

export const DATA_CHANGE_REFRESH_COALESCE_MS = 150;

const prefetchedOnIntent = new Set<string>();
let activeRouter: DashboardNavRouterLike | null = null;
let originalFetchRef: typeof window.fetch | null = null;
let pendingRefreshTimer: ReturnType<typeof setTimeout> | null = null;

export function resetDashboardNavPrefetchIntentForTests() {
  prefetchedOnIntent.clear();
  resetDashboardRoutePrefetcher();
  activeRouter = null;
  cancelPendingDashboardRefresh();
  if (typeof window !== "undefined") {
    if (originalFetchRef) {
      window.fetch = originalFetchRef;
      originalFetchRef = null;
    }
    window.__AITUTOR_FETCH_WATCHED = false;
    window.__AITUTOR_DATA_CHANGED_AT = undefined;
  }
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

export function isStreamingApiRequest(
  input: RequestInfo | URL,
  origin: string = typeof window !== "undefined" ? window.location.origin : "https://www.myaiskilltutor.com",
) {
  try {
    const rawUrl = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(rawUrl, origin);
    return STREAMING_API_PREFIXES.some((prefix) => url.pathname.startsWith(prefix));
  } catch {
    return false;
  }
}

export function isDashboardPathname(pathname: string | null | undefined) {
  const path = String(pathname || "");
  return path === "/dashboard" || path.startsWith("/dashboard/");
}

export function cancelPendingDashboardRefresh() {
  if (pendingRefreshTimer) {
    clearTimeout(pendingRefreshTimer);
    pendingRefreshTimer = null;
  }
}

function flushPendingDashboardRefresh() {
  pendingRefreshTimer = null;
  if (typeof window === "undefined") return;
  // Only refresh while a dashboard page is showing; elsewhere (onboarding,
  // assessment) the dirty mark makes the next dashboard nav click refresh.
  if (!activeRouter || !isDashboardPathname(window.location?.pathname)) return;
  window.__AITUTOR_DATA_CHANGED_AT = undefined;
  activeRouter.refresh();
}

export function setActiveDashboardRouter(router: DashboardNavRouterLike | null) {
  activeRouter = router;
}

export function watchDataChanges(router?: DashboardNavRouterLike | null) {
  if (router) {
    activeRouter = router;
  }
  if (typeof window === "undefined" || window.__AITUTOR_FETCH_WATCHED) return;
  window.__AITUTOR_FETCH_WATCHED = true;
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
      // Until the refresh runs, a sidebar click refreshes before navigating
      // (handleDirtyDashboardNavClick) so it never shows a stale target.
      window.__AITUTOR_DATA_CHANGED_AT = Date.now();
      if (isStreamingApiRequest(input)) {
        return response;
      }
      prefetchedOnIntent.clear();
      resetDashboardRoutePrefetcher();
      // One refresh per burst: it invalidates Next 16.3.6's segment cache +
      // BFCache across all routes so later clicks on plain `<Link>`s or
      // Back/Forward never see stale dynamic payloads.
      if (!pendingRefreshTimer) {
        pendingRefreshTimer = setTimeout(flushPendingDashboardRefresh, DATA_CHANGE_REFRESH_COALESCE_MS);
      }
    }
    return response;
  };
}

export function prefetchDashboardHref(router: DashboardNavRouterLike | null, target: string) {
  if (!router) return false;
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

export function handleDirtyDashboardNavClick(input: {
  router: DashboardNavRouterLike | null;
  target: string;
  dataChangedAt: number | undefined;
  preventDefault: () => void;
}) {
  if (!input.dataChangedAt || !input.router) return false;
  // This refresh covers any refresh still waiting to coalesce.
  cancelPendingDashboardRefresh();
  prefetchedOnIntent.clear();
  resetDashboardRoutePrefetcher();
  input.preventDefault();
  // Invalidate segment cache + BFCache BEFORE pushing so the navigation does
  // not flash a stale cached target; Next 16.3.6's action queue immediately
  // supersedes the pending refresh request once `push` dispatches.
  input.router.refresh();
  input.router.push(input.target as Route);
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
    watchDataChanges(router);
  }, [router]);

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
    const handled = handleDirtyDashboardNavClick({
      router,
      target: hrefToPath(href),
      dataChangedAt: window.__AITUTOR_DATA_CHANGED_AT,
      preventDefault: () => event.preventDefault(),
    });
    if (handled) {
      window.__AITUTOR_DATA_CHANGED_AT = undefined;
    }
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
