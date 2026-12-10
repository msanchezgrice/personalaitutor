"use client";

import { useEffect } from "react";
import type { Route } from "next";
import type { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import { usePathname, useRouter } from "next/navigation";

const FULL_PREFETCH_KIND = "full" as PrefetchKind;
/** Warm only the top adjacent tabs in the background to keep first switches instant without a 9-tab herd. */
const MAX_BACKGROUND_FULL_PREFETCHES = 3;

const ALL_DASHBOARD_TABS: Route[] = [
  "/dashboard",
  "/dashboard/course",
  "/dashboard/map",
  "/dashboard/proof",
  "/dashboard/chat",
  "/dashboard/projects",
  "/dashboard/ai-news",
  "/dashboard/updates",
  "/dashboard/profile",
];

const DASHBOARD_PREFETCH_ORDER: Record<string, Route[]> = {
  "/dashboard": [
    "/dashboard/course",
    "/dashboard/map",
    "/dashboard/proof",
    "/dashboard/projects",
    "/dashboard/chat",
    "/dashboard/ai-news",
    "/dashboard/updates",
    "/dashboard/profile",
  ],
  "/dashboard/course": [
    "/dashboard",
    "/dashboard/projects",
    "/dashboard/chat",
    "/dashboard/proof",
    "/dashboard/map",
    "/dashboard/ai-news",
    "/dashboard/updates",
    "/dashboard/profile",
  ],
  "/dashboard/map": [
    "/dashboard/proof",
    "/dashboard/course",
    "/dashboard",
    "/dashboard/chat",
    "/dashboard/projects",
    "/dashboard/ai-news",
    "/dashboard/updates",
    "/dashboard/profile",
  ],
  "/dashboard/proof": [
    "/dashboard/map",
    "/dashboard/course",
    "/dashboard",
    "/dashboard/projects",
    "/dashboard/chat",
    "/dashboard/profile",
    "/dashboard/ai-news",
    "/dashboard/updates",
  ],
  "/dashboard/chat": [
    "/dashboard/projects",
    "/dashboard/course",
    "/dashboard",
    "/dashboard/proof",
    "/dashboard/map",
    "/dashboard/updates",
    "/dashboard/ai-news",
    "/dashboard/profile",
  ],
  "/dashboard/projects": [
    "/dashboard/chat",
    "/dashboard/course",
    "/dashboard",
    "/dashboard/proof",
    "/dashboard/map",
    "/dashboard/updates",
    "/dashboard/ai-news",
    "/dashboard/profile",
  ],
  "/dashboard/ai-news": [
    "/dashboard",
    "/dashboard/updates",
    "/dashboard/course",
    "/dashboard/projects",
    "/dashboard/chat",
    "/dashboard/proof",
    "/dashboard/map",
    "/dashboard/profile",
  ],
  "/dashboard/updates": [
    "/dashboard",
    "/dashboard/projects",
    "/dashboard/chat",
    "/dashboard/ai-news",
    "/dashboard/course",
    "/dashboard/proof",
    "/dashboard/map",
    "/dashboard/profile",
  ],
  "/dashboard/profile": [
    "/dashboard",
    "/dashboard/proof",
    "/dashboard/projects",
    "/dashboard/course",
    "/dashboard/map",
    "/dashboard/chat",
    "/dashboard/updates",
    "/dashboard/ai-news",
  ],
};

// Track routes already prefetched in this browser tab so revisiting tabs does
// not keep re-triggering a burst of prefetch requests on every navigation.
const prefetchedThisSession = new Set<string>();

export function resetDashboardRoutePrefetcher() {
  prefetchedThisSession.clear();
}

function normalizedPath(pathname: string | null) {
  return (pathname || "/dashboard").replace(/\/+$/, "") || "/";
}

export function DashboardRoutePrefetcher() {
  const pathname = normalizedPath(usePathname());
  // With typed routes on, Next narrows router.prefetch to one argument in its
  // generated types, but the 16.3.6 router accepts the options object.
  const router = useRouter() as unknown as {
    prefetch: (href: Route, options?: { kind: PrefetchKind; onInvalidate?: () => void }) => void;
  };

  useEffect(() => {
    prefetchedThisSession.add(pathname);
    const ordered = DASHBOARD_PREFETCH_ORDER[pathname] ?? ALL_DASHBOARD_TABS;
    const queue = ordered
      .filter((href) => href !== pathname && !prefetchedThisSession.has(href))
      .slice(0, MAX_BACKGROUND_FULL_PREFETCHES);
    if (!queue.length) return undefined;

    const timeouts: number[] = [];
    const idleHandles: number[] = [];

    // Gently stagger full dynamic prefetches for the top adjacent tabs after
    // initial paint settles: instant first tab switches without a mount herd.
    queue.forEach((href, index) => {
      const timeoutId = window.setTimeout(() => {
        if (prefetchedThisSession.has(href)) return;
        const run = () => {
          prefetchedThisSession.add(href);
          router.prefetch(href, {
            kind: FULL_PREFETCH_KIND,
            onInvalidate: () => {
              prefetchedThisSession.delete(href);
            },
          });
        };
        if ("requestIdleCallback" in window) {
          const idleId = window.requestIdleCallback(run, { timeout: 2500 + index * 400 });
          idleHandles.push(idleId);
          return;
        }
        run();
      }, 1200 + index * 900);

      timeouts.push(timeoutId);
    });

    return () => {
      timeouts.forEach((timeoutId) => window.clearTimeout(timeoutId));
      if ("cancelIdleCallback" in window) {
        idleHandles.forEach((idleId) => window.cancelIdleCallback(idleId));
      }
    };
  }, [pathname, router]);

  return null;
}
