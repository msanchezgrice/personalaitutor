import { describe, expect, test } from "vitest";
import { LEGACY_CORE_CAREER_MAP_TITLES } from "../../packages/shared/src/career-map-legacy";

/** The 33 retired core ids (CAREER_MAP_TITLE_IDS now lists live role families, 2026-12-10). */
const CORE_LEGACY_IDS = LEGACY_CORE_CAREER_MAP_TITLES.map((entry) => entry.id);
import {
  BROAD_CAREER_CLUSTER_IDS,
  BROAD_CAREER_MAP_TITLES,
  BROAD_CAREER_TAXONOMY,
  BROAD_PROOF_TOOL_IDS,
  buildBlsOewsUrl,
  buildCandidateRolesPromptBlock,
  buildRoleDiversityRules,
  getBroadCareerRole,
  selectCandidateRolesForBackground,
  validateBroadCareerTaxonomy,
  type BroadCareerClusterId,
} from "../../packages/shared/src/career-taxonomy-research";

/** The two coined generic titles that used to swallow every background (the shared constant was removed 2026-12-10). */
const GENERIC_COLLAPSE_TITLES = ["AI Operations Lead", "AI Automation Specialist"] as const;

const PERSONAS: Record<string, { text: string; expectedTopCluster: BroadCareerClusterId }> = {
  retailDistrictManager: {
    text: "Retail district manager overseeing 14 stores and their store managers. Owned the district P&L, comp sales, labor budget and shrink. Ran weekly store visits, coached managers on KPIs and rolled out new merchandising standards across all locations.",
    expectedTopCluster: "retail-hospitality",
  },
  hospitalScheduler: {
    text: "Hospital scheduling coordinator for 9 outpatient clinics. Built provider templates in Epic, worked the referral queue and waitlist, cut no-shows with reminder calls, handled patient registration issues and covered the front desk when short-staffed.",
    expectedTopCluster: "healthcare-ops",
  },
  commercialUnderwriter: {
    text: "Commercial insurance underwriter for middle-market property and casualty accounts. Reviewed broker submissions and loss runs, priced general liability and workers compensation, applied risk appetite guidelines and wrote referral memos for binding authority.",
    expectedTopCluster: "fraud-risk-insurance",
  },
  civilEngineer: {
    text: "Licensed professional engineer (civil engineering) at a county public works department. Designed stormwater and roadway improvements in Civil 3D, ran bridge inspection follow-ups, did pavement condition assessment and built the five-year capital improvement plan.",
    expectedTopCluster: "civil-infrastructure-utilities",
  },
  fraudInvestigator: {
    text: "Fraud investigator at a regional bank. Investigated account takeover, chargeback and identity theft cases, wrote suspicious activity narratives, worked disputes with merchants and suggested new fraud rules after spotting repeat scam patterns.",
    expectedTopCluster: "fraud-risk-insurance",
  },
  disasterCaseManager: {
    text: "Disaster case manager after two hurricane declarations. Worked FEMA Individual Assistance cases with survivors, built recovery plans, verified documents for eligibility, kept case notes for a caseload of 40 households and made referrals to housing assistance.",
    expectedTopCluster: "public-sector-compliance",
  },
  navalMaintenanceEngineer: {
    text: "Navy marine engineering officer responsible for shipboard diesel engines, pumps and compressors. Led preventive maintenance, root cause failure analysis on repeat equipment failures, tracked MTBF and ran the maintenance logs for a 40-person division.",
    expectedTopCluster: "industrial-maintenance",
  },
  warehouseSecurity: {
    text: "Warehouse security supervisor at a 600,000 sq ft distribution center. Managed CCTV and access control, ran patrol schedules, investigated theft and shrink, wrote incident reports and partnered with loss prevention on organized retail crime cases.",
    expectedTopCluster: "fraud-risk-insurance",
  },
};

const FOUNDER_NAME_PATTERN = /miguel|sanchez[- ]?grice|sanchezgrice/i;

describe("BROAD_CAREER_TAXONOMY catalog", () => {
  test("has 40–50 roles that all validate cleanly", () => {
    expect(BROAD_CAREER_TAXONOMY.length).toBeGreaterThanOrEqual(40);
    expect(BROAD_CAREER_TAXONOMY.length).toBeLessThanOrEqual(50);
    const result = validateBroadCareerTaxonomy();
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
  });

  test("covers all 12 industry clusters with at least 3 roles each", () => {
    const clusters = new Set(BROAD_CAREER_TAXONOMY.map((role) => role.industryCluster));
    expect(clusters.size).toBeGreaterThanOrEqual(12);
    expect(BROAD_CAREER_CLUSTER_IDS).toHaveLength(12);
    for (const cluster of BROAD_CAREER_CLUSTER_IDS) {
      expect(BROAD_CAREER_TAXONOMY.filter((role) => role.industryCluster === cluster).length).toBeGreaterThanOrEqual(3);
    }
  });

  test("every role carries the required research fields", () => {
    for (const role of BROAD_CAREER_TAXONOMY) {
      expect(role.titleVariants.length).toBeGreaterThanOrEqual(3);
      expect(role.titleVariants.length).toBeLessThanOrEqual(5);
      expect(role.sourceBackgrounds.length).toBeGreaterThanOrEqual(3);
      expect(role.coreCapabilities.length).toBeGreaterThanOrEqual(3);
      expect(role.typicalGaps.length).toBeGreaterThanOrEqual(3);
      expect(role.typicalGaps.length).toBeLessThanOrEqual(4);
      expect(role.searchQueries.length).toBeGreaterThanOrEqual(2);
      expect(role.searchQueries.length).toBeLessThanOrEqual(3);
      expect(role.blsSocCode).toMatch(/^\d{2}-\d{4}$/);
      expect(role.blsOccupationTitle.length).toBeGreaterThan(5);
      expect(role.honestObstacleNote.length).toBeGreaterThan(30);
      if (role.recommendedProofTool.kind === "interactive-tool") {
        expect(BROAD_PROOF_TOOL_IDS).toContain(role.recommendedProofTool.toolId);
      } else {
        expect(role.recommendedProofTool.idea.length).toBeGreaterThan(30);
      }
    }
  });

  test("attaches no salary or pay figures anywhere", () => {
    const serialized = JSON.stringify(BROAD_CAREER_TAXONOMY);
    expect(serialized).not.toMatch(/\$\s?\d/);
    expect(serialized).not.toMatch(/\bsalar(y|ies)\b/i);
    expect(serialized).not.toMatch(/\b\d{2,3}k\b/i);
    expect(serialized).not.toMatch(/\d+\s*(per hour|an hour|\/hr|per year|a year)/i);
    expect(buildBlsOewsUrl("17-2051")).toBe("https://www.bls.gov/oes/current/oes172051.htm");
  });

  test("never contains the generic collapse titles or founder names", () => {
    const titles = BROAD_CAREER_TAXONOMY.map((role) => role.title);
    for (const generic of GENERIC_COLLAPSE_TITLES) expect(titles).not.toContain(generic);
    expect(JSON.stringify(BROAD_CAREER_TAXONOMY)).not.toMatch(FOUNDER_NAME_PATTERN);
    expect(buildRoleDiversityRules()).not.toMatch(FOUNDER_NAME_PATTERN);
  });

  test("converts cleanly into CareerMapTitle entries without colliding with the existing catalog", () => {
    expect(BROAD_CAREER_MAP_TITLES).toHaveLength(BROAD_CAREER_TAXONOMY.length);
    for (const title of BROAD_CAREER_MAP_TITLES) {
      expect(CORE_LEGACY_IDS).not.toContain(title.id);
      expect(getBroadCareerRole(title.id)?.title).toBe(title.title);
    }
  });
});

describe("selectCandidateRolesForBackground", () => {
  const results = Object.fromEntries(
    Object.entries(PERSONAS).map(([key, persona]) => [key, selectCandidateRolesForBackground(persona.text)]),
  );

  test("returns 8–12 cross-cluster candidates by default with no generic ops titles", () => {
    for (const [key, candidates] of Object.entries(results)) {
      expect(candidates.length, key).toBeGreaterThanOrEqual(8);
      expect(candidates.length, key).toBeLessThanOrEqual(12);
      expect(new Set(candidates.map((candidate) => candidate.role.slug)).size, key).toBe(candidates.length);
      expect(new Set(candidates.map((candidate) => candidate.role.industryCluster)).size, key).toBeGreaterThanOrEqual(4);
      const perCluster = new Map<string, number>();
      for (const candidate of candidates) perCluster.set(candidate.role.industryCluster, (perCluster.get(candidate.role.industryCluster) ?? 0) + 1);
      expect(Math.max(...perCluster.values()), key).toBeLessThanOrEqual(3);
      for (const candidate of candidates) {
        expect(GENERIC_COLLAPSE_TITLES as readonly string[]).not.toContain(candidate.role.title);
      }
    }
  });

  test("ranks a role from the person's own industry first", () => {
    for (const [key, persona] of Object.entries(PERSONAS)) {
      const top = results[key]![0]!;
      expect(top.reason, key).toBe("match");
      expect(top.role.industryCluster, `${key} -> ${top.role.slug}`).toBe(persona.expectedTopCluster);
    }
  });

  test("distinct backgrounds produce genuinely distinct top candidate sets (no monoculture)", () => {
    const required = ["retailDistrictManager", "hospitalScheduler", "commercialUnderwriter", "civilEngineer", "fraudInvestigator", "disasterCaseManager"];
    const topSlugs = required.map((key) => results[key]![0]!.role.slug);
    expect(new Set(topSlugs).size).toBe(required.length);

    const topFour = required.map((key) => new Set(results[key]!.slice(0, 4).map((candidate) => candidate.role.slug)));
    for (let i = 0; i < topFour.length; i += 1) {
      for (let j = i + 1; j < topFour.length; j += 1) {
        const overlap = [...topFour[i]!].filter((slug) => topFour[j]!.has(slug)).length;
        // Same-industry personas (e.g. underwriter vs fraud investigator) may share one sibling + one neighbour.
        const sameCluster = PERSONAS[required[i]!]!.expectedTopCluster === PERSONAS[required[j]!]!.expectedTopCluster;
        expect(overlap, `${required[i]} vs ${required[j]}`).toBeLessThanOrEqual(sameCluster ? 2 : 1);
      }
    }
  });

  test("names the expected flagship role for key personas", () => {
    expect(results.retailDistrictManager![0]!.role.slug).toBe("retail-field-operations-performance-lead");
    expect(results.hospitalScheduler![0]!.role.slug).toBe("patient-access-scheduling-lead");
    expect(results.commercialUnderwriter![0]!.role.slug).toBe("commercial-underwriting-analyst");
    expect(results.civilEngineer![0]!.role.slug).toBe("infrastructure-asset-management-analyst");
    expect(results.fraudInvestigator![0]!.role.slug).toBe("fraud-strategy-detection-analyst");
    expect(results.navalMaintenanceEngineer![0]!.role.slug).toBe("predictive-maintenance-reliability-analyst");
    expect(results.warehouseSecurity![0]!.role.slug).toBe("loss-prevention-security-analyst");
  });

  test("is deterministic, respects limits and stays broad for empty input", () => {
    const text = PERSONAS.civilEngineer!.text;
    expect(selectCandidateRolesForBackground(text).map((c) => c.role.slug)).toEqual(
      selectCandidateRolesForBackground(text).map((c) => c.role.slug),
    );
    expect(selectCandidateRolesForBackground(text, 8)).toHaveLength(8);
    expect(selectCandidateRolesForBackground(text, 12)).toHaveLength(12);
    expect(selectCandidateRolesForBackground(text, 1)).toHaveLength(4);
    expect(selectCandidateRolesForBackground(text, 999)).toHaveLength(16);

    const empty = selectCandidateRolesForBackground("");
    expect(empty).toHaveLength(10);
    expect(new Set(empty.map((c) => c.role.industryCluster)).size).toBe(10);
    expect(empty.every((c) => c.reason === "diversity")).toBe(true);
  });
});

describe("prompt blocks", () => {
  test("buildRoleDiversityRules enforces 4 distinct roles across distinct families", () => {
    const rules = buildRoleDiversityRules();
    expect(rules).toMatch(/exactly 4 distinct roles/i);
    expect(rules).toMatch(/at least 3 different role families/i);
    // 2026-12-10: no coined title is named in a prompt any more.
    for (const generic of GENERIC_COLLAPSE_TITLES) expect(rules).not.toContain(generic);
    expect(rules).toMatch(/generic operations title/i);
    expect(rules).toMatch(/never state salaries/i);
    expect(rules.length).toBeLessThan(1600);
  });

  test("buildCandidateRolesPromptBlock lists slugs, variants and search queries", () => {
    const block = buildCandidateRolesPromptBlock(selectCandidateRolesForBackground(PERSONAS.hospitalScheduler!.text));
    expect(block).toContain("[patient-access-scheduling-lead]");
    expect(block).toContain("search queries:");
    expect(block).not.toMatch(FOUNDER_NAME_PATTERN);
  });
});
