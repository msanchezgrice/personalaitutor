import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, test } from "vitest";

// Live 2026-12-10: on a phone, the dashboard's menu button stopped opening the
// side menu after the first in-app page change. The page change replaces the
// header, and the click listener lived on the old button. These tests run the
// real menu code from apps/web/public/gemini-runtime.js against a button that
// is swapped out the same way.

const RUNTIME_SOURCE = readFileSync(path.resolve(process.cwd(), "apps/web/public/gemini-runtime.js"), "utf8");

function menuCode(): string {
  const start = RUNTIME_SOURCE.indexOf("  function setMobileNavState(isOpen) {");
  const end = RUNTIME_SOURCE.indexOf("  function ensureMobileDashboardNav() {");
  expect(start).toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  return RUNTIME_SOURCE.slice(start, end);
}

type FakeNode = {
  attrs: Record<string, string>;
  matches: string[];
  parent?: FakeNode;
  setAttribute(name: string, value: string): void;
  getAttribute(name: string): string | null;
  closest(selector: string): FakeNode | null;
};

function node(matches: string[], parent?: FakeNode): FakeNode {
  const self: FakeNode = {
    attrs: {},
    matches,
    parent,
    setAttribute(name, value) {
      self.attrs[name] = value;
    },
    getAttribute(name) {
      return name in self.attrs ? self.attrs[name] : null;
    },
    closest(selector) {
      let current: FakeNode | undefined = self;
      while (current) {
        if (current.matches.includes(selector)) return current;
        current = current.parent;
      }
      return null;
    },
  };
  return self;
}

const TOGGLE = "[data-mobile-nav-toggle='1']";
const SIDEBAR = "[data-gemini-shell='1'] > aside";
const LINK = "a[href]";

function sandbox() {
  const listeners: Array<(event: { target: FakeNode }) => void> = [];
  const events: Array<{ name: string; props: unknown }> = [];
  const state = { toggle: node([TOGGLE]) };
  const documentElement = node([]);
  const context = {
    document: {
      documentElement,
      getElementById: (id: string) => (id === "dashboard-mobile-nav-toggle" ? state.toggle : null),
      querySelector: () => state.toggle,
      addEventListener: (type: string, listener: (event: { target: FakeNode }) => void) => {
        if (type === "click") listeners.push(listener);
      },
    },
    captureEvent: (name: string, props: unknown) => events.push({ name, props }),
  };
  vm.runInNewContext(`${menuCode()}\nthis.wire = wireMobileDashboardNavOnce; this.setState = setMobileNavState;`, context);
  const api = context as unknown as { wire: () => void; setState: (open: boolean) => void };
  const click = (target: FakeNode) => listeners.forEach((listener) => listener({ target }));
  return { api, state, documentElement, listeners, events, click };
}

describe("dashboard menu button on a phone", () => {
  test("the menu still opens after an in-app page change replaces the button", () => {
    const { api, state, documentElement, click } = sandbox();
    api.wire();

    const firstButton = state.toggle;
    click(firstButton);
    expect(documentElement.getAttribute("data-mobile-nav")).toBe("open");
    expect(firstButton.getAttribute("aria-expanded")).toBe("true");

    // A sidebar link is tapped: the menu closes and the page changes.
    const sidebar = node([SIDEBAR]);
    click(node([LINK], sidebar));
    expect(documentElement.getAttribute("data-mobile-nav")).toBe("closed");

    // The new page has a new header with a new, never-seen button.
    state.toggle = node([TOGGLE]);
    api.wire();
    click(state.toggle);
    expect(documentElement.getAttribute("data-mobile-nav")).toBe("open");
    expect(state.toggle.getAttribute("aria-expanded")).toBe("true");
    expect(state.toggle.getAttribute("aria-label")).toBe("Close menu");

    click(state.toggle);
    expect(documentElement.getAttribute("data-mobile-nav")).toBe("closed");
    expect(state.toggle.getAttribute("aria-expanded")).toBe("false");
  });

  test("a tap on the icon inside the button counts as a tap on the button", () => {
    const { api, state, documentElement, click } = sandbox();
    api.wire();
    click(node([], state.toggle));
    expect(documentElement.getAttribute("data-mobile-nav")).toBe("open");
  });

  test("wiring twice does not toggle twice per tap", () => {
    const { api, state, documentElement, listeners, events, click } = sandbox();
    api.wire();
    api.wire();
    api.wire();
    expect(listeners).toHaveLength(1);
    click(state.toggle);
    expect(documentElement.getAttribute("data-mobile-nav")).toBe("open");
    expect(events).toEqual([{ name: "dashboard_mobile_nav_toggled", props: { is_open: true } }]);
  });

  test("a link outside the sidebar leaves the menu as it is", () => {
    const { api, state, documentElement, click } = sandbox();
    api.wire();
    click(state.toggle);
    click(node([LINK]));
    expect(documentElement.getAttribute("data-mobile-nav")).toBe("open");
  });

  test("no click listener is attached to the button or the sidebar links themselves", () => {
    expect(RUNTIME_SOURCE).not.toContain("data-mobile-nav-wired");
    expect(RUNTIME_SOURCE).not.toContain("data-mobile-nav-bound");
  });
});
