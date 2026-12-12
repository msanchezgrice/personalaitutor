import { describe, expect, test } from "vitest";
import React, { createElement } from "react";

// components/remap/* rely on the automatic JSX runtime; vitest compiles JSX with
// the classic runtime, so React has to be global here.
(globalThis as { React?: typeof React }).React = React;
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { createHash } from "node:crypto";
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

  test("the 'You were here' label sits above the stop, clear of the blue route", () => {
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
    expect(html).toContain('aria-label="Route map. From QA Tester on the grey Game Studio line, a blue route crosses to AI Trainer on the blue ');
    expect((html.match(/>QA Tester</g) ?? []).length).toBe(2); // wide and phone drawings
    expect(html).not.toContain("Earlier experience");
  });
});

describe("route map without a field", () => {
  test("existing callers render the approved blue wide and tall routes", () => {
    // sha256 of renderToStaticMarkup, recorded after moving to the cobalt palette and DM Sans.
    const cases: Array<[Parameters<typeof RouteMap>[0], number, string]> = [
      [{ fromTitle: "QA Tester", fromField: "Game Studio", toTitle: "AI Trainer", toLineId: "operations", alternates: ["AI Data Annotator", "Model Evaluation Analyst"], animate: true }, 4855, "5b9eea19270f97c0e9d92cfdea4ddc59dbd018b4bba3ffe17aebc8a262595bc1"],
      [{ fromTitle: "Senior Marketing Manager", fromField: "Construction Supply Distribution", toTitle: LONG_TITLE, toLineId: "growth", alternates: ["Marketing Manager"] }, 4717, "503119c0ec1684805fce43c58998a5dc7476dc78a3d55035501526a182a969ce"],
      [{ fromTitle: "Nurse", fromField: "Hospital", neighbors: ["Charge Nurse"], toTitle: "Clinical Informatics Specialist", toLineId: "operations", personLabel: "Maya", className: "x" }, 4534, "e66e1395d343d2f1c4d36073bb4ec5d3b0f2c9cdd4ac91b0e7760bf5c83c4ca1"],
      [{ fromTitle: "Teacher", fromField: "", toTitle: "Instructional Designer", toLineId: "growth" }, 3761, "656fe04a9155b446161065724e584d0df0988a4e96d6729c1ebe21572f51dda8"],
    ];
    for (const [props, length, hash] of cases) {
      const html = renderToStaticMarkup(createElement(RouteMap, props));
      expect(html.length).toBe(length);
      expect(createHash("sha256").update(html).digest("hex")).toBe(hash);
    }
  });

  test("leaving fromField out draws no badge, no dangling separator and a description without a field", () => {
    const html = renderToStaticMarkup(
      createElement(RouteMap, { fromTitle: "Earlier experience", fromField: null, toTitle: "AI Trainer", toLineId: "operations", alternates: ["Model Evaluation Analyst"] }),
    );
    const withField = renderToStaticMarkup(
      createElement(RouteMap, { fromTitle: "Earlier experience", fromField: "Game Studio", toTitle: "AI Trainer", toLineId: "operations", alternates: ["Model Evaluation Analyst"] }),
    );
    const line = /on the blue ([^"]+?) line\./.exec(withField)![1];
    const description = `Route map. From Earlier experience, a blue route crosses to AI Trainer on the blue ${line} line. Model Evaluation Analyst is further along the same line.`;
    expect((html.match(new RegExp(`aria-label="${description.replace(/\./g, "\\.")}"`, "g")) ?? []).length).toBe(2);
    expect(html).not.toContain("on the grey");
    expect(html).not.toContain(" · ");
    expect(html).not.toContain("·");
    // Wide: one badge (the new line's), not two. Phone: "You were here" on its own.
    const wide = html.slice(0, html.indexOf(`rm-routemap--tall"`));
    expect((wide.match(/<rect x="\d+" y="236"/g) ?? []).length).toBe(1);
    expect((withField.slice(0, withField.indexOf(`rm-routemap--tall"`)).match(/<rect x="\d+" y="236"/g) ?? []).length).toBe(2);
    expect(wide).toContain(">You were here<");
    const phone = html.slice(html.indexOf(`rm-routemap--tall"`));
    expect(phone).toContain(">You were here</tspan>");
    expect(phone).toContain(">Earlier experience</tspan>");
    // Same as leaving the prop out entirely.
    expect(renderToStaticMarkup(createElement(RouteMap, { fromTitle: "Earlier experience", toTitle: "AI Trainer", toLineId: "operations", alternates: ["Model Evaluation Analyst"] }))).toBe(html);
  });

  test("the phone drawing keeps the old stop's labels clear of the route without a field", () => {
    const html = renderToStaticMarkup(createElement(RouteMap, { fromTitle: "Earlier experience", toTitle: LONG_TITLE, toLineId: "growth" }));
    const tall = tallSvg(html);
    const here = /<text x="72" y="(-?[\d.]+)"[^>]*><tspan[^>]*>You were here<\/tspan><\/text>/.exec(tall);
    expect(here).not.toBeNull();
    const fromCy = Number(/<circle cx="44" cy="([\d.]+)" r="13"/.exec(tall)![1]);
    // The label sits above the stop and inside the drawing.
    expect(Number(here![1])).toBeGreaterThan(0);
    expect(Number(here![1])).toBeLessThan(fromCy);
  });
});
