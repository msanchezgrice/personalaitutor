import { readFileSync } from "node:fs";
import path from "node:path";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { describe, expect, test, vi } from "vitest";

vi.mock("@/lib/analytics", () => ({ captureAnalyticsEvent: vi.fn() }));

import PrivacyPage, { metadata as privacyMetadata } from "@/app/privacy/page";
import TermsPage, { metadata as termsMetadata } from "@/app/terms/page";
import { PRIVACY_AD_PARTNERS, PRIVACY_POLICY, CONTACT_ENRICHMENT_SECTION } from "@/components/legal/privacy-content";
import { TERMS_OF_SERVICE } from "@/components/legal/terms-content";
import {
  LEGAL_CONTACT_EMAIL,
  LEGAL_LAST_UPDATED,
  LEGAL_OPERATOR_NAME,
  legalDocumentText,
} from "@/components/legal/legal-types";
import { RemapSiteFooter } from "@/components/remap/site-chrome";
import sitemap from "@/app/sitemap";

(globalThis as { React?: typeof React }).React = React;

const read = (relative: string) => readFileSync(path.resolve(process.cwd(), relative), "utf8");
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");

const DOCS = [
  { doc: PRIVACY_POLICY, render: () => renderToStaticMarkup(createElement(PrivacyPage)) },
  { doc: TERMS_OF_SERVICE, render: () => renderToStaticMarkup(createElement(TermsPage)) },
];

describe("legal pages render", () => {
  for (const { doc, render } of DOCS) {
    test(`${doc.path} renders title, date, short version, contents and every section`, () => {
      const html = render();
      const body = text(html);
      expect(html).toContain(`<h1 id="${doc.path.slice(1)}-title"`);
      expect(body).toContain(doc.title);
      expect(body).toContain(`Last updated: ${LEGAL_LAST_UPDATED}`);
      expect(LEGAL_LAST_UPDATED).toBe("November 26, 2026");
      expect(html).toContain('dateTime="2026-11-26"');
      expect(body).toContain("The short version");
      for (const section of doc.sections) {
        expect(html, section.id).toContain(`id="${section.id}"`);
        expect(html, section.id).toContain(`href="#${section.id}"`);
      }
      expect(new Set(doc.sections.map((section) => section.id)).size).toBe(doc.sections.length);
      expect(html).toContain(`href="mailto:${LEGAL_CONTACT_EMAIL}"`);
      expect(html).toContain('data-testid="footer-privacy"');
      expect(html).toContain('data-testid="footer-terms"');
      expect(html).toContain('class="rm"');
    });
  }

  test("metadata has titles, descriptions, canonical urls and is indexable", () => {
    for (const [meta, pathName] of [
      [privacyMetadata, "/privacy"],
      [termsMetadata, "/terms"],
    ] as const) {
      expect(String(meta.title)).toContain(LEGAL_OPERATOR_NAME);
      expect(String(meta.description).length).toBeGreaterThan(60);
      expect(String(meta.alternates?.canonical)).toMatch(new RegExp(`${pathName}$`));
      expect(meta.robots).toEqual({ index: true, follow: true });
    }
  });
});

describe("legal content", () => {
  const privacy = legalDocumentText(PRIVACY_POLICY);
  const terms = legalDocumentText(TERMS_OF_SERVICE);

  test("the privacy policy covers the required sections", () => {
    const ids = PRIVACY_POLICY.sections.map((section) => section.id);
    for (const id of [
      "who-we-are",
      "career-map",
      "assessment",
      "accounts",
      "proof-studio",
      "ai",
      "emails",
      "contact-enrichment",
      "analytics",
      "advertising",
      "selling-and-sharing",
      "ads-opt-out",
      "service-providers",
      "cookies",
      "retention",
      "your-rights",
      "children",
      "changes",
      "contact",
    ]) {
      expect(ids, id).toContain(id);
    }
  });

  test("the privacy policy states the facts the code supports", () => {
    expect(privacy).toContain("mast_cm");
    expect(privacy).toContain("30 days");
    expect(privacy).toContain("salted hash");
    expect(privacy).toContain("We do not store the file itself");
    expect(privacy).toContain("your card number never reaches our servers");
    expect(privacy).toContain("can repeat facts from your writing samples in new words");
    expect(privacy).toContain("We do not sell your personal information for money.");
    expect(privacy).toContain('"sharing"');
    expect(privacy).toContain("Global Privacy Control");
    expect(privacy).toContain("We respond within 30 days.");
    expect(privacy).toContain("include the map link");
    expect(privacy).toContain("not meant for anyone under 16");
    expect(privacy).toMatch(/do not delete résumé text, career maps or email addresses automatically/);
    expect([...PRIVACY_AD_PARTNERS]).toEqual(["Meta", "Google"]);
  });

  test("contact enrichment is one final section with the exact facts and an opt-out", () => {
    const matches = PRIVACY_POLICY.sections.filter((section) => section.id === "contact-enrichment");
    expect(matches).toHaveLength(1);
    expect(matches[0]).toBe(CONTACT_ENRICHMENT_SECTION);
    expect(CONTACT_ENRICHMENT_SECTION.editorNote).toBeUndefined();
    const body = legalDocumentText({ ...PRIVACY_POLICY, summary: [], sections: [CONTACT_ENRICHMENT_SECTION] });
    expect(body).toContain("When you save a career map by email, or create an account");
    expect(body).toContain("EnformionGO, a data provider");
    expect(body).not.toContain("Trestle");
    expect(body).toContain(
      "your name and other names you have used, your age or date of birth, phone numbers, current and past addresses, other email addresses, and the names of relatives and associates",
    );
    expect(body).toContain("We store what comes back with your record.");
    expect(body).toContain("to understand who uses the product, to check that contact details are real, and to follow up with you");
    expect(body).toContain("We do not use it to decide anyone's eligibility for a job, credit, insurance or housing, and we do not sell it.");
    expect(body).toContain("Global Privacy Control");
    expect(body).toContain(LEGAL_CONTACT_EMAIL);
    expect(body).toContain("within 30 days");
    const html = renderToStaticMarkup(createElement(PrivacyPage));
    expect(html).toContain('id="contact-enrichment"');
    expect(html).not.toMatch(/id="contact-enrichment"[^>]*data-editor-note="1"/);
  });

  test("the terms cover billing, content, use, AI output, termination, liability and Texas law", () => {
    const ids = TERMS_OF_SERVICE.sections.map((section) => section.id);
    for (const id of ["plan-and-billing", "your-content", "public-pages", "acceptable-use", "ai-output", "ending", "disclaimers", "liability", "governing-law", "changes", "contact"]) {
      expect(ids, id).toContain(id);
    }
    expect(terms).toContain("Career Builder");
    expect(terms).toContain("$49.99 per month");
    expect(terms).toContain("7-day free trial");
    expect(terms).toContain("You need to add a card to start the trial");
    expect(terms).toContain("Fees are not refundable, except where the law requires a refund.");
    expect(terms).toContain("You own your content.");
    expect(terms).toContain("not a job offer, a prediction that you will be hired");
    expect(terms).toContain("State of Texas");
    expect(terms).toContain("other people's personal information");
  });

  test("no person is named, no compliance claims, no em dashes or emoji", () => {
    for (const body of [privacy, terms]) {
      expect(body).not.toMatch(/Miguel/i);
      expect(body).not.toMatch(/\b(GDPR|CCPA|SOC ?2|HIPAA)\b/);
      expect(body).not.toMatch(/compliant|compliance|certified/i);
      expect(body).not.toMatch(/[–—]/);
      expect(body).not.toMatch(/\p{Extended_Pictographic}/u);
    }
    // The operator is named in one exported constant, which the content uses.
    const sources = ["apps/web/components/legal/privacy-content.ts", "apps/web/components/legal/terms-content.ts"].map(read);
    for (const source of sources) {
      expect(source).toContain("LEGAL_OPERATOR_NAME");
      expect(source).not.toContain('"My AI Skill Tutor"');
    }
  });
});

describe("legal links", () => {
  test("the shared rm footer links both pages", () => {
    const html = renderToStaticMarkup(createElement(RemapSiteFooter));
    expect(html).toContain('href="/privacy"');
    expect(html).toContain('href="/terms"');
  });

  test("sign-up, the map input, the keep-this-map form and the learning footer link the policies", () => {
    const signUp = read("apps/web/app/sign-up/[[...sign-up]]/page.tsx");
    expect(signUp).toContain("By creating an account you agree to the");
    expect(signUp).toContain('href="/terms"');
    expect(signUp).toContain('href="/privacy"');

    expect(read("apps/web/app/map/page.tsx")).toContain('href="/privacy#career-map"');
    const result = read("apps/web/components/career-map/career-map-result.tsx");
    expect(result).toContain('href="/privacy#career-map"');
    expect(result.indexOf("career-map-privacy-link")).toBeGreaterThan(result.indexOf("<CareerMapEmailForm"));

    const learning = read("apps/web/components/learning-footer.tsx");
    expect(learning).toContain('href="/privacy"');
    expect(learning).toContain('href="/terms"');

    // The existing honest sentences are untouched.
    expect(read("apps/web/components/career-map/career-map-actions.tsx")).toContain("We&apos;ll email you the link. Nothing else unless you ask.");
    expect(read("apps/web/components/career-map/career-map-input.tsx")).toContain("Your résumé is used to draw the map and nothing else.");
  });

  test("sitemap and llms.txt list both pages", async () => {
    const urls = (await sitemap()).map((entry) => entry.url);
    expect(urls.some((url) => url.endsWith("/privacy"))).toBe(true);
    expect(urls.some((url) => url.endsWith("/terms"))).toBe(true);
    const llms = read("apps/web/public/llms.txt");
    expect(llms).toContain("https://www.myaiskilltutor.com/privacy");
    expect(llms).toContain("https://www.myaiskilltutor.com/terms");
  });
});
