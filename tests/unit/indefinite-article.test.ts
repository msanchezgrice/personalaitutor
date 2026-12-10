import { describe, expect, test } from "vitest";
import { indefiniteArticle, withIndefiniteArticle } from "../../apps/web/lib/indefinite-article";

describe("indefiniteArticle", () => {
  test.each([
    // Initialisms are read letter by letter.
    ["AI Product Manager", "an"],
    ["HR Operations Analyst", "an"],
    ["SEO Content Lead", "an"],
    ["FP&A Automation Analyst", "an"],
    ["MBA", "an"],
    ["HVAC Service Planner", "an"],
    ["LLM Evaluation Specialist", "an"],
    ["UX Researcher", "a"],
    ["UI Engineer", "a"],
    ["QA Tester", "a"],
    ["GTM Engineer", "a"],
    ["A/B Testing Lead", "an"],
    // Ordinary words go by their first sound.
    ["Analyst", "an"],
    ["Operations Lead", "an"],
    ["Internal Audit & Controls Analytics Specialist", "an"],
    ["User Research Lead", "a"],
    ["Unit Economics Analyst", "a"],
    ["Underwriting Analyst", "an"],
    ["European Sales Lead", "a"],
    ["One-person team", "a"],
    ["Hourly Workforce Planner", "an"],
    ["Honest broker", "an"],
    ["Head of Growth", "a"],
    ["Go-to-Market Engineer", "a"],
    ["Prompt Engineer", "a"],
    ["operations manager", "an"],
    ["8-week plan", "an"],
    ["18-month role", "an"],
    ["10-person team", "a"],
  ])("%s takes %s", (phrase, expected) => {
    expect(indefiniteArticle(phrase)).toBe(expected);
  });

  test("withIndefiniteArticle keeps the phrase as written", () => {
    expect(withIndefiniteArticle("AI Product Manager")).toBe("an AI Product Manager");
    expect(withIndefiniteArticle("  Model Evaluator ")).toBe("a Model Evaluator");
    expect(withIndefiniteArticle("")).toBe("");
  });
});
