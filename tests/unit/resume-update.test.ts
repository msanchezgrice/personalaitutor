import { describe, expect, test } from "vitest";
import {
  RESUME_UPDATE_LIMITS,
  checkClaimWords,
  findNewAiWords,
  findNewLeadershipVerbs,
  findNewNames,
  findNewNumbers,
  guardResumeUpdate,
  matchVocabularyTerm,
  overlapRatio,
  type ResumeUpdateVocabularyEntry,
} from "@aitutor/shared";

const LINE = "Reconciled vendor invoices against purchase orders every week for 3 regional offices";
const VOCABULARY: ResumeUpdateVocabularyEntry[] = [
  { postedAs: "Accounts payable automation", expectedTools: ["NetSuite", "Bill.com"] },
  { postedAs: "Three-way match exception handling", expectedTools: ["SAP Concur"] },
];

function guard(proposed: Record<string, unknown>) {
  return guardResumeUpdate({ lines: LINE, before: "Reconciled vendor invoices", proposed, vocabulary: VOCABULARY });
}

describe("résumé lookup guard (spec §4)", () => {
  test("vocabulary terms pass and come back in the catalog's own spelling", () => {
    const result = guard({ postedAs: "accounts payable automation", expectedTool: "netsuite" });
    expect(result.dropped).toEqual([]);
    expect(result.fields).toEqual({ postedAs: "Accounts payable automation", expectedTool: "NetSuite" });
  });

  test("a reworded line is never kept, even when the model sends one", () => {
    const result = guard({
      postedAs: "Accounts payable automation",
      updatedBullet: "Reconciled vendor invoices against purchase orders weekly for 3 regional offices",
    });
    expect(result.fields).toEqual({ postedAs: "Accounts payable automation" });
    expect(result.fields).not.toHaveProperty("updatedBullet");
    expect(result.dropped).toEqual([]);
    expect(RESUME_UPDATE_LIMITS).not.toHaveProperty("updatedBullet");
  });

  test("a tool or posted-as phrase outside the vocabulary is rejected", () => {
    const result = guard({ postedAs: "Finance AI wizardry", expectedTool: "QuickBooks" });
    expect(result.fields).toEqual({});
    expect(result.dropped).toEqual([
      expect.objectContaining({ field: "postedAs", guard: "not-in-vocabulary" }),
      expect.objectContaining({ field: "expectedTool", guard: "not-in-vocabulary" }),
    ]);
    expect(matchVocabularyTerm("bill.com", ["Bill.com"])).toBe("Bill.com");
    expect(matchVocabularyTerm("Bill", ["Bill.com"])).toBeNull();
  });

  test("a failing field is dropped and the other survives", () => {
    const result = guard({ postedAs: "Three-way match exception handling", expectedTool: "Kubernetes" });
    expect(result.fields).toEqual({ postedAs: "Three-way match exception handling" });
    expect(result.dropped.map((entry) => entry.field)).toEqual(["expectedTool"]);
  });

  test("absent, empty or wrong-shaped fields are handled without throwing", () => {
    expect(guard({})).toEqual({ fields: {}, dropped: [] });
    expect(guard({ postedAs: "", expectedTool: null })).toEqual({ fields: {}, dropped: [] });
    expect(guard({ postedAs: "ab" }).dropped[0]).toMatchObject({ field: "postedAs", guard: "shape" });
    expect(guard({ expectedTool: 42 }).fields).toEqual({});
  });
});

describe("text helpers", () => {
  test("numbers not in the line", () => {
    expect(findNewNumbers("for 3 offices", LINE)).toEqual([]);
    expect(findNewNumbers("for three offices", LINE)).toEqual([]); // 3 and three are the same number
    expect(findNewNumbers("cut close time by 40%", LINE)).toEqual(["40"]);
  });

  test("content-word overlap", () => {
    expect(overlapRatio("Reconciled vendor invoices weekly", LINE)).toBeGreaterThanOrEqual(0.5);
    expect(overlapRatio("Designed a company-wide finance transformation programme", LINE)).toBeLessThan(0.5);
  });

  test("leadership/scale verbs and AI words the line does not use", () => {
    expect(findNewLeadershipVerbs("Managed the close", "Managed the monthly close")).toEqual([]);
    expect(findNewLeadershipVerbs("Owned and scaled the close", "Ran the close")).toEqual(expect.arrayContaining(["own", "scale"]));
    // A possessive "own" is not a claim.
    expect(findNewLeadershipVerbs("Reconciled our own invoices", "Reconciled invoices")).toEqual([]);
    expect(findNewAiWords("Drafted summaries with ChatGPT", "Drafted summaries with ChatGPT")).toEqual([]);
    expect(findNewAiWords("Writing prompts for an LLM", "Writing style guides")).not.toEqual([]);
  });

  test("checkClaimWords checks verbs and AI words only (used for the `now` field)", () => {
    expect(checkClaimWords("Planning go-to-market launches", "Planned 4 global game launches")).toEqual([]);
    expect(checkClaimWords("Building AI launch workflows", "Planned 4 global game launches").map((entry) => entry.guard)).toEqual(
      expect.arrayContaining(["leadership-verb", "ai-word"]),
    );
    // Numbers and overlap are not checked for `now`.
    expect(checkClaimWords("Running paid media across channels", "Ran paid campaigns on 6 ad networks")).toEqual([]);
  });

  test("a product or organisation name the line does not have is caught", () => {
    const line = "Answered customer calls and emails about orders";
    expect(findNewNames("Answered customer calls and emails about orders in Zendesk", line)).toEqual(["Zendesk"]);
    expect(findNewNames("Resolved customer calls and emails about orders using NetSuite and SAP", line)).toEqual(["NetSuite", "SAP"]);
  });

  test("names the line already has pass in any letter case, and so does the capital that starts a sentence", () => {
    expect(findNewNames("Reconciled vendor statements in QuickBooks", "reconciled vendor statements in quickbooks")).toEqual([]);
    expect(findNewNames("Handled customer calls. Logged each one", "handled customer calls and logged each one")).toEqual([]);
    expect(findNewNames("Processed invoices for the Dallas office", "Processed invoices for the Dallas office")).toEqual([]);
    expect(findNewNames("", "anything")).toEqual([]);
    // A unit glued to a number ("12M", "90k") is part of the number, not a name.
    expect(findNewNames("Wrote lifecycle emails to 12M players", "Wrote player emails to 12M players")).toEqual([]);
    expect(findNewNames("Grew a 90K-member community", "Grew a 90k-member Discord community")).toEqual([]);
  });
});
