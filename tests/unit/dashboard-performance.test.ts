import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { afterEach, describe, expect, test, vi } from "vitest";
import type { Route } from "next";
import type { DashboardSummary, UserProfile } from "@aitutor/shared";
import {
  DATA_CHANGE_REFRESH_COALESCE_MS,
  handleDirtyDashboardNavClick,
  isDataChangingRequest,
  prefetchDashboardHref,
  resetDashboardNavPrefetchIntentForTests,
  watchDataChanges,
  type DashboardNavRouterLike,
} from "../../apps/web/components/dashboard-nav-link";
import { fetchAllPagedRows } from "../../apps/web/lib/supabase-paging";
import { projectModuleStepsAlreadySynced, runtimeGetDashboardSummary, runtimeGetOrCreateProfile } from "../../apps/web/lib/runtime";
import { listVerifiedBadgesForLearner } from "../../apps/web/lib/badges/resolve-badge";
import { startTutorSession } from "../../apps/web/lib/tutor-session";
import { buildRecommendedModuleGuide } from "@aitutor/shared";
import {
  maxTimestampByProfileId,
  selectProfilesNeedingMemoryRefresh,
} from "../../apps/worker/src/memory-refresh-policy";

const origin = "https://www.myaiskilltutor.com";

// ---------------------------------------------------------------------------
// Minimal DOM + browser sandbox to execute the real apps/web/public/gemini-runtime.js
// ---------------------------------------------------------------------------

type MockElement = {
  tagName: string;
  id: string;
  className: string;
  type: string;
  value: string;
  defaultValue: string;
  placeholder: string;
  textContent: string;
  innerHTML: string;
  isConnected: boolean;
  dataset: Record<string, string>;
  style: Record<string, string>;
  attributes: Record<string, string>;
  children: MockElement[];
  parentElement: MockElement | null;
  parentNode: MockElement | null;
  listeners: Record<string, Array<(event?: unknown) => unknown>>;
  scrollTop: number;
  scrollHeight: number;
  setAttribute: (name: string, value: string) => void;
  getAttribute: (name: string) => string | null;
  removeAttribute: (name: string) => void;
  hasAttribute: (name: string) => boolean;
  addEventListener: (type: string, fn: (event?: unknown) => unknown) => void;
  dispatchEvent: (event: { type: string }) => void;
  appendChild: (child: MockElement) => MockElement;
  insertBefore: (child: MockElement, ref: MockElement | null) => MockElement;
  remove: () => void;
  querySelector: (selector: string) => MockElement | null;
  querySelectorAll: (selector: string) => MockElement[];
  closest: () => MockElement | null;
  classList: {
    add: (...cls: string[]) => void;
    remove: (...cls: string[]) => void;
    contains: (cls: string) => boolean;
    toggle: (cls: string) => boolean;
  };
  focus: () => void;
};

function createMockElement(tagName: string, attrs: Record<string, string> = {}): MockElement {
  const el: MockElement = {
    tagName: tagName.toUpperCase(),
    id: attrs.id ?? "",
    className: attrs.class ?? "",
    type: attrs.type ?? "",
    value: attrs.value ?? "",
    defaultValue: attrs.value ?? "",
    placeholder: attrs.placeholder ?? "",
    textContent: attrs.textContent ?? "",
    innerHTML: "",
    isConnected: true,
    dataset: {},
    style: {},
    attributes: { ...attrs },
    children: [],
    parentElement: null,
    get parentNode() {
      return this.parentElement;
    },
    listeners: {},
    scrollTop: 0,
    scrollHeight: 0,
    setAttribute(name: string, value: string) {
      this.attributes[name] = String(value);
      if (name === "id") this.id = String(value);
      if (name === "class") this.className = String(value);
      if (name.startsWith("data-")) {
        const camel = name
          .slice(5)
          .replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
        this.dataset[camel] = String(value);
      }
    },
    getAttribute(name: string) {
      return Object.prototype.hasOwnProperty.call(this.attributes, name) ? this.attributes[name] : null;
    },
    removeAttribute(name: string) {
      delete this.attributes[name];
    },
    hasAttribute(name: string) {
      return Object.prototype.hasOwnProperty.call(this.attributes, name);
    },
    addEventListener(type: string, fn: (event?: unknown) => unknown) {
      if (!this.listeners[type]) this.listeners[type] = [];
      this.listeners[type].push(fn);
    },
    dispatchEvent(event: { type: string }) {
      for (const fn of this.listeners[event.type] ?? []) {
        fn(event);
      }
    },
    appendChild(child: MockElement) {
      child.parentElement = this;
      child.isConnected = true;
      this.children.push(child);
      return child;
    },
    insertBefore(child: MockElement, ref: MockElement | null) {
      child.parentElement = this;
      child.isConnected = true;
      const idx = ref ? this.children.indexOf(ref) : -1;
      if (idx === -1) this.children.push(child);
      else this.children.splice(idx, 0, child);
      return child;
    },
    remove() {
      this.isConnected = false;
      if (this.parentElement) {
        const idx = this.parentElement.children.indexOf(this);
        if (idx >= 0) this.parentElement.children.splice(idx, 1);
      }
    },
    querySelector(selector: string) {
      return this.querySelectorAll(selector)[0] ?? null;
    },
    querySelectorAll(selector: string) {
      const results: MockElement[] = [];
      const walk = (node: MockElement) => {
        for (const child of node.children) {
          if (matchesSimpleSelector(child, selector)) results.push(child);
          walk(child);
        }
      };
      walk(this);
      return results;
    },
    closest() {
      return null;
    },
    classList: {
      add(...cls: string[]) {
        const set = new Set(el.className.split(/\s+/).filter(Boolean));
        cls.forEach((c) => set.add(c));
        el.className = Array.from(set).join(" ");
      },
      remove(...cls: string[]) {
        const set = new Set(el.className.split(/\s+/).filter(Boolean));
        cls.forEach((c) => set.delete(c));
        el.className = Array.from(set).join(" ");
      },
      contains(cls: string) {
        return el.className.split(/\s+/).includes(cls);
      },
      toggle(cls: string) {
        if (this.contains(cls)) {
          this.remove(cls);
          return false;
        }
        this.add(cls);
        return true;
      },
    },
    focus() {},
  };
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith("data-")) {
      const camel = k.slice(5).replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
      el.dataset[camel] = v;
    }
  }
  return el;
}

function matchesSingleSelector(el: MockElement, raw: string): boolean {
  const selector = raw.trim();
  if (!selector) return false;
  if (selector.startsWith("#")) return el.id === selector.slice(1);
  // Support descendant selector by checking last token + ancestor chain handled by caller if needed.
  const parts = selector.split(/\s+/);
  const leaf = parts[parts.length - 1];
  const tagMatch = leaf.match(/^([a-zA-Z0-9-]+)/);
  if (tagMatch && el.tagName !== tagMatch[1].toUpperCase()) return false;
  const idMatch = leaf.match(/#([a-zA-Z0-9_-]+)/);
  if (idMatch && el.id !== idMatch[1]) return false;
  const classMatches = [...leaf.matchAll(/\.([a-zA-Z0-9_-]+)/g)];
  for (const m of classMatches) {
    if (!el.className.split(/\s+/).includes(m[1])) return false;
  }
  const attrMatches = [...leaf.matchAll(/\[([a-zA-Z0-9_-]+)(?:=['"]?([^'"\]]+)['"]?)?\]/g)];
  for (const m of attrMatches) {
    const attrName = m[1];
    const expected = m[2];
    const actual = attrName === "type" ? el.type : el.getAttribute(attrName);
    if (expected === undefined) {
      if (actual === null || actual === "") return false;
    } else if (actual !== expected) {
      return false;
    }
  }
  if (parts.length > 1) {
    let cur = el.parentElement;
    let idx = parts.length - 2;
    while (cur && idx >= 0) {
      if (matchesSingleSelector(cur, parts[idx])) idx -= 1;
      cur = cur.parentElement;
    }
    if (idx >= 0) return false;
  }
  return true;
}

function matchesSimpleSelector(el: MockElement, selector: string): boolean {
  return selector.split(",").some((part) => matchesSingleSelector(el, part));
}

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => store.clear(),
    get length() {
      return store.size;
    },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    _dump: () => Object.fromEntries(store.entries()),
  };
}

function makeSummary(overrides: Partial<{
  userId: string;
  name: string;
  headline: string;
  bio: string;
  linkedin: string;
  handle: string;
  events: Array<{ id: string; type: string; message: string; createdAt: string; payload?: Record<string, unknown> }>;
  projects: Array<Record<string, unknown>>;
}> = {}) {
  const userId = overrides.userId ?? "prof_1";
  return {
    user: {
      id: userId,
      handle: overrides.handle ?? "alex-ops",
      name: overrides.name ?? "Alex Rivera",
      headline: overrides.headline ?? "Operations Lead",
      bio: overrides.bio ?? "Shipping real AI workflows.",
      careerPathId: "operations",
      published: false,
      avatarUrl: null,
      skills: [],
      tools: [],
      goals: [],
      socialLinks: overrides.linkedin ? { linkedin: overrides.linkedin } : {},
      updatedAt: "2026-12-10T10:00:00.000Z",
    },
    projects: overrides.projects ?? [
      {
        id: "proj_1",
        userId,
        slug: "starter-build",
        title: "Ops Triage Automation",
        description: "Automate intake triage.",
        state: "building",
        artifacts: [],
        moduleSteps: [],
        buildLog: [],
        createdAt: "2026-12-09T10:00:00.000Z",
        updatedAt: "2026-12-10T10:00:00.000Z",
      },
    ],
    pendingJobs: [],
    latestEvents: overrides.events ?? [],
    moduleRecommendations: [],
    dailyUpdate: null,
    gamification: {
      xpTotal: 100,
      level: 2,
      levelLabel: "Level 2",
      levelSubtitle: "Builder",
      levelProgressPct: 40,
      levelProgressText: "40% to Level 3",
      primaryTrackId: "operations",
      primaryTrackName: "Operations",
      achievements: [],
      badges: [],
    },
  };
}

const RUNTIME_SOURCE = readFileSync(
  path.resolve(process.cwd(), "apps/web/public/gemini-runtime.js"),
  "utf8",
);

async function flushMicrotasks(turns = 12) {
  for (let i = 0; i < turns; i += 1) {
    await Promise.resolve();
  }
}

function bootGeminiRuntime(options: {
  pathname: string;
  bootstrap?: Record<string, unknown> | null;
  fetchImpl?: (input: string, init?: RequestInit) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown>; text: () => Promise<string> }>;
  setupDom?: (body: MockElement, document: Record<string, unknown>) => void;
  seedSessionStorage?: Record<string, string>;
  seedLocalStorage?: Record<string, string>;
  now?: () => number;
}) {
  const documentElement = createMockElement("html");
  const body = createMockElement("body");
  const head = createMockElement("head");
  const root = createMockElement("document");
  root.appendChild(documentElement);
  documentElement.appendChild(head);
  documentElement.appendChild(body);

  let bootstrapNode: MockElement | null = null;
  const setBootstrap = (payload: Record<string, unknown> | null) => {
    if (bootstrapNode) bootstrapNode.remove();
    bootstrapNode = null;
    if (payload) {
      bootstrapNode = createMockElement("script", {
        id: "aitutor-dashboard-bootstrap",
        type: "application/json",
      });
      bootstrapNode.textContent = JSON.stringify(payload);
      body.appendChild(bootstrapNode);
    }
  };
  setBootstrap(options.bootstrap ?? null);

  const sessionStorage = createMemoryStorage();
  const localStorage = createMemoryStorage();
  for (const [k, v] of Object.entries(options.seedSessionStorage ?? {})) {
    sessionStorage.setItem(k, v);
  }
  for (const [k, v] of Object.entries(options.seedLocalStorage ?? {})) {
    localStorage.setItem(k, v);
  }

  let activeElement: MockElement | null = null;
  const doc: Record<string, unknown> = {
    documentElement,
    body,
    head,
    get activeElement() {
      return activeElement;
    },
    set activeElement(el: MockElement | null) {
      activeElement = el;
    },
    createElement: (tag: string) => createMockElement(tag),
    getElementById: (id: string) => root.querySelector(`#${id}`),
    querySelector: (selector: string) => root.querySelector(selector),
    querySelectorAll: (selector: string) => root.querySelectorAll(selector),
    addEventListener: () => {},
    removeEventListener: () => {},
    cookie: "",
  };

  if (options.setupDom) {
    options.setupDom(body, doc);
  }

  const fetchCalls: Array<{ url: string; method: string }> = [];
  const fetchFn = async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    fetchCalls.push({ url, method });
    if (options.fetchImpl) {
      return options.fetchImpl(url, init);
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({ ok: true }),
      text: async () => JSON.stringify({ ok: true }),
    };
  };

  const locationObj = {
    pathname: options.pathname,
    search: "",
    hash: "",
    origin,
    href: `${origin}${options.pathname}`,
    assign: vi.fn(),
    replace: vi.fn(),
    reload: vi.fn(),
  };

  // Controlled clock if provided so SWR age tests are deterministic and instant.
  const RealDate = Date;
  const nowFn = options.now ?? (() => RealDate.now());
  class MockDate extends RealDate {
    constructor(...args: unknown[]) {
      if (args.length === 0) super(nowFn());
      else super(...(args as [number]));
    }
    static now() {
      return nowFn();
    }
  }

  const win: Record<string, unknown> = {
    location: locationObj,
    document: doc,
    sessionStorage,
    localStorage,
    fetch: fetchFn,
    navigator: { userAgent: "vitest" },
    innerWidth: 1280,
    matchMedia: () => ({ matches: false }),
    setTimeout: (fn: () => void, ms?: number) => {
      // Do not schedule long background timers (e.g. 4s fallback or clobber recovery) that leak after tests.
      if ((ms ?? 0) >= 250) return 0;
      return setTimeout(fn, 0);
    },
    clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
    requestAnimationFrame: (fn: () => void) => {
      fn();
      return 0;
    },
    addEventListener: () => {},
    removeEventListener: () => {},
    history: { replaceState: () => {}, pushState: () => {} },
    URL,
    URLSearchParams,
    Set,
    Map,
    Date: MockDate,
    console,
  };
  win.window = win;
  win.self = win;
  win.globalThis = win;

  vm.runInNewContext(RUNTIME_SOURCE, win);

  return {
    window: win,
    document: doc,
    body,
    location: locationObj,
    sessionStorage,
    localStorage,
    fetchCalls,
    setBootstrap,
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("DashboardNavLink mutation detection, immediate refresh, prefetch kind, and click order", () => {
  afterEach(() => {
    resetDashboardNavPrefetchIntentForTests();
    vi.restoreAllMocks();
    // Clean up any synthetic globalThis.window installed by tests.
    delete (globalThis as Record<string, unknown>).window;
  });

  test("ignores read-only methods, telemetry, cross-origin, and background prewarm POSTs", () => {
    expect(isDataChangingRequest("/api/dashboard/summary", { method: "GET" }, origin)).toBe(false);
    expect(isDataChangingRequest("/api/dashboard/summary", { method: "HEAD" }, origin)).toBe(false);
    expect(isDataChangingRequest("/api/analytics/funnel", { method: "POST" }, origin)).toBe(false);
    expect(isDataChangingRequest("/api/telemetry/vitals", { method: "POST" }, origin)).toBe(false);
    expect(isDataChangingRequest("/api/vitals", { method: "POST" }, origin)).toBe(false);
    expect(isDataChangingRequest("/api/news/recommendations", { method: "POST" }, origin)).toBe(false);
    expect(isDataChangingRequest("/api/social/drafts/ideas", { method: "POST" }, origin)).toBe(false);
    expect(isDataChangingRequest("https://us.i.posthog.com/e/", { method: "POST" }, origin)).toBe(false);
  });

  test("flags real same-origin mutating API requests", () => {
    expect(isDataChangingRequest("/api/profile", { method: "PATCH" }, origin)).toBe(true);
    expect(isDataChangingRequest("/api/proof/site/publish", { method: "POST" }, origin)).toBe(true);
    expect(isDataChangingRequest("/api/projects/p1/steps", { method: "PATCH" }, origin)).toBe(true);
    expect(isDataChangingRequest("/api/proof/site", { method: "PUT" }, origin)).toBe(true);
    expect(isDataChangingRequest("/api/build-log/post-1", { method: "DELETE" }, origin)).toBe(true);
    expect(isDataChangingRequest("/api/tutor/chat", { method: "POST" }, origin)).toBe(true);
  });

  function installWatchedWindow(pathname: string) {
    const invalidateCache = vi.fn();
    const rawFetch = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => ({
      ok: true,
      status: 200,
    })) as unknown as typeof fetch;
    const mockWindow = {
      location: { origin, pathname },
      fetch: rawFetch,
      __AITUTOR_INVALIDATE_CACHE: invalidateCache,
    } as Record<string, unknown> & { location: { origin: string; pathname: string }; fetch: typeof fetch };
    (globalThis as Record<string, unknown>).window = mockWindow;
    const router: DashboardNavRouterLike = { push: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() };
    watchDataChanges(router);
    return { mockWindow, router, invalidateCache };
  }

  test("watchDataChanges refreshes the router and invalidates client cache on mutating API success (Part A #2)", async () => {
    vi.useFakeTimers();
    try {
      const { mockWindow, router, invalidateCache } = installWatchedWindow("/dashboard/proof/site");

      // Read-only GET and ignored prewarm POST must NOT call router.refresh().
      await mockWindow.fetch("/api/dashboard/summary", { method: "GET" });
      await mockWindow.fetch("/api/news/recommendations", { method: "POST" });
      vi.advanceTimersByTime(DATA_CHANGE_REFRESH_COALESCE_MS * 2);
      expect(router.refresh).not.toHaveBeenCalled();
      expect(invalidateCache).not.toHaveBeenCalled();

      // Real mutation (e.g. publishing from /dashboard/proof/site before following a plain <Link> back)
      // invalidates the client cache at once and Next's Router Cache via one router.refresh().
      await mockWindow.fetch("/api/proof/site/publish", { method: "POST" });
      expect(invalidateCache).toHaveBeenCalledTimes(1);
      // Until the refresh runs, a sidebar click takes the dirty refresh+push path.
      expect(mockWindow.__AITUTOR_DATA_CHANGED_AT).toEqual(expect.any(Number));
      vi.advanceTimersByTime(DATA_CHANGE_REFRESH_COALESCE_MS);
      expect(router.refresh).toHaveBeenCalledTimes(1);
      expect(mockWindow.__AITUTOR_DATA_CHANGED_AT).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  test("watchDataChanges does not refresh on failed mutation responses", async () => {
    vi.useFakeTimers();
    try {
      const rawFetch = vi.fn(async () => ({ ok: false, status: 500 })) as unknown as typeof fetch;
      const mockWindow = { location: { origin, pathname: "/dashboard/profile" }, fetch: rawFetch };
      (globalThis as Record<string, unknown>).window = mockWindow;
      const router: DashboardNavRouterLike = { push: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() };

      watchDataChanges(router);
      await mockWindow.fetch("/api/profile", { method: "PATCH" });
      vi.advanceTimersByTime(DATA_CHANGE_REFRESH_COALESCE_MS * 2);
      expect(router.refresh).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  test("streaming tutor chat POST never refreshes the router but still invalidates the client cache (finding 2a)", async () => {
    vi.useFakeTimers();
    try {
      const { mockWindow, router, invalidateCache } = installWatchedWindow("/dashboard/chat");

      await mockWindow.fetch("/api/tutor/chat", { method: "POST" });
      await mockWindow.fetch(`${origin}/api/tutor/chat`, { method: "POST" });
      vi.advanceTimersByTime(DATA_CHANGE_REFRESH_COALESCE_MS * 4);

      expect(router.refresh).not.toHaveBeenCalled();
      expect(invalidateCache).toHaveBeenCalledTimes(2);
      // Marked dirty so the next sidebar click refreshes before navigating.
      expect(mockWindow.__AITUTOR_DATA_CHANGED_AT).toEqual(expect.any(Number));
    } finally {
      vi.useRealTimers();
    }
  });

  test("mutations outside /dashboard (onboarding, assessment) never refresh the router (finding 2b)", async () => {
    vi.useFakeTimers();
    try {
      const { mockWindow, router, invalidateCache } = installWatchedWindow("/onboarding");

      await mockWindow.fetch("/api/onboarding/start", { method: "POST" });
      mockWindow.location.pathname = "/assessment";
      await mockWindow.fetch("/api/assessment/submit", { method: "POST" });
      vi.advanceTimersByTime(DATA_CHANGE_REFRESH_COALESCE_MS * 4);

      expect(router.refresh).not.toHaveBeenCalled();
      expect(invalidateCache).toHaveBeenCalledTimes(2);
      expect(mockWindow.__AITUTOR_DATA_CHANGED_AT).toEqual(expect.any(Number));

      // "/dashboard-like" paths are not the dashboard either.
      mockWindow.location.pathname = "/dashboards";
      await mockWindow.fetch("/api/profile", { method: "PATCH" });
      vi.advanceTimersByTime(DATA_CHANGE_REFRESH_COALESCE_MS * 4);
      expect(router.refresh).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  test("a burst of mutations within the coalescing window causes exactly one refresh (finding 2c)", async () => {
    vi.useFakeTimers();
    try {
      const { mockWindow, router, invalidateCache } = installWatchedWindow("/dashboard/projects");

      await mockWindow.fetch("/api/projects/p1/steps", { method: "PATCH" });
      vi.advanceTimersByTime(DATA_CHANGE_REFRESH_COALESCE_MS / 3);
      await mockWindow.fetch("/api/projects/p1/steps", { method: "PATCH" });
      vi.advanceTimersByTime(DATA_CHANGE_REFRESH_COALESCE_MS / 3);
      await mockWindow.fetch("/api/build-log/post-1", { method: "DELETE" });
      expect(router.refresh).not.toHaveBeenCalled();
      vi.advanceTimersByTime(DATA_CHANGE_REFRESH_COALESCE_MS);
      expect(router.refresh).toHaveBeenCalledTimes(1);
      expect(invalidateCache).toHaveBeenCalledTimes(3);

      // A later, separate mutation gets its own refresh.
      await mockWindow.fetch("/api/profile", { method: "PATCH" });
      vi.advanceTimersByTime(DATA_CHANGE_REFRESH_COALESCE_MS);
      expect(router.refresh).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  test("a dirty sidebar click inside the coalescing window replaces the pending refresh", async () => {
    vi.useFakeTimers();
    try {
      const { mockWindow, router } = installWatchedWindow("/dashboard/profile");
      await mockWindow.fetch("/api/profile", { method: "PATCH" });

      const handled = handleDirtyDashboardNavClick({
        router,
        target: "/dashboard/map",
        dataChangedAt: mockWindow.__AITUTOR_DATA_CHANGED_AT as number,
        preventDefault: vi.fn(),
      });
      expect(handled).toBe(true);
      expect(router.refresh).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(DATA_CHANGE_REFRESH_COALESCE_MS * 2);
      expect(router.refresh).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  test("handleDirtyDashboardNavClick calls router.refresh() BEFORE router.push() so stale target never flashes (Part A #8)", () => {
    const calls: string[] = [];
    const preventDefault = vi.fn();
    const router: DashboardNavRouterLike = {
      refresh: () => calls.push("refresh"),
      push: (href: Route) => calls.push(`push:${href}`),
      prefetch: vi.fn(),
    };

    const handled = handleDirtyDashboardNavClick({
      router,
      target: "/dashboard/proof",
      dataChangedAt: Date.now(),
      preventDefault,
    });

    expect(handled).toBe(true);
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(calls).toEqual(["refresh", "push:/dashboard/proof"]);
  });

  test("prefetchDashboardHref requests full dynamic prefetch and re-arms onInvalidate (Part A #7)", () => {
    const calls: Array<{ href: string; kind: unknown; onInvalidate?: () => void }> = [];
    const router: DashboardNavRouterLike = {
      push: vi.fn(),
      refresh: vi.fn(),
      prefetch: (href, options) => {
        calls.push({ href, kind: options?.kind, onInvalidate: options?.onInvalidate });
      },
    };

    expect(prefetchDashboardHref(router, "/dashboard/proof")).toBe(true);
    expect(prefetchDashboardHref(router, "/dashboard/proof")).toBe(false); // deduplicated
    expect(calls).toHaveLength(1);
    expect(calls[0].href).toBe("/dashboard/proof");
    expect(calls[0].kind).toBe("full");

    // Once Next's router invalidates the prefetched segment, hovering again re-prefetches.
    calls[0].onInvalidate?.();
    expect(prefetchDashboardHref(router, "/dashboard/proof")).toBe(true);
    expect(calls).toHaveLength(2);
  });
});

describe("fetchAllPagedRows prevents PostgREST 1,000-row truncation (Part A #3)", () => {
  test("pages through >1,000 rows without dropping newest entries", async () => {
    const allRows = Array.from({ length: 2350 }, (_, index) => ({
      id: `row-${index + 1}`,
      createdAt: index + 1,
    }));
    const ranges: Array<[number, number]> = [];

    const fetched = await fetchAllPagedRows(async (from, to) => {
      ranges.push([from, to]);
      return allRows.slice(from, to + 1);
    }, 1000);

    expect(ranges).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ]);
    expect(fetched).toHaveLength(2350);
    expect(fetched[0].id).toBe("row-1");
    expect(fetched[2349].id).toBe("row-2350");
  });

  test("logs a warning (and returns what it read) when the 50-page cap is hit", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const rows = await fetchAllPagedRows(async (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i), 2, "test_rows");
      expect(rows).toHaveLength(100);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0][0])).toContain("[supabase-paging] test_rows");
    } finally {
      warn.mockRestore();
    }
  });

  test("runs a single query when total rows are under pageSize", async () => {
    const fetchPage = vi.fn(async (from: number, to: number) => [{ id: "only-1", from, to }]);
    const rows = await fetchAllPagedRows(fetchPage, 1000);
    expect(fetchPage).toHaveBeenCalledTimes(1);
    expect(rows).toHaveLength(1);
  });
});

describe("gemini-runtime.js behavior tests (Part A #1, #4, #5, #6)", () => {
  test("stale soft-navigation bootstrap after mutation does NOT poison client cache (Part A #1)", async () => {
    let nowMs = 1_700_000_000_000;
    const oldSummary = makeSummary({ name: "Old Name" });
    const freshSummary = makeSummary({ name: "Updated Name" });

    const harness = bootGeminiRuntime({
      pathname: "/dashboard/map",
      now: () => nowMs,
      bootstrap: {
        auth: { userId: "user_1", name: "Old Name", email: "alex@example.com", avatarUrl: null },
        summary: oldSummary,
        generatedAt: nowMs,
        summaryScope: "full",
      },
      fetchImpl: async (url) => {
        if (url === "/api/auth/session") {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              ok: true,
              auth: { userId: "user_1", name: "Updated Name", email: "alex@example.com", avatarUrl: null },
              summary: freshSummary,
              generatedAt: nowMs,
            }),
            text: async () => "",
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ ok: true, summary: freshSummary, generatedAt: nowMs }),
          text: async () => "",
        };
      },
    });
    await flushMicrotasks();

    // User saves a profile edit 20s later -> cache is invalidated.
    nowMs += 20_000;
    (harness.window.__AITUTOR_INVALIDATE_CACHE as () => void)();
    expect(harness.sessionStorage.getItem("ai_tutor_dashboard_summary_v2:user_1")).toBeNull();

    // User hits Back to a cached page rendered 20s earlier (older generatedAt).
    harness.location.pathname = "/dashboard/updates";
    harness.setBootstrap({
      auth: { userId: "user_1", name: "Old Name", email: "alex@example.com", avatarUrl: null },
      summary: oldSummary,
      generatedAt: nowMs - 20_000,
      summaryScope: "full",
    });

    await (harness.window.__AITUTOR_ROUTE_HYDRATE as () => Promise<void>)();
    await flushMicrotasks();

    const storedRaw = harness.sessionStorage.getItem("ai_tutor_dashboard_summary_v2:user_1");
    expect(storedRaw).not.toBeNull();
    const stored = JSON.parse(storedRaw!);
    // Must hold the fresh summary, NOT the stale "Old Name" bootstrap!
    expect(stored.summary.user.name).toBe("Updated Name");
  });

  test("hydrateProfilePage preserves user-typed input and cleared empty bio (Part A #4)", async () => {
    const nowMs = 1_700_000_000_000;
    const summary = makeSummary({
      name: "Alex Rivera",
      headline: "Operations Lead",
      bio: "",
      linkedin: "https://linkedin.com/in/alex",
    });

    let nameInput!: MockElement;
    let roleInput!: MockElement;
    let bioInput!: MockElement;
    let linkedInInput!: MockElement;
    let avatarInput!: MockElement;

    bootGeminiRuntime({
      pathname: "/dashboard/profile",
      now: () => nowMs,
      bootstrap: {
        auth: { userId: "user_1", name: "Alex Rivera", email: "alex@example.com", avatarUrl: null },
        summary,
        generatedAt: nowMs,
        summaryScope: "lean",
      },
      setupDom: (body) => {
        const form = createMockElement("form", { "data-profile-ssr-filled": "1" });
        nameInput = createMockElement("input", { type: "text", value: "Alex Rivera" });
        roleInput = createMockElement("input", { type: "text", value: "Operations Lead" });
        bioInput = createMockElement("textarea", {
          value: "Building practical AI workflows and sharing public proof of execution.",
        });
        linkedInInput = createMockElement("input", { type: "text", value: "" });
        avatarInput = createMockElement("input", { id: "profile-avatar-url", type: "url", value: "" });

        // User starts editing BEFORE gemini-runtime.js executes:
        // changes name and clears bio to empty string!
        nameInput.value = "Alex Edited Before Hydration";
        bioInput.value = "";

        form.appendChild(nameInput);
        form.appendChild(roleInput);
        form.appendChild(bioInput);
        form.appendChild(linkedInInput);
        form.appendChild(avatarInput);
        body.appendChild(form);
      },
    });
    await flushMicrotasks();

    // Touched fields MUST keep user's values (including cleared empty bio).
    expect(nameInput.value).toBe("Alex Edited Before Hydration");
    expect(bioInput.value).toBe("");
    // Untouched field syncs cleanly.
    expect(linkedInInput.value).toBe("https://linkedin.com/in/alex");
  });

  test("hydrateChatPage background revalidation refetches stale (60s-10min) tutor session with forceRefresh (Part A #5)", async () => {
    let nowMs = 1_700_000_000_000;
    const summary = makeSummary();
    let tutorSessionCalls = 0;
    let currentStepIndex = 0;

    const harness = bootGeminiRuntime({
      pathname: "/dashboard/chat",
      now: () => nowMs,
      bootstrap: {
        auth: { userId: "user_1", name: "Alex Rivera", email: "alex@example.com", avatarUrl: null },
        summary,
        generatedAt: nowMs,
        summaryScope: "lean",
      },
      setupDom: (body) => {
        const main = createMockElement("main");
        const header = createMockElement("header");
        const subtitle = createMockElement("p");
        header.appendChild(subtitle);
        const history = createMockElement("div", { class: "flex-1 overflow-y-auto" });
        const textarea = createMockElement("textarea");
        const sendBtn = createMockElement("button", { type: "button" });
        const sendIcon = createMockElement("i", { class: "fa-paper-plane" });
        sendBtn.appendChild(sendIcon);
        main.appendChild(header);
        main.appendChild(history);
        main.appendChild(textarea);
        main.appendChild(sendBtn);
        body.appendChild(main);
      },
      fetchImpl: async (url) => {
        if (url === "/api/projects/proj_1/tutor-session") {
          tutorSessionCalls += 1;
          return {
            ok: true,
            status: 200,
            json: async () => ({
              ok: true,
              session: {
                id: "sess_1",
                status: "active",
                moduleTitle: "Workflow Automation",
                currentStepIndex,
                steps: [
                  { title: "Step 1", status: currentStepIndex > 0 ? "completed" : "pending" },
                  { title: "Step 2", status: "pending" },
                ],
                checklist: [],
              },
            }),
            text: async () => "",
          };
        }
        return { ok: true, status: 200, json: async () => ({ ok: true }), text: async () => "" };
      },
    });
    await flushMicrotasks();
    expect(tutorSessionCalls).toBe(1);

    // Advance 90 seconds (past 60s fresh TTL, inside 10min stale TTL) and advance server step.
    nowMs += 90_000;
    currentStepIndex = 1;
    // Navigate away and back to /dashboard/chat so routeHydrate runs hydrateChatPage again.
    harness.location.pathname = "/dashboard/map";
    await (harness.window.__AITUTOR_ROUTE_HYDRATE as () => Promise<void>)();
    await flushMicrotasks();

    harness.location.pathname = "/dashboard/chat";
    await (harness.window.__AITUTOR_ROUTE_HYDRATE as () => Promise<void>)();
    await flushMicrotasks();

    // Must have actually refetched instead of returning the 90s-old cached session!
    expect(tutorSessionCalls).toBe(2);
    const banner = harness.body.querySelector("[data-chat-tutor-session-banner='1']");
    expect(banner?.innerHTML).toContain("Step 2 of 2");
  });

  test("summary SWR re-renders active view when background refresh returns newer data (Part A #6)", async () => {
    let nowMs = 1_700_000_000_000;
    const staleSummary = makeSummary({
      events: [
        {
          id: "evt_1",
          type: "onboarding.started",
          message: "Onboarding session 1 started",
          createdAt: "2026-12-10T09:00:00.000Z",
        },
      ],
    });
    const freshSummary = makeSummary({
      events: [
        {
          id: "evt_2",
          type: "assessment.submitted",
          message: "Assessment submitted",
          createdAt: "2026-12-10T10:00:00.000Z",
        },
        {
          id: "evt_1",
          type: "onboarding.started",
          message: "Onboarding session 1 started",
          createdAt: "2026-12-10T09:00:00.000Z",
        },
      ],
    });

    let updatesWrap!: MockElement;
    const harness = bootGeminiRuntime({
      pathname: "/dashboard/updates",
      now: () => nowMs,
      // No bootstrap on DOM; pre-seed a 45s-old summary (past 30s fresh TTL, inside 120s SWR window).
      bootstrap: null,
      seedLocalStorage: {
        "ai_tutor_user_ctx_v1": JSON.stringify({ userId: "user_1", authUserId: "user_1" }),
      },
      seedSessionStorage: {
        "ai_tutor_auth_session_v1:user_1": JSON.stringify({
          ts: nowMs,
          data: { auth: { userId: "user_1", name: "Alex Rivera", email: "alex@example.com", avatarUrl: null } },
        }),
        "ai_tutor_dashboard_summary_v2:user_1": JSON.stringify({
          ts: nowMs - 45_000,
          serverTs: nowMs - 45_000,
          scope: "full",
          summary: staleSummary,
        }),
      },
      setupDom: (body) => {
        const main = createMockElement("main");
        updatesWrap = createMockElement("div", {
          class: "p-10 max-w-4xl mx-auto w-full pb-24 space-y-4",
        });
        main.appendChild(updatesWrap);
        body.appendChild(main);
      },
      fetchImpl: async (url) => {
        if (url === "/api/dashboard/summary") {
          return {
            ok: true,
            status: 200,
            json: async () => ({ ok: true, summary: freshSummary, generatedAt: nowMs }),
            text: async () => "",
          };
        }
        return { ok: true, status: 200, json: async () => ({ ok: true }), text: async () => "" };
      },
    });
    await flushMicrotasks(20);

    expect(harness.fetchCalls.some((c) => c.url === "/api/dashboard/summary")).toBe(true);
    // After SWR background fetch returns a different summary, the DOM re-renders with the new event!
    expect(updatesWrap.innerHTML).toContain("Completed your assessment");
  });

  test("__AITUTOR_CLEAR_CACHES clears user-scoped caches on sign-out", async () => {
    const nowMs = 1_700_000_000_000;
    const harness = bootGeminiRuntime({
      pathname: "/dashboard/map",
      now: () => nowMs,
      bootstrap: {
        auth: { userId: "user_1", name: "Alex Rivera", email: "alex@example.com", avatarUrl: null },
        summary: makeSummary(),
        generatedAt: nowMs,
        summaryScope: "full",
      },
    });
    await flushMicrotasks();

    expect(harness.sessionStorage.getItem("ai_tutor_dashboard_summary_v2:user_1")).not.toBeNull();
    (harness.window.__AITUTOR_CLEAR_CACHES as () => void)();
    expect(harness.sessionStorage.getItem("ai_tutor_dashboard_summary_v2:user_1")).toBeNull();
  });
});

describe("Worker memory.refresh scheduling policy (Part B #1)", () => {
  test("queues only profiles with real changes past minIntervalMs (or never refreshed) and skips active/unchanged profiles", () => {
    const nowMs = Date.parse("2026-12-10T18:00:00.000Z");
    const minIntervalMs = 6 * 60 * 60 * 1000; // 6 hours

    const selected = selectProfilesNeedingMemoryRefresh({
      profiles: [
        { id: "p-active-job", updatedAt: "2026-12-10T17:00:00.000Z" },
        { id: "p-never-refreshed", updatedAt: "2026-12-10T10:00:00.000Z" },
        { id: "p-too-recent", updatedAt: "2026-12-10T17:30:00.000Z" },
        { id: "p-unchanged", updatedAt: "2026-12-09T10:00:00.000Z" },
        { id: "p-project-changed", updatedAt: "2026-12-09T10:00:00.000Z" },
        { id: "p-assessment-changed", updatedAt: "2026-12-09T10:00:00.000Z" },
      ],
      activeJobProfileIds: new Set(["p-active-job"]),
      lastRefreshedAtByProfile: maxTimestampByProfileId(
        [
          { learner_profile_id: "p-too-recent", refreshed_at: "2026-12-10T15:00:00.000Z" }, // 3h ago (<6h)
          { learner_profile_id: "p-unchanged", refreshed_at: "2026-12-10T10:00:00.000Z" }, // 8h ago, no changes
          { learner_profile_id: "p-project-changed", refreshed_at: "2026-12-10T10:00:00.000Z" }, // 8h ago, project updated at 11:00
          { learner_profile_id: "p-assessment-changed", refreshed_at: "2026-12-10T10:00:00.000Z" }, // 8h ago, assessment updated at 11:30
        ],
        "refreshed_at",
      ),
      latestProjectUpdatedAtByProfile: maxTimestampByProfileId([
        { learner_profile_id: "p-project-changed", updated_at: "2026-12-10T11:00:00.000Z" },
        { learner_profile_id: "p-unchanged", updated_at: "2026-12-10T09:00:00.000Z" },
      ]),
      latestSkillUpdatedAtByProfile: new Map(),
      latestAssessmentUpdatedAtByProfile: maxTimestampByProfileId([
        { learner_profile_id: "p-assessment-changed", updated_at: "2026-12-10T11:30:00.000Z" },
      ]),
      nowMs,
      minIntervalMs,
    });

    expect(selected).toEqual(["p-never-refreshed", "p-project-changed", "p-assessment-changed"]);
  });
});

describe("runtimeGetDashboardSummary lean scope skips events, jobs, and daily update (Part B #4)", () => {
  test("returns user and projects while omitting pendingJobs, latestEvents, and dailyUpdate", async () => {
    const profile = await runtimeGetOrCreateProfile({
      userId: "user_perf_lean_1",
      name: "Lean Learner",
      email: "lean@example.com",
      handleBase: "lean-learner",
    });

    const lean = (await runtimeGetDashboardSummary(
      profile.id,
      { name: "Lean Learner", email: "lean@example.com", handleBase: "lean-learner" },
      { profile, scope: "lean" },
    )) as DashboardSummary | null;

    expect(lean).not.toBeNull();
    expect(lean?.user.name).toBe("Lean Learner");
    expect(lean?.pendingJobs).toEqual([]);
    expect(lean?.latestEvents).toEqual([]);
    expect(lean?.dailyUpdate).toBeNull();
  });
});

describe("lean and full dashboard summaries share gamification (finding 1)", () => {
  const GAMIFICATION_EVENTS = ["xp_total_changed", "xp_level_unlocked", "achievement_unlocked", "badge_unlocked"];

  async function leanAndFullForActiveLearner(userId: string) {
    const profile = await runtimeGetOrCreateProfile({
      userId,
      name: "Active Learner",
      email: `${userId}@example.com`,
      handleBase: userId,
    });
    // Activity signals feed XP; the old lean path skipped them (10 XP lower).
    await startTutorSession({
      projectId: `${userId}-project`,
      learnerProfileId: profile.id,
      guide: buildRecommendedModuleGuide({
        careerPathId: "marketing-seo",
        moduleTitle: "AI Keyword Clustering",
        jobTitle: "Growth Manager",
        primaryGoal: "upskill_current_job",
      }),
    });
    const seed = { name: "Active Learner", email: `${userId}@example.com`, handleBase: userId };
    const full = (await runtimeGetDashboardSummary(profile.id, seed, { profile })) as DashboardSummary;
    const lean = (await runtimeGetDashboardSummary(profile.id, seed, { profile, scope: "lean" })) as DashboardSummary;
    return { full, lean };
  }

  test("lean and full summaries for the same learner have deep-equal gamification", async () => {
    const { full, lean } = await leanAndFullForActiveLearner("user_perf_gamification_eq");
    expect(full.gamification.xpBreakdown?.activity ?? 0).toBeGreaterThan(0);
    expect(lean.gamification).toEqual(full.gamification);
    // Lean still leaves out what lean pages never display.
    expect(lean.pendingJobs).toEqual([]);
    expect(lean.latestEvents).toEqual([]);
    expect(lean.dailyUpdate).toBeNull();
  });

  test("Home -> lean page -> Home fires no gamification analytics event in gemini-runtime.js", async () => {
    const { full, lean } = await leanAndFullForActiveLearner("user_perf_gamification_nav");

    async function navigate(leanSummary: DashboardSummary) {
      let nowMs = 1_700_000_000_000;
      const capture = vi.fn();
      const auth = { userId: "user_1", name: "Active Learner", email: "a@example.com", avatarUrl: null };
      const harness = bootGeminiRuntime({
        pathname: "/dashboard",
        now: () => nowMs,
        bootstrap: { auth, summary: full, generatedAt: nowMs, summaryScope: "full" },
        fetchImpl: async () => ({
          ok: true,
          status: 200,
          json: async () => ({ ok: true, summary: full, generatedAt: nowMs }),
          text: async () => "",
        }),
      });
      await flushMicrotasks();
      // First Home render only seeds the snapshot; track from here on.
      harness.window.posthog = { capture };

      nowMs += 1_000;
      // Profile is a lean page whose hydrator calls getDashboardSummary() and
      // updateSharedUserUi(summary) without requireFull.
      harness.location.pathname = "/dashboard/profile";
      harness.setBootstrap({ auth, summary: leanSummary, generatedAt: nowMs, summaryScope: "lean" });
      await (harness.window.__AITUTOR_ROUTE_HYDRATE as () => Promise<void>)();
      await flushMicrotasks();

      nowMs += 1_000;
      harness.location.pathname = "/dashboard";
      harness.setBootstrap({ auth, summary: full, generatedAt: nowMs, summaryScope: "full" });
      await (harness.window.__AITUTOR_ROUTE_HYDRATE as () => Promise<void>)();
      await flushMicrotasks();

      return capture.mock.calls.map((call) => String(call[0])).filter((name) => GAMIFICATION_EVENTS.includes(name));
    }

    expect(await navigate(lean)).toEqual([]);

    // Control: the harness does catch the bug when lean gamification is lower.
    const lowerLean = {
      ...lean,
      gamification: { ...lean.gamification, xpTotal: lean.gamification.xpTotal - 10 },
    } as DashboardSummary;
    expect(await navigate(lowerLean)).toContain("xp_total_changed");
  });
});

describe("projectModuleStepsAlreadySynced skips redundant DB writes", () => {
  const guideSteps = ["Define your workflow", "Build the prompt template", "Verify output quality"];

  test("returns true when existing steps match order, title, and derived stepKey", () => {
    expect(
      projectModuleStepsAlreadySynced(
        [
          { stepKey: "step-1-define-your-workflow", title: "Define your workflow", orderIndex: 1 },
          { stepKey: "step-2-build-the-prompt-template", title: "Build the prompt template", orderIndex: 2 },
          { stepKey: "step-3-verify-output-quality", title: "Verify output quality", orderIndex: 3 },
        ],
        guideSteps,
      ),
    ).toBe(true);
  });

  test("returns false when count, order, title, or stepKey differs", () => {
    expect(projectModuleStepsAlreadySynced([], guideSteps)).toBe(false);
    expect(
      projectModuleStepsAlreadySynced(
        [
          { stepKey: "step-1-define-your-workflow", title: "Define your workflow (edited)", orderIndex: 1 },
          { stepKey: "step-2-build-the-prompt-template", title: "Build the prompt template", orderIndex: 2 },
          { stepKey: "step-3-verify-output-quality", title: "Verify output quality", orderIndex: 3 },
        ],
        guideSteps,
      ),
    ).toBe(false);
    expect(
      projectModuleStepsAlreadySynced(
        [
          { stepKey: "step-1-define-your-workflow", title: "Define your workflow", orderIndex: 2 },
          { stepKey: "step-2-build-the-prompt-template", title: "Build the prompt template", orderIndex: 1 },
          { stepKey: "step-3-verify-output-quality", title: "Verify output quality", orderIndex: 3 },
        ],
        guideSteps,
      ),
    ).toBe(false);
  });
});

describe("listVerifiedBadgesForLearner short-circuit", () => {
  test("returns empty immediately when profile has no verified skill candidates", async () => {
    const profile: UserProfile = {
      id: "00000000-0000-0000-0000-000000000099",
      handle: "perf-test-learner",
      name: "Perf Learner",
      avatarUrl: null,
      contactEmail: "perf@example.com",
      headline: "Operations Manager",
      bio: "Testing badge short-circuit.",
      careerPathId: "operations",
      skills: [
        { skill: "Workflow Automation", status: "built", score: 0.7, evidenceCount: 1 },
        { skill: "Prompt Design", status: "in_progress", score: 0.3, evidenceCount: 0 },
      ],
      tools: [],
      socialLinks: {},
      published: false,
      tokensUsed: 0,
      goals: [],
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
    };

    const badges = await listVerifiedBadgesForLearner({ profile, projects: [] });
    expect(badges).toEqual([]);
  });
});
