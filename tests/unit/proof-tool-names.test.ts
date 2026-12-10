import { describe, expect, test } from "vitest";
import { dedupeToolNames } from "@/lib/proof/tool-names";
import { cleanToolNames } from "@/components/proof/site-page";

describe("dedupeToolNames", () => {
  test("the reported profile: 'OpenAI API ... OpenAI, LLMs' keeps one OpenAI entry and drops the category", () => {
    expect(dedupeToolNames(["OpenAI API", "Zapier", "Notion", "OpenAI", "LLMs"])).toEqual(["OpenAI API", "Zapier", "Notion"]);
  });

  test("case and whitespace do not make a second entry", () => {
    expect(dedupeToolNames(["  Excel ", "excel", "EXCEL", "Google  Sheets", "google sheets"])).toEqual(["Excel", "Google Sheets"]);
  });

  test("a generic suffix collapses into the more specific entry, at the first position", () => {
    expect(dedupeToolNames(["Stripe", "Figma", "Stripe API"])).toEqual(["Stripe API", "Figma"]);
    expect(dedupeToolNames(["Vercel platform", "Vercel"])).toEqual(["Vercel platform"]);
    expect(dedupeToolNames(["OpenAI SDK", "OpenAI API"])).toEqual(["OpenAI SDK"]);
  });

  test("a suffix alone is never stripped to nothing", () => {
    expect(dedupeToolNames(["API", "SDK"])).toEqual(["API", "SDK"]);
  });

  test("a category word stays when no named tool of that category is listed", () => {
    expect(dedupeToolNames(["LLMs", "Zapier"])).toEqual(["LLMs", "Zapier"]);
    expect(dedupeToolNames(["Spreadsheets", "Canva"])).toEqual(["Spreadsheets", "Canva"]);
  });

  test("a category word goes when a named tool of that category is listed", () => {
    expect(dedupeToolNames(["Generative AI", "ChatGPT", "Claude"])).toEqual(["ChatGPT", "Claude"]);
    expect(dedupeToolNames(["Spreadsheets", "Google Sheets"])).toEqual(["Google Sheets"]);
    expect(dedupeToolNames(["CRM", "HubSpot"])).toEqual(["HubSpot"]);
    expect(dedupeToolNames(["Automation", "n8n"])).toEqual(["n8n"]);
  });

  test("keeps the person's order and caps after de-duplication", () => {
    expect(dedupeToolNames(["Notion", "Airtable", "notion", "Zapier", "Slack"], { max: 3 })).toEqual(["Notion", "Airtable", "Zapier"]);
  });

  test("the profile's tool cleaner applies it, so stored profiles render without duplicates", () => {
    expect(cleanToolNames(["OpenAI API", "l;asdkas;l;lqs", "OpenAI", "LLMs", "Zapier"])).toEqual(["OpenAI API", "Zapier"]);
  });
});
