"use client";

import React, { useId, useMemo, useState, type ChangeEvent } from "react";
import { BRAND_NAME } from "@/lib/site";
import {
  DEFAULT_AUDIT_RULES,
  DEFAULT_OPS_TRIAGE_CSV,
  DEFAULT_RISK_THRESHOLDS,
  DEFAULT_SCHEDULING_CONTROLS,
  DEFAULT_SHIFT_SLOTS,
  PROOF_TOOL_TEMPLATE_LIST,
  PROOF_TOOL_TEMPLATES,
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
  type AuditCaseInput,
  type AuditPolicyRules,
  type ProofToolTemplateId,
  type RiskOverride,
  type RiskThresholdConfig,
  type SchedulingControls,
  type ShiftSlot,
} from "@/components/proof/proof-tool-templates";
import styles from "./interactive-proof-tool.module.css";

export type InteractiveProofToolProps = {
  templateId: ProofToolTemplateId;
  title?: string;
  scenarioNote?: string;
  customSampleCsv?: string | null;
  ownerName?: string;
  ownerRole?: string;
  /** Marks sample/demo surfaces (e.g. /u/demo) so they never read as a real learner's custom-built claim. */
  isDemo?: boolean;
  /** When true (e.g., on /u/demo), shows tabs to try all 4 interactive tool templates. */
  allowTemplateSwitch?: boolean;
  /** Visual surface: "remap" (light Proof Site) or "dark" (legacy profile shell). */
  theme?: "remap" | "dark";
  /** Wrap inside a narrow Remap section container when rendered standalone inside ProofSitePage. */
  contained?: boolean;
  testId?: string;
};

function downloadJsonFile(filename: string, payload: unknown) {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  return false;
}

// ----------------------------------------------------------------------------
// 1. Ops Triage Analyzer Panel
// ----------------------------------------------------------------------------
function OpsTriagePanel({
  toolTitle,
  initialCsv,
  onStatus,
}: {
  toolTitle: string;
  initialCsv?: string | null;
  onStatus: (msg: string) => void;
}) {
  const uid = useId();
  const [csvText, setCsvText] = useState<string>(initialCsv?.trim() || DEFAULT_OPS_TRIAGE_CSV);
  const [showCsvEditor, setShowCsvEditor] = useState<boolean>(false);
  const [severityWeight, setSeverityWeight] = useState<number>(5);
  const [frequencyWeight, setFrequencyWeight] = useState<number>(3);
  const [costWeight, setCostWeight] = useState<number>(7);

  const analysis = useMemo(() => {
    const parsed = parseOpsTriageCsv(csvText);
    return analyzeOpsTriage(parsed.rows, { severityWeight, frequencyWeight, costWeight }, parsed.warnings);
  }, [csvText, severityWeight, frequencyWeight, costWeight]);

  const maxCost = useMemo(
    () => Math.max(1, ...analysis.groups.map((g) => g.estimatedCost)),
    [analysis.groups],
  );

  function handleCsvFileUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCsvText(reader.result.slice(0, 15000));
        setShowCsvEditor(true);
        onStatus(`Loaded ${file.name} (${file.size.toLocaleString("en-US")} bytes).`);
      }
    };
    reader.readAsText(file);
  }

  async function handleCopyPlan() {
    const text = buildOpsTriageReportText(analysis, toolTitle);
    const copied = await copyTextToClipboard(text);
    onStatus(copied ? "Copied ranked triage action plan to clipboard." : "Action plan ready — use Download JSON to save.");
  }

  function handleExportJson() {
    downloadJsonFile("ops-triage-action-plan.json", {
      tool: "ops-triage-analyzer",
      title: toolTitle,
      weights: { severityWeight, frequencyWeight, costWeight },
      summary: {
        totalIncidents: analysis.totalIncidents,
        totalHours: analysis.totalHours,
        totalCostUsd: analysis.totalCost,
        vitalFewCount: analysis.vitalFewCount,
        vitalFewCostSharePct: analysis.vitalFewCostSharePct,
      },
      rankedGroups: analysis.groups,
    });
    onStatus("Downloaded ops-triage-action-plan.json.");
  }

  return (
    <>
      <div className={styles.kpiGrid} aria-live="polite" data-testid="ops-triage-kpis">
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Total Incidents</span>
          <span className={styles.kpiValue} data-testid="ops-total-incidents">
            {analysis.totalIncidents}
          </span>
          <span className={styles.kpiHint}>{analysis.groups.length} failure categories</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Downtime Hours</span>
          <span className={styles.kpiValue} data-testid="ops-total-hours">
            {analysis.totalHours}h
          </span>
          <span className={styles.kpiHint}>Across {analysis.rows.length} log entries</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Est. Cost Impact</span>
          <span className={styles.kpiValue} data-testid="ops-total-cost">
            ${analysis.totalCost.toLocaleString("en-US")}
          </span>
          <span className={styles.kpiHint}>Hours x hourly cost rate</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Pareto Vital Few</span>
          <span className={styles.kpiValue} data-testid="ops-vital-few">
            {analysis.vitalFewCount} of {analysis.groups.length}
          </span>
          <span className={styles.kpiHint}>{analysis.vitalFewCostSharePct}% of total cost impact</span>
        </div>
      </div>

      <div className={styles.controlsPanel}>
        <div className={styles.controlsHeader}>
          <h3 className={styles.sectionHeading}>1. Load Dataset &amp; Adjust Priority Weights</h3>
          <div className={styles.buttonRow}>
            <button
              type="button"
              className={styles.btn}
              onClick={() => {
                setCsvText(DEFAULT_OPS_TRIAGE_CSV);
                onStatus("Loaded Facility & Maintenance sample CSV (12 rows).");
              }}
              data-testid="ops-load-maintenance"
            >
              Maintenance CSV
            </button>
            <button
              type="button"
              className={styles.btn}
              onClick={() => {
                setCsvText(SUPPORT_OPS_TRIAGE_CSV);
                onStatus("Loaded Support Escalation sample CSV (8 rows).");
              }}
              data-testid="ops-load-support"
            >
              Support Ops CSV
            </button>
            <label className={`${styles.btn} ${styles.fileLabel}`}>
              Upload CSV
              <input
                type="file"
                accept=".csv,text/csv,text/plain"
                className={styles.hiddenFile}
                onChange={handleCsvFileUpload}
              />
            </label>
            <button
              type="button"
              className={styles.btn}
              onClick={() => setShowCsvEditor((prev) => !prev)}
              data-testid="ops-toggle-csv"
            >
              {showCsvEditor ? "Hide CSV Editor" : "Paste / Edit CSV"}
            </button>
          </div>
        </div>

        <div className={styles.sliderGrid}>
          <div className={styles.field}>
            <div className={styles.fieldHeader}>
              <label htmlFor={`${uid}-sev`} className={styles.fieldLabel}>
                Severity Weight
              </label>
              <span className={styles.fieldValue}>{severityWeight} / 10</span>
            </div>
            <input
              id={`${uid}-sev`}
              type="range"
              min={1}
              max={10}
              value={severityWeight}
              onChange={(e) => setSeverityWeight(Number(e.target.value))}
              className={styles.rangeInput}
              data-testid="ops-weight-severity"
            />
          </div>
          <div className={styles.field}>
            <div className={styles.fieldHeader}>
              <label htmlFor={`${uid}-freq`} className={styles.fieldLabel}>
                Frequency Weight
              </label>
              <span className={styles.fieldValue}>{frequencyWeight} / 10</span>
            </div>
            <input
              id={`${uid}-freq`}
              type="range"
              min={1}
              max={10}
              value={frequencyWeight}
              onChange={(e) => setFrequencyWeight(Number(e.target.value))}
              className={styles.rangeInput}
              data-testid="ops-weight-frequency"
            />
          </div>
          <div className={styles.field}>
            <div className={styles.fieldHeader}>
              <label htmlFor={`${uid}-cost`} className={styles.fieldLabel}>
                Cost Impact Weight
              </label>
              <span className={styles.fieldValue}>{costWeight} / 10</span>
            </div>
            <input
              id={`${uid}-cost`}
              type="range"
              min={1}
              max={10}
              value={costWeight}
              onChange={(e) => setCostWeight(Number(e.target.value))}
              className={styles.rangeInput}
              data-testid="ops-weight-cost"
            />
          </div>
        </div>

        {showCsvEditor ? (
          <div className={styles.field}>
            <label htmlFor={`${uid}-csv`} className={styles.fieldLabel}>
              Raw CSV Input (ticket_id, category, asset_or_team, severity, occurrences, avg_downtime_hrs, hourly_cost)
            </label>
            <textarea
              id={`${uid}-csv`}
              rows={6}
              className={styles.textareaInput}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              data-testid="ops-csv-textarea"
            />
          </div>
        ) : null}

        {analysis.warnings.length > 0 ? (
          <p className={styles.warningBox} role="status">
            {analysis.warnings[0]}
          </p>
        ) : null}
      </div>

      <div className={styles.field}>
        <h3 className={styles.sectionHeading}>2. Cost &amp; Downtime Impact by Category (Pareto)</h3>
        <div className={styles.barList} data-testid="ops-pareto-bars">
          {analysis.groups.map((group) => {
            const pct = Math.max(4, Math.round((group.estimatedCost / maxCost) * 100));
            return (
              <div key={group.category} className={styles.barItem}>
                <div className={styles.barMeta}>
                  <span className={styles.barTitle}>
                    {group.category}{" "}
                    <span
                      className={`${styles.pill} ${
                        group.paretoTier.startsWith("Vital") ? styles.pillGreen : styles.pillNeutral
                      }`}
                    >
                      {group.paretoTier.startsWith("Vital") ? "Vital Few" : "Long Tail"}
                    </span>
                  </span>
                  <span className={styles.barNums}>
                    ${group.estimatedCost.toLocaleString("en-US")} ({group.costSharePct}%) · {group.totalDowntimeHrs}h · Score {group.priorityScore}
                  </span>
                </div>
                <div className={styles.barTrack} aria-hidden="true">
                  <div
                    className={`${styles.barFill} ${group.avgSeverity >= 4.5 ? styles.barFillWarn : ""}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className={styles.field}>
        <div className={styles.tableHeaderRow}>
          <h3 className={styles.sectionHeading}>3. Ranked Triage Priority Queue</h3>
          <span className={styles.tableSwipeHint} data-testid="table-swipe-hint">
            Swipe to see scores &amp; recs →
          </span>
        </div>
        <div className={styles.tableScroll}>
          <table className={styles.table} data-testid="ops-triage-table">
            <thead>
              <tr>
                <th>Rank</th>
                <th>Category</th>
                <th>Incidents</th>
                <th>Avg Sev</th>
                <th>Downtime</th>
                <th>Est. Cost</th>
                <th>Score</th>
                <th>Recommended Action</th>
              </tr>
            </thead>
            <tbody>
              {analysis.groups.map((group, index) => (
                <tr key={group.category}>
                  <td className={styles.numCell}>#{index + 1}</td>
                  <td>
                    <strong>{group.category}</strong>
                    <div className={styles.kpiHint}>Top asset: {group.topAsset}</div>
                  </td>
                  <td className={styles.numCell}>{group.totalOccurrences}</td>
                  <td className={styles.numCell}>{group.avgSeverity}/5</td>
                  <td className={styles.numCell}>{group.totalDowntimeHrs}h</td>
                  <td className={styles.numCell}>${group.estimatedCost.toLocaleString("en-US")}</td>
                  <td className={styles.numCell}>
                    <span className={`${styles.pill} ${group.priorityScore >= 70 ? styles.pillWarn : styles.pillGreen}`}>
                      {group.priorityScore}
                    </span>
                  </td>
                  <td>{group.recommendedAction}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className={styles.footerBar}>
        <p className={styles.footerHint}>Runs 100% locally in your browser — no CSV data leaves this page.</p>
        <div className={styles.buttonRow}>
          <button type="button" className={styles.btn} onClick={handleCopyPlan} data-testid="proof-tool-copy-report">
            Copy Action Plan
          </button>
          <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={handleExportJson} data-testid="proof-tool-export-json">
            Download JSON
          </button>
        </div>
      </div>
    </>
  );
}

// ----------------------------------------------------------------------------
// 2. Workflow Audit Checker Panel
// ----------------------------------------------------------------------------
function WorkflowAuditPanel({
  toolTitle,
  onStatus,
}: {
  toolTitle: string;
  onStatus: (msg: string) => void;
}) {
  const uid = useId();
  const [rules, setRules] = useState<AuditPolicyRules>(DEFAULT_AUDIT_RULES);
  const [selectedCaseId, setSelectedCaseId] = useState<string>(SAMPLE_AUDIT_CASES[1].id);
  const [customCase, setCustomCase] = useState<AuditCaseInput>({
    id: "AUD-CUSTOM",
    applicant: "Riverbend Clinic Network",
    caseType: "Custom Policy Check",
    exposureAmountUsd: 29500,
    policyLimitUsd: 35000,
    daysOpen: 9,
    docsComplete: true,
    identityVerified: true,
    hasDualSignoff: false,
    notes: "Custom scenario entered by visitor.",
  });
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [overrideDraft, setOverrideDraft] = useState<string>("");

  const activeCase = useMemo(() => {
    if (selectedCaseId === "CUSTOM") return customCase;
    return SAMPLE_AUDIT_CASES.find((c) => c.id === selectedCaseId) ?? SAMPLE_AUDIT_CASES[0];
  }, [selectedCaseId, customCase]);

  const allEvaluations = useMemo(() => {
    const cases = [...SAMPLE_AUDIT_CASES, customCase];
    return cases.map((c) => evaluateAuditCase(c, rules, overrides[c.id] ?? null));
  }, [customCase, rules, overrides]);

  const activeEvaluation = useMemo(
    () => evaluateAuditCase(activeCase, rules, overrides[activeCase.id] ?? null),
    [activeCase, rules, overrides],
  );

  const passCount = allEvaluations.filter((e) => e.decision === "PASS").length;
  const flagCount = allEvaluations.filter((e) => e.decision === "FLAG").length;
  const overrideCount = allEvaluations.filter((e) => e.decision === "OVERRIDE_APPROVED").length;

  function applyOverride() {
    const reason = overrideDraft.trim() || "Supervisor exception approved with compensating evidence.";
    setOverrides((prev) => ({ ...prev, [activeCase.id]: reason }));
    setOverrideDraft("");
    onStatus(`Recorded human-in-the-loop override for ${activeCase.id}.`);
  }

  function clearOverride() {
    setOverrides((prev) => {
      const next = { ...prev };
      delete next[activeCase.id];
      return next;
    });
    onStatus(`Cleared override for ${activeCase.id}.`);
  }

  async function handleCopySummary() {
    const text = buildAuditSummaryReportText(allEvaluations, toolTitle);
    const copied = await copyTextToClipboard(text);
    onStatus(copied ? "Copied audit trail summary to clipboard." : "Audit summary ready — click Download JSON.");
  }

  function handleExportJson() {
    downloadJsonFile("policy-audit-summary.json", {
      tool: "workflow-audit-checker",
      title: toolTitle,
      rules,
      evaluations: allEvaluations,
    });
    onStatus("Downloaded policy-audit-summary.json.");
  }

  return (
    <>
      <div className={styles.kpiGrid} aria-live="polite">
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Active Decision</span>
          <span className={styles.kpiValue} data-testid="audit-active-decision">
            {activeEvaluation.decision === "OVERRIDE_APPROVED" ? "OVERRIDE" : activeEvaluation.decision}
          </span>
          <span className={styles.kpiHint}>{activeCase.id} · {activeEvaluation.exposureRatioPct}% exposure</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Batch Pass</span>
          <span className={styles.kpiValue}>{passCount}</span>
          <span className={styles.kpiHint}>of {allEvaluations.length} cases cleared</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Flagged Queue</span>
          <span className={styles.kpiValue}>{flagCount}</span>
          <span className={styles.kpiHint}>awaiting policy review</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Logged Overrides</span>
          <span className={styles.kpiValue}>{overrideCount}</span>
          <span className={styles.kpiHint}>human-in-the-loop audit trail</span>
        </div>
      </div>

      <div className={styles.controlsPanel}>
        <h3 className={styles.sectionHeading}>1. Configurable Policy Guardrails</h3>
        <div className={styles.sliderGrid}>
          <div className={styles.field}>
            <div className={styles.fieldHeader}>
              <label htmlFor={`${uid}-ratio`} className={styles.fieldLabel}>
                Max Exposure-to-Limit
              </label>
              <span className={styles.fieldValue}>{rules.maxExposureRatioPct}%</span>
            </div>
            <input
              id={`${uid}-ratio`}
              type="range"
              min={50}
              max={100}
              value={rules.maxExposureRatioPct}
              onChange={(e) => setRules((r) => ({ ...r, maxExposureRatioPct: Number(e.target.value) }))}
              className={styles.rangeInput}
              data-testid="audit-rule-ratio"
            />
          </div>
          <div className={styles.field}>
            <div className={styles.fieldHeader}>
              <label htmlFor={`${uid}-dual`} className={styles.fieldLabel}>
                Dual-Signoff Threshold
              </label>
              <span className={styles.fieldValue}>${rules.dualSignoffThresholdUsd.toLocaleString("en-US")}</span>
            </div>
            <input
              id={`${uid}-dual`}
              type="range"
              min={10000}
              max={50000}
              step={2500}
              value={rules.dualSignoffThresholdUsd}
              onChange={(e) => setRules((r) => ({ ...r, dualSignoffThresholdUsd: Number(e.target.value) }))}
              className={styles.rangeInput}
            />
          </div>
          <div className={styles.field}>
            <div className={styles.fieldHeader}>
              <label htmlFor={`${uid}-sla`} className={styles.fieldLabel}>
                Max SLA Age
              </label>
              <span className={styles.fieldValue}>{rules.maxOpenDays} days</span>
            </div>
            <input
              id={`${uid}-sla`}
              type="range"
              min={5}
              max={30}
              value={rules.maxOpenDays}
              onChange={(e) => setRules((r) => ({ ...r, maxOpenDays: Number(e.target.value) }))}
              className={styles.rangeInput}
            />
          </div>
        </div>
        <div className={styles.checkboxRow}>
          <label className={styles.checkboxLabel}>
            <input
              type="checkbox"
              checked={rules.requireSupportingDocs}
              onChange={(e) => setRules((r) => ({ ...r, requireSupportingDocs: e.target.checked }))}
            />
            Require primary supporting docs
          </label>
          <label className={styles.checkboxLabel}>
            <input
              type="checkbox"
              checked={rules.requireIdentityMatch}
              onChange={(e) => setRules((r) => ({ ...r, requireIdentityMatch: e.target.checked }))}
            />
            Require entity / identity match
          </label>
        </div>
      </div>

      <div className={styles.controlsPanel}>
        <div className={styles.controlsHeader}>
          <h3 className={styles.sectionHeading}>2. Select a Sample Case or Test Custom Inputs</h3>
        </div>
        <div className={styles.buttonRow}>
          {SAMPLE_AUDIT_CASES.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`${styles.btn} ${selectedCaseId === item.id ? styles.btnPrimary : ""}`}
              onClick={() => setSelectedCaseId(item.id)}
            >
              {item.id} · {item.applicant.split(" ")[0]}
            </button>
          ))}
          <button
            type="button"
            className={`${styles.btn} ${selectedCaseId === "CUSTOM" ? styles.btnPrimary : ""}`}
            onClick={() => setSelectedCaseId("CUSTOM")}
            data-testid="audit-custom-case-btn"
          >
            + Custom Case
          </button>
        </div>

        {selectedCaseId === "CUSTOM" ? (
          <div className={styles.sliderGrid}>
            <div className={styles.field}>
              <label htmlFor={`${uid}-cust-name`} className={styles.fieldLabel}>
                Applicant / Entity
              </label>
              <input
                id={`${uid}-cust-name`}
                className={styles.textInput}
                value={customCase.applicant}
                onChange={(e) => setCustomCase((c) => ({ ...c, applicant: e.target.value }))}
              />
            </div>
            <div className={styles.field}>
              <label htmlFor={`${uid}-cust-exp`} className={styles.fieldLabel}>
                Exposure Amount ($)
              </label>
              <input
                id={`${uid}-cust-exp`}
                type="number"
                min={0}
                step={500}
                className={styles.textInput}
                value={customCase.exposureAmountUsd}
                onChange={(e) => setCustomCase((c) => ({ ...c, exposureAmountUsd: Number(e.target.value) || 0 }))}
              />
            </div>
            <div className={styles.field}>
              <label htmlFor={`${uid}-cust-lim`} className={styles.fieldLabel}>
                Policy Limit ($)
              </label>
              <input
                id={`${uid}-cust-lim`}
                type="number"
                min={1000}
                step={1000}
                className={styles.textInput}
                value={customCase.policyLimitUsd}
                onChange={(e) => setCustomCase((c) => ({ ...c, policyLimitUsd: Math.max(1, Number(e.target.value) || 1) }))}
              />
            </div>
            <div className={styles.field}>
              <label htmlFor={`${uid}-cust-days`} className={styles.fieldLabel}>
                Days Open
              </label>
              <input
                id={`${uid}-cust-days`}
                type="number"
                min={0}
                max={90}
                className={styles.textInput}
                value={customCase.daysOpen}
                onChange={(e) => setCustomCase((c) => ({ ...c, daysOpen: Math.max(0, Number(e.target.value) || 0) }))}
              />
            </div>
            <div className={styles.checkboxRow}>
              <label className={styles.checkboxLabel}>
                <input
                  type="checkbox"
                  checked={customCase.docsComplete}
                  onChange={(e) => setCustomCase((c) => ({ ...c, docsComplete: e.target.checked }))}
                />
                Docs Complete
              </label>
              <label className={styles.checkboxLabel}>
                <input
                  type="checkbox"
                  checked={customCase.identityVerified}
                  onChange={(e) => setCustomCase((c) => ({ ...c, identityVerified: e.target.checked }))}
                />
                Identity Match
              </label>
              <label className={styles.checkboxLabel}>
                <input
                  type="checkbox"
                  checked={customCase.hasDualSignoff}
                  onChange={(e) => setCustomCase((c) => ({ ...c, hasDualSignoff: e.target.checked }))}
                />
                Dual Sign-Off
              </label>
            </div>
          </div>
        ) : (
          <p className={styles.kpiHint}>
            <strong>{activeCase.applicant}</strong> ({activeCase.caseType}) — {activeCase.notes}
          </p>
        )}
      </div>

      <div
        className={`${styles.decisionBanner} ${
          activeEvaluation.decision === "PASS"
            ? styles.decisionPass
            : activeEvaluation.decision === "OVERRIDE_APPROVED"
              ? styles.decisionOverride
              : styles.decisionFlag
        }`}
        data-testid="audit-decision-banner"
      >
        <div className={styles.headerTop}>
          <strong>
            {activeCase.id}: {activeCase.applicant}
          </strong>
          <span
            className={`${styles.pill} ${
              activeEvaluation.decision === "PASS"
                ? styles.pillGreen
                : activeEvaluation.decision === "OVERRIDE_APPROVED"
                  ? styles.pillWarn
                  : styles.pillDanger
            }`}
          >
            {activeEvaluation.decision === "OVERRIDE_APPROVED" ? "OVERRIDE APPROVED" : activeEvaluation.decision}
          </span>
        </div>
        <p className={styles.scenario}>{activeEvaluation.summaryLine}</p>
      </div>

      <ul className={styles.checkList} aria-label="Rule check audit trail">
        {activeEvaluation.checks.map((check) => (
          <li key={check.ruleId} className={styles.checkItem}>
            <div>
              <div className={styles.barTitle}>{check.label}</div>
              <div className={styles.kpiHint}>{check.detail}</div>
            </div>
            <span className={`${styles.pill} ${check.passed ? styles.pillGreen : styles.pillDanger}`}>
              {check.passed ? "PASS" : "FLAG"}
            </span>
          </li>
        ))}
      </ul>

      {activeEvaluation.failedCount > 0 ? (
        <div className={styles.controlsPanel}>
          <label htmlFor={`${uid}-override`} className={styles.fieldLabel}>
            Human-in-the-Loop Override Rationale
          </label>
          <div className={styles.buttonRow}>
            <input
              id={`${uid}-override`}
              className={styles.textInput}
              style={{ flex: "1 1 240px" }}
              placeholder="e.g. Secondary underwriter verified supplemental inspection certificate"
              value={overrideDraft}
              onChange={(e) => setOverrideDraft(e.target.value)}
              data-testid="audit-override-input"
            />
            <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={applyOverride} data-testid="audit-override-btn">
              Record Override
            </button>
            {activeEvaluation.overrideNote ? (
              <button type="button" className={styles.btn} onClick={clearOverride}>
                Clear Override
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className={styles.footerBar}>
        <p className={styles.footerHint}>Deterministic rule engine — every decision is reproducible and auditable.</p>
        <div className={styles.buttonRow}>
          <button type="button" className={styles.btn} onClick={handleCopySummary}>
            Copy Audit Summary
          </button>
          <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={handleExportJson}>
            Download JSON
          </button>
        </div>
      </div>
    </>
  );
}

// ----------------------------------------------------------------------------
// 3. Risk Review Auditor Panel
// ----------------------------------------------------------------------------
function RiskReviewPanel({
  toolTitle,
  onStatus,
}: {
  toolTitle: string;
  onStatus: (msg: string) => void;
}) {
  const uid = useId();
  const [config, setConfig] = useState<RiskThresholdConfig>(DEFAULT_RISK_THRESHOLDS);
  const [filterAction, setFilterAction] = useState<"all" | "auto_escalate" | "manual_review" | "auto_clear">("all");
  const [overrides, setOverrides] = useState<Record<string, RiskOverride>>({});

  const evaluation = useMemo(
    () => evaluateRiskQueue(SAMPLE_RISK_EVENTS, config, overrides),
    [config, overrides],
  );

  const visibleItems = useMemo(() => {
    if (filterAction === "all") return evaluation.items;
    return evaluation.items.filter((item) => item.effectiveAction === filterAction);
  }, [evaluation.items, filterAction]);

  function setItemOverride(id: string, decision: "approve" | "escalate") {
    setOverrides((prev) => ({
      ...prev,
      [id]: {
        decision,
        note: decision === "approve" ? "Analyst verified legitimate business activity" : "Analyst escalated high-risk pattern",
      },
    }));
    onStatus(`Logged analyst ${decision} override on ${id}.`);
  }

  function clearItemOverride(id: string) {
    setOverrides((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    onStatus(`Restored rule decision for ${id}.`);
  }

  async function handleCopyReport() {
    const lines = [
      `# ${toolTitle} — Risk Threshold QA Report`,
      `Thresholds: Escalate >= ${config.escalateThreshold} | Review >= ${config.reviewThreshold} | High-value floor $${config.highValueFloorUsd}`,
      `Precision: ${evaluation.precisionPct}% | Recall: ${evaluation.recallPct}% | Manual queue: ${evaluation.manualReviewCount} cases (${evaluation.estimatedReviewMinutes} min)`,
      `Prevented risk: $${evaluation.preventedLossUsd.toLocaleString("en-US")} | Human overrides: ${evaluation.overrideCount}`,
    ];
    const copied = await copyTextToClipboard(lines.join("\n"));
    onStatus(copied ? "Copied risk QA summary to clipboard." : "Report ready — use Download JSON.");
  }

  function handleExportJson() {
    downloadJsonFile("risk-review-audit-log.json", {
      tool: "risk-review-auditor",
      title: toolTitle,
      thresholds: config,
      metrics: {
        precisionPct: evaluation.precisionPct,
        recallPct: evaluation.recallPct,
        falsePositiveCount: evaluation.falsePositiveCount,
        falseNegativeCount: evaluation.falseNegativeCount,
        manualReviewCount: evaluation.manualReviewCount,
        estimatedReviewMinutes: evaluation.estimatedReviewMinutes,
        preventedLossUsd: evaluation.preventedLossUsd,
        overrideCount: evaluation.overrideCount,
      },
      decisions: evaluation.items,
    });
    onStatus("Downloaded risk-review-audit-log.json.");
  }

  return (
    <>
      <div className={styles.kpiGrid} aria-live="polite">
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Precision</span>
          <span className={styles.kpiValue} data-testid="risk-precision">
            {evaluation.precisionPct}%
          </span>
          <span className={styles.kpiHint}>{evaluation.falsePositiveCount} false positives</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Recall</span>
          <span className={styles.kpiValue} data-testid="risk-recall">
            {evaluation.recallPct}%
          </span>
          <span className={styles.kpiHint}>{evaluation.falseNegativeCount} missed risk cases</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Manual Review Queue</span>
          <span className={styles.kpiValue} data-testid="risk-manual-queue">
            {evaluation.manualReviewCount} cases
          </span>
          <span className={styles.kpiHint}>~{evaluation.estimatedReviewMinutes} analyst mins</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Risk Prevented</span>
          <span className={styles.kpiValue}>${evaluation.preventedLossUsd.toLocaleString("en-US")}</span>
          <span className={styles.kpiHint}>{evaluation.overrideCount} human overrides logged</span>
        </div>
      </div>

      <div className={styles.controlsPanel}>
        <div className={styles.controlsHeader}>
          <h3 className={styles.sectionHeading}>1. Tune Risk Decision Thresholds</h3>
          <button
            type="button"
            className={styles.btn}
            onClick={() => {
              setConfig(DEFAULT_RISK_THRESHOLDS);
              setOverrides({});
              onStatus("Reset risk thresholds and overrides to defaults.");
            }}
          >
            Reset Defaults
          </button>
        </div>

        <div className={styles.sliderGrid}>
          <div className={styles.field}>
            <div className={styles.fieldHeader}>
              <label htmlFor={`${uid}-esc`} className={styles.fieldLabel}>
                Auto-Escalate Threshold
              </label>
              <span className={styles.fieldValue}>Score &ge; {config.escalateThreshold}</span>
            </div>
            <input
              id={`${uid}-esc`}
              type="range"
              min={55}
              max={95}
              value={config.escalateThreshold}
              onChange={(e) => {
                const nextEsc = Number(e.target.value);
                setConfig((c) => ({
                  ...c,
                  escalateThreshold: nextEsc,
                  reviewThreshold: Math.min(c.reviewThreshold, nextEsc - 5),
                }));
              }}
              className={styles.rangeInput}
              data-testid="risk-escalate-slider"
            />
          </div>
          <div className={styles.field}>
            <div className={styles.fieldHeader}>
              <label htmlFor={`${uid}-rev`} className={styles.fieldLabel}>
                Manual Review Threshold
              </label>
              <span className={styles.fieldValue}>Score &ge; {config.reviewThreshold}</span>
            </div>
            <input
              id={`${uid}-rev`}
              type="range"
              min={25}
              max={Math.max(30, config.escalateThreshold - 5)}
              value={config.reviewThreshold}
              onChange={(e) => setConfig((c) => ({ ...c, reviewThreshold: Number(e.target.value) }))}
              className={styles.rangeInput}
              data-testid="risk-review-slider"
            />
          </div>
          <div className={styles.field}>
            <div className={styles.fieldHeader}>
              <label htmlFor={`${uid}-floor`} className={styles.fieldLabel}>
                High-Value Review Floor
              </label>
              <span className={styles.fieldValue}>${config.highValueFloorUsd.toLocaleString("en-US")}</span>
            </div>
            <input
              id={`${uid}-floor`}
              type="range"
              min={1000}
              max={10000}
              step={500}
              value={config.highValueFloorUsd}
              onChange={(e) => setConfig((c) => ({ ...c, highValueFloorUsd: Number(e.target.value) }))}
              className={styles.rangeInput}
            />
          </div>
        </div>

        <div className={styles.barList}>
          <div className={styles.barItem}>
            <div className={styles.barMeta}>
              <span className={styles.barTitle}>Detection Recall vs. Precision Balance</span>
              <span className={styles.barNums}>
                Precision {evaluation.precisionPct}% · Recall {evaluation.recallPct}%
              </span>
            </div>
            <div className={styles.barTrack} aria-hidden="true">
              <div className={styles.barFill} style={{ width: `${evaluation.recallPct}%` }} />
            </div>
          </div>
        </div>
      </div>

      <div className={styles.field}>
        <div className={styles.controlsHeader}>
          <h3 className={styles.sectionHeading}>2. Synthetic Flagged-Case Queue (12 Events)</h3>
          <div className={styles.buttonRow}>
            {(
              [
                ["all", `All (${evaluation.items.length})`],
                ["auto_escalate", `Escalate (${evaluation.escalatedCount})`],
                ["manual_review", `Review (${evaluation.manualReviewCount})`],
                ["auto_clear", `Clear (${evaluation.autoClearedCount})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`${styles.btn} ${styles.btnSm} ${filterAction === key ? styles.btnPrimary : ""}`}
                onClick={() => setFilterAction(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className={styles.tableHeaderRow}>
          <span className={styles.tableSwipeHint}>Swipe to see decisions &amp; overrides →</span>
        </div>
        <div className={styles.tableScroll}>
          <table className={styles.table} data-testid="risk-queue-table">
            <thead>
              <tr>
                <th>Event</th>
                <th>Amount</th>
                <th>Score</th>
                <th>Decision</th>
                <th>QA Label</th>
                <th>Human Override</th>
              </tr>
            </thead>
            <tbody>
              {visibleItems.map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>{item.id}</strong> · {item.entity}
                    <div className={styles.kpiHint}>
                      {item.channel} — {item.summary}
                    </div>
                    <div className={styles.signalList}>
                      {item.signals.map((sig) => (
                        <span key={sig} className={styles.signalChip}>
                          {sig}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className={styles.numCell}>${item.amountUsd.toLocaleString("en-US")}</td>
                  <td className={styles.numCell}>
                    <span
                      className={`${styles.pill} ${
                        item.riskScore >= 80
                          ? styles.pillDanger
                          : item.riskScore >= 55
                            ? styles.pillWarn
                            : styles.pillNeutral
                      }`}
                    >
                      {item.riskScore}
                    </span>
                  </td>
                  <td>
                    <span
                      className={`${styles.pill} ${
                        item.effectiveAction === "auto_escalate"
                          ? styles.pillDanger
                          : item.effectiveAction === "manual_review"
                            ? styles.pillWarn
                            : styles.pillGreen
                      }`}
                    >
                      {item.effectiveAction === "auto_escalate"
                        ? "Escalate"
                        : item.effectiveAction === "manual_review"
                          ? "Review"
                          : "Clear"}
                    </span>
                    {item.override ? <div className={styles.kpiHint}>Overridden</div> : null}
                  </td>
                  <td>
                    <span className={styles.kpiHint}>
                      {item.groundTruth === "confirmed_risk" ? "Confirmed risk" : "Benign"}
                    </span>
                  </td>
                  <td>
                    <div className={styles.buttonRow}>
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnSm}`}
                        onClick={() => setItemOverride(item.id, "approve")}
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnSm}`}
                        onClick={() => setItemOverride(item.id, "escalate")}
                      >
                        Escalate
                      </button>
                      {item.override ? (
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnSm}`}
                          onClick={() => clearItemOverride(item.id)}
                        >
                          Undo
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className={styles.footerBar}>
        <p className={styles.footerHint}>12 synthetic audit events with labeled outcomes for live threshold QA.</p>
        <div className={styles.buttonRow}>
          <button type="button" className={styles.btn} onClick={handleCopyReport}>
            Copy QA Summary
          </button>
          <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={handleExportJson}>
            Download JSON
          </button>
        </div>
      </div>
    </>
  );
}

// ----------------------------------------------------------------------------
// 4. Scheduling Workflow Optimizer Panel
// ----------------------------------------------------------------------------
function SchedulingOptimizerPanel({
  toolTitle,
  onStatus,
}: {
  toolTitle: string;
  onStatus: (msg: string) => void;
}) {
  const uid = useId();
  const [slots, setSlots] = useState<ShiftSlot[]>(DEFAULT_SHIFT_SLOTS);
  const [controls, setControls] = useState<SchedulingControls>(DEFAULT_SCHEDULING_CONTROLS);

  const result = useMemo(() => optimizeShiftSchedule(slots, controls), [slots, controls]);

  function adjustCallOuts(id: string, delta: number) {
    setSlots((prev) =>
      prev.map((slot) =>
        slot.id === id
          ? { ...slot, callOuts: Math.max(0, Math.min(slot.scheduledStaff, slot.callOuts + delta)) }
          : slot,
      ),
    );
  }

  function applyPreset(preset: "baseline" | "flu" | "surge" | "strict_ot") {
    if (preset === "baseline") {
      setSlots(DEFAULT_SHIFT_SLOTS);
      setControls(DEFAULT_SCHEDULING_CONTROLS);
      onStatus("Loaded baseline weekly roster.");
    } else if (preset === "flu") {
      setSlots(
        DEFAULT_SHIFT_SLOTS.map((s, i) => ({
          ...s,
          callOuts: Math.min(s.scheduledStaff, s.callOuts + (i % 2 === 0 ? 2 : 1)),
        })),
      );
      setControls({ demandMultiplierPct: 105, overtimeCapHours: 8, floatPoolHeadcount: 3, shiftLengthHours: 8 });
      onStatus("Simulated seasonal call-out spike across shifts.");
    } else if (preset === "surge") {
      setSlots(DEFAULT_SHIFT_SLOTS);
      setControls({ demandMultiplierPct: 125, overtimeCapHours: 12, floatPoolHeadcount: 4, shiftLengthHours: 8 });
      onStatus("Simulated +25% weekend/peak demand surge.");
    } else {
      setSlots(DEFAULT_SHIFT_SLOTS);
      setControls({ demandMultiplierPct: 105, overtimeCapHours: 0, floatPoolHeadcount: 2, shiftLengthHours: 8 });
      onStatus("Simulated zero-overtime budget cap.");
    }
  }

  async function handleCopyPlan() {
    const text = [
      `# ${toolTitle} — Staffing Coverage & Escalation Plan`,
      `Overall coverage: ${result.overallCoveragePct}% | Uncovered FTE gap: ${result.totalUncoveredGap} | Critical shifts: ${result.criticalShiftCount}`,
      `Float deployed: ${result.totalFloatUsed} | Overtime used: ${result.totalOvertimeHours}h ($${result.estimatedOvertimeCostUsd.toLocaleString("en-US")})`,
      "",
      "## Automated Escalations",
      ...(result.escalations.length ? result.escalations.map((e) => `- ${e}`) : ["- All shifts covered cleanly."]),
    ].join("\n");
    const copied = await copyTextToClipboard(text);
    onStatus(copied ? "Copied staffing coverage plan to clipboard." : "Plan ready — click Download JSON.");
  }

  function handleExportJson() {
    downloadJsonFile("staffing-coverage-plan.json", {
      tool: "scheduling-workflow-optimizer",
      title: toolTitle,
      controls,
      result,
    });
    onStatus("Downloaded staffing-coverage-plan.json.");
  }

  return (
    <>
      <div className={styles.kpiGrid} aria-live="polite">
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Overall Coverage</span>
          <span className={styles.kpiValue} data-testid="sched-coverage-pct">
            {result.overallCoveragePct}%
          </span>
          <span className={styles.kpiHint}>{result.totalRequired} required FTE slots</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Uncovered Gap</span>
          <span className={styles.kpiValue} data-testid="sched-uncovered-gap">
            {result.totalUncoveredGap} FTE
          </span>
          <span className={styles.kpiHint}>{result.criticalShiftCount} critical shift alerts</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Float Pool Used</span>
          <span className={styles.kpiValue}>
            {result.totalFloatUsed} / {controls.floatPoolHeadcount}
          </span>
          <span className={styles.kpiHint}>Allocated to largest gaps first</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Est. Overtime Cost</span>
          <span className={styles.kpiValue}>${result.estimatedOvertimeCostUsd.toLocaleString("en-US")}</span>
          <span className={styles.kpiHint}>{result.totalOvertimeHours}h at 1.5x rate</span>
        </div>
      </div>

      <div className={styles.controlsPanel}>
        <div className={styles.controlsHeader}>
          <h3 className={styles.sectionHeading}>1. Simulate Demand, Call-Outs &amp; Overtime Caps</h3>
          <div className={styles.buttonRow}>
            <button type="button" className={styles.btn} onClick={() => applyPreset("baseline")}>
              Baseline
            </button>
            <button type="button" className={styles.btn} onClick={() => applyPreset("flu")} data-testid="sched-preset-flu">
              Call-Out Spike
            </button>
            <button type="button" className={styles.btn} onClick={() => applyPreset("surge")}>
              +25% Surge
            </button>
            <button type="button" className={styles.btn} onClick={() => applyPreset("strict_ot")}>
              $0 Overtime Cap
            </button>
          </div>
        </div>

        <div className={styles.sliderGrid}>
          <div className={styles.field}>
            <div className={styles.fieldHeader}>
              <label htmlFor={`${uid}-demand`} className={styles.fieldLabel}>
                Shift Demand Multiplier
              </label>
              <span className={styles.fieldValue}>{controls.demandMultiplierPct}%</span>
            </div>
            <input
              id={`${uid}-demand`}
              type="range"
              min={80}
              max={140}
              step={5}
              value={controls.demandMultiplierPct}
              onChange={(e) => setControls((c) => ({ ...c, demandMultiplierPct: Number(e.target.value) }))}
              className={styles.rangeInput}
              data-testid="sched-demand-slider"
            />
          </div>
          <div className={styles.field}>
            <div className={styles.fieldHeader}>
              <label htmlFor={`${uid}-float`} className={styles.fieldLabel}>
                Float Pool Available
              </label>
              <span className={styles.fieldValue}>{controls.floatPoolHeadcount} staff</span>
            </div>
            <input
              id={`${uid}-float`}
              type="range"
              min={0}
              max={8}
              value={controls.floatPoolHeadcount}
              onChange={(e) => setControls((c) => ({ ...c, floatPoolHeadcount: Number(e.target.value) }))}
              className={styles.rangeInput}
            />
          </div>
          <div className={styles.field}>
            <div className={styles.fieldHeader}>
              <label htmlFor={`${uid}-ot`} className={styles.fieldLabel}>
                Overtime Cap / Shift
              </label>
              <span className={styles.fieldValue}>{controls.overtimeCapHours}h max</span>
            </div>
            <input
              id={`${uid}-ot`}
              type="range"
              min={0}
              max={24}
              step={2}
              value={controls.overtimeCapHours}
              onChange={(e) => setControls((c) => ({ ...c, overtimeCapHours: Number(e.target.value) }))}
              className={styles.rangeInput}
            />
          </div>
        </div>
      </div>

      <div className={styles.field}>
        <div className={styles.tableHeaderRow}>
          <h3 className={styles.sectionHeading}>2. Shift-by-Shift Coverage Board</h3>
          <span className={styles.tableSwipeHint}>Swipe to see coverage &amp; status →</span>
        </div>
        <div className={styles.tableScroll}>
          <table className={styles.table} data-testid="sched-table">
            <thead>
              <tr>
                <th>Shift</th>
                <th>Need</th>
                <th>Call-Outs</th>
                <th>Float / OT</th>
                <th>Coverage</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {result.shifts.map((shift) => (
                <tr key={shift.id}>
                  <td>
                    <strong>{shift.shiftLabel}</strong>
                    <div className={styles.kpiHint}>
                      {shift.window} · {shift.roleMix}
                    </div>
                  </td>
                  <td className={styles.numCell}>
                    {shift.netScheduled}/{shift.effectiveDemand}
                  </td>
                  <td className={styles.numCell}>
                    <div className={styles.stepper}>
                      <button
                        type="button"
                        className={styles.stepBtn}
                        aria-label={`Decrease call-outs for ${shift.shiftLabel}`}
                        onClick={() => adjustCallOuts(shift.id, -1)}
                      >
                        -
                      </button>
                      <span>{shift.callOuts}</span>
                      <button
                        type="button"
                        className={styles.stepBtn}
                        aria-label={`Increase call-outs for ${shift.shiftLabel}`}
                        onClick={() => adjustCallOuts(shift.id, 1)}
                      >
                        +
                      </button>
                    </div>
                  </td>
                  <td className={styles.numCell}>
                    {shift.floatAssigned} float · {shift.overtimeHoursUsed}h OT
                  </td>
                  <td className={styles.numCell}>
                    <div>{shift.coveragePct}%</div>
                    <div className={styles.barTrack} style={{ minWidth: 72, marginTop: 4 }} aria-hidden="true">
                      <div
                        className={`${styles.barFill} ${
                          shift.status === "critical"
                            ? styles.barFillDanger
                            : shift.status === "tight"
                              ? styles.barFillWarn
                              : ""
                        }`}
                        style={{ width: `${shift.coveragePct}%` }}
                      />
                    </div>
                  </td>
                  <td>
                    <span
                      className={`${styles.pill} ${
                        shift.status === "covered"
                          ? styles.pillGreen
                          : shift.status === "tight"
                            ? styles.pillWarn
                            : styles.pillDanger
                      }`}
                    >
                      {shift.status === "covered" ? "Covered" : shift.status === "tight" ? "Tight" : "Critical"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className={styles.controlsPanel}>
        <h3 className={styles.sectionHeading}>3. Automated Escalation Recommendations</h3>
        {result.escalations.length > 0 ? (
          <ul className={styles.escalationList} data-testid="sched-escalations">
            {result.escalations.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ) : (
          <p className={styles.scenario}>All shifts are fully covered within standard staffing — no escalations required.</p>
        )}
      </div>

      <div className={styles.footerBar}>
        <p className={styles.footerHint}>Instant staffing simulation — tweak demand or call-outs to inspect coverage risk.</p>
        <div className={styles.buttonRow}>
          <button type="button" className={styles.btn} onClick={handleCopyPlan}>
            Copy Coverage Plan
          </button>
          <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={handleExportJson}>
            Download JSON
          </button>
        </div>
      </div>
    </>
  );
}

// ----------------------------------------------------------------------------
// Main Exported Interactive Proof Tool Component
// ----------------------------------------------------------------------------
export function InteractiveProofTool({
  templateId,
  title,
  scenarioNote,
  customSampleCsv,
  ownerName,
  ownerRole,
  isDemo = false,
  allowTemplateSwitch = false,
  theme = "remap",
  contained = false,
  testId = "interactive-proof-tool",
}: InteractiveProofToolProps) {
  const [activeTemplateId, setActiveTemplateId] = useState<ProofToolTemplateId>(templateId);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const meta = PROOF_TOOL_TEMPLATES[activeTemplateId];
  const isCustomActive = activeTemplateId === templateId;
  const resolvedTitle = (isCustomActive && title?.trim()) || meta.defaultTitle;
  const resolvedScenario = (isCustomActive && scenarioNote?.trim()) || meta.defaultScenarioNote;

  const content = (
    <div
      className={`${styles.shell} ${theme === "dark" ? styles.shellDark : ""}`}
      data-testid={testId}
      data-template={activeTemplateId}
    >
      <div className={styles.header}>
        <div className={styles.headerTop}>
          <div className={styles.kickerRow}>
            <span className={styles.livePill}>
              <span className={styles.liveDot} aria-hidden="true" />
              {isDemo ? "Live Demo — Try It Yourself" : "Live Project — Try It Yourself"}
            </span>
            <span className={styles.categoryLabel}>{meta.category}</span>
          </div>
          {ownerName ? (
            <span className={styles.categoryLabel}>
              {/* Honest attribution: the widget is a platform template the learner configured, not code they wrote. */}
              {isDemo ? `Sample showcase · ${ownerName} (Demo)` : `Configured by ${ownerName} · ${BRAND_NAME} template`}
              {!isDemo && ownerRole ? ` · ${ownerRole}` : ""}
            </span>
          ) : null}
        </div>
        <h2 className={styles.title}>{resolvedTitle}</h2>
        <p className={styles.scenario}>{resolvedScenario}</p>

        {allowTemplateSwitch ? (
          <div className={styles.switcher} role="tablist" aria-label="Switch live proof tool template">
            {PROOF_TOOL_TEMPLATE_LIST.map((tpl) => {
              const active = tpl.id === activeTemplateId;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`${styles.switchTab} ${active ? styles.switchTabActive : ""}`}
                  onClick={() => {
                    setActiveTemplateId(tpl.id);
                    setStatusMessage(null);
                  }}
                  data-testid={`proof-tool-tab-${tpl.id}`}
                >
                  {tpl.shortLabel}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {statusMessage ? (
        <p className={styles.warningBox} role="status" aria-live="polite" data-testid="proof-tool-status">
          {statusMessage}
        </p>
      ) : null}

      {activeTemplateId === "ops-triage-analyzer" ? (
        <OpsTriagePanel toolTitle={resolvedTitle} initialCsv={isCustomActive ? customSampleCsv : null} onStatus={setStatusMessage} />
      ) : null}
      {activeTemplateId === "workflow-audit-checker" ? (
        <WorkflowAuditPanel toolTitle={resolvedTitle} onStatus={setStatusMessage} />
      ) : null}
      {activeTemplateId === "risk-review-auditor" ? (
        <RiskReviewPanel toolTitle={resolvedTitle} onStatus={setStatusMessage} />
      ) : null}
      {activeTemplateId === "scheduling-workflow-optimizer" ? (
        <SchedulingOptimizerPanel toolTitle={resolvedTitle} onStatus={setStatusMessage} />
      ) : null}
    </div>
  );

  if (!contained) {
    return content;
  }

  return (
    <section
      id="live-project"
      className={`rm-container rm-container--narrow ${styles.band}`}
      aria-label="Live interactive proof project"
    >
      {content}
    </section>
  );
}
