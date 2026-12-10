import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import React, { createElement } from "react";

// The components rely on the automatic JSX runtime; vitest compiles JSX with
// the classic runtime, so React has to be global here.
(globalThis as { React?: typeof React }).React = React;
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import ResumeUpdaterPage, { metadata } from "../../apps/web/app/tools/resume-updater/page";

function jsonLd(html: string): Array<Record<string, unknown>> {
  return Array.from(html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g), (match) => JSON.parse(match[1]!.replace(/\\u003c/g, "<")));
}

const html = renderToStaticMarkup(createElement(ResumeUpdaterPage));

describe("/tools/resume-updater page", () => {
  test("renders the tool, the privacy sentence and the static content", () => {
    expect(html).toContain("<h1");
    expect(html).toContain("What your old résumé lines are called now");
    expect(html).toContain('data-testid="resume-updater-lines"');
    expect(html).toContain('data-testid="resume-updater-title"');
    expect(html).toContain('data-testid="resume-updater-submit"');
    expect(html).toContain("Answered 60+ customer calls a day and logged each one");
    expect(html).toMatch(/data-testid="resume-updater-privacy"[^>]*>[^<]*do not store them/);
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain("How it works");
    expect(html).toContain("What it will not do");
    expect(html).toContain("invent experience");
    expect(html).toContain("Only claim the tools and skills you have used");
    expect(html).toContain("It does not rewrite your lines");
    expect(html).toContain("Look up my lines");
    expect(html).toContain('href="/map"');
    expect(html).toContain('href="/tools/job-search"');
    expect(html).toContain('<label class="rm-label" for="resume-updater-lines"');
  });

  test("FAQPage JSON-LD matches the visible FAQ (4 questions), plus free WebApplication and breadcrumbs", () => {
    const blocks = jsonLd(html);
    const faq = blocks.find((block) => block["@type"] === "FAQPage") as { mainEntity: Array<{ name: string; acceptedAnswer: { text: string } }> };
    expect(faq.mainEntity).toHaveLength(4);
    for (const item of faq.mainEntity) {
      expect(html).toContain(item.name.replace(/'/g, "&#x27;"));
    }
    const app = blocks.find((block) => block["@type"] === "WebApplication") as { isAccessibleForFree: boolean; offers: { price: string }; url: string };
    expect(app.isAccessibleForFree).toBe(true);
    expect(app.offers.price).toBe("0");
    expect(app.url).toMatch(/\/tools\/resume-updater$/);
    expect(blocks.some((block) => block["@type"] === "BreadcrumbList")).toBe(true);
  });

  test("the copy describes a reference, not a rewrite", () => {
    const visible = html.replace(/<[^>]+>/g, " ");
    expect(visible).not.toMatch(/current wording|today&#x27;s wording|reword(?:s|ed|ing)? (?:the|your|each|what)|Update my lines/i);
    const blocks = jsonLd(html);
    const app = blocks.find((block) => block["@type"] === "WebApplication") as { name: string; featureList: string[] };
    expect(app.name).toBe("Résumé line lookup");
    expect(app.featureList.join(" ")).not.toMatch(/reword/i);
    expect(html).toContain("Résumé line lookup");
  });

  test("metadata: title, description, canonical and Open Graph", () => {
    expect(String(metadata.title)).toMatch(/What your old résumé lines are called now/);
    expect(metadata.description).toMatch(/not a rewrite/);
    expect(metadata.description).toMatch(/no account/i);
    expect(metadata.alternates?.canonical).toBe("/tools/resume-updater");
    expect(metadata.openGraph?.url).toBe("/tools/resume-updater");
  });

  test("no hype words and no AI credit in the copy", () => {
    const visible = html.replace(/<[^>]+>/g, " ");
    expect(visible).not.toMatch(/\b(revolutionary|supercharge|game-?changer|unlock|seamless|cutting-edge|powered by)\b/i);
  });

  test("the client sends no résumé text to analytics and nothing logs input", () => {
    const client = readFileSync(path.resolve(process.cwd(), "apps/web/app/tools/resume-updater/resume-updater-tool.tsx"), "utf8");
    const events = Array.from(client.matchAll(/captureAnalyticsEvent\("([^"]+)", (\{[^}]*\})/g), (match) => ({ name: match[1], props: match[2] }));
    expect(events.map((event) => event.name).sort()).toEqual(["resume_updater_submitted", "resume_updater_term_copied"]);
    for (const event of events) expect(event.props).not.toMatch(/\btext\b|original|updatedBullet|\btitle:/);
    for (const file of [
      "apps/web/app/tools/resume-updater/resume-updater-tool.tsx",
      "apps/web/app/api/tools/resume-updater/route.ts",
      "apps/web/lib/resume-updater/generate.ts",
      "apps/web/lib/resume-updater/evaluate.ts",
      "apps/web/lib/resume-updater/input.ts",
    ]) {
      expect(readFileSync(path.resolve(process.cwd(), file), "utf8"), file).not.toMatch(/console\.(log|info|debug)\(/);
    }
  });
});
