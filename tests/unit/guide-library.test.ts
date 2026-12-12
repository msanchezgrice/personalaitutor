import * as React from "react";
import { expect, test, vi } from "vitest";
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { getLearnArticles } from "@/lib/learn-content";
import LearnHubPage from "@/app/learn/page";

vi.stubGlobal("React", React);
vi.mock("@/components/learn-page-tracking", () => ({ LearnPageTracking: () => null }));

test("the guide index is a searchable list, with every link in the server response", () => {
  const html = renderToStaticMarkup(React.createElement(LearnHubPage));
  const list = html.slice(html.indexOf('id="guide-list"'),html.indexOf('id="collections"'));
  expect(html.includes('aria-controls="guide-list"')).toBe(true);
  expect(html.includes('aria-label="Search guides"')).toBe(true);
  expect(list.match(/data-guide-row=/g)).toHaveLength(getLearnArticles().length);
  for (const article of getLearnArticles()) {
    expect(list.includes(`href="/learn/${article.slug}"`)).toBe(true);
  }
  expect(html.includes("AI-era title")).toBe(false);
  expect(html.match(/https:\/\/x\.com\/myaiskilltutor/g)).toHaveLength(1);
});
