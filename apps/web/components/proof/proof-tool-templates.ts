export type ProofToolTemplateId =
  | "ops-triage-analyzer"
  | "workflow-audit-checker"
  | "risk-review-auditor"
  | "scheduling-workflow-optimizer";

export type ProofToolConfig = {
  templateId: ProofToolTemplateId;
  title?: string;
  scenarioNote?: string;
  customSampleCsv?: string | null;
};

export type ProofToolTemplateMeta = {
  id: ProofToolTemplateId;
  name: string;
  shortLabel: string;
  category: string;
  targetRoles: string;
  summary: string;
  defaultTitle: string;
  defaultScenarioNote: string;
};

export const PROOF_TOOL_TEMPLATES: Record<ProofToolTemplateId, ProofToolTemplateMeta> = {
  "ops-triage-analyzer": {
    id: "ops-triage-analyzer",
    name: "Operations & Maintenance CSV Triage Analyzer",
    shortLabel: "Ops Triage",
    category: "Operations · Maintenance · Support",
    targetRoles: "AI Operations Specialist, Maintenance Workflow Lead, Support Ops Analyst",
    summary:
      "Load or paste an incident/work-order CSV, adjust severity, frequency, and cost weights, and get live Pareto failure grouping, ranked priority scores, and an exportable triage plan.",
    defaultTitle: "Work-Order & Incident Triage Analyzer",
    defaultScenarioNote:
      "Built to turn raw weekly ops logs into a ranked Monday-morning triage sheet without manual pivot tables. Load a sample log or paste your own CSV below.",
  },
  "workflow-audit-checker": {
    id: "workflow-audit-checker",
    name: "Eligibility & Policy Audit Workbench",
    shortLabel: "Policy Audit",
    category: "Compliance · Underwriting · Case Management",
    targetRoles: "AI Policy & Compliance Analyst, Underwriting Ops Specialist, Case Workflow Lead",
    summary:
      "Test sample cases or enter custom case parameters against configurable policy guardrails to inspect pass/flag/override decisions with a traceable audit trail.",
    defaultTitle: "Eligibility & Policy Guardrail Workbench",
    defaultScenarioNote:
      "Demonstrates deterministic human-in-the-loop rule checks for underwriting, claims, and case eligibility. Toggle policy thresholds or enter your own case values.",
  },
  "risk-review-auditor": {
    id: "risk-review-auditor",
    name: "Flagged-Case Risk Review Auditor",
    shortLabel: "Risk Auditor",
    category: "Fraud · Risk · QA · Analytics",
    targetRoles: "AI Risk Operations Analyst, Model Evaluation & QA Lead, Fraud Workflow Specialist",
    summary:
      "Inspect 12 synthetic flagged events, tune auto-escalate vs. manual-review risk thresholds with live sliders, watch precision/recall and queue load shift in real time, and log human overrides.",
    defaultTitle: "Flagged-Case Threshold & QA Auditor",
    defaultScenarioNote:
      "Shows how threshold tuning balances false-positive friction against missed risk and analyst queue hours. Slide thresholds or override individual flagged cases.",
  },
  "scheduling-workflow-optimizer": {
    id: "scheduling-workflow-optimizer",
    name: "Shift & Staffing Coverage Optimizer",
    shortLabel: "Shift Optimizer",
    category: "Retail · Healthcare · Field Ops · HR",
    targetRoles: "AI Workforce Operations Coordinator, Clinic Scheduling Lead, Field Ops Planner",
    summary:
      "Adjust demand surges, call-out scenarios, float pool headcount, and overtime caps to surface instant coverage-gap alerts and prioritized escalation actions.",
    defaultTitle: "Shift Coverage & Escalation Optimizer",
    defaultScenarioNote:
      "Built for high-turnover shift environments where one morning call-out cascades across peak windows. Test surge and call-out scenarios below.",
  },
};

export const PROOF_TOOL_TEMPLATE_LIST: ProofToolTemplateMeta[] = [
  PROOF_TOOL_TEMPLATES["ops-triage-analyzer"],
  PROOF_TOOL_TEMPLATES["workflow-audit-checker"],
  PROOF_TOOL_TEMPLATES["risk-review-auditor"],
  PROOF_TOOL_TEMPLATES["scheduling-workflow-optimizer"],
];

export function isProofToolTemplateId(value: unknown): value is ProofToolTemplateId {
  return typeof value === "string" && value in PROOF_TOOL_TEMPLATES;
}

/**
 * Picks the best-fit interactive proof tool template from a learner's mapped
 * career path, target AI-era title, headline, or previous role.
 */
export function selectDefaultProofToolTemplate(input: {
  careerPathId?: string | null;
  title?: string | null;
  headline?: string | null;
  previousRole?: string | null;
}): ProofToolTemplateId {
  // A mapped target should drive the assignment even when a previous job
  // contains stronger keywords. Accept catalog slugs and natural inflections.
  for (const field of [input.title, input.careerPathId, input.headline, input.previousRole]) {
    if (!field) continue;
    const role = field.toLowerCase().replace(/[_-]/g, " ");
    if (/\b(fraud|risk|qa|quality|eval(?:uator|uation)?|trust|safety|analytics|data|security|audit trail)\b/.test(role)) {
      return "risk-review-auditor";
    }
    if (/\b(compliance|eligib(?:le|ility)|underwrit(?:er|ers|ing|e)|policy|claims?|case manag(?:er|ers|ement)|disaster|legal|governance|regulatory|benefits|insurance)\b/.test(role)) {
      return "workflow-audit-checker";
    }
    if (/\b(schedul(?:e|ing|er|ers)|staffing|shifts?|retail|store|hospital|clinic|health(?:care)?|nurse|nursing|patient|field ops|hr|human resources|workforce|roster|branch)\b/.test(role)) {
      return "scheduling-workflow-optimizer";
    }
    if (/\b(operations|ops|dispatch|support|maintenance|triage|logistics)\b/.test(role)) return "ops-triage-analyzer";
  }
  return "ops-triage-analyzer";
}

// ============================================================================
// TEMPLATE 1: OPS TRIAGE ANALYZER (CSV / Log Triage)
// ============================================================================

export type OpsTriageRow = {
  ticketId: string;
  category: string;
  asset: string;
  severity: number; // 1..5
  occurrences: number;
  avgDowntimeHrs: number;
  hourlyCost: number;
};

export type OpsTriageWeights = {
  severityWeight: number; // 1..10
  frequencyWeight: number; // 1..10
  costWeight: number; // 1..10
};

export type OpsTriageGroup = {
  category: string;
  ticketCount: number;
  totalOccurrences: number;
  avgSeverity: number;
  totalDowntimeHrs: number;
  estimatedCost: number;
  priorityScore: number; // 0..100
  costSharePct: number;
  cumulativeCostSharePct: number;
  paretoTier: "Vital Few (Top 80%)" | "Long Tail";
  topAsset: string;
  recommendedAction: string;
};

export type OpsTriageAnalysis = {
  rows: OpsTriageRow[];
  groups: OpsTriageGroup[];
  totalIncidents: number;
  totalHours: number;
  totalCost: number;
  vitalFewCount: number;
  vitalFewCostSharePct: number;
  warnings: string[];
};

export const DEFAULT_OPS_TRIAGE_CSV = [
  "ticket_id,category,asset_or_team,severity,occurrences,avg_downtime_hrs,hourly_cost",
  "WO-1041,Conveyor Drive Fault,Line 2 Packager,5,6,3.2,420",
  "WO-1042,Conveyor Drive Fault,Line 1 Infeed,4,5,2.4,420",
  "WO-1043,Cold-Chain Sensor Drift,Cooler Bay B,5,4,2.8,510",
  "WO-1044,Barcode Scanner Sync Drop,Dock Gate 4,3,14,0.6,185",
  "WO-1045,Barcode Scanner Sync Drop,Staging Zone A,3,11,0.5,185",
  "WO-1046,HVAC Compressor Cycling,Cleanroom Unit 3,4,4,2.5,360",
  "WO-1047,Packaging Sealer Jam,Line 2 Sealer,4,9,1.1,310",
  "WO-1048,Forklift Battery Fault,Fleet Lift 07,3,6,1.4,190",
  "WO-1049,Order Routing Timeout,WMS Sync Worker,4,8,0.9,290",
  "WO-1050,Label Printer Offline,Shipping Bench 2,2,12,0.3,140",
  "WO-1051,Dock Door Interlock,Bay 6 Leveler,4,3,2.2,260",
  "WO-1052,Cold-Chain Sensor Drift,Freezer Bay A,5,3,3.0,510",
].join("\n");

export const SUPPORT_OPS_TRIAGE_CSV = [
  "ticket_id,category,asset_or_team,severity,occurrences,avg_downtime_hrs,hourly_cost",
  "SUP-301,Invoice Sync Mismatch,Billing Queue,4,19,0.8,145",
  "SUP-302,SSO Session Loop,Enterprise Auth,5,7,1.9,380",
  "SUP-303,Webhook Delivery Retry,Partner API,4,13,1.2,260",
  "SUP-304,CSV Export Encoding,Reporting Team,2,15,0.4,110",
  "SUP-305,Permission Role Drift,Admin Portal,4,9,1.1,210",
  "SUP-306,Invoice Sync Mismatch,AP Escalations,5,8,1.3,165",
  "SUP-307,Mobile Push Delay,Field Alerts,3,11,0.5,130",
  "SUP-308,SSO Session Loop,Regional Clinics,5,5,2.1,380",
].join("\n");

function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      fields.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function clampNumber(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export function parseOpsTriageCsv(csvText: string): { rows: OpsTriageRow[]; warnings: string[] } {
  const warnings: string[] = [];
  const rawLines = csvText
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  if (rawLines.length === 0) {
    return { rows: [], warnings: ["Paste or load a CSV with at least one incident row."] };
  }

  const firstCells = splitCsvLine(rawLines[0]).map((cell) => cell.toLowerCase().replace(/[^a-z0-9]+/g, "_"));
  const hasHeader = firstCells.some((cell) =>
    ["category", "issue", "type", "ticket_id", "severity", "occurrences", "count", "downtime", "hourly_cost"].some(
      (token) => cell.includes(token),
    ),
  );

  const findCol = (aliases: string[], fallbackIndex: number): number => {
    if (!hasHeader) return fallbackIndex;
    const found = firstCells.findIndex((cell) => aliases.some((alias) => cell.includes(alias)));
    return found >= 0 ? found : fallbackIndex;
  };

  const idxTicket = findCol(["ticket", "id", "work_order", "wo"], 0);
  const idxCategory = findCol(["category", "issue", "failure", "type", "reason"], 1);
  const idxAsset = findCol(["asset", "team", "system", "line", "queue", "owner"], 2);
  const idxSeverity = findCol(["severity", "sev", "priority", "impact"], 3);
  const idxOccurrences = findCol(["occurrence", "count", "freq", "volume", "incidents"], 4);
  const idxDowntime = findCol(["downtime", "hours", "hrs", "duration", "handle"], 5);
  const idxCost = findCol(["cost", "rate", "usd", "hourly"], 6);

  const startRow = hasHeader ? 1 : 0;
  const rows: OpsTriageRow[] = [];

  for (let i = startRow; i < rawLines.length; i += 1) {
    const cols = splitCsvLine(rawLines[i]);
    if (cols.length < 2) {
      warnings.push(`Row ${i + 1} skipped (expected comma-separated columns).`);
      continue;
    }
    const category = (cols[idxCategory] || cols[1] || "").trim();
    if (!category) {
      warnings.push(`Row ${i + 1} skipped (missing category).`);
      continue;
    }
    const ticketId = (cols[idxTicket] || `ROW-${i + 1}`).trim();
    const asset = (cols[idxAsset] || "General Ops").trim();
    const severity = clampNumber(Number(cols[idxSeverity]), 1, 5, 3);
    const occurrences = clampNumber(Math.round(Number(cols[idxOccurrences])), 1, 10000, 1);
    const avgDowntimeHrs = clampNumber(Number(cols[idxDowntime]), 0.1, 240, 1.0);
    const hourlyCost = clampNumber(Number(cols[idxCost]), 10, 10000, 200);

    rows.push({
      ticketId,
      category,
      asset,
      severity,
      occurrences,
      avgDowntimeHrs,
      hourlyCost,
    });
  }

  if (rows.length === 0 && warnings.length === 0) {
    warnings.push("No valid incident rows parsed. Check that columns are comma-separated.");
  }
  return { rows, warnings };
}

function actionForOpsGroup(category: string, avgSeverity: number, totalOccurrences: number, topAsset: string): string {
  if (avgSeverity >= 4.2) {
    return `Schedule preventive root-cause inspection on ${topAsset} and add automated pre-failure alert for ${category}.`;
  }
  if (totalOccurrences >= 15) {
    return `Deploy standard auto-recovery runbook & checklist for ${category} to cut repeat manual touches.`;
  }
  return `Assign weekly trend review on ${topAsset} and track repeat ${category} incidents against SLA.`;
}

export function analyzeOpsTriage(
  rows: OpsTriageRow[],
  weights: OpsTriageWeights,
  warnings: string[] = [],
): OpsTriageAnalysis {
  if (rows.length === 0) {
    return {
      rows: [],
      groups: [],
      totalIncidents: 0,
      totalHours: 0,
      totalCost: 0,
      vitalFewCount: 0,
      vitalFewCostSharePct: 0,
      warnings,
    };
  }

  const byCategory = new Map<
    string,
    {
      ticketCount: number;
      totalOccurrences: number;
      severityWeightedSum: number;
      totalDowntimeHrs: number;
      estimatedCost: number;
      assetImpact: Map<string, number>;
    }
  >();

  for (const row of rows) {
    const entry = byCategory.get(row.category) ?? {
      ticketCount: 0,
      totalOccurrences: 0,
      severityWeightedSum: 0,
      totalDowntimeHrs: 0,
      estimatedCost: 0,
      assetImpact: new Map<string, number>(),
    };
    const rowHours = row.occurrences * row.avgDowntimeHrs;
    const rowCost = rowHours * row.hourlyCost;
    entry.ticketCount += 1;
    entry.totalOccurrences += row.occurrences;
    entry.severityWeightedSum += row.severity * row.occurrences;
    entry.totalDowntimeHrs += rowHours;
    entry.estimatedCost += rowCost;
    entry.assetImpact.set(row.asset, (entry.assetImpact.get(row.asset) ?? 0) + rowCost);
    byCategory.set(row.category, entry);
  }

  const rawGroups = Array.from(byCategory.entries()).map(([category, agg]) => {
    const avgSeverity = agg.severityWeightedSum / Math.max(1, agg.totalOccurrences);
    let topAsset = "Primary queue";
    let topAssetCost = -1;
    for (const [asset, cost] of agg.assetImpact.entries()) {
      if (cost > topAssetCost) {
        topAsset = asset;
        topAssetCost = cost;
      }
    }
    return {
      category,
      ticketCount: agg.ticketCount,
      totalOccurrences: agg.totalOccurrences,
      avgSeverity: Number(avgSeverity.toFixed(1)),
      totalDowntimeHrs: Number(agg.totalDowntimeHrs.toFixed(1)),
      estimatedCost: Math.round(agg.estimatedCost),
      topAsset,
    };
  });

  const maxOccurrences = Math.max(1, ...rawGroups.map((g) => g.totalOccurrences));
  const maxCost = Math.max(1, ...rawGroups.map((g) => g.estimatedCost));
  const totalCost = rawGroups.reduce((sum, g) => sum + g.estimatedCost, 0);
  const totalHours = Number(rawGroups.reduce((sum, g) => sum + g.totalDowntimeHrs, 0).toFixed(1));
  const totalIncidents = rawGroups.reduce((sum, g) => sum + g.totalOccurrences, 0);

  const wSev = Math.max(0, weights.severityWeight);
  const wFreq = Math.max(0, weights.frequencyWeight);
  const wCost = Math.max(0, weights.costWeight);
  const wTotal = Math.max(1, wSev + wFreq + wCost);

  const scored = rawGroups
    .map((g) => {
      const sevNorm = (g.avgSeverity / 5) * 100;
      const freqNorm = (g.totalOccurrences / maxOccurrences) * 100;
      const costNorm = (g.estimatedCost / maxCost) * 100;
      const priorityScore = Math.round((sevNorm * wSev + freqNorm * wFreq + costNorm * wCost) / wTotal);
      return {
        ...g,
        priorityScore,
        costSharePct: totalCost > 0 ? Number(((g.estimatedCost / totalCost) * 100).toFixed(1)) : 0,
      };
    })
    .sort((a, b) => b.priorityScore - a.priorityScore || b.estimatedCost - a.estimatedCost);

  let cumulativeCost = 0;
  let vitalFewCount = 0;
  let vitalFewCost = 0;

  const groups: OpsTriageGroup[] = scored.map((g, index) => {
    const prevPct = totalCost > 0 ? (cumulativeCost / totalCost) * 100 : 0;
    cumulativeCost += g.estimatedCost;
    const cumulativeCostSharePct = totalCost > 0 ? Number(((cumulativeCost / totalCost) * 100).toFixed(1)) : 0;
    const isVitalFew = index === 0 || prevPct < 80;
    if (isVitalFew) {
      vitalFewCount += 1;
      vitalFewCost += g.estimatedCost;
    }
    return {
      ...g,
      cumulativeCostSharePct,
      paretoTier: isVitalFew ? "Vital Few (Top 80%)" : "Long Tail",
      recommendedAction: actionForOpsGroup(g.category, g.avgSeverity, g.totalOccurrences, g.topAsset),
    };
  });

  const vitalFewCostSharePct = totalCost > 0 ? Number(((vitalFewCost / totalCost) * 100).toFixed(1)) : 0;

  return {
    rows,
    groups,
    totalIncidents,
    totalHours,
    totalCost,
    vitalFewCount,
    vitalFewCostSharePct,
    warnings,
  };
}

export function buildOpsTriageReportText(analysis: OpsTriageAnalysis, title: string): string {
  const lines = [
    `# ${title} — Triage Action Plan`,
    `Total incidents: ${analysis.totalIncidents} | Total downtime: ${analysis.totalHours} hrs | Est. impact: $${analysis.totalCost.toLocaleString("en-US")}`,
    `Vital Few focus: top ${analysis.vitalFewCount} failure categories account for ${analysis.vitalFewCostSharePct}% of cost impact.`,
    "",
    "## Ranked Priority Queue",
    ...analysis.groups.map(
      (g, idx) =>
        `${idx + 1}. ${g.category} (Score ${g.priorityScore}/100 · ${g.paretoTier}) — ${g.totalOccurrences} incidents, ${g.totalDowntimeHrs} hrs, $${g.estimatedCost.toLocaleString("en-US")} (${g.costSharePct}% share). Action: ${g.recommendedAction}`,
    ),
  ];
  return lines.join("\n");
}

// ============================================================================
// TEMPLATE 2: WORKFLOW AUDIT CHECKER (Compliance / Eligibility / Underwriting)
// ============================================================================

export type AuditPolicyRules = {
  maxExposureRatioPct: number; // e.g., 85
  requireSupportingDocs: boolean;
  maxOpenDays: number; // e.g., 14
  dualSignoffThresholdUsd: number; // e.g., 25000
  requireIdentityMatch: boolean;
};

export type AuditCaseInput = {
  id: string;
  applicant: string;
  caseType: string;
  exposureAmountUsd: number;
  policyLimitUsd: number;
  daysOpen: number;
  docsComplete: boolean;
  identityVerified: boolean;
  hasDualSignoff: boolean;
  notes: string;
};

export type AuditRuleCheck = {
  ruleId: string;
  label: string;
  passed: boolean;
  severity: "hard" | "soft";
  detail: string;
};

export type AuditCaseEvaluation = {
  caseInput: AuditCaseInput;
  decision: "PASS" | "FLAG" | "OVERRIDE_APPROVED";
  exposureRatioPct: number;
  checks: AuditRuleCheck[];
  failedCount: number;
  overrideNote: string | null;
  summaryLine: string;
};

export const DEFAULT_AUDIT_RULES: AuditPolicyRules = {
  maxExposureRatioPct: 85,
  requireSupportingDocs: true,
  maxOpenDays: 14,
  dualSignoffThresholdUsd: 25000,
  requireIdentityMatch: true,
};

export const SAMPLE_AUDIT_CASES: AuditCaseInput[] = [
  {
    id: "AUD-204",
    applicant: "Harborview Cold Storage LLC",
    caseType: "Commercial Property Endorsement",
    exposureAmountUsd: 18500,
    policyLimitUsd: 25000,
    daysOpen: 5,
    docsComplete: true,
    identityVerified: true,
    hasDualSignoff: false,
    notes: "Standard refrigeration equipment rider with inspection certificate attached.",
  },
  {
    id: "AUD-209",
    applicant: "Northstar Urgent Care Group",
    caseType: "Credentialing & Malpractice Renewal",
    exposureAmountUsd: 42000,
    policyLimitUsd: 45000,
    daysOpen: 11,
    docsComplete: true,
    identityVerified: true,
    hasDualSignoff: false,
    notes: "High utilization ratio and above dual-signoff threshold awaiting senior review.",
  },
  {
    id: "AUD-215",
    applicant: "Cedar Ridge Household #882",
    caseType: "Emergency Housing Relief Eligibility",
    exposureAmountUsd: 9400,
    policyLimitUsd: 15000,
    daysOpen: 19,
    docsComplete: false,
    identityVerified: true,
    hasDualSignoff: false,
    notes: "Missing secondary lease verification; SLA window exceeded during regional surge.",
  },
  {
    id: "AUD-221",
    applicant: "Summit Fleet Services Inc.",
    caseType: "Vendor Compliance Exception",
    exposureAmountUsd: 31000,
    policyLimitUsd: 50000,
    daysOpen: 6,
    docsComplete: true,
    identityVerified: true,
    hasDualSignoff: true,
    notes: "Dual underwriter sign-off logged; COI and W-9 verified.",
  },
  {
    id: "AUD-228",
    applicant: "Oakline Specialty Pharmacy",
    caseType: "Prior-Auth Audit Escalation",
    exposureAmountUsd: 27800,
    policyLimitUsd: 30000,
    daysOpen: 16,
    docsComplete: true,
    identityVerified: false,
    hasDualSignoff: false,
    notes: "EIN registry address differs from billing entity; requires manual identity check.",
  },
];

export function evaluateAuditCase(
  caseInput: AuditCaseInput,
  rules: AuditPolicyRules,
  overrideNote?: string | null,
): AuditCaseEvaluation {
  const safeLimit = Math.max(1, caseInput.policyLimitUsd);
  const exposureRatioPct = Number(((caseInput.exposureAmountUsd / safeLimit) * 100).toFixed(1));

  const checks: AuditRuleCheck[] = [
    {
      ruleId: "exposure_ratio",
      label: `Exposure ratio <= ${rules.maxExposureRatioPct}%`,
      passed: exposureRatioPct <= rules.maxExposureRatioPct,
      severity: "hard",
      detail: `${exposureRatioPct}% ($${caseInput.exposureAmountUsd.toLocaleString("en-US")} of $${safeLimit.toLocaleString("en-US")} limit)`,
    },
    {
      ruleId: "supporting_docs",
      label: "Primary supporting documentation verified",
      passed: !rules.requireSupportingDocs || caseInput.docsComplete,
      severity: "hard",
      detail: caseInput.docsComplete
        ? "Documentation bundle complete."
        : rules.requireSupportingDocs
          ? "Missing required supporting document."
          : "Rule relaxed in current workbench settings.",
    },
    {
      ruleId: "identity_match",
      label: "Applicant / entity identity match",
      passed: !rules.requireIdentityMatch || caseInput.identityVerified,
      severity: "hard",
      detail: caseInput.identityVerified
        ? "Entity registry & applicant identity matched."
        : rules.requireIdentityMatch
          ? "Identity or EIN mismatch detected."
          : "Identity match check currently disabled.",
    },
    {
      ruleId: "dual_signoff",
      label: `Dual approval over $${rules.dualSignoffThresholdUsd.toLocaleString("en-US")}`,
      passed: caseInput.exposureAmountUsd <= rules.dualSignoffThresholdUsd || caseInput.hasDualSignoff,
      severity: "hard",
      detail:
        caseInput.exposureAmountUsd <= rules.dualSignoffThresholdUsd
          ? "Below dual-approval threshold."
          : caseInput.hasDualSignoff
            ? "Secondary supervisor sign-off recorded."
            : `Exceeds $${rules.dualSignoffThresholdUsd.toLocaleString("en-US")} without secondary sign-off.`,
    },
    {
      ruleId: "sla_age",
      label: `Exception age <= ${rules.maxOpenDays} days`,
      passed: caseInput.daysOpen <= rules.maxOpenDays,
      severity: "soft",
      detail: `Open ${caseInput.daysOpen} day${caseInput.daysOpen === 1 ? "" : "s"} (policy SLA: ${rules.maxOpenDays} days).`,
    },
  ];

  const failedCount = checks.filter((c) => !c.passed).length;
  const trimmedOverride = overrideNote?.trim() || null;
  const decision: AuditCaseEvaluation["decision"] =
    failedCount === 0 ? "PASS" : trimmedOverride ? "OVERRIDE_APPROVED" : "FLAG";

  const summaryLine =
    decision === "PASS"
      ? "All configured policy guardrails satisfied — cleared for automated processing."
      : decision === "OVERRIDE_APPROVED"
        ? `Human-in-the-loop override recorded (${failedCount} guardrail exception${failedCount === 1 ? "" : "s"}): ${trimmedOverride}`
        : `${failedCount} policy guardrail${failedCount === 1 ? "" : "s"} triggered — routed to human audit queue.`;

  return {
    caseInput,
    decision,
    exposureRatioPct,
    checks,
    failedCount,
    overrideNote: trimmedOverride,
    summaryLine,
  };
}

export function buildAuditSummaryReportText(evaluations: AuditCaseEvaluation[], title: string): string {
  const passCount = evaluations.filter((e) => e.decision === "PASS").length;
  const flagCount = evaluations.filter((e) => e.decision === "FLAG").length;
  const overrideCount = evaluations.filter((e) => e.decision === "OVERRIDE_APPROVED").length;
  return [
    `# ${title} — Policy Audit Summary`,
    `Cases audited: ${evaluations.length} | Pass: ${passCount} | Flagged: ${flagCount} | Overridden: ${overrideCount}`,
    "",
    ...evaluations.map(
      (ev) =>
        `- [${ev.decision}] ${ev.caseInput.id} (${ev.caseInput.applicant} — ${ev.caseInput.caseType}): ${ev.summaryLine}`,
    ),
  ].join("\n");
}

// ============================================================================
// TEMPLATE 3: RISK REVIEW AUDITOR (Fraud / Risk / QA / Analytics)
// ============================================================================

export type RiskEvent = {
  id: string;
  timestamp: string;
  channel: string;
  entity: string;
  amountUsd: number;
  riskScore: number; // 0..100
  signals: string[];
  groundTruth: "confirmed_risk" | "benign";
  summary: string;
};

export type RiskThresholdConfig = {
  escalateThreshold: number; // >= auto-escalate / block
  reviewThreshold: number; // >= manual review
  highValueFloorUsd: number; // transactions >= floor with score >= reviewThreshold - 10 enter review
};

export type RiskOverride = {
  decision: "approve" | "escalate";
  note: string;
};

export type EvaluatedRiskEvent = RiskEvent & {
  systemAction: "auto_escalate" | "manual_review" | "auto_clear";
  effectiveAction: "auto_escalate" | "manual_review" | "auto_clear";
  override: RiskOverride | null;
};

export type RiskQueueEvaluation = {
  items: EvaluatedRiskEvent[];
  escalatedCount: number;
  manualReviewCount: number;
  autoClearedCount: number;
  overrideCount: number;
  precisionPct: number;
  recallPct: number;
  falsePositiveCount: number;
  falseNegativeCount: number;
  estimatedReviewMinutes: number;
  preventedLossUsd: number;
  falseDeclineUsd: number;
};

export const DEFAULT_RISK_THRESHOLDS: RiskThresholdConfig = {
  escalateThreshold: 80,
  reviewThreshold: 55,
  highValueFloorUsd: 3500,
};

export const SAMPLE_RISK_EVENTS: RiskEvent[] = [
  {
    id: "RSK-901",
    timestamp: "09:12 UTC",
    channel: "ACH Payout",
    entity: "Apex Logistics Vendor #44",
    amountUsd: 6400,
    riskScore: 92,
    signals: ["bank_change_24h", "new_device", "velocity_spike"],
    groundTruth: "confirmed_risk",
    summary: "Payout account swapped 3 hours before $6.4k transfer from unseen device.",
  },
  {
    id: "RSK-902",
    timestamp: "09:27 UTC",
    channel: "Card Present",
    entity: "Midwest Medical Supply",
    amountUsd: 1280,
    riskScore: 34,
    signals: ["slightly_above_avg_ticket"],
    groundTruth: "benign",
    summary: "Recurring B2B supply restock within normal quarterly volume.",
  },
  {
    id: "RSK-903",
    timestamp: "09:44 UTC",
    channel: "Card Not Present",
    entity: "Brightline Electronics",
    amountUsd: 2950,
    riskScore: 86,
    signals: ["geo_mismatch", "expedited_shipping", "avs_partial"],
    groundTruth: "confirmed_risk",
    summary: "Billing ZIP mismatch + overnight pickup request on newly created account.",
  },
  {
    id: "RSK-904",
    timestamp: "10:03 UTC",
    channel: "Wire Request",
    entity: "Crestview Property Mgmt",
    amountUsd: 8900,
    riskScore: 68,
    signals: ["high_value_ticket", "new_beneficiary"],
    groundTruth: "benign",
    summary: "First payment to newly onboarded roofing contractor; invoice matches PO.",
  },
  {
    id: "RSK-905",
    timestamp: "10:19 UTC",
    channel: "Account Takeover",
    entity: "Member Portal #7714",
    amountUsd: 1850,
    riskScore: 83,
    signals: ["credential_stuffing_ip", "mfa_reset_attempt"],
    groundTruth: "confirmed_risk",
    summary: "Six failed logins followed by MFA disable attempt and gift-card checkout.",
  },
  {
    id: "RSK-906",
    timestamp: "10:36 UTC",
    channel: "Card Not Present",
    entity: "Redwood Outdoor Gear",
    amountUsd: 740,
    riskScore: 61,
    signals: ["vpn_exit_node", "new_device"],
    groundTruth: "benign",
    summary: "Corporate traveler ordering equipment over company VPN.",
  },
  {
    id: "RSK-907",
    timestamp: "10:51 UTC",
    channel: "Refund Abuse",
    entity: "Order Batch #4182",
    amountUsd: 1490,
    riskScore: 76,
    signals: ["repeat_item_not_received", "linked_address_cluster"],
    groundTruth: "confirmed_risk",
    summary: "Third high-value non-delivery refund across linked household accounts.",
  },
  {
    id: "RSK-908",
    timestamp: "11:08 UTC",
    channel: "Card Not Present",
    entity: "Civic Event Ticketing",
    amountUsd: 4200,
    riskScore: 52,
    signals: ["high_value_ticket", "group_purchase"],
    groundTruth: "benign",
    summary: "Annual regional conference pass bundle purchased by verified coordinator.",
  },
  {
    id: "RSK-909",
    timestamp: "11:22 UTC",
    channel: "Promo Abuse",
    entity: "Signup Cluster #19",
    amountUsd: 960,
    riskScore: 72,
    signals: ["disposable_email_domain", "device_fingerprint_reuse"],
    groundTruth: "confirmed_risk",
    summary: "Eight referral credits redeemed from the same browser fingerprint.",
  },
  {
    id: "RSK-910",
    timestamp: "11:40 UTC",
    channel: "Invoice Pay",
    entity: "Valley Dental Associates",
    amountUsd: 5100,
    riskScore: 44,
    signals: ["high_value_ticket"],
    groundTruth: "benign",
    summary: "Established clinic paying quarterly lab invoice on schedule.",
  },
  {
    id: "RSK-911",
    timestamp: "11:55 UTC",
    channel: "ACH Payout",
    entity: "QuickShip Subcontractor",
    amountUsd: 3800,
    riskScore: 64,
    signals: ["after_hours_submit", "velocity_spike"],
    groundTruth: "confirmed_risk",
    summary: "Duplicate milestone payout submitted twice within 11 minutes.",
  },
  {
    id: "RSK-912",
    timestamp: "12:14 UTC",
    channel: "Card Not Present",
    entity: "Greenfield Hardware Co.",
    amountUsd: 620,
    riskScore: 28,
    signals: ["first_time_sku"],
    groundTruth: "benign",
    summary: "Long-tenured account ordering a new SKU category to primary warehouse.",
  },
];

export function evaluateRiskQueue(
  events: RiskEvent[],
  config: RiskThresholdConfig,
  overrides: Record<string, RiskOverride> = {},
): RiskQueueEvaluation {
  const escalateAt = clampNumber(config.escalateThreshold, 40, 99, 80);
  const reviewAt = clampNumber(Math.min(config.reviewThreshold, escalateAt - 5), 10, escalateAt - 5, 55);
  const floor = clampNumber(config.highValueFloorUsd, 500, 25000, 3500);

  const items: EvaluatedRiskEvent[] = events.map((event) => {
    let systemAction: EvaluatedRiskEvent["systemAction"] = "auto_clear";
    if (event.riskScore >= escalateAt) {
      systemAction = "auto_escalate";
    } else if (
      event.riskScore >= reviewAt ||
      (event.amountUsd >= floor && event.riskScore >= Math.max(15, reviewAt - 10))
    ) {
      systemAction = "manual_review";
    }

    const override = overrides[event.id] ?? null;
    const effectiveAction: EvaluatedRiskEvent["effectiveAction"] = override
      ? override.decision === "escalate"
        ? "auto_escalate"
        : "auto_clear"
      : systemAction;

    return {
      ...event,
      systemAction,
      effectiveAction,
      override,
    };
  });

  let tp = 0;
  let fp = 0;
  let fn = 0;
  let preventedLossUsd = 0;
  let falseDeclineUsd = 0;

  for (const item of items) {
    const flagged = item.effectiveAction !== "auto_clear";
    if (flagged && item.groundTruth === "confirmed_risk") {
      tp += 1;
      preventedLossUsd += item.amountUsd;
    } else if (flagged && item.groundTruth === "benign") {
      fp += 1;
      if (item.effectiveAction === "auto_escalate") {
        falseDeclineUsd += item.amountUsd;
      }
    } else if (!flagged && item.groundTruth === "confirmed_risk") {
      fn += 1;
    }
  }

  const escalatedCount = items.filter((i) => i.effectiveAction === "auto_escalate").length;
  const manualReviewCount = items.filter((i) => i.effectiveAction === "manual_review").length;
  const autoClearedCount = items.filter((i) => i.effectiveAction === "auto_clear").length;
  const overrideCount = items.filter((i) => i.override !== null).length;

  const precisionPct = tp + fp > 0 ? Number(((tp / (tp + fp)) * 100).toFixed(1)) : 100;
  const recallPct = tp + fn > 0 ? Number(((tp / (tp + fn)) * 100).toFixed(1)) : 100;
  const estimatedReviewMinutes = manualReviewCount * 6;

  return {
    items,
    escalatedCount,
    manualReviewCount,
    autoClearedCount,
    overrideCount,
    precisionPct,
    recallPct,
    falsePositiveCount: fp,
    falseNegativeCount: fn,
    estimatedReviewMinutes,
    preventedLossUsd,
    falseDeclineUsd,
  };
}

// ============================================================================
// TEMPLATE 4: SCHEDULING WORKFLOW OPTIMIZER (Retail / Healthcare / Field Ops / HR)
// ============================================================================

export type ShiftSlot = {
  id: string;
  shiftLabel: string;
  window: string;
  requiredStaff: number;
  scheduledStaff: number;
  callOuts: number;
  hourlyRateUsd: number;
  roleMix: string;
};

export type SchedulingControls = {
  demandMultiplierPct: number; // 80..140
  overtimeCapHours: number; // 0..24 per shift
  floatPoolHeadcount: number; // 0..8 total float staff available across window
  shiftLengthHours: number; // default 8
};

export type OptimizedShiftSlot = ShiftSlot & {
  effectiveDemand: number;
  netScheduled: number;
  rawGap: number;
  floatAssigned: number;
  overtimeHoursUsed: number;
  overtimeEquivStaff: number;
  uncoveredGap: number;
  coveragePct: number;
  status: "covered" | "tight" | "critical";
  overtimeCostUsd: number;
  escalationNote: string;
};

export type SchedulingOptimizationResult = {
  shifts: OptimizedShiftSlot[];
  totalRequired: number;
  totalUncoveredGap: number;
  criticalShiftCount: number;
  totalFloatUsed: number;
  totalOvertimeHours: number;
  estimatedOvertimeCostUsd: number;
  overallCoveragePct: number;
  escalations: string[];
};

export const DEFAULT_SHIFT_SLOTS: ShiftSlot[] = [
  {
    id: "SHF-1",
    shiftLabel: "Mon AM Opening & Intake",
    window: "06:30–14:30",
    requiredStaff: 6,
    scheduledStaff: 6,
    callOuts: 1,
    hourlyRateUsd: 26,
    roleMix: "Lead + 4 Floor/Intake + 1 Tech",
  },
  {
    id: "SHF-2",
    shiftLabel: "Mon PM Peak Handover",
    window: "14:00–22:00",
    requiredStaff: 7,
    scheduledStaff: 7,
    callOuts: 0,
    hourlyRateUsd: 27,
    roleMix: "Lead + 5 Floor + 1 Inventory",
  },
  {
    id: "SHF-3",
    shiftLabel: "Wed AM Midweek Receiving",
    window: "07:00–15:00",
    requiredStaff: 6,
    scheduledStaff: 6,
    callOuts: 1,
    hourlyRateUsd: 25,
    roleMix: "Lead + 3 Receiving + 2 Floor",
  },
  {
    id: "SHF-4",
    shiftLabel: "Thu PM Extended Hours",
    window: "14:30–22:30",
    requiredStaff: 8,
    scheduledStaff: 7,
    callOuts: 1,
    hourlyRateUsd: 28,
    roleMix: "Lead + 5 Floor + 2 Specialists",
  },
  {
    id: "SHF-5",
    shiftLabel: "Fri PM Rush & Closing",
    window: "14:30–22:30",
    requiredStaff: 9,
    scheduledStaff: 8,
    callOuts: 2,
    hourlyRateUsd: 29,
    roleMix: "2 Leads + 5 Floor + 2 Checkout",
  },
  {
    id: "SHF-6",
    shiftLabel: "Sat AM Weekend Surge",
    window: "08:00–16:00",
    requiredStaff: 8,
    scheduledStaff: 8,
    callOuts: 1,
    hourlyRateUsd: 30,
    roleMix: "Lead + 5 Floor + 2 Float Support",
  },
];

export const DEFAULT_SCHEDULING_CONTROLS: SchedulingControls = {
  demandMultiplierPct: 100,
  overtimeCapHours: 8,
  floatPoolHeadcount: 3,
  shiftLengthHours: 8,
};

export function optimizeShiftSchedule(
  slots: ShiftSlot[],
  controls: SchedulingControls,
): SchedulingOptimizationResult {
  const demandPct = clampNumber(controls.demandMultiplierPct, 75, 150, 100);
  const otCap = clampNumber(controls.overtimeCapHours, 0, 32, 8);
  const shiftHours = clampNumber(controls.shiftLengthHours, 4, 12, 8);
  let floatRemaining = Math.max(0, Math.round(controls.floatPoolHeadcount));

  // Prioritize allocating float staff to the largest raw gaps first.
  const preliminary = slots.map((slot) => {
    const effectiveDemand = Math.max(1, Math.ceil((slot.requiredStaff * demandPct) / 100));
    const netScheduled = Math.max(0, slot.scheduledStaff - Math.max(0, slot.callOuts));
    const rawGap = Math.max(0, effectiveDemand - netScheduled);
    return { slot, effectiveDemand, netScheduled, rawGap };
  });

  const floatAllocation = new Map<string, number>();
  const gapOrder = [...preliminary].sort((a, b) => b.rawGap - a.rawGap || b.effectiveDemand - a.effectiveDemand);
  for (const item of gapOrder) {
    if (item.rawGap <= 0 || floatRemaining <= 0) continue;
    const assigned = Math.min(item.rawGap, floatRemaining);
    floatAllocation.set(item.slot.id, assigned);
    floatRemaining -= assigned;
  }

  const escalations: string[] = [];
  const shifts: OptimizedShiftSlot[] = preliminary.map(({ slot, effectiveDemand, netScheduled, rawGap }) => {
    const floatAssigned = floatAllocation.get(slot.id) ?? 0;
    const gapAfterFloat = Math.max(0, rawGap - floatAssigned);
    const neededOtHours = gapAfterFloat * shiftHours;
    const overtimeHoursUsed = Math.min(neededOtHours, otCap);
    const overtimeEquivStaff = Number((overtimeHoursUsed / shiftHours).toFixed(2));
    const uncoveredGap = Number(Math.max(0, gapAfterFloat - overtimeEquivStaff).toFixed(2));
    const coveredStaff = Math.min(effectiveDemand, netScheduled + floatAssigned + overtimeEquivStaff);
    const coveragePct = Math.round((coveredStaff / Math.max(1, effectiveDemand)) * 100);
    const overtimeCostUsd = Math.round(overtimeHoursUsed * slot.hourlyRateUsd * 1.5);

    let status: OptimizedShiftSlot["status"] = "covered";
    let escalationNote = "Fully staffed within standard hours.";

    if (uncoveredGap >= 0.5) {
      status = "critical";
      escalationNote = `Alert regional on-call pool: ${uncoveredGap.toFixed(1)} FTE still uncovered after ${floatAssigned} float & ${overtimeHoursUsed}h OT cap.`;
      escalations.push(`${slot.shiftLabel} (${slot.window}): ${escalationNote}`);
    } else if (floatAssigned > 0 || overtimeHoursUsed > 0) {
      status = "tight";
      const parts: string[] = [];
      if (floatAssigned > 0) parts.push(`assign ${floatAssigned} float`);
      if (overtimeHoursUsed > 0) parts.push(`authorize ${overtimeHoursUsed}h OT ($${overtimeCostUsd})`);
      escalationNote = `Covered with contingency: ${parts.join(" + ")}.`;
      escalations.push(`${slot.shiftLabel} (${slot.window}): ${escalationNote}`);
    }

    return {
      ...slot,
      effectiveDemand,
      netScheduled,
      rawGap,
      floatAssigned,
      overtimeHoursUsed,
      overtimeEquivStaff,
      uncoveredGap,
      coveragePct,
      status,
      overtimeCostUsd,
      escalationNote,
    };
  });

  const totalRequired = shifts.reduce((s, x) => s + x.effectiveDemand, 0);
  const totalUncoveredGap = Number(shifts.reduce((s, x) => s + x.uncoveredGap, 0).toFixed(1));
  const criticalShiftCount = shifts.filter((x) => x.status === "critical").length;
  const totalFloatUsed = shifts.reduce((s, x) => s + x.floatAssigned, 0);
  const totalOvertimeHours = Number(shifts.reduce((s, x) => s + x.overtimeHoursUsed, 0).toFixed(1));
  const estimatedOvertimeCostUsd = shifts.reduce((s, x) => s + x.overtimeCostUsd, 0);
  const overallCoveragePct =
    totalRequired > 0
      ? Math.max(0, Math.min(100, Math.round(((totalRequired - totalUncoveredGap) / totalRequired) * 100)))
      : 100;

  return {
    shifts,
    totalRequired,
    totalUncoveredGap,
    criticalShiftCount,
    totalFloatUsed,
    totalOvertimeHours,
    estimatedOvertimeCostUsd,
    overallCoveragePct,
    escalations,
  };
}
