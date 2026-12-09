"use client";

import React, { useId, useState } from "react";
import { InteractiveProofTool } from "@/components/proof/interactive-proof-tool";
import {
  PROOF_TOOL_TEMPLATE_LIST,
  PROOF_TOOL_TEMPLATES,
  type ProofToolConfig,
  type ProofToolTemplateId,
} from "@/components/proof/proof-tool-templates";
import styles from "./site-editor.module.css";

export type ProofToolConfiguratorProps = {
  initialConfig: ProofToolConfig;
  ownerName?: string;
  ownerRole?: string;
  publicHandle?: string | null;
  showPreview?: boolean;
};

export function ProofToolConfigurator({
  initialConfig,
  ownerName,
  ownerRole,
  publicHandle,
  showPreview = true,
}: ProofToolConfiguratorProps) {
  const uid = useId();
  const [templateId, setTemplateId] = useState<ProofToolTemplateId>(initialConfig.templateId);
  const [title, setTitle] = useState<string>(initialConfig.title ?? "");
  const [scenarioNote, setScenarioNote] = useState<string>(initialConfig.scenarioNote ?? "");
  const [customSampleCsv, setCustomSampleCsv] = useState<string>(initialConfig.customSampleCsv ?? "");
  const [saving, setSaving] = useState<boolean>(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState<boolean>(showPreview);

  const selectedMeta = PROOF_TOOL_TEMPLATES[templateId];

  async function handleSave() {
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      const response = await fetch("/api/proof/tool", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          templateId,
          title: title.trim() || undefined,
          scenarioNote: scenarioNote.trim() || undefined,
          customSampleCsv: templateId === "ops-triage-analyzer" && customSampleCsv.trim() ? customSampleCsv.trim() : null,
        }),
      });
      const payload = (await response.json().catch(() => null)) as { ok?: boolean; error?: { message?: string } } | null;
      if (!response.ok || !payload || payload.ok === false) {
        setError(payload?.error?.message || "Could not save your live proof tool settings. Try again.");
      } else {
        setNotice("Saved. Hiring managers visiting your public page can try this live tool immediately.");
      }
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      className={`rm-card ${styles.statusCard}`}
      aria-labelledby={`${uid}-heading`}
      data-testid="proof-tool-configurator"
    >
      <div className={styles.formHead}>
        <div>
          <p className="rm-kicker">Interactive Live Proof Tool</p>
          <h2 id={`${uid}-heading`} className="rm-h3">
            Host a working mini-tool on your proof page
          </h2>
        </div>
        <a href="/u/demo" target="_blank" rel="noreferrer" className="rm-btn rm-btn--secondary rm-btn--sm">
          See live demo (/u/demo)
        </a>
      </div>

      <p className="rm-p">
        Choose the interactive workbench visitors can click and test on{" "}
        {publicHandle ? <strong>/u/{publicHandle}</strong> : "your public proof page"}. Everything runs live in their
        browser with zero sign-in or API keys required.
      </p>

      {notice ? (
        <p className="rm-alert rm-alert--success" role="status" data-testid="proof-tool-save-notice">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className="rm-alert rm-alert--error" role="alert">
          {error}
        </p>
      ) : null}

      <div className={styles.field}>
        <label className="rm-label" htmlFor={`${uid}-template`}>
          Mini-tool template
        </label>
        <select
          id={`${uid}-template`}
          className="rm-input"
          value={templateId}
          onChange={(e) => {
            setTemplateId(e.target.value as ProofToolTemplateId);
            setNotice(null);
          }}
          data-testid="proof-tool-template-select"
        >
          {PROOF_TOOL_TEMPLATE_LIST.map((tpl) => (
            <option key={tpl.id} value={tpl.id}>
              {tpl.name} ({tpl.category})
            </option>
          ))}
        </select>
        <p className="rm-field-hint">{selectedMeta.summary}</p>
      </div>

      <div className={styles.grid2}>
        <div className={styles.field}>
          <label className="rm-label" htmlFor={`${uid}-title`}>
            Custom tool title <span className={styles.optional}>(optional)</span>
          </label>
          <input
            id={`${uid}-title`}
            className="rm-input"
            maxLength={100}
            placeholder={selectedMeta.defaultTitle}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setNotice(null);
            }}
            data-testid="proof-tool-title-input"
          />
        </div>
        <div className={styles.field}>
          <label className="rm-label" htmlFor={`${uid}-scenario`}>
            Scenario note <span className={styles.optional}>(optional)</span>
          </label>
          <input
            id={`${uid}-scenario`}
            className="rm-input"
            maxLength={400}
            placeholder={selectedMeta.defaultScenarioNote}
            value={scenarioNote}
            onChange={(e) => {
              setScenarioNote(e.target.value);
              setNotice(null);
            }}
            data-testid="proof-tool-scenario-input"
          />
        </div>
      </div>

      {templateId === "ops-triage-analyzer" ? (
        <div className={styles.field}>
          <label className="rm-label" htmlFor={`${uid}-csv`}>
            Custom sample CSV <span className={styles.optional}>(optional — leave blank to use default maintenance log)</span>
          </label>
          <textarea
            id={`${uid}-csv`}
            className="rm-textarea"
            rows={4}
            maxLength={15000}
            placeholder="ticket_id,category,asset_or_team,severity,occurrences,avg_downtime_hrs,hourly_cost"
            value={customSampleCsv}
            onChange={(e) => {
              setCustomSampleCsv(e.target.value);
              setNotice(null);
            }}
            data-testid="proof-tool-csv-input"
          />
        </div>
      ) : null}

      <div className={styles.buttonRow}>
        <button
          type="button"
          className="rm-btn rm-btn--primary rm-btn--sm"
          onClick={handleSave}
          disabled={saving}
          data-testid="proof-tool-save-btn"
        >
          {saving ? "Saving..." : "Save live proof tool"}
        </button>
        <button
          type="button"
          className="rm-btn rm-btn--secondary rm-btn--sm"
          onClick={() => setPreviewOpen((prev) => !prev)}
        >
          {previewOpen ? "Hide live preview" : "Show live preview"}
        </button>
      </div>

      {previewOpen ? (
        <div style={{ marginTop: 8 }}>
          <InteractiveProofTool
            key={`${templateId}-${customSampleCsv.length}`}
            templateId={templateId}
            title={title.trim() || undefined}
            scenarioNote={scenarioNote.trim() || undefined}
            customSampleCsv={templateId === "ops-triage-analyzer" ? customSampleCsv.trim() || null : null}
            ownerName={ownerName}
            ownerRole={ownerRole}
            testId="proof-tool-editor-preview"
          />
        </div>
      ) : null}
    </section>
  );
}
