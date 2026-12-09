import { beforeEach, describe, expect, test, vi } from "vitest";
import React, { createElement } from "react";
// eslint-disable-next-line import/no-relative-packages -- matches existing test convention
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { resetStateForTests, upsertBillingSubscription, upsertUserProfile } from "@aitutor/shared";

vi.stubGlobal("React", React);

class MockNextRequest extends Request {
  nextUrl: URL;
  constructor(input: string, init?: RequestInit) {
    super(input, init);
    this.nextUrl = new URL(input);
  }
}

const mocks = vi.hoisted(() => ({
  getAuthSeed: vi.fn(async () => null as { userId: string } | null),
}));
vi.mock("next/server", () => ({ NextRequest: MockNextRequest }), { virtual: true });
vi.mock("@/lib/auth", () => ({ getAuthSeed: mocks.getAuthSeed }));
vi.mock("@/components/proof/profile-voice-model-section", () => ({
  ProfileVoiceModelSection: () => createElement("section", { "data-stub": "voice-model" }),
}));
vi.mock("@/components/proof/profile-model-lab-section", () => ({
  ProfileModelLabSection: () => createElement("section", { "data-stub": "model-lab" }),
}));
vi.mock("@/components/proof/profile-build-log-section", () => ({
  ProfileBuildLogSection: () => createElement("section", { "data-stub": "build-log" }),
}));

import {
  DEFAULT_AUDIT_RULES,
  DEFAULT_OPS_TRIAGE_CSV,
  DEFAULT_RISK_THRESHOLDS,
  DEFAULT_SCHEDULING_CONTROLS,
  DEFAULT_SHIFT_SLOTS,
  PROOF_TOOL_TEMPLATE_LIST,
  SAMPLE_AUDIT_CASES,
  SAMPLE_RISK_EVENTS,
  SUPPORT_OPS_TRIAGE_CSV,
  analyzeOpsTriage,
  buildAuditSummaryReportText,
  buildOpsTriageReportText,
  evaluateAuditCase,
  evaluateRiskQueue,
  optimizeShiftSchedule,
  parseOpsTriageCsv,
  selectDefaultProofToolTemplate,
} from "@/components/proof/proof-tool-templates";
import { InteractiveProofTool } from "@/components/proof/interactive-proof-tool";
import {
  getProofToolConfig,
  resetProofToolStoreForTests,
  saveProofToolConfig,
} from "@/components/proof/proof-tool-store";
import { resetProofSiteStateForTests, upsertProofSite } from "@/lib/proof/site-store";
import { recordProofSitePublished } from "@/lib/proof/site-publication";
import { GET as GET_PROOF_TOOL, PUT as PUT_PROOF_TOOL } from "@/app/api/proof/tool/route";
import PublicProfilePage, { generateMetadata } from "@/app/u/[handle]/page";

beforeEach(() => {
  resetStateForTests();
  resetProofSiteStateForTests();
  resetProofToolStoreForTests();
  mocks.getAuthSeed.mockResolvedValue(null);
});

describe("selectDefaultProofToolTemplate", () => {
  test("maps career backgrounds to the right proof tool template", () => {
    expect(selectDefaultProofToolTemplate({ title: "Fraud & Risk Operations Analyst" })).toBe("risk-review-auditor");
    expect(selectDefaultProofToolTemplate({ careerPathId: "quality-assurance", title: "Model Evaluator" })).toBe("risk-review-auditor");
    expect(selectDefaultProofToolTemplate({ title: "Commercial Insurance Underwriting Lead" })).toBe("workflow-audit-checker");
    expect(selectDefaultProofToolTemplate({ previousRole: "Disaster Case Manager" })).toBe("workflow-audit-checker");
    expect(selectDefaultProofToolTemplate({ previousRole: "Hospital Scheduling Coordinator" })).toBe("scheduling-workflow-optimizer");
    expect(selectDefaultProofToolTemplate({ title: "Retail Workforce Operations Coordinator" })).toBe("scheduling-workflow-optimizer");
    expect(selectDefaultProofToolTemplate({ title: "AI Maintenance & Reliability Lead" })).toBe("ops-triage-analyzer");
    expect(selectDefaultProofToolTemplate({})).toBe("ops-triage-analyzer");
  });
});

describe("Template 1: ops-triage-analyzer engine", () => {
  test("parses default and support CSV datasets and computes Pareto vital-few groups", () => {
    const parsed = parseOpsTriageCsv(DEFAULT_OPS_TRIAGE_CSV);
    expect(parsed.warnings).toHaveLength(0);
    expect(parsed.rows.length).toBeGreaterThanOrEqual(10);

    const analysis = analyzeOpsTriage(parsed.rows, { severityWeight: 5, frequencyWeight: 3, costWeight: 7 });
    expect(analysis.totalIncidents).toBeGreaterThan(50);
    expect(analysis.totalCost).toBeGreaterThan(10000);
    expect(analysis.vitalFewCount).toBeGreaterThanOrEqual(1);
    expect(analysis.vitalFewCostSharePct).toBeGreaterThanOrEqual(70);
    expect(analysis.groups[0].paretoTier).toBe("Vital Few (Top 80%)");

    const supportParsed = parseOpsTriageCsv(SUPPORT_OPS_TRIAGE_CSV);
    expect(supportParsed.rows.length).toBeGreaterThanOrEqual(8);
  });

  test("adjusting weights dynamically changes priority ranking and builds clean report text", () => {
    const customCsv = [
      "id,issue,team,sev,count,hours,rate",
      "A1,High-Cost Rare Outage,Core Line,5,2,6.0,500",
      "A2,High-Freq Minor Glitch,Desk,2,40,0.1,100",
    ].join("\n");
    const { rows } = parseOpsTriageCsv(customCsv);
    const costHeavy = analyzeOpsTriage(rows, { severityWeight: 5, frequencyWeight: 1, costWeight: 10 });
    expect(costHeavy.groups[0].category).toBe("High-Cost Rare Outage");

    const freqHeavy = analyzeOpsTriage(rows, { severityWeight: 1, frequencyWeight: 10, costWeight: 1 });
    expect(freqHeavy.groups[0].category).toBe("High-Freq Minor Glitch");

    const report = buildOpsTriageReportText(costHeavy, "Plant Triage");
    expect(report).toContain("Plant Triage");
    expect(report).toContain("High-Cost Rare Outage");
  });
});

describe("Template 2: workflow-audit-checker engine", () => {
  test("evaluates pass, flag, and human-in-the-loop override decisions deterministically", () => {
    const cleanCase = SAMPLE_AUDIT_CASES[0];
    const cleanEval = evaluateAuditCase(cleanCase, DEFAULT_AUDIT_RULES);
    expect(cleanEval.decision).toBe("PASS");
    expect(cleanEval.failedCount).toBe(0);

    const highExposureCase = SAMPLE_AUDIT_CASES[1];
    const flaggedEval = evaluateAuditCase(highExposureCase, DEFAULT_AUDIT_RULES);
    expect(flaggedEval.decision).toBe("FLAG");
    expect(flaggedEval.failedCount).toBeGreaterThan(0);

    const overridden = evaluateAuditCase(highExposureCase, DEFAULT_AUDIT_RULES, "VP underwriting approved rider");
    expect(overridden.decision).toBe("OVERRIDE_APPROVED");
    expect(overridden.summaryLine).toContain("VP underwriting approved rider");

    // Relaxing rules flips case to PASS
    const relaxedEval = evaluateAuditCase(highExposureCase, {
      ...DEFAULT_AUDIT_RULES,
      maxExposureRatioPct: 95,
      dualSignoffThresholdUsd: 50000,
    });
    expect(relaxedEval.decision).toBe("PASS");

    const report = buildAuditSummaryReportText([cleanEval, overridden], "Policy Workbench");
    expect(report).toContain("Policy Workbench");
    expect(report).toContain("OVERRIDE_APPROVED");
  });
});

describe("Template 3: risk-review-auditor engine", () => {
  test("includes 12+ synthetic flagged cases and shifts precision/recall with thresholds & overrides", () => {
    expect(SAMPLE_RISK_EVENTS.length).toBeGreaterThanOrEqual(12);

    const baseline = evaluateRiskQueue(SAMPLE_RISK_EVENTS, DEFAULT_RISK_THRESHOLDS);
    expect(baseline.precisionPct).toBeGreaterThan(0);
    expect(baseline.recallPct).toBeGreaterThan(0);

    const strict = evaluateRiskQueue(SAMPLE_RISK_EVENTS, {
      escalateThreshold: 65,
      reviewThreshold: 35,
      highValueFloorUsd: 1500,
    });
    expect(strict.recallPct).toBeGreaterThanOrEqual(baseline.recallPct);
    expect(strict.autoClearedCount).toBeLessThanOrEqual(baseline.autoClearedCount);

    const withOverride = evaluateRiskQueue(SAMPLE_RISK_EVENTS, DEFAULT_RISK_THRESHOLDS, {
      "RSK-904": { decision: "approve", note: "Verified PO match" },
    });
    expect(withOverride.overrideCount).toBe(1);
    expect(withOverride.items.find((i) => i.id === "RSK-904")?.effectiveAction).toBe("auto_clear");
  });
});

describe("Template 4: scheduling-workflow-optimizer engine", () => {
  test("allocates float pool, applies overtime caps, and generates escalation alerts under surge", () => {
    const base = optimizeShiftSchedule(DEFAULT_SHIFT_SLOTS, DEFAULT_SCHEDULING_CONTROLS);
    expect(base.shifts).toHaveLength(6);
    expect(base.totalFloatUsed).toBeLessThanOrEqual(DEFAULT_SCHEDULING_CONTROLS.floatPoolHeadcount);

    const surgeNoOt = optimizeShiftSchedule(DEFAULT_SHIFT_SLOTS, {
      demandMultiplierPct: 130,
      overtimeCapHours: 0,
      floatPoolHeadcount: 1,
      shiftLengthHours: 8,
    });
    expect(surgeNoOt.totalOvertimeHours).toBe(0);
    expect(surgeNoOt.totalUncoveredGap).toBeGreaterThan(base.totalUncoveredGap);
    expect(surgeNoOt.criticalShiftCount).toBeGreaterThan(0);
    expect(surgeNoOt.escalations.length).toBeGreaterThan(0);
  });
});

describe("InteractiveProofTool component & /u/demo rendering", () => {
  test("renders every template cleanly without <form> tags or personal founder names", () => {
    for (const tpl of PROOF_TOOL_TEMPLATE_LIST) {
      const html = renderToStaticMarkup(
        createElement(InteractiveProofTool, {
          templateId: tpl.id,
          allowTemplateSwitch: true,
          ownerName: "Jordan Ellis",
          ownerRole: "AI Operations Specialist",
        }),
      );
      expect(html).toContain('data-testid="interactive-proof-tool"');
      expect(html).toContain(`data-template="${tpl.id}"`);
      expect(html).toContain("Live Project — Try It Yourself");
      expect(html).not.toContain("<form");
      expect(html).not.toMatch(/Miguel\s+Sanchez/i);
    }
  });

  test("/u/demo renders publicly without auth with live interactive tool and checkable verified badges", async () => {
    const element = await PublicProfilePage({ params: Promise.resolve({ handle: "demo" }) });
    const html = renderToStaticMarkup(element);

    expect(html).toContain('data-testid="proof-site-page"');
    expect(html).toContain("Jordan Ellis");
    expect(html).toContain("AI Operations Specialist");
    expect(html).toContain('data-testid="interactive-proof-tool"');
    expect(html).toContain('data-testid="proof-tool-tab-ops-triage-analyzer"');
    expect(html).toContain('data-testid="proof-tool-tab-workflow-audit-checker"');
    expect(html).toContain('data-testid="proof-tool-tab-risk-review-auditor"');
    expect(html).toContain('data-testid="proof-tool-tab-scheduling-workflow-optimizer"');
    expect(html).toContain('data-testid="verified-badges-strip"');
    expect(html).toContain("/verify/demo-ai-workflow-ops");
    expect(html).toContain('data-testid="proof-sandbox-section"');
    expect(html).toContain('sandbox="allow-scripts"');
    expect(html).toContain("Live Demo — Try It Yourself");
    expect(html).toContain("Sample showcase · Jordan Ellis (Demo)");
    expect(html).not.toContain("Built by Jordan Ellis");
    expect(html).toContain("Published learner pages can host interactive live proof tools and publicly checkable verified skill badges earned in Career Builder.");
    expect(html).not.toContain("<form");
    expect(html).not.toMatch(/Miguel\s+Sanchez/i);

    const metadata = await generateMetadata({ params: Promise.resolve({ handle: "demo" }) });
    expect(String(metadata.title)).toContain("Jordan Ellis");
    expect(metadata.alternates?.canonical).toBe("/u/demo");
  });

  test("does NOT falsely attribute a built tool on real /u/[handle] pages without a saved tool config", async () => {
    upsertUserProfile({
      id: "learner-no-tool",
      handle: "casey-no-tool",
      name: "Casey NoTool",
      headline: "Operations Analyst",
      bio: "Published profile with no interactive tool saved yet.",
      careerPathId: "operations",
      published: true,
      skills: [],
      tools: [],
      socialLinks: {},
    });

    const legacyEl = await PublicProfilePage({ params: Promise.resolve({ handle: "casey-no-tool" }) });
    const legacyHtml = renderToStaticMarkup(legacyEl);
    expect(legacyHtml).not.toContain('data-testid="interactive-proof-tool"');
    expect(legacyHtml).not.toContain("Built by Casey NoTool");

    await upsertProofSite({
      learnerProfileId: "learner-no-tool",
      careerMapId: null,
      newTitle: "AI Operations Analyst",
      previousRole: "Operations Coordinator",
      tagline: "Building clearer operations playbooks.",
      bio: "Six years in regional operations, now documenting AI workflows.",
      translations: [{ before: "Managed weekly tickets", now: "Builds triage rubrics" }],
      contactEmail: null,
      linkedinUrl: null,
    });
    await recordProofSitePublished({ learnerProfileId: "learner-no-tool", handle: "casey-no-tool" });

    const siteEl = await PublicProfilePage({ params: Promise.resolve({ handle: "casey-no-tool" }) });
    const siteHtml = renderToStaticMarkup(siteEl);
    expect(siteHtml).not.toContain('data-testid="interactive-proof-tool"');
    expect(siteHtml).not.toContain("Built by Casey NoTool");
  });

  test("escapes '<' inside JSON-LD script blocks on legacy and proof-site profiles to prevent XSS", async () => {
    const xssPayload = '</script><script>alert("xss")</script>';
    upsertUserProfile({
      id: "learner-xss-1",
      handle: "xss-check-user",
      name: `Alex ${xssPayload}`,
      headline: `Ops Lead ${xssPayload}`,
      bio: "Testing JSON-LD escaping safety.",
      careerPathId: "operations",
      published: true,
      skills: [],
      tools: [],
      socialLinks: {},
    });

    const legacyEl = await PublicProfilePage({ params: Promise.resolve({ handle: "xss-check-user" }) });
    const legacyHtml = renderToStaticMarkup(legacyEl);
    expect(legacyHtml).toContain('type="application/ld+json"');
    expect(legacyHtml).toContain("\\u003c/script>");
    expect(legacyHtml).not.toContain('<script>alert("xss")</script>');

    await upsertProofSite({
      learnerProfileId: "learner-xss-1",
      careerMapId: null,
      newTitle: `AI Ops ${xssPayload}`,
      previousRole: null,
      tagline: "Safe JSON-LD proof page.",
      bio: "Testing JSON-LD escaping safety across proof site rendering.",
      translations: [{ before: "Ran ops reports", now: "Builds automated checks" }],
      contactEmail: null,
      linkedinUrl: null,
    });
    await recordProofSitePublished({ learnerProfileId: "learner-xss-1", handle: "xss-check-user" });

    const siteEl = await PublicProfilePage({ params: Promise.resolve({ handle: "xss-check-user" }) });
    const siteHtml = renderToStaticMarkup(siteEl);
    expect(siteHtml).toContain('type="application/ld+json"');
    expect(siteHtml).toContain("\\u003c/script>");
    expect(siteHtml).not.toContain('<script>alert("xss")</script>');
  });

  test("saved learner tool configuration overrides the default template on /u/[handle]", async () => {
    upsertUserProfile({
      id: "learner-tool-1",
      handle: "taylor-ops",
      name: "Taylor Ops",
      headline: "AI Operations Specialist",
      bio: "Operations specialist building live workflow tools.",
      careerPathId: "operations",
      published: true,
      skills: [],
      tools: [],
      socialLinks: {},
    });
    await upsertProofSite({
      learnerProfileId: "learner-tool-1",
      careerMapId: null,
      newTitle: "AI Operations Specialist",
      previousRole: "Operations Coordinator, 2019 to 2025",
      tagline: "I build deterministic workflow checks and coverage tools.",
      bio: "Six years in multi-site operations, now shipping interactive AI workflow proof tools.",
      translations: [{ before: "Managed weekly shift rosters", now: "Builds shift optimization workflows" }],
      contactEmail: null,
      linkedinUrl: null,
    });
    await recordProofSitePublished({ learnerProfileId: "learner-tool-1", handle: "taylor-ops" });

    await saveProofToolConfig({
      learnerProfileId: "learner-tool-1",
      config: {
        templateId: "scheduling-workflow-optimizer",
        title: "Regional Clinic Shift Coverage Simulator",
        scenarioNote: "Custom clinic shift simulation built for hiring managers.",
      },
    });

    const stored = await getProofToolConfig("learner-tool-1");
    expect(stored?.templateId).toBe("scheduling-workflow-optimizer");

    const element = await PublicProfilePage({ params: Promise.resolve({ handle: "taylor-ops" }) });
    const html = renderToStaticMarkup(element);
    expect(html).toContain('data-template="scheduling-workflow-optimizer"');
    expect(html).toContain("Regional Clinic Shift Coverage Simulator");
    expect(html).toContain("Custom clinic shift simulation built for hiring managers.");
  });
});

describe("/api/proof/tool route", () => {
  test("rejects unauthenticated callers and persists valid config for subscribed learners", async () => {
    const unauthRes = await GET_PROOF_TOOL(new MockNextRequest("https://www.myaiskilltutor.com/api/proof/tool") as never);
    expect(unauthRes.status).toBe(401);

    upsertUserProfile({
      id: "learner-tool-api",
      handle: "morgan-qa",
      name: "Morgan QA",
      headline: "AI Risk Operations Analyst",
      bio: "Testing risk thresholds in public.",
      careerPathId: "quality-assurance",
      published: true,
      skills: [],
      tools: [],
      socialLinks: {},
    });
    upsertBillingSubscription({
      userId: "learner-tool-api",
      stripeCustomerId: "cus_tool_1",
      stripeSubscriptionId: "sub_tool_1",
      stripePriceId: "price_tool_1",
      status: "active",
      trialEndsAt: null,
      currentPeriodEndsAt: null,
      cancelAtPeriodEnd: false,
    });
    mocks.getAuthSeed.mockResolvedValue({ userId: "learner-tool-api" });

    const getDefaultRes = await GET_PROOF_TOOL(new MockNextRequest("https://www.myaiskilltutor.com/api/proof/tool") as never);
    expect(getDefaultRes.status).toBe(200);
    const defaultPayload = await getDefaultRes.json();
    expect(defaultPayload.config.templateId).toBe("risk-review-auditor");
    expect(defaultPayload.templates).toHaveLength(4);

    const badRes = await PUT_PROOF_TOOL(
      new MockNextRequest("https://www.myaiskilltutor.com/api/proof/tool", {
        method: "PUT",
        body: JSON.stringify({ templateId: "not-a-template" }),
      }) as never,
    );
    expect(badRes.status).toBe(400);

    const putRes = await PUT_PROOF_TOOL(
      new MockNextRequest("https://www.myaiskilltutor.com/api/proof/tool", {
        method: "PUT",
        body: JSON.stringify({
          templateId: "workflow-audit-checker",
          title: "Claims Eligibility Guardrail Workbench",
          scenarioNote: "Deterministic audit check for policy underwriting.",
        }),
      }) as never,
    );
    expect(putRes.status).toBe(200);
    const putPayload = await putRes.json();
    expect(putPayload.config.templateId).toBe("workflow-audit-checker");
    expect(putPayload.config.title).toBe("Claims Eligibility Guardrail Workbench");

    const getSavedRes = await GET_PROOF_TOOL(new MockNextRequest("https://www.myaiskilltutor.com/api/proof/tool") as never);
    const savedPayload = await getSavedRes.json();
    expect(savedPayload.saved).toBe(true);
    expect(savedPayload.config.templateId).toBe("workflow-audit-checker");
  });
});
