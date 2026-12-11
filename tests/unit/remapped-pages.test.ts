import * as React from "react";
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const { captureAnalyticsEvent } = vi.hoisted(() => ({ captureAnalyticsEvent: vi.fn() }));
vi.mock("@/lib/analytics", () => ({ captureAnalyticsEvent }));

import RemappedIndexPage from "@/app/remapped/page";
import RemappedRoutePage, { generateMetadata, generateStaticParams, revalidate } from "@/app/remapped/[slug]/page";
import { getRemappedDestinationRole, listRemappedRoutes } from "@/lib/remapped/routes";
import { formatPostingCount } from "@aitutor/shared";
import { COUNT_METHOD_LINE } from "@/lib/career-catalog/pages";
import { metadata as indexMetadata, revalidate as indexRevalidate } from "@/app/remapped/page";

vi.stubGlobal("React", React);

function text(html: string) {
  return html.replace(/<[^>]+>/g, " ").replace(/&#x27;|&#39;/g, "'").replace(/\s+/g, " ");
}

describe("Remapped pages", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-25T12:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test("index lists published routes newest first with dates and links to /map", async () => {
    const html = renderToStaticMarkup(await RemappedIndexPage());
    const body = text(html);
    expect(body).toContain("One new career, remapped every week");
    expect(body).toContain("Don't see your job? Map your own.");
    expect(html).toContain('href="/map"');
    const order = listRemappedRoutes(new Date()).map((route) => html.indexOf(`href="/remapped/${route.slug}"`));
    for (const index of order) expect(index).toBeGreaterThan(-1);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(body).toContain("November 23, 2026");
    expect(html).not.toContain("copywriter-to-content-manager");
    expect(body.toLowerCase()).not.toContain("coming soon");
    expect(html).toContain('"@type":"CollectionPage"');
    expect(body).toContain("Weekly career routes");
    // The URL stays /remapped; titles, metadata and structured data use the plain name.
    expect(html).toContain('"@type":"CollectionPage","name":"Weekly career routes"');
    expect(String(indexMetadata.title)).toMatch(/^Weekly career routes: /);
    expect(String(indexMetadata.openGraph?.title)).toMatch(/^Weekly career routes: /);
    expect(indexMetadata.alternates?.canonical).toBe("/remapped");
    expect(html).not.toMatch(/"name":"Remapped"|>Remapped</);
  });

  test("index shows each destination's dated US posting count in the /roles wording, with the method line", async () => {
    const html = renderToStaticMarkup(await RemappedIndexPage());
    const routes = listRemappedRoutes(new Date());
    const counts = Array.from(html.matchAll(/data-testid="remapped-route-count">([^<]+)</g), (match) => match[1]!.replace(/&#x27;/g, "'"));
    expect(counts).toHaveLength(routes.length);
    routes.forEach((route, position) => {
      const destination = getRemappedDestinationRole(route);
      const expected = formatPostingCount(destination.postedTitle)?.label;
      expect(expected, route.slug).toBeTruthy();
      expect(counts[position], route.slug).toBe(`${expected}.`);
      expect(counts[position]).toMatch(/^About [\d,]+ US postings had this title in the last 30 days \(checked [A-Z][a-z]{2} \d{1,2}, \d{4}\)\.$/);
    });
    expect(text(html)).toContain(COUNT_METHOD_LINE);
    expect(indexRevalidate).toBe(3600);
  });

  test("route page picks 'a' or 'an' from the destination title's first sound", async () => {
    vi.setSystemTime(new Date("2027-06-01T12:00:00Z"));
    const ai = text(renderToStaticMarkup(await RemappedRoutePage({ params: Promise.resolve({ slug: "producer-to-ai-product-manager" }) })));
    expect(ai).toContain("What an AI Product Manager does");
    expect(ai).not.toContain("What a AI Product Manager does");
    const designer = text(renderToStaticMarkup(await RemappedRoutePage({ params: Promise.resolve({ slug: "concept-artist-to-graphic-designer" }) })));
    expect(designer).toContain("What a Graphic Designer does");
  });

  test("route page renders the full route with JSON-LD and the map CTA", async () => {
    const html = renderToStaticMarkup(await RemappedRoutePage({ params: Promise.resolve({ slug: "qa-tester-to-ai-trainer" }) }));
    const body = text(html);
    expect(body).toContain("QA Tester to AI Trainer");
    // Example routes keep the previous title on the route drawing: only a person's own map hides it from visitors.
    expect(html).toMatch(/aria-label="Route map\. From QA Tester on the grey /);
    expect(html).not.toContain("Earlier experience");
    expect(body).toContain("What an AI Trainer does");
    expect(body).toContain("November 16, 2026");
    expect(body).toContain("Writes, rates and corrects AI model responses"); // catalog blurb
    // Destination facts: dated count, one method line, searches, role page link.
    expect(html).toContain('data-testid="remapped-destination-facts"');
    expect(body).toMatch(/About [\d,]+ US postings had this title in the last 30 days \(checked [A-Z][a-z]{2} \d{1,2}, \d{4}\)/);
    expect((html.match(/data-testid="role-count-method"/g) ?? []).length).toBe(1);
    expect(html).toContain('href="/roles/ai-trainer"');
    expect(html).toContain('data-testid="role-search-linkedin"');
    for (const coined of ["Model Evaluator", "model-evaluator", "REMAPPED_UNKNOWN_TITLE"]) expect(html).not.toContain(coined);
    expect(body).toContain("Writes evaluation cases");
    expect(body).toContain("Build a small public eval for one AI task");
    expect(body).toContain("What stays hard");
    expect(body).toContain("Get this done for your own résumé. Free, usually 10 to 30 seconds.");
    expect(html).toContain('href="/map"');
    // /remapped is no longer a header item; the kicker and the footer name it plainly.
    expect(html).not.toContain('aria-current="page"');
    expect(html).toMatch(/<p class="rm-kicker"><a href="\/remapped"[^>]*>Weekly career routes<\/a>/);
    expect(html).toContain('"@type":"Article"');
    expect(html).toContain('"isPartOf":{"@type":"CollectionPage","name":"Weekly career routes"');
    expect(html).toMatch(/"position":2,"name":"Weekly career routes","item":"[^"]*\/remapped"/);
    expect(html).not.toContain('"name":"Remapped"');
    expect(html).toContain("rm-routemap");
    expect((html.match(/<li class="[^"]*step/g) ?? []).length).toBe(6);
    const relatedLinks = html.match(/href="\/remapped\/[a-z0-9-]+"/g) ?? [];
    expect(relatedLinks.length).toBeGreaterThanOrEqual(2);
    expect(relatedLinks.length).toBeLessThanOrEqual(3);
    expect(relatedLinks).not.toContain('href="/remapped/qa-tester-to-ai-trainer"');
  });

  test("future-dated and unknown slugs 404", async () => {
    await expect(RemappedRoutePage({ params: Promise.resolve({ slug: "copywriter-to-content-manager" }) })).rejects.toThrow();
    await expect(RemappedRoutePage({ params: Promise.resolve({ slug: "nope" }) })).rejects.toThrow();
    const meta = await generateMetadata({ params: Promise.resolve({ slug: "copywriter-to-content-manager" }) });
    expect(meta.robots).toMatchObject({ index: false });
  });

  test("static params cover published routes only; metadata is canonical with OG; revalidates daily", async () => {
    const params = generateStaticParams().map((entry) => entry.slug);
    expect(params).toHaveLength(5);
    expect(params).not.toContain("copywriter-to-content-manager");
    expect(revalidate).toBe(86400);
    const meta = await generateMetadata({ params: Promise.resolve({ slug: "growth-marketing-manager-to-go-to-market-engineer" }) });
    expect(meta.alternates?.canonical).toBe("/remapped/growth-marketing-manager-to-go-to-market-engineer");
    expect(String(meta.title)).toContain("Growth Marketing Manager to Go-to-Market Engineer");
    expect(meta.openGraph).toMatchObject({ type: "article" });
  });

  test("the Go-to-Market Engineer route says Growth Marketing Manager in its text, metadata and JSON-LD", async () => {
    const slug = "growth-marketing-manager-to-go-to-market-engineer";
    const html = renderToStaticMarkup(await RemappedRoutePage({ params: Promise.resolve({ slug }) }));
    const body = text(html);
    expect(body).toContain("Growth Marketing Manager to Go-to-Market Engineer");
    // Every "marketing manager" on the page is the growth one.
    expect(body.match(/marketing manager/gi)?.length ?? 0).toBe(body.match(/growth marketing manager/gi)?.length ?? -1);
    const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((match) => match[1]).join(" ");
    expect(ld).toContain("Growth Marketing Manager");
    expect(ld.match(/marketing manager/gi)?.length ?? 0).toBe(ld.match(/growth marketing manager/gi)?.length ?? -1);
    const meta = await generateMetadata({ params: Promise.resolve({ slug }) });
    expect(`${String(meta.title)} ${meta.description}`).toContain("Growth Marketing Manager");
  });
});
