import { describe, expect, test } from "vitest";
import React, { createElement } from "react";

// components/remap/* rely on the automatic JSX runtime; vitest compiles JSX with
// the classic runtime, so React has to be global here.
(globalThis as { React?: typeof React }).React = React;
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { RouteMap, wrapRouteLabel } from "../../apps/web/components/remap/route-map";

const LONG_TITLE = "Internal Audit & Controls Analytics Specialist";

/** The phone drawing only: everything after the tall SVG opens. */
function tallSvg(html: string) {
  const start = html.indexOf("rm-routemap--tall");
  expect(start).toBeGreaterThan(-1);
  return html.slice(start);
}

/** Every rendered line of text in the drawing (tspans, or a bare <text>). */
function textLines(svg: string) {
  const lines: Array<{ x: number; y: number | null; text: string }> = [];
  for (const match of svg.matchAll(/<tspan x="([\d.]+)"(?: dy="[\d.]+")?[^>]*>([^<]*)<\/tspan>/g)) {
    lines.push({ x: Number(match[1]), y: null, text: match[2] });
  }
  return lines;
}

describe("route map labels on phones", () => {
  test("wrapRouteLabel keeps every line within the limit and drops no words", () => {
    for (const max of [16, 20, 24, 30]) {
      const lines = wrapRouteLabel(LONG_TITLE, max);
      for (const line of lines) expect(line.length).toBeLessThanOrEqual(max);
      expect(lines.join(" ")).toBe(LONG_TITLE);
    }
    expect(wrapRouteLabel("Finance Automation Analyst", 30)).toEqual(["Finance Automation Analyst"]);
    // A balanced two-line split is still preferred when it fits.
    expect(wrapRouteLabel(LONG_TITLE, 30)).toEqual(["Internal Audit & Controls", "Analytics Specialist"]);
  });

  test("a 45-character title wraps inside the 360-unit phone drawing in every slot", () => {
    for (const props of [
      { toTitle: LONG_TITLE, alternates: ["Finance Automation Analyst"] },
      { toTitle: "AP/AR Process Automation Specialist", alternates: [LONG_TITLE, LONG_TITLE] },
      { toTitle: "Finance Automation Analyst", alternates: [], fromTitle: LONG_TITLE },
    ]) {
      const html = renderToStaticMarkup(
        createElement(RouteMap, {
          fromTitle: "Accounts Payable Supervisor",
          fromField: "Finance-Accounting",
          toLineId: "operations",
          ...props,
        }),
      );
      const svg = tallSvg(html);
      const lines = textLines(svg);
      // No single line carries the whole long title any more.
      expect(lines.some((line) => line.text === LONG_TITLE)).toBe(false);
      // 30 characters at 16px (or 25 at 20px bold) fits the 280 units right of the line.
      for (const line of lines) expect(line.text.length).toBeLessThanOrEqual(34);
      const viewBox = svg.match(/viewBox="0 0 360 (\d+)"/);
      expect(viewBox).not.toBeNull();
    }
  });

  test("the 'You were here' label sits above the stop, clear of the green route", () => {
    const html = renderToStaticMarkup(
      createElement(RouteMap, {
        fromTitle: "Accounts Payable Supervisor",
        fromField: "Finance-Accounting",
        toTitle: "AP/AR Process Automation Specialist",
        toLineId: "operations",
        alternates: [LONG_TITLE, "Finance Automation Analyst"],
      }),
    );
    const svg = tallSvg(html);
    const route = svg.match(/class="rm-routemap__route"[^>]*d="M44,([\d.]+) L112,([\d.]+)/);
    expect(route).not.toBeNull();
    const fromY = Number(route![1]);
    // The route only reaches the label column (x >= 72, minus its 11-unit halo) 15 units below the stop.
    const routeReachesLabels = fromY + 15;
    const hereLine = svg.match(/<text[^>]*y="([\d.]+)"[^>]*><tspan[^>]*>You were here/);
    expect(hereLine).not.toBeNull();
    expect(Number(hereLine![1])).toBeLessThan(fromY);
    // Every from-title line baseline (plus descenders) ends above where the route arrives.
    const fromText = svg.match(/<text x="72" y="([\d.]+)"[^>]*font-size="17"[^>]*>(.*?)<\/text>/);
    expect(fromText).not.toBeNull();
    const lineCount = (fromText![2].match(/<tspan/g) ?? []).length;
    const lastBaseline = Number(fromText![1]) + (lineCount - 1) * 17 * 1.18;
    expect(lastBaseline + 4).toBeLessThan(routeReachesLabels);
  });
});

describe("route map previous title", () => {
  test("draws and describes whatever fromTitle it is given (the /remapped pages pass the real title)", () => {
    const html = renderToStaticMarkup(
      createElement(RouteMap, { fromTitle: "QA Tester", fromField: "Game Studio", toTitle: "AI Trainer", toLineId: "operations" }),
    );
    expect(html).toContain('aria-label="Route map. From QA Tester on the grey Game Studio line, a green route crosses to AI Trainer on the green ');
    expect((html.match(/>QA Tester</g) ?? []).length).toBe(2); // wide and phone drawings
    expect(html).not.toContain("Earlier experience");
  });
});
