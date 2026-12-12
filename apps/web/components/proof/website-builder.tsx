"use client";

import React, { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { ProofSitePage, type ProofSitePageData } from "@/components/proof/site-page";
import { SandboxPreviewFrame } from "@/components/proof/sandbox-preview-frame";
import { WebsitePreviewFrame, WEBSITE_PREVIEW_WIDTHS, type WebsitePreviewDevice } from "@/components/proof/website-preview-frame";
import type { SandboxApp } from "@/lib/proof/sandbox-templates";
import { BRAND_NAME } from "@/lib/site";
import {
  CASE_STUDY_STARTERS,
  PROOF_WEBSITE_LIMITS,
  normalizeProofWebsiteConfig,
  type ProofWebsiteCaseStudy,
  type ProofWebsiteConfig,
  type ProofWebsiteSections,
} from "@/lib/proof/website-config";
import { SiteStylePicker } from "@/components/proof/site-style-picker";
import { SiteImageField } from "@/components/proof/site-image-field";
import { siteImageAlt, type SiteImage } from "@/lib/proof/site-image";
import { siteImageAltFor } from "@/lib/proof/site-image-prompt";
import styles from "./website-builder.module.css";

export type WebsiteBuilderProps = {
  initialConfig: ProofWebsiteConfig;
  /** True when the learner has saved a design before. */
  saved: boolean;
  /** Base page data (proof site copy, or the profile when no site exists yet), before website overrides. */
  pageData: ProofSitePageData;
  /** `/u/{handle}`, null when the learner has no handle yet. */
  publicPath: string | null;
  /** `https://{handle}.myaiskilltutor.app` when available. */
  publicDomainUrl: string | null;
  /** Visitors can see the page right now (profile published, and the proof site live when one exists). */
  pageLive: boolean;
  /** The learner's published sandbox app, shown in the preview when the section is on. */
  sandboxApp?: SandboxApp | null;
  /** Server-rendered live proof tool section (null when none is saved). */
  toolSection?: ReactNode;
  /** Server-rendered verified badges strip (null when none are earned). */
  badgesSection?: ReactNode;
  endpoint?: string;
  /**
   * Where generated pictures may live (siteImageUrlPrefixFromEnv on the server).
   * The browser cannot read that setting, so the server page passes it.
   */
  imageUrlPrefix?: string | null;
  /** False hides the picture controls (generation is switched off or not set up). Pictures already added stay. */
  imagesEnabled?: boolean;
};

type SectionMeta = { key: keyof ProofWebsiteSections; label: string; hint: string; available: boolean };

function blankCaseStudy(index: number): ProofWebsiteCaseStudy {
  return { id: `case-${Date.now().toString(36)}-${index}`, title: "", context: "", approach: "", outcome: "", metric: "" };
}

type NormalizeOptions = Parameters<typeof normalizeProofWebsiteConfig>[1];

function sameConfig(a: ProofWebsiteConfig, b: ProofWebsiteConfig, options?: NormalizeOptions) {
  const strip = (c: ProofWebsiteConfig) => JSON.stringify({ ...normalizeProofWebsiteConfig(c, options), updatedAt: undefined });
  return strip(a) === strip(b);
}

export function WebsiteBuilder({
  initialConfig,
  saved: initiallySaved,
  pageData,
  publicPath,
  publicDomainUrl,
  pageLive,
  sandboxApp,
  toolSection,
  badgesSection,
  endpoint = "/api/proof/website",
  imageUrlPrefix,
  imagesEnabled = true,
}: WebsiteBuilderProps) {
  const normalizeOptions = useMemo<NormalizeOptions>(() => (imageUrlPrefix === undefined ? undefined : { imageUrlPrefix }), [imageUrlPrefix]);
  const formId = useId();
  const [config, setConfig] = useState<ProofWebsiteConfig>(initialConfig);
  const [lastSaved, setLastSaved] = useState<ProofWebsiteConfig | null>(initiallySaved ? initialConfig : null);
  const [device, setDevice] = useState<WebsitePreviewDevice>("desktop");
  useEffect(() => {
    if (window.matchMedia("(max-width: 640px)").matches) setDevice("mobile");
  }, []);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starterOpen, setStarterOpen] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const [imagesLeft, setImagesLeft] = useState<number | null>(null);
  const caseListRef = useRef<HTMLOListElement | null>(null);

  // Draft autosave in this browser so a refresh never loses edits.
  const draftKey = `mast-proof-website-draft-v1:${pageData.handle}`;
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(draftKey);
      if (!raw) return;
      const draft = normalizeProofWebsiteConfig(JSON.parse(raw), normalizeOptions);
      if (!sameConfig(draft, initialConfig, normalizeOptions)) {
        setConfig(draft);
        setNotice("Restored your unsaved edits from this browser.");
      }
    } catch {
      // ignore corrupt drafts
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        if (lastSaved && sameConfig(config, lastSaved, normalizeOptions)) window.localStorage.removeItem(draftKey);
        else window.localStorage.setItem(draftKey, JSON.stringify(config));
      } catch {
        // storage full / disabled: the builder still works
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [config, lastSaved, draftKey, normalizeOptions]);

  const dirty = !lastSaved || !sameConfig(config, lastSaved, normalizeOptions);
  const normalized = useMemo(() => normalizeProofWebsiteConfig(config, normalizeOptions), [config, normalizeOptions]);
  const droppedCases = config.caseStudies.length - normalized.caseStudies.length;

  const sections: SectionMeta[] = [
    { key: "tool", label: "Live proof workbench", hint: toolSection ? "Your saved tool" : "Save a tool in Proof Workbench first", available: Boolean(toolSection) },
    { key: "sandbox", label: "Published mini-app", hint: sandboxApp ? sandboxApp.title : "Publish one from the Mini-App Sandbox", available: Boolean(sandboxApp) },
    { key: "badges", label: "Verified skill badges", hint: badgesSection ? "Checkable badge records" : "Earn badges in your skill modules", available: Boolean(badgesSection) },
  ];

  function update<K extends keyof ProofWebsiteConfig>(key: K, value: ProofWebsiteConfig[K]) {
    setNotice(null);
    setError(null);
    setConfig((current) => ({ ...current, [key]: value }));
  }

  function updateCase(id: string, patch: Partial<ProofWebsiteCaseStudy>) {
    setConfig((current) => ({
      ...current,
      caseStudies: current.caseStudies.map((study) => {
        if (study.id !== id) return study;
        const next = { ...study, ...patch };
        // Alt text follows the title it describes.
        if (patch.title !== undefined && next.image) next.image = { ...next.image, alt: siteImageAlt(next.title) };
        return next;
      }),
    }));
  }

  function setCaseImage(id: string, image: SiteImage | null) {
    setNotice(null);
    setError(null);
    setConfig((current) => ({
      ...current,
      caseStudies: current.caseStudies.map((study) => {
        if (study.id !== id) return study;
        const { image: _old, ...rest } = study;
        return image ? { ...rest, image } : rest;
      }),
    }));
  }

  function setCoverImage(image: SiteImage | null) {
    setNotice(null);
    setError(null);
    setConfig((current) => {
      const { coverImage: _old, ...rest } = current;
      return image ? { ...rest, coverImage: image } : rest;
    });
  }

  /** The unsaved design the picture route reads: public fields only, the title as the page shows it. */
  function imageDraft(): Record<string, unknown> {
    return {
      targetTitle: normalized.targetTitle || pageData.newTitle,
      accent: normalized.accent,
      caseStudies: normalized.caseStudies.map(({ id, title, context, approach, outcome }) => ({ id, title, context, approach, outcome })),
    };
  }

  function moveCase(index: number, delta: -1 | 1) {
    setConfig((current) => {
      const next = current.caseStudies.slice();
      const target = index + delta;
      if (target < 0 || target >= next.length) return current;
      const [item] = next.splice(index, 1);
      if (item) next.splice(target, 0, item);
      return { ...current, caseStudies: next };
    });
  }

  function addCase(starter?: Omit<ProofWebsiteCaseStudy, "id">) {
    setStarterOpen(false);
    setConfig((current) => {
      if (current.caseStudies.length >= PROOF_WEBSITE_LIMITS.caseStudies) return current;
      const study = { ...blankCaseStudy(current.caseStudies.length), ...(starter ?? {}) };
      return { ...current, caseStudies: [...current.caseStudies, study] };
    });
    window.setTimeout(() => {
      const inputs = caseListRef.current?.querySelectorAll<HTMLInputElement>("input[data-case-title]");
      inputs?.[inputs.length - 1]?.focus();
    }, 30);
  }

  async function save() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(endpoint, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ config: normalized }),
      });
      const payload = (await response.json().catch(() => null)) as { ok?: boolean; config?: ProofWebsiteConfig; error?: { message?: string } } | null;
      if (!response.ok || !payload || payload.ok === false || !payload.config) {
        setError(payload?.error?.message ?? "Could not save your website right now. Try again.");
        return;
      }
      const savedConfig = normalizeProofWebsiteConfig(payload.config, normalizeOptions);
      setConfig(savedConfig);
      setLastSaved(savedConfig);
      setNotice(pageLive ? "Published. Your live page now uses this design." : "Saved. It goes live the moment your page is published.");
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const previewData: ProofSitePageData = {
    ...pageData,
    newTitle: normalized.targetTitle || pageData.newTitle,
    bio: normalized.story || pageData.bio,
  };
  const previewUrl = publicDomainUrl ? publicDomainUrl.replace(/^https?:\/\//, "") : publicPath ?? "your-name.myaiskilltutor.app";
  const caseCount = config.caseStudies.length;

  return (
    <div className={styles.builder} data-testid="website-builder">
      <div className={styles.intro}>
        <p className="rm-kicker">Proof Studio · Website builder</p>
        <h2 className="rm-h2">Make your work easy to explore</h2>
        <p className="rm-p">
          Choose a design, introduce yourself and add your best work. Preview the page on desktop and phone before publishing.
        </p>
      </div>

      <nav className={styles.jump} aria-label="Website builder">
        <a href="#site-edit">Edit</a>
        <a href="#site-cases">Projects</a>
        <a href="#site-preview">Preview</a>
        <a href="#site-save">Publish</a>
      </nav>
      <div className={styles.layout}>
        <div className={styles.editor} id="site-edit">
          <section className={`rm-card ${styles.panel}`} aria-labelledby={`${formId}-theme-h`}>
            <h3 id={`${formId}-theme-h`} className="rm-h3">
              Style
            </h3>
            <SiteStylePicker
              name={pageData.name}
              title={config.targetTitle || pageData.newTitle}
              style={config.style}
              accent={config.accent}
              onChange={(next) => {
                setNotice(null);
                setError(null);
                setConfig((current) => ({ ...current, style: next.style, accent: next.accent }));
              }}
            />
          </section>

          <section className={`rm-card ${styles.panel}`} aria-labelledby={`${formId}-hero-h`}>
            <h3 id={`${formId}-hero-h`} className="rm-h3">
              Introduction
            </h3>
            <div className={styles.field}>
              <label className="rm-label" htmlFor={`${formId}-headline`}>
                Headline
              </label>
              <textarea
                id={`${formId}-headline`}
                className="rm-textarea"
                rows={2}
                maxLength={PROOF_WEBSITE_LIMITS.heroHeadline}
                value={config.heroHeadline}
                onChange={(e) => update("heroHeadline", e.target.value)}
                placeholder="I help clinics schedule shifts and spot coverage gaps."
                data-testid="website-hero-headline"
              />
              <span className={styles.count}>
                {config.heroHeadline.length}/{PROOF_WEBSITE_LIMITS.heroHeadline}
              </span>
            </div>
            <div className={styles.field}>
              <label className="rm-label" htmlFor={`${formId}-title`}>
                Target job title
              </label>
              <input
                id={`${formId}-title`}
                className="rm-input"
                maxLength={PROOF_WEBSITE_LIMITS.targetTitle}
                value={config.targetTitle}
                onChange={(e) => {
                  const targetTitle = e.target.value;
                  setNotice(null);
                  setError(null);
                  setConfig((current) =>
                    current.coverImage
                      ? { ...current, targetTitle, coverImage: { ...current.coverImage, alt: siteImageAltFor({ target: "cover", targetTitle: targetTitle.trim() || pageData.newTitle }) } }
                      : { ...current, targetTitle },
                  );
                }}
                placeholder={pageData.newTitle}
                data-testid="website-target-title"
              />
              <span className={styles.count}>{pageData.newTitle ? `Leave empty to use “${pageData.newTitle}”.` : "Leave blank to show just your name."}</span>
            </div>
            <div className={styles.field}>
              <label className="rm-label" htmlFor={`${formId}-story`}>
                Bio / story
              </label>
              <textarea
                id={`${formId}-story`}
                className="rm-textarea"
                rows={5}
                maxLength={PROOF_WEBSITE_LIMITS.story}
                value={config.story}
                onChange={(e) => update("story", e.target.value)}
                placeholder={pageData.bio || "What you did before, what it maps to, and what you are building to prove it."}
                data-testid="website-story"
              />
              <span className={styles.count}>
                {config.story.length}/{PROOF_WEBSITE_LIMITS.story}
                {pageData.bio ? " · empty uses your proof site bio" : ""}
              </span>
            </div>
            {imagesEnabled ? (
              <>
                <SiteImageField
                  label="Cover image"
                  image={config.coverImage}
                  onChange={setCoverImage}
                  buildRequest={() => ({ target: "cover", draft: imageDraft() })}
                  locked={imageBusy}
                  onBusyChange={setImageBusy}
                  onRemaining={setImagesLeft}
                  testId="website-cover-image"
                />
                {imagesLeft !== null ? (
                  <span className={styles.count} role="status">
                    {imagesLeft === 1 ? "1 picture left today." : `${imagesLeft} pictures left today.`}
                  </span>
                ) : null}
              </>
            ) : null}
          </section>

          <section id="site-cases" className={`rm-card ${styles.panel}`} aria-labelledby={`${formId}-cases-h`}>
            <div className={styles.panelHead}>
              <h3 id={`${formId}-cases-h`} className="rm-h3">
                Case studies
              </h3>
              <span className="rm-chip">
                {caseCount}/{PROOF_WEBSITE_LIMITS.caseStudies}
              </span>
            </div>
            <p className={styles.count}>Situation, what you built, what changed. Only write numbers you can stand behind.</p>
            {caseCount ? (
              <ol className={styles.caseList} ref={caseListRef}>
                {config.caseStudies.map((study, index) => (
                  <li key={study.id} className={styles.caseItem} data-testid="website-case-study">
                    <div className={styles.caseToolbar}>
                      <span className={styles.caseNumber}>Case {index + 1}</span>
                      <span className={styles.caseActions}>
                        <button type="button" className={styles.iconBtn} onClick={() => moveCase(index, -1)} disabled={index === 0} aria-label={`Move case ${index + 1} up`}>
                          ↑
                        </button>
                        <button
                          type="button"
                          className={styles.iconBtn}
                          onClick={() => moveCase(index, 1)}
                          disabled={index === caseCount - 1}
                          aria-label={`Move case ${index + 1} down`}
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          className={styles.iconBtn}
                          onClick={() => setConfig((current) => ({ ...current, caseStudies: current.caseStudies.filter((entry) => entry.id !== study.id) }))}
                          aria-label={`Remove case ${index + 1}`}
                        >
                          ✕
                        </button>
                      </span>
                    </div>
                    <div className={styles.caseFields}>
                      <input
                        className="rm-input"
                        data-case-title
                        aria-label={`Case ${index + 1} title`}
                        maxLength={PROOF_WEBSITE_LIMITS.caseTitle}
                        value={study.title}
                        onChange={(e) => updateCase(study.id, { title: e.target.value })}
                        placeholder="Project name"
                      />
                      <input
                        className="rm-input"
                        aria-label={`Case ${index + 1} headline figure`}
                        maxLength={PROOF_WEBSITE_LIMITS.caseMetric}
                        value={study.metric}
                        onChange={(e) => updateCase(study.id, { metric: e.target.value })}
                        placeholder="Headline figure (optional)"
                      />
                      <textarea
                        className="rm-textarea"
                        rows={2}
                        aria-label={`Case ${index + 1} situation`}
                        maxLength={PROOF_WEBSITE_LIMITS.caseContext}
                        value={study.context}
                        onChange={(e) => updateCase(study.id, { context: e.target.value })}
                        placeholder="The situation before"
                      />
                      <textarea
                        className="rm-textarea"
                        rows={2}
                        aria-label={`Case ${index + 1} what I built`}
                        maxLength={PROOF_WEBSITE_LIMITS.caseApproach}
                        value={study.approach}
                        onChange={(e) => updateCase(study.id, { approach: e.target.value })}
                        placeholder="What you built, and where a human checks it"
                      />
                      <textarea
                        className="rm-textarea"
                        rows={2}
                        aria-label={`Case ${index + 1} what changed`}
                        maxLength={PROOF_WEBSITE_LIMITS.caseOutcome}
                        value={study.outcome}
                        onChange={(e) => updateCase(study.id, { outcome: e.target.value })}
                        placeholder="What changed"
                      />
                      {imagesEnabled ? (
                        <SiteImageField
                          label={`Case ${index + 1} image`}
                          image={study.image}
                          onChange={(image) => setCaseImage(study.id, image)}
                          buildRequest={() => {
                            const position = normalized.caseStudies.findIndex((entry) => entry.id === study.id);
                            return position < 0 ? null : { target: "caseStudy", caseStudyIndex: position, draft: imageDraft() };
                          }}
                          unavailableHint="Add a title and one filled-in field to draw a picture for this case."
                          locked={imageBusy}
                          onBusyChange={setImageBusy}
                          onRemaining={setImagesLeft}
                          testId={`website-case-image-${index + 1}`}
                        />
                      ) : null}
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className={styles.empty}>No case studies yet. Start blank or from a worked starter you then rewrite in your own words.</p>
            )}
            {droppedCases > 0 ? (
              <p className={styles.count} role="status">
                {droppedCases === 1 ? "1 case study is" : `${droppedCases} case studies are`} hidden until it has a title and at least one filled-in field.
              </p>
            ) : null}
            <div className={styles.buttonRow}>
              <button type="button" className="rm-btn rm-btn--secondary rm-btn--sm" onClick={() => addCase()} disabled={caseCount >= PROOF_WEBSITE_LIMITS.caseStudies} data-testid="website-add-case">
                Add case study
              </button>
              <button
                type="button"
                className="rm-btn rm-btn--secondary rm-btn--sm"
                aria-expanded={starterOpen}
                onClick={() => setStarterOpen((open) => !open)}
                disabled={caseCount >= PROOF_WEBSITE_LIMITS.caseStudies}
              >
                Use a project or prompt
              </button>
            </div>
            {starterOpen ? (
              <ul className={styles.starterList}>
                {pageData.built.map((item) => (
                  <li key={item.href || item.title}>
                    <button
                      type="button"
                      className={styles.starter}
                      onClick={() => addCase({ title: item.title, context: item.description ?? "", approach: "", outcome: "", metric: "" })}
                    >
                      <strong>{item.title}</strong>
                      <span>From your portfolio</span>
                    </button>
                  </li>
                ))}
                {CASE_STUDY_STARTERS.map((starter) => (
                  <li key={starter.title}>
                    <button type="button" className={styles.starter} onClick={() => addCase(starter)}>
                      <strong>{starter.title}</strong>
                      <span>{starter.context}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>

          <section className={`rm-card ${styles.panel}`} aria-labelledby={`${formId}-sections-h`}>
            <h3 id={`${formId}-sections-h`} className="rm-h3">
              Sections on the page
            </h3>
            <ul className={styles.toggleList}>
              {sections.map((section) => (
                <li key={section.key}>
                  <label className={styles.toggle}>
                    <input
                      type="checkbox"
                      checked={config.sections[section.key]}
                      onChange={(e) => update("sections", { ...config.sections, [section.key]: e.target.checked })}
                      data-testid={`website-section-${section.key}`}
                    />
                    <span>
                      <strong>{section.label}</strong>
                      <span className={section.available ? styles.count : styles.countMuted}>{section.hint}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </section>

          <section className={`rm-card ${styles.panel} ${styles.publishPanel}`} aria-label="Publish website" id="site-save">
            <div className={styles.status}>
              <span className={pageLive ? "rm-chip rm-chip--green" : "rm-chip"}>{pageLive ? "Page is live" : "Page not public yet"}</span>
              {!lastSaved && sameConfig(config, initialConfig) ? (
                <span className={styles.count}>Default design. Publish to keep it or pick another.</span>
              ) : dirty ? (
                <span className={styles.count}>Unsaved design changes</span>
              ) : (
                <span className={styles.count}>All changes saved</span>
              )}
            </div>
            <div className={styles.buttonRow}>
              <button type="button" className="rm-btn rm-btn--primary rm-btn--sm" onClick={save} disabled={busy || !dirty} data-testid="website-publish">
                {busy ? "Saving…" : pageLive ? "Publish design" : "Save design"}
              </button>
              {publicPath ? (
                <a className="rm-btn rm-btn--secondary rm-btn--sm" href={publicPath} target="_blank" rel="noreferrer">
                  Open my page
                </a>
              ) : null}
              {!pageLive ? (
                <a className="rm-btn rm-btn--secondary rm-btn--sm" href="/dashboard/proof/site">
                  Publish my page
                </a>
              ) : null}
            </div>
            {publicDomainUrl ? (
              <p className={styles.count}>
                Your address: <strong className={styles.address}>{publicDomainUrl.replace(/^https?:\/\//, "")}</strong>
              </p>
            ) : null}
            {notice ? (
              <p className="rm-alert rm-alert--success" role="status">
                {notice}
              </p>
            ) : null}
            {error ? (
              <p className="rm-alert rm-alert--error" role="alert">
                {error}
              </p>
            ) : null}
          </section>
        </div>

        <div className={styles.previewCol} id="site-preview">
          <div className={styles.previewSticky}>
            <div className={styles.previewBar}>
              <span className={styles.previewLabel}>Live preview</span>
              <div className={styles.segmented} role="group" aria-label="Preview width">
                {(["desktop", "mobile"] as const).map((entry) => (
                  <button
                    key={entry}
                    type="button"
                    aria-pressed={device === entry}
                    onClick={() => setDevice(entry)}
                    data-testid={`website-device-${entry}`}
                  >
                    {entry === "desktop" ? "Desktop" : "Mobile"} {WEBSITE_PREVIEW_WIDTHS[entry]}px
                  </button>
                ))}
              </div>
            </div>
            <WebsitePreviewFrame device={device} url={previewUrl}>
              <ProofSitePage
                data={previewData}
                variant="public"
                hideTopbar={false}
                website={{
                  style: normalized.style,
                  accent: normalized.accent,
                  heroHeadline: normalized.heroHeadline,
                  coverImage: normalized.coverImage ?? null,
                  caseStudies: normalized.caseStudies,
                }}
                interactiveToolSection={normalized.sections.tool ? toolSection ?? null : null}
                sandboxSection={
                  normalized.sections.sandbox && sandboxApp ? (
                    <section className="rm-container rm-container--narrow" style={{ paddingBottom: 48, display: "flex", flexDirection: "column", gap: 16 }}>
                      <div>
                        <p className="rm-kicker">Interactive Proof Mini-App</p>
                        <h2 className="rm-h3">{sandboxApp.title}</h2>
                      </div>
                      <SandboxPreviewFrame app={sandboxApp} autoHeight={false} height={540} loading="eager" />
                    </section>
                  ) : null
                }
                verifiedBadgesSection={normalized.sections.badges ? badgesSection ?? null : null}
                footerNote={`${pageData.name} wrote and published this page with ${BRAND_NAME}.`}
              />
            </WebsitePreviewFrame>
          </div>
        </div>
      </div>
    </div>
  );
}

export default WebsiteBuilder;
