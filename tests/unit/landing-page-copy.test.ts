import * as React from "react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { describe, expect, test, vi } from "vitest";

import { LandingPage, type LandingPageProps } from "@/components/landing/landing-page";
import { LANDING_EXAMPLE, LANDING_FAQS, LANDING_META_TITLE, LANDING_STATS } from "@/components/landing/landing-content";
import { landingCatalogFacts, landingCatalogSentence } from "@/components/landing/landing-catalog-stat";
import { CAREER_MAP_ROLE_COUNT, COUNTS_SNAPSHOT, EXAMPLE_CAREER_MAP, LEGACY_CAREER_MAP_TITLES, describeCareerMapRole } from "@aitutor/shared";

vi.stubGlobal("React", React);

const homePagePath = path.resolve(process.cwd(), "apps/web/app/page.tsx");

const routes = [
  { slug: "qa-tester-to-ai-trainer", fromTitle: "QA Tester", toTitle: "AI Trainer" },
  { slug: "producer-to-ai-product-manager", fromTitle: "Producer", toTitle: "AI Product Manager" },
];
const guides = [
  { slug: "career-mapping-transferable-skills", title: "Career mapping guide", description: "Map your work.", category: "Career Proof", readingTime: "6 min read" },
];

function render(overrides: Partial<LandingPageProps> = {}) {
  return renderToStaticMarkup(React.createElement(LandingPage, { signedIn: false, remappedRoutes: routes, guides, ...overrides }));
}

/** Visible text only, entities decoded, whitespace collapsed. */
function text(html: string) {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
}

describe("landing page copy", () => {
  test("hero tells the positioning & career-remapping story cleanly", () => {
    const html = render();
    const body = text(html);
    expect(body).toContain("For experienced professionals moving into AI-era work");
    expect(html).toMatch(/<h1[^>]*>You don(&#x27;|')t have an experience problem\. You have a <span class="rm-accent">positioning problem\.<\/span><\/h1>/);
    expect(body).toContain("You ran the room, built the process, or shipped the product under a title HR never called AI.");
    expect(body).toContain("Paste your résumé for a free Career Map: 4 job titles employers post, with the résumé lines behind each one and job searches for each title.");
    expect(body).toContain("Then build proof in Career Builder with guided skill modules, an interactive live proof tool, and checkable verified skill badges you earn as you complete modules.");
    expect(body).toContain("What did you do before?");
    expect(body).toContain("Remap my résumé — free");
    expect(body).toContain("Upload résumé (PDF or Word)");
    expect(body).toContain("See a sample Career Map →");
    expect(body).toContain("PDF or Word. No account needed to see your map. Takes 10 to 30 seconds.");
    expect(body).toContain("retail districts, hotel operations, underwriting desks");
    expect(html).toContain('href="/u/demo"');
    expect(html).toContain('href="/verify/demo-ai-workflow-ops"');
    expect(html.match(/<h1\b/g)).toHaveLength(1);
  });

  test("sections follow the design order", () => {
    const body = text(render());
    const headings = [
      "You don't have an experience problem",
      "Old jobs are closing. New ones are opening. Nobody drew the map between them.",
      "Remap. Polish. Show live proof.",
      "Maya's translation",
      "Then we help you prove it",
      "A site of your own",
      "A model that writes like you",
      "A build log that shows the work",
      "A verified skill badge anyone can check",
      "The map is free. Building the proof is one plan.",
      "Questions people ask first",
      // The final call to action
      "Find your new title Paste your résumé",
    ];
    const indexes = headings.map((heading) => body.indexOf(heading));
    expect(indexes.every((index) => index >= 0)).toBe(true);
    expect(indexes).toEqual([...indexes].sort((a, b) => a - b));
  });

  test("pricing leads with free map + $99 90-Day Career Switch one-time pass + secondary monthly link", () => {
    const html = render();
    const body = text(html);
    const pricingHtml = html.slice(html.indexOf('data-testid="landing-pricing"'), html.indexOf('data-testid="landing-faq"'));
    const pricingBody = text(pricingHtml);
    expect(body).toContain("Career map Free");
    expect(body).toContain("4 matched roles total");
    expect(pricingBody).toContain("90-Day Career Switch");
    expect(pricingBody).toContain("$99");
    expect(pricingBody).toContain("one-time · no subscription · 7-day money-back guarantee");
    expect(pricingBody).toContain("Get the 90-Day Career Switch — $99");
    expect(pricingBody).not.toContain("90-Day Access");
    expect(pricingBody).not.toContain("90-Day Pass");
    expect(pricingBody).toContain("Prefer monthly? $49.99/mo with a 7-day trial");
    expect(pricingBody).toContain("Your own public portfolio site (yourname.myaiskilltutor.app) with a live, interactive proof tool");
    expect(pricingBody).toContain("Verified skill badges anyone can check — add them to LinkedIn");
    expect(pricingBody).toContain("Guided skill modules + an AI coach that knows your Career Map");
    expect(pricingBody).toContain("Custom AI workflow tools tuned on your own examples + weekly build logs");
    expect(pricingBody).not.toContain("/u/[handle]");
    expect(pricingBody).not.toContain("/verify/[id]");
    expect(pricingBody).not.toContain("Model Lab");
    expect(pricingBody).not.toContain("voice model");
    expect(pricingBody).not.toContain("299");
  });

  test("shows the two sourced statistics and the catalog line computed from the job-title catalog", () => {
    const body = text(render());
    expect(LANDING_STATS.map((stat) => stat.value)).toEqual(["1 in 3", "62%"]);
    expect(body).toContain("1 in 3 U.S. game workers surveyed were laid off in the last two years. Source: GDC State of the Game Industry 2026");
    expect(body).toContain("62% average pay premium for workers with AI skills. Source: PwC 2026 Global AI Jobs Barometer");
    const facts = landingCatalogFacts();
    expect(facts.families).toBe(CAREER_MAP_ROLE_COUNT);
    expect(facts.titles).toBeGreaterThan(facts.families);
    expect(facts.checkedAt).toBe(COUNTS_SNAPSHOT.checkedAt);
    const sentence = landingCatalogSentence(facts);
    expect(sentence).toMatch(/^\d+ job titles tracked across \d+ role families, each checked against US postings on [A-Z][a-z]+ \d{1,2}, \d{4}\.$/);
    expect(sentence).toContain(`${facts.titles} job titles tracked across ${CAREER_MAP_ROLE_COUNT} role families`);
    expect(body).toContain(sentence);
    expect(body).not.toContain("170M");
    expect(body).not.toContain("World Economic Forum");
  });

  test("makes no fabricated social proof or forbidden claims", () => {
    const html = render();
    const body = text(html).toLowerCase();
    const bodyForSocialProof = body.replaceAll("sites learners built", "");
    for (const banned of [
      "cryptographic",
      "public proof",
      "system verified",
      "testimonial",
      "trusted by",
      "join thousands",
      "learners",
      "customers",
      "users",
      "rated",
      "★",
      "unlock",
      "seamless",
      "supercharge",
      "game-changer",
    ]) {
      expect(banned === "learners" ? bodyForSocialProof : body, banned).not.toContain(banned);
    }
    // Every percentage or large number on the page is one of the sourced stats or the price.
    const numbers = body.match(/\b\d[\d,.]*\s?(%|m\b|k\b)/g) ?? [];
    const allowed = new Set(["62%", "12m", "90k"]);
    for (const value of numbers) expect(allowed.has(value.replace(/\s/g, "")), value).toBe(true);
    // No emoji.
    expect(html).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  test("labels Maya as an example wherever she appears", () => {
    const html = render();
    const body = text(html);
    expect(body).toContain("Example: Maya, a senior marketing manager at a game studio. Her top match is still posted as Marketing Manager");
    // The film and its "fictional" note are off the page; the hero caption and every mock carry the label.
    expect(body).not.toContain("The short version");
    const example = html.slice(html.indexOf('data-testid="landing-example"'));
    expect(text(example.slice(0, 600))).toContain("Example");
    for (const label of ["Example of a proof site", "Example of a voice model comparison", "Example of a build log post"]) {
      const start = html.indexOf(`aria-label="${label}"`);
      expect(start, label).toBeGreaterThan(-1);
      expect(text(html.slice(start, start + 900))).toContain("Example");
    }
  });

  test("describes the voice model as tuned in context", () => {
    const body = text(render());
    expect(body).toContain("Method: Voice profile + examples in context.");
    expect(body).toContain("Your voice model works in context: we build a voice profile from your samples");
  });

  test("renders every FAQ from the shared list", () => {
    const body = text(render());
    expect(LANDING_FAQS).toHaveLength(5);
    for (const entry of LANDING_FAQS) {
      expect(body).toContain(entry.question);
      expect(body).toContain(entry.answer);
    }
  });

  test("homepage metadata matches the career map positioning", () => {
    const source = readFileSync(homePagePath, "utf8");
    expect(LANDING_META_TITLE).toBe("Find Your New Job Title for the AI Era | My AI Skill Tutor");
    expect(source).toContain("title: LANDING_META_TITLE");
    expect(source).toContain("description: LANDING_META_DESCRIPTION");
    expect(source).not.toContain("GeminiStaticPage");
    expect(source).not.toContain("AI Upskilling for Working Professionals");
  });

  test("uses only real posted titles: no coined title anywhere on the page", () => {
    const html = render();
    const body = text(html);
    for (const legacy of LEGACY_CAREER_MAP_TITLES) {
      // A few legacy titles were real posted titles all along (AI Trainer, AI Product Manager, AI Engineer...).
      if (describeCareerMapRole({ titleId: legacy.id })?.retired === false) continue;
      expect(body, legacy.title).not.toContain(legacy.title);
    }
    expect(body).toContain("Her top match Marketing Manager");
  });

  test("Maya's example matches the shared example map", () => {
    const primary = describeCareerMapRole(EXAMPLE_CAREER_MAP.primary);
    expect(LANDING_EXAMPLE.newTitle).toBe(primary?.postedTitle);
    expect(LANDING_EXAMPLE.rows.map((row) => row.before)).toEqual(EXAMPLE_CAREER_MAP.translations.slice(0, 3).map((row) => row.before));
    expect(LANDING_EXAMPLE.rows.map((row) => row.now)).toEqual(EXAMPLE_CAREER_MAP.translations.slice(0, 3).map((row) => row.now));
  });

  test("footer links to the job-title index and free tools; news promise is field-only", () => {
    const html = render();
    expect(html).toMatch(/<a href="\/roles"[^>]*>Job-title index<\/a>/);
    expect(html).toMatch(/<a href="\/tools"[^>]*>Free tools<\/a>/);
    expect(text(html).toLowerCase()).not.toContain("170m new jobs");
  });
});
