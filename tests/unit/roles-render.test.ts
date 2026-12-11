import { describe, expect, test } from "vitest";
import React, { createElement } from "react";

// The components rely on the automatic JSX runtime; vitest compiles JSX with
// the classic runtime, so React has to be global here.
(globalThis as { React?: typeof React }).React = React;
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { getFamily, type CareerRoleFamily } from "@aitutor/shared";
import { RolePageBody } from "../../apps/web/components/roles/role-page-view";
import { RolesIndexBody } from "../../apps/web/components/roles/roles-index-view";
import { buildFaqLd, buildRolePageView, buildRolesIndex, liveFamilies } from "@/lib/career-catalog/pages";

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Every <section> must hold more than its heading. */
function expectNoEmptySections(html: string, label: string) {
  const sections = html.split("<section").slice(1).map((chunk) => chunk.slice(0, chunk.indexOf("</section>")));
  expect(sections.length, label).toBeGreaterThan(0);
  for (const section of sections) {
    const heading = /<h[1-4][^>]*>([\s\S]*?)<\/h[1-4]>/.exec(section);
    const headingText = heading ? text(heading[1]!) : "";
    const body = text(section.slice(section.indexOf(">") + 1));
    expect(body.length - headingText.length, `${label}: section "${headingText}" is empty`).toBeGreaterThan(10);
  }
  expect(html, label).not.toMatch(/<(ul|ol|dl|tbody|p|h[1-4]|td|li)( [^>]*)?><\/\1>/);
}

function expectClean(html: string, label: string) {
  expect(html, label).not.toContain("undefined");
  expect(html, label).not.toContain("null");
  expect(html, label).not.toContain("NaN");
}

describe("role page markup", () => {
  test("every live family renders with an h1, the count line with its date, the method line and no empty section", () => {
    for (const family of liveFamilies()) {
      const view = buildRolePageView(family, { location: "Austin, TX" });
      const html = renderToStaticMarkup(createElement(RolePageBody, { view }));
      expectClean(html, family.id);
      expectNoEmptySections(html, family.id);
      expect(html.match(/<h1[ >]/g), family.id).toHaveLength(1);
      expect(html).toContain(`>${view.title.replace(/&/g, "&amp;")}</h1>`);
      expect(text(html)).toMatch(/US postings had this title in the last 30 days \(checked [A-Z][a-z]{2} \d{1,2}, \d{4}\)/);
      expect(text(html)).toContain("whose title contains these words");
      expect(html).toContain('href="/map"');
      expect(html).toContain('name="location"');
      expect(html).toContain("Austin%2C%20TX");
      // Every question shown is in the FAQPage JSON-LD, in the same order and wording.
      const ld = buildFaqLd(view.faq);
      const shown = [...html.matchAll(/<dt>([\s\S]*?)<\/dt>/g)].map((match) => text(match[1]!));
      expect(shown, family.id).toEqual(ld.mainEntity.map((item) => text(item.name.replace(/&/g, "&amp;"))));
      if (view.search.indeedAnyTitle) expect(html).toContain('data-testid="indeed-or-string"');
    }
  });

  test("a draft family with no content renders without empty headings", () => {
    const base = getFamily("store-manager")!;
    const draft: CareerRoleFamily = {
      ...base,
      contentStatus: "draft",
      blurb: "",
      barrier: undefined,
      honestObstacleNote: undefined,
      taskVocabulary: [],
      typicalGaps: [],
      sourceBackgrounds: [],
      reach: "stretch",
      baseFamilyId: undefined,
    };
    const html = renderToStaticMarkup(createElement(RolePageBody, { view: buildRolePageView(draft) }));
    expectClean(html, "draft");
    expectNoEmptySections(html, "draft");
    for (const heading of ["Backgrounds this title draws on", "The same work, then and now", "What to learn first", "What stays hard", "what employers usually want first"]) {
      expect(html, heading).not.toContain(heading);
    }
    expect(html).not.toContain('class="rm-lede"');
  });
});

describe("roles index markup", () => {
  test("renders every family, the method, the downloads and the citation", () => {
    const index = buildRolesIndex();
    const html = renderToStaticMarkup(createElement(RolesIndexBody, { index, siteUrl: "https://www.example.com" }));
    expectClean(html, "index");
    expectNoEmptySections(html, "index");
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
    expect(html.match(/data-testid="roles-index-family"/g)).toHaveLength(index.familyCount);
    expect(html).toContain('href="/roles.csv"');
    expect(html).toContain('href="/roles.json"');
    expect(text(html)).toContain("Free to reuse with a link");
    expect(text(html)).toContain("https://www.example.com/roles");
    expect(text(html)).toContain(`${index.familyCount} jobs`);
    expect(text(html)).toContain(`${index.titleCount} titles`);
    expect(text(html)).toMatch(/25 or more postings/);
    for (const group of index.groups) expect(html).toContain(`id="field-${group.field}"`);
  });
});
