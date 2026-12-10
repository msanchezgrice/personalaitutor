import { describe, expect, test } from "vitest";
import {
  checkClaimWords,
  findNewAiWords,
  findNewLeadershipVerbs,
  findNewNumbers,
  guardResumeUpdate,
  sameWords,
  matchVocabularyTerm,
  overlapRatio,
  type ResumeUpdateVocabularyEntry,
} from "@aitutor/shared";

const LINE = "Reconciled vendor invoices against purchase orders every week for 3 regional offices";
const VOCABULARY: ResumeUpdateVocabularyEntry[] = [
  { postedAs: "Accounts payable automation", expectedTools: ["NetSuite", "Bill.com"] },
  { postedAs: "Three-way match exception handling", expectedTools: ["SAP Concur"] },
];

function guard(proposed: { postedAs?: unknown; updatedBullet?: unknown; expectedTool?: unknown }) {
  return guardResumeUpdate({ lines: LINE, before: "Reconciled vendor invoices", proposed, vocabulary: VOCABULARY });
}

describe("résumé updater guards (spec §4)", () => {
  test("a faithful reword passes and every field is kept", () => {
    const result = guard({
      postedAs: "accounts payable automation",
      updatedBullet: "Reconciled vendor invoices against purchase orders weekly for 3 regional offices",
      expectedTool: "netsuite",
    });
    expect(result.dropped).toEqual([]);
    // Vocabulary terms come back in the catalog's own spelling.
    expect(result.fields).toEqual({
      postedAs: "Accounts payable automation",
      updatedBullet: "Reconciled vendor invoices against purchase orders weekly for 3 regional offices",
      expectedTool: "NetSuite",
    });
  });

  test("guard 1: a number not in the evidence is rejected", () => {
    const result = guard({ updatedBullet: "Reconciled 400 vendor invoices against purchase orders for 3 regional offices" });
    expect(result.fields.updatedBullet).toBeUndefined();
    expect(result.dropped.map((entry) => entry.guard)).toContain("new-number");
    expect(findNewNumbers("for 3 offices", LINE)).toEqual([]);
    expect(findNewNumbers("for three offices", LINE)).toEqual([]); // 3 and three are the same number
    expect(findNewNumbers("cut close time by 40%", LINE)).toEqual(["40"]);
  });

  test("guard 2: a rewrite that drifts from the line is rejected", () => {
    const result = guard({ updatedBullet: "Designed a company-wide finance transformation programme" });
    expect(result.dropped.map((entry) => entry.guard)).toContain("low-overlap");
    expect(overlapRatio("Reconciled vendor invoices weekly", LINE)).toBeGreaterThanOrEqual(0.5);
  });

  test('guard 3: "led" or "managed" that appear only in the rewrite are rejected', () => {
    for (const verb of ["Led", "Managed"]) {
      const result = guard({ updatedBullet: `${verb} reconciling vendor invoices against purchase orders for 3 regional offices` });
      expect(result.fields.updatedBullet).toBeUndefined();
      expect(result.dropped.map((entry) => entry.guard)).toContain("leadership-verb");
    }
    expect(findNewLeadershipVerbs("Managed the close", "Managed the monthly close")).toEqual([]);
    expect(findNewLeadershipVerbs("Owned and scaled the close", "Ran the close")).toEqual(expect.arrayContaining(["own", "scale"]));
    // A possessive "own" is not a claim.
    expect(findNewLeadershipVerbs("Reconciled our own invoices", "Reconciled invoices")).toEqual([]);
  });

  test("guard 4: an AI word only in the rewrite is rejected", () => {
    const result = guard({ updatedBullet: "Reconciled vendor invoices against purchase orders with AI for 3 regional offices" });
    expect(result.fields.updatedBullet).toBeUndefined();
    expect(result.dropped.map((entry) => entry.guard)).toContain("ai-word");
    expect(findNewAiWords("Drafted summaries with ChatGPT", "Drafted summaries with ChatGPT")).toEqual([]);
    expect(findNewAiWords("Writing prompts for an LLM", "Writing style guides")).not.toEqual([]);
  });

  test("guard 5: a tool or posted-as phrase outside the vocabulary is rejected", () => {
    const result = guard({ postedAs: "Finance AI wizardry", expectedTool: "QuickBooks" });
    expect(result.fields).toEqual({});
    expect(result.dropped).toEqual([
      expect.objectContaining({ field: "postedAs", guard: "not-in-vocabulary" }),
      expect.objectContaining({ field: "expectedTool", guard: "not-in-vocabulary" }),
    ]);
    expect(matchVocabularyTerm("bill.com", ["Bill.com"])).toBe("Bill.com");
    expect(matchVocabularyTerm("Bill", ["Bill.com"])).toBeNull();
  });

  test("a failing field is dropped and the others survive", () => {
    const result = guard({
      postedAs: "Three-way match exception handling",
      updatedBullet: "Led reconciliation of vendor invoices for 3 regional offices",
      expectedTool: "SAP Concur",
    });
    expect(result.fields).toEqual({ postedAs: "Three-way match exception handling", expectedTool: "SAP Concur" });
    expect(result.dropped.map((entry) => entry.field)).toEqual(["updatedBullet"]);
  });

  test("absent, empty or wrong-shaped fields are handled without throwing", () => {
    expect(guard({})).toEqual({ fields: {}, dropped: [] });
    expect(guard({ postedAs: "", updatedBullet: null })).toEqual({ fields: {}, dropped: [] });
    expect(guard({ updatedBullet: "Too short" }).dropped[0]).toMatchObject({ field: "updatedBullet" });
    expect(guard({ expectedTool: 42 }).fields).toEqual({});
  });

  test("checkClaimWords applies guards 3 and 4 alone (used for the `now` field)", () => {
    expect(checkClaimWords("Planning go-to-market launches", "Planned 4 global game launches")).toEqual([]);
    expect(checkClaimWords("Building AI launch workflows", "Planned 4 global game launches").map((entry) => entry.guard)).toEqual(
      expect.arrayContaining(["leadership-verb", "ai-word"]),
    );
    // Numbers and overlap are not checked for `now`.
    expect(checkClaimWords("Running paid media across channels", "Ran paid campaigns on 6 ad networks")).toEqual([]);
  });
});

describe("new-name guard", () => {
  test("a product or organisation name the line does not have is caught", async () => {
    const { findNewNames, checkRewrittenLine } = await import("@aitutor/shared");
    const line = "Answered customer calls and emails about orders";
    expect(findNewNames("Answered customer calls and emails about orders in Zendesk", line)).toEqual(["Zendesk"]);
    expect(findNewNames("Resolved customer calls and emails about orders using NetSuite and SAP", line)).toEqual(["NetSuite", "SAP"]);
    expect(checkRewrittenLine("Answered customer calls and emails about orders in Zendesk", line).map((problem) => problem.guard)).toContain("new-name");
  });

  test("names the line already has pass in any letter case, and so does the capital that starts a sentence", async () => {
    const { findNewNames } = await import("@aitutor/shared");
    expect(findNewNames("Reconciled vendor statements in QuickBooks", "reconciled vendor statements in quickbooks")).toEqual([]);
    expect(findNewNames("Handled customer calls. Logged each one", "handled customer calls and logged each one")).toEqual([]);
    expect(findNewNames("Processed invoices for the Dallas office", "Processed invoices for the Dallas office")).toEqual([]);
    expect(findNewNames("", "anything")).toEqual([]);
    // A unit glued to a number ("12M", "90k") is part of the number, not a name.
    expect(findNewNames("Wrote lifecycle emails to 12M players", "Wrote player emails to 12M players")).toEqual([]);
    expect(findNewNames("Grew a 90K-member community", "Grew a 90k-member Discord community")).toEqual([]);
  });
});

describe("lost-number and same-wording guards", () => {
  const vocabulary: ResumeUpdateVocabularyEntry[] = [
    { then: "Took notes on each customer call", postedAs: "ticket documentation and tagging", whatChanged: "x", expectedTools: ["Zendesk"] },
  ];
  const line = "Answered 60+ customer calls a day and logged each one";

  test("a rewrite that leaves out a number the line states is withheld", () => {
    const result = guardResumeUpdate({ lines: line, proposed: { updatedBullet: "Logged each customer call" }, vocabulary });
    expect(result.fields.updatedBullet).toBeUndefined();
    expect(result.dropped.map((entry) => entry.guard)).toContain("lost-number");
  });

  test("a rewrite that keeps the number and changes the wording is kept", () => {
    const result = guardResumeUpdate({ lines: line, proposed: { updatedBullet: "Answered 60+ customer calls a day and documented each one" }, vocabulary });
    expect(result.fields.updatedBullet).toBe("Answered 60+ customer calls a day and documented each one");
  });

  test("a rewrite that repeats the line is withheld as same wording", () => {
    const result = guardResumeUpdate({ lines: line, proposed: { updatedBullet: "answered 60+ customer calls a day and logged each one." }, vocabulary });
    expect(result.fields.updatedBullet).toBeUndefined();
    expect(result.dropped.map((entry) => entry.guard)).toEqual(["same-wording"]);
    expect(sameWords("Ran the till", "ran the till!")).toBe(true);
    expect(sameWords("Ran the till", "Ran the tills")).toBe(false);
    expect(sameWords("", "")).toBe(false);
    // The line with a phrase tacked on the end is not a rewording either.
    const tacked = guardResumeUpdate({
      lines: line,
      proposed: { postedAs: "ticket documentation and tagging", updatedBullet: "Answered 60+ customer calls a day and logged each one as part of ticket documentation" },
      vocabulary,
    });
    expect(tacked.fields.updatedBullet).toBeUndefined();
    expect(tacked.dropped.map((entry) => entry.guard)).toContain("same-wording");
  });
});

describe("the current term is not an addition", () => {
  const vocabulary: ResumeUpdateVocabularyEntry[] = [
    { then: "Matched invoices to POs", postedAs: "three-way matching and discrepancy resolution", whatChanged: "x", expectedTools: ["NetSuite"] },
    { then: "Worked to call targets", postedAs: "meeting SLA and CSAT targets", whatChanged: "x", expectedTools: ["Zendesk Explore"] },
  ];

  test("a number word or capitalised name that comes from the matched term passes; one from nowhere does not", () => {
    const line = "Matched invoices to purchase orders and receiving slips";
    const ok = guardResumeUpdate({
      lines: line,
      proposed: { postedAs: "three-way matching and discrepancy resolution", updatedBullet: "Performed three-way matching of invoices to purchase orders and receiving slips" },
      vocabulary,
    });
    expect(ok.fields.updatedBullet).toBe("Performed three-way matching of invoices to purchase orders and receiving slips");
    const bad = guardResumeUpdate({
      lines: line,
      proposed: { postedAs: "three-way matching and discrepancy resolution", updatedBullet: "Performed three-way matching of 400 invoices to purchase orders in SAP" },
      vocabulary,
    });
    expect(bad.fields.updatedBullet).toBeUndefined();
    const named = guardResumeUpdate({
      lines: "Worked to the call targets set for the phone queue",
      proposed: { postedAs: "meeting SLA and CSAT targets", updatedBullet: "Worked to the SLA and CSAT targets set for the phone queue" },
      vocabulary,
    });
    expect(named.fields.updatedBullet).toBe("Worked to the SLA and CSAT targets set for the phone queue");
    // Without a matched term the same words are still additions.
    const noTerm = guardResumeUpdate({ lines: line, proposed: { updatedBullet: "Performed three-way matching of invoices to purchase orders and receiving slips" }, vocabulary });
    expect(noTerm.fields.updatedBullet).toBeUndefined();
  });
});
