import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { afterEach, describe, expect, test, vi } from "vitest";
import type { DashboardSummary, UserProfile } from "@aitutor/shared";
import {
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
  DEFAULT_MEMORY_REFRESH_MAX_AGE_MS,
  maxTimestampByProfileId,
  parseNonNegativeMs,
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
  removeChild: (child: MockElement) => MockElement;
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
    removeChild(child: MockElement) {
      child.remove();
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
  fetchImpl?: (
    input: string,
    init?: RequestInit,
  ) => Promise<{
    ok: boolean;
    status: number;
    json: () => Promise<unknown>;
    text: () => Promise<string>;
    headers?: { get: (name: string) => string | null };
  }>;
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

describe("DashboardNavLink: mutations mark data dirty, dirty navigations are full page loads", () => {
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

  type Listener = (event: unknown) => void;

  function installWatchedWindow(pathname: string, ok = true) {
    const invalidateCache = vi.fn();
    const rawFetch = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => ({
      ok,
      status: ok ? 200 : 500,
    })) as unknown as typeof fetch;
    const documentListeners: Array<{ type: string; fn: Listener; capture: boolean }> = [];
    const windowListeners: Array<{ type: string; fn: Listener; capture: boolean }> = [];
    const location = {
      origin,
      pathname,
      search: "",
      hash: "",
      href: `${origin}${pathname}`,
      assign: vi.fn(),
      reload: vi.fn(),
    };
    const mockWindow = {
      location,
      fetch: rawFetch,
      __AITUTOR_INVALIDATE_CACHE: invalidateCache,
      document: {
        addEventListener: (type: string, fn: Listener, capture?: boolean) =>
          documentListeners.push({ type, fn, capture: Boolean(capture) }),
        removeEventListener: () => {},
      },
      addEventListener: (type: string, fn: Listener, capture?: boolean) =>
        windowListeners.push({ type, fn, capture: Boolean(capture) }),
      removeEventListener: () => {},
    } as Record<string, unknown> & { location: typeof location; fetch: typeof fetch };
    (globalThis as Record<string, unknown>).window = mockWindow;
    const router = { push: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() };
    watchDataChanges();

    const clickLink = (attrs: Record<string, string>, eventInit: Record<string, unknown> = {}) => {
      const anchor = {
        getAttribute: (name: string) => (name in attrs ? attrs[name] : null),
        hasAttribute: (name: string) => name in attrs,
      };
      const event = {
        button: 0,
        defaultPrevented: false,
        target: { closest: (selector: string) => (selector === "a[href]" ? anchor : null) },
        preventDefault: vi.fn(function (this: { defaultPrevented: boolean }) {
          event.defaultPrevented = true;
        }),
        ...eventInit,
      };
      for (const l of documentListeners.filter((x) => x.type === "click")) l.fn(event);
      return event;
    };
    const popState = () => {
      const event = { stopImmediatePropagation: vi.fn() };
      for (const l of windowListeners.filter((x) => x.type === "popstate")) l.fn(event);
      return event;
    };
    return { mockWindow, router, invalidateCache, documentListeners, windowListeners, clickLink, popState };
  }

  test("installs one capture click listener on document and one capture popstate listener on window", () => {
    const { documentListeners, windowListeners } = installWatchedWindow("/dashboard");
    watchDataChanges();
    expect(documentListeners).toEqual([{ type: "click", fn: expect.any(Function), capture: true }]);
    expect(windowListeners).toEqual([{ type: "popstate", fn: expect.any(Function), capture: true }]);
  });

  test("a mutation invalidates the client cache and marks the data dirty, without any router call", async () => {
    vi.useFakeTimers();
    try {
      const { mockWindow, router, invalidateCache } = installWatchedWindow("/dashboard/proof/site");

      await mockWindow.fetch("/api/dashboard/summary", { method: "GET" });
      await mockWindow.fetch("/api/news/recommendations", { method: "POST" });
      expect(invalidateCache).not.toHaveBeenCalled();
      expect(mockWindow.__AITUTOR_DATA_CHANGED_AT).toBeUndefined();

      await mockWindow.fetch("/api/proof/site/publish", { method: "POST" });
      vi.advanceTimersByTime(10_000);
      expect(invalidateCache).toHaveBeenCalledTimes(1);
      expect(mockWindow.__AITUTOR_DATA_CHANGED_AT).toEqual(expect.any(Number));
      expect(router.refresh).not.toHaveBeenCalled();
      expect(router.push).not.toHaveBeenCalled();
      expect(mockWindow.location.assign).not.toHaveBeenCalled();
      expect(mockWindow.location.reload).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  test("failed mutation responses do not mark the data dirty", async () => {
    const { mockWindow, invalidateCache } = installWatchedWindow("/dashboard/profile", false);
    await mockWindow.fetch("/api/profile", { method: "PATCH" });
    expect(invalidateCache).not.toHaveBeenCalled();
    expect(mockWindow.__AITUTOR_DATA_CHANGED_AT).toBeUndefined();
  });

  test("streaming tutor chat POST marks the data dirty without navigating", async () => {
    vi.useFakeTimers();
    try {
      const { mockWindow, router, invalidateCache } = installWatchedWindow("/dashboard/chat");
      await mockWindow.fetch("/api/tutor/chat", { method: "POST" });
      vi.advanceTimersByTime(10_000);
      expect(invalidateCache).toHaveBeenCalledTimes(1);
      expect(mockWindow.__AITUTOR_DATA_CHANGED_AT).toEqual(expect.any(Number));
      expect(router.refresh).not.toHaveBeenCalled();
      expect(router.push).not.toHaveBeenCalled();
      expect(mockWindow.location.assign).not.toHaveBeenCalled();
      expect(mockWindow.location.reload).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  test("mutation then sidebar click => full load of the target, no router.refresh/push", async () => {
    const { mockWindow, router } = installWatchedWindow("/dashboard/profile");
    await mockWindow.fetch("/api/profile", { method: "PATCH" });

    const preventDefault = vi.fn();
    const handled = handleDirtyDashboardNavClick({
      target: "/dashboard/map",
      dataChangedAt: mockWindow.__AITUTOR_DATA_CHANGED_AT as number,
      preventDefault,
    });
    expect(handled).toBe(true);
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(mockWindow.location.assign).toHaveBeenCalledWith("/dashboard/map");
    expect(router.refresh).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
    // The dirty mark stays until the full load replaces this document.
    expect(mockWindow.__AITUTOR_DATA_CHANGED_AT).toEqual(expect.any(Number));
  });

  test("mutation then any other dashboard link click => full load via the document capture listener", async () => {
    const { mockWindow, router, clickLink } = installWatchedWindow("/dashboard");
    await mockWindow.fetch("/api/daily-action/complete", { method: "POST" });

    const event = clickLink({ href: "/dashboard/projects?tab=open" });
    expect(event.preventDefault).toHaveBeenCalledTimes(1);
    expect(mockWindow.location.assign).toHaveBeenCalledWith("/dashboard/projects?tab=open");

    clickLink({ href: `${origin}/dashboard` });
    expect(mockWindow.location.assign).toHaveBeenLastCalledWith("/dashboard");
    expect(router.refresh).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });

  test("dirty document listener leaves modified clicks, new tabs, downloads, other buttons and non-dashboard links alone", async () => {
    const { mockWindow, clickLink } = installWatchedWindow("/dashboard");
    await mockWindow.fetch("/api/profile", { method: "PATCH" });

    const untouched = [
      clickLink({ href: "/dashboard/map" }, { metaKey: true }),
      clickLink({ href: "/dashboard/map" }, { ctrlKey: true }),
      clickLink({ href: "/dashboard/map" }, { shiftKey: true }),
      clickLink({ href: "/dashboard/map" }, { altKey: true }),
      clickLink({ href: "/dashboard/map" }, { button: 1 }),
      clickLink({ href: "/dashboard/map", target: "_blank" }),
      clickLink({ href: "/dashboard/map", download: "" }),
      clickLink({ href: "/pricing" }),
      clickLink({ href: "/dashboards" }),
      clickLink({ href: "https://example.com/dashboard" }),
      clickLink({ href: "#section" }),
      clickLink({ href: "/dashboard/map" }, { defaultPrevented: true }),
    ];
    for (const event of untouched) {
      expect(event.preventDefault).not.toHaveBeenCalled();
    }
    expect(mockWindow.location.assign).not.toHaveBeenCalled();
  });

  test("clean state => sidebar and other links keep client navigation and prefetching", () => {
    const { mockWindow, router, clickLink, popState } = installWatchedWindow("/dashboard");

    const preventDefault = vi.fn();
    expect(
      handleDirtyDashboardNavClick({
        target: "/dashboard/map",
        dataChangedAt: mockWindow.__AITUTOR_DATA_CHANGED_AT as number | undefined,
        preventDefault,
      }),
    ).toBe(false);
    expect(preventDefault).not.toHaveBeenCalled();

    const event = clickLink({ href: "/dashboard/projects" });
    expect(event.preventDefault).not.toHaveBeenCalled();
    const pop = popState();
    expect(pop.stopImmediatePropagation).not.toHaveBeenCalled();
    expect(mockWindow.location.assign).not.toHaveBeenCalled();
    expect(mockWindow.location.reload).not.toHaveBeenCalled();

    expect(prefetchDashboardHref(router, "/dashboard/proof")).toBe(true);
    expect(router.prefetch).toHaveBeenCalledTimes(1);
  });

  test("popstate while dirty => reload, and the Next router never sees the event", async () => {
    const { mockWindow, router, popState } = installWatchedWindow("/dashboard/chat");
    await mockWindow.fetch("/api/tutor/chat", { method: "POST" });
    mockWindow.location.pathname = "/dashboard";

    const event = popState();
    expect(event.stopImmediatePropagation).toHaveBeenCalledTimes(1);
    expect(mockWindow.location.reload).toHaveBeenCalledTimes(1);
    expect(router.refresh).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });

  test("popstate from a same-page #fragment link while dirty => no reload", async () => {
    const { mockWindow, popState } = installWatchedWindow("/dashboard/projects");
    await mockWindow.fetch("/api/projects", { method: "POST" });
    mockWindow.location.hash = "#pack-workbench";

    const event = popState();
    expect(event.stopImmediatePropagation).not.toHaveBeenCalled();
    expect(mockWindow.location.reload).not.toHaveBeenCalled();
  });

  test("prefetchDashboardHref requests full dynamic prefetch and re-arms onInvalidate (Part A #7)", () => {
    const calls: Array<{ href: string; kind: unknown; onInvalidate?: () => void }> = [];
    const router: DashboardNavRouterLike = {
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

  test("an ended tutor session is cleared from the cache so Chat revalidates within the fresh window (finding 3)", async () => {
    let nowMs = 1_700_000_000_000;
    let serverSessionActive = true;
    let tutorSessionCalls = 0;
    const harness = bootGeminiRuntime({
      pathname: "/dashboard/chat",
      now: () => nowMs,
      bootstrap: {
        auth: { userId: "user_1", name: "Alex Rivera", email: "alex@example.com", avatarUrl: null },
        summary: makeSummary(),
        generatedAt: nowMs,
        summaryScope: "lean",
      },
      setupDom: (body) => {
        const main = createMockElement("main");
        const header = createMockElement("header");
        header.appendChild(createMockElement("p"));
        const history = createMockElement("div", { class: "flex-1 overflow-y-auto" });
        const textarea = createMockElement("textarea");
        textarea.value = "Next question";
        const sendBtn = createMockElement("button", { type: "button" });
        sendBtn.appendChild(createMockElement("i", { class: "fa-paper-plane" }));
        main.appendChild(header);
        main.appendChild(history);
        main.appendChild(textarea);
        main.appendChild(sendBtn);
        body.appendChild(main);
      },
      fetchImpl: async (url) => {
        if (url === "/api/projects/proj_1/tutor-session") {
          tutorSessionCalls += 1;
          const session = serverSessionActive
            ? {
                id: "sess_1",
                status: "active",
                moduleTitle: "Workflow Automation",
                currentStepIndex: 0,
                steps: [
                  { title: "Step 1", status: "pending" },
                  { title: "Step 2", status: "pending" },
                ],
                checklist: [],
              }
            : null;
          return { ok: true, status: 200, json: async () => ({ ok: true, session }), text: async () => "" };
        }
        if (url === "/api/tutor/chat") {
          // The session ended elsewhere: the server answers as generic chat.
          serverSessionActive = false;
          const lines = [
            { type: "meta", mode: "generic" },
            { type: "delta", text: "Here is a generic answer." },
            { type: "done" },
          ];
          return {
            ok: true,
            status: 200,
            headers: { get: (name: string) => (name.toLowerCase() === "content-type" ? "application/x-ndjson" : null) },
            json: async () => ({}),
            text: async () => lines.map((line) => JSON.stringify(line)).join("\n") + "\n",
          };
        }
        return { ok: true, status: 200, json: async () => ({ ok: true }), text: async () => "" };
      },
    });
    await flushMicrotasks(30);
    expect(tutorSessionCalls).toBe(1);
    expect(harness.body.querySelector("[data-chat-tutor-session-banner='1']")?.innerHTML).toContain("Step 1 of 2");

    const sendBtn = harness.body.querySelector("button")!;
    sendBtn.dispatchEvent({ type: "click" });
    await flushMicrotasks(40);
    expect(harness.fetchCalls.filter((c) => c.url === "/api/tutor/chat")).toHaveLength(1);

    // Leave Chat and come back 10s later, well inside the 60s fresh window.
    nowMs += 10_000;
    harness.location.pathname = "/dashboard/map";
    await (harness.window.__AITUTOR_ROUTE_HYDRATE as () => Promise<void>)();
    await flushMicrotasks(30);
    harness.location.pathname = "/dashboard/chat";
    await (harness.window.__AITUTOR_ROUTE_HYDRATE as () => Promise<void>)();
    await flushMicrotasks(30);

    expect(tutorSessionCalls).toBe(2);
    expect(harness.body.querySelector("[data-chat-tutor-session-banner='1']")?.innerHTML ?? "").not.toContain("Step 1 of 2");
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

describe("gemini-runtime.js binds page handlers once per DOM node (finding 2)", () => {
  const auth = { userId: "user_1", name: "Alex Rivera", email: "alex@example.com", avatarUrl: null };

  // Runs the page's render a second time on the nodes still in the document
  // (the same-path guard skips a plain re-run, so hop to another route first).
  async function rehydrateSamePage(harness: ReturnType<typeof bootGeminiRuntime>, pathname: string) {
    harness.location.pathname = "/dashboard/map";
    await (harness.window.__AITUTOR_ROUTE_HYDRATE as () => Promise<void>)();
    await flushMicrotasks(30);
    harness.location.pathname = pathname;
    await (harness.window.__AITUTOR_ROUTE_HYDRATE as () => Promise<void>)();
    await flushMicrotasks(30);
  }

  test("chat: hydrating the same page twice (one composer node replaced) sends one message per click or Enter", async () => {
    const nowMs = 1_700_000_000_000;
    let main!: MockElement;
    let textarea!: MockElement;
    let sendBtn!: MockElement;
    const harness = bootGeminiRuntime({
      pathname: "/dashboard/chat",
      now: () => nowMs,
      bootstrap: { auth, summary: makeSummary(), generatedAt: nowMs, summaryScope: "lean" },
      setupDom: (body) => {
        main = createMockElement("main");
        const header = createMockElement("header");
        header.appendChild(createMockElement("p"));
        const history = createMockElement("div", { class: "flex-1 overflow-y-auto" });
        textarea = createMockElement("textarea");
        sendBtn = createMockElement("button", { type: "button" });
        sendBtn.appendChild(createMockElement("i", { class: "fa-paper-plane" }));
        main.appendChild(header);
        main.appendChild(history);
        main.appendChild(textarea);
        main.appendChild(sendBtn);
        body.appendChild(main);
      },
    });
    await flushMicrotasks();

    // React replaced only the textarea; the send button survived.
    textarea.remove();
    const freshTextarea = createMockElement("textarea");
    main.insertBefore(freshTextarea, sendBtn);
    await rehydrateSamePage(harness, "/dashboard/chat");

    const chatPosts = () => harness.fetchCalls.filter((c) => c.url === "/api/tutor/chat" && c.method === "POST").length;
    expect(sendBtn.listeners.click).toHaveLength(1);
    expect(freshTextarea.listeners.keydown).toHaveLength(1);

    freshTextarea.value = "First question";
    sendBtn.dispatchEvent({ type: "click" });
    await flushMicrotasks(30);
    expect(chatPosts()).toBe(1);

    freshTextarea.value = "Second question";
    freshTextarea.dispatchEvent({ type: "keydown", key: "Enter", shiftKey: false, preventDefault: () => {} } as { type: string });
    await flushMicrotasks(30);
    expect(chatPosts()).toBe(2);
  });

  test("profile: hydrating the same page twice fires one save, one publish and one avatar picker per click", async () => {
    const nowMs = 1_700_000_000_000;
    let saveButton!: MockElement;
    let publishButton!: MockElement;
    let avatarTrigger!: MockElement;
    let body!: MockElement;
    const harness = bootGeminiRuntime({
      pathname: "/dashboard/profile",
      now: () => nowMs,
      bootstrap: { auth, summary: makeSummary(), generatedAt: nowMs, summaryScope: "lean" },
      setupDom: (bodyEl, doc) => {
        body = bodyEl;
        const createElement = doc.createElement as (tag: string) => MockElement;
        doc.createElement = (tag: string) => Object.assign(createElement(tag), { click: () => {} });
        const form = createMockElement("form");
        form.appendChild(createMockElement("input", { type: "text", value: "Alex Rivera" }));
        form.appendChild(createMockElement("input", { type: "text", value: "Operations Lead" }));
        form.appendChild(createMockElement("textarea", { value: "Bio" }));
        form.appendChild(createMockElement("input", { type: "text", value: "" }));
        form.appendChild(createMockElement("input", { id: "profile-avatar-url", type: "url", value: "" }));
        saveButton = createMockElement("button", { type: "button", textContent: "Save Changes" });
        form.appendChild(saveButton);
        bodyEl.appendChild(form);
        publishButton = createMockElement("button", { type: "button", "data-profile-publish": "1" });
        bodyEl.appendChild(publishButton);
        avatarTrigger = createMockElement("button", { type: "button", "data-avatar-trigger": "1" });
        bodyEl.appendChild(avatarTrigger);
      },
    });
    await flushMicrotasks();
    await rehydrateSamePage(harness, "/dashboard/profile");

    expect(saveButton.listeners.click).toHaveLength(1);
    expect(publishButton.listeners.click).toHaveLength(1);
    expect(avatarTrigger.listeners.click).toHaveLength(1);

    const calls = (url: string) => harness.fetchCalls.filter((c) => c.url === url && c.method !== "GET").length;
    saveButton.dispatchEvent({ type: "click" });
    await flushMicrotasks(30);
    expect(calls("/api/profile")).toBe(1);

    publishButton.dispatchEvent({ type: "click" });
    await flushMicrotasks(30);
    expect(calls("/api/profile/publish")).toBe(1);

    const fileInputsBefore = body.children.filter((c) => c.tagName === "INPUT").length;
    avatarTrigger.dispatchEvent({ type: "click", preventDefault: () => {} } as { type: string });
    expect(body.children.filter((c) => c.tagName === "INPUT").length).toBe(fileInputsBefore + 1);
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

describe("Worker memory.refresh max age and repeat-job guard (finding 5)", () => {
  const nowMs = Date.parse("2026-12-10T18:00:00.000Z");
  const hours = (n: number) => n * 60 * 60 * 1000;
  const noChanges = {
    latestProjectUpdatedAtByProfile: new Map<string, number>(),
    latestSkillUpdatedAtByProfile: new Map<string, number>(),
    latestAssessmentUpdatedAtByProfile: new Map<string, number>(),
  };

  test("a: a profile last refreshed over 24 hours ago is refreshed even with no detected change", () => {
    expect(DEFAULT_MEMORY_REFRESH_MAX_AGE_MS).toBe(hours(24));
    const selected = selectProfilesNeedingMemoryRefresh({
      profiles: [
        // Only chat/job activity since: no change signal at all.
        { id: "p-chat-only-25h", updatedAt: "2026-12-01T00:00:00.000Z" },
        { id: "p-chat-only-23h", updatedAt: "2026-12-01T00:00:00.000Z" },
        { id: "p-chat-only-exactly-24h", updatedAt: "2026-12-01T00:00:00.000Z" },
      ],
      activeJobProfileIds: new Set(),
      lastRefreshedAtByProfile: new Map([
        ["p-chat-only-25h", nowMs - hours(25)],
        ["p-chat-only-23h", nowMs - hours(23)],
        ["p-chat-only-exactly-24h", nowMs - hours(24)],
      ]),
      ...noChanges,
      nowMs,
      minIntervalMs: hours(6),
    });
    expect(selected).toEqual(["p-chat-only-25h", "p-chat-only-exactly-24h"]);
  });

  test("a: maxAgeMs is overridable, and the min interval still applies first", () => {
    const base = {
      profiles: [{ id: "p1", updatedAt: null }],
      activeJobProfileIds: new Set<string>(),
      lastRefreshedAtByProfile: new Map([["p1", nowMs - hours(3)]]),
      ...noChanges,
      nowMs,
    };
    expect(selectProfilesNeedingMemoryRefresh({ ...base, minIntervalMs: hours(1), maxAgeMs: hours(2) })).toEqual(["p1"]);
    expect(selectProfilesNeedingMemoryRefresh({ ...base, minIntervalMs: hours(1), maxAgeMs: hours(4) })).toEqual([]);
    expect(selectProfilesNeedingMemoryRefresh({ ...base, minIntervalMs: hours(6), maxAgeMs: hours(2) })).toEqual([]);
  });

  test("a: the env override is parsed like the other intervals", () => {
    expect(parseNonNegativeMs(undefined, hours(24))).toBe(hours(24));
    expect(parseNonNegativeMs("3600000", hours(24))).toBe(3_600_000);
    expect(parseNonNegativeMs("0", hours(24))).toBe(0);
    expect(parseNonNegativeMs("", hours(24))).toBe(hours(24));
    expect(parseNonNegativeMs("   ", hours(24))).toBe(hours(24));
    expect(parseNonNegativeMs("-5", hours(24))).toBe(hours(24));
    expect(parseNonNegativeMs("soon", hours(24))).toBe(hours(24));
    expect(parseNonNegativeMs("Infinity", hours(24))).toBe(hours(24));
    const worker = readFileSync(path.resolve(process.cwd(), "apps/worker/src/index.ts"), "utf8");
    expect(worker).toContain("parseNonNegativeMs(process.env.MEMORY_REFRESH_MAX_AGE_MS, DEFAULT_MEMORY_REFRESH_MAX_AGE_MS)");
  });

  test("b: a profile with a memory.refresh job created within the min interval is skipped whatever its outcome", () => {
    // The previous job failed or completed without writing refresh_slot, so
    // the profile still looks never-refreshed / overdue.
    const profiles = [
      { id: "p-never-refreshed-recent-failed-job", updatedAt: "2026-12-10T17:00:00.000Z" },
      { id: "p-overdue-recent-job", updatedAt: "2026-12-10T17:00:00.000Z" },
      { id: "p-never-refreshed-no-job", updatedAt: "2026-12-10T17:00:00.000Z" },
    ];
    const recentJobProfileIds = new Set(["p-never-refreshed-recent-failed-job", "p-overdue-recent-job"]);
    let queuedPerTick: string[] = [];
    // Ten scheduler ticks, one minute apart: never one job per minute.
    const queuedTotal: string[] = [];
    for (let tick = 0; tick < 10; tick += 1) {
      queuedPerTick = selectProfilesNeedingMemoryRefresh({
        profiles,
        activeJobProfileIds: new Set(),
        recentJobProfileIds,
        lastRefreshedAtByProfile: new Map([["p-overdue-recent-job", nowMs - hours(30)]]),
        ...noChanges,
        nowMs: nowMs + tick * 60_000,
        minIntervalMs: hours(6),
      });
      queuedTotal.push(...queuedPerTick);
      // A queued job is a recent job from the next tick on.
      queuedPerTick.forEach((id) => recentJobProfileIds.add(id));
    }
    expect(queuedTotal).toEqual(["p-never-refreshed-no-job"]);
  });

  test("b: the worker fails the job on a refresh_slot upsert error, checks recent jobs, and checks the insert", () => {
    const worker = readFileSync(path.resolve(process.cwd(), "apps/worker/src/index.ts"), "utf8");
    const upsertBlock = worker.slice(worker.indexOf('memory_key: "refresh_slot"'), worker.indexOf("async function scheduleRetryOrFail"));
    expect(upsertBlock).toContain('throw new Error("MEMORY_REFRESH_SLOT_UPSERT_FAILED")');
    const scheduler = worker.slice(worker.indexOf("async function queueMemoryRefreshJobs"), worker.indexOf("async function runSchedulers"));
    expect(scheduler).toMatch(/\.gte\("created_at", recentJobsSince\)/);
    expect(scheduler).toContain("recentJobProfileIds,");
    expect(scheduler).toContain("recentJobsError");
    expect(scheduler).toContain("error: insertError");
    expect(scheduler).toContain("insertedJobs?.length ?? 0");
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
