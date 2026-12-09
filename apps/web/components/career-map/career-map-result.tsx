import React from "react";
import {
  CAREER_MAP_FIT_DESCRIPTIONS,
  CAREER_MAP_FIT_LABELS,
  formatBlsBenchmark,
  getCareerMapLine,
  getCareerMapRoleProfile,
  getCareerMapTitle,
  type CareerMap,
  type CareerMapLineId,
  type CareerMapSource,
  type CareerMapTitle,
  VOICE_MODEL_METHOD_LABEL,
} from "@aitutor/shared";
import { RouteMap } from "@/components/remap/route-map";
import { RemapBrand, RemapSiteFooter } from "@/components/remap/site-chrome";
import { CAREER_MAP_SIGNED_IN_HREF, CAREER_MAP_SIGNUP_HREF } from "@/lib/career-map/constants";
import { MODEL_LAB_SIGNED_IN_HREF, MODEL_LAB_TRIAL_HREF } from "@/lib/model-lab/intent";
import {
  CareerMapAutoRefresh,
  CareerMapCtaLink,
  CareerMapEmailForm,
  CareerMapViewTracking,
  CopyLinkButton,
  CopyTextButton,
  DeleteCareerMapButton,
  type CareerMapViewer,
} from "./career-map-actions";
import { CAREER_MAP_DESTINATION_LABEL, careerMapSourceWords, describeStoredFailure } from "./input-helpers";
import styles from "./career-map.module.css";

/**
 * The career map result (CareerMap.dc.html): title, route, translations,
 * alternates, gaps, proof plan, "keep this map" and the hypothesis line.
 * A server component; the copy button, email form, CTA tracking and view
 * tracking are client islands.
 */

export const CAREER_MAP_DISCLAIMER =
  "This map is a starting hypothesis drawn from the text you gave us. It is not a hiring prediction, and the title is a suggestion, not a credential.";

export type ResolvedCareerMap = {
  map: CareerMap;
  primary: CareerMapTitle;
  line: { id: CareerMapLineId; label: string; color: string };
  alternates: Array<{ title: CareerMapTitle; reason: string }>;
};

/** Looks every title id up in the catalog. Returns null when the primary title is unknown. */
export function resolveCareerMap(map: CareerMap): ResolvedCareerMap | null {
  const primary = getCareerMapTitle(map.primary.titleId);
  if (!primary) return null;
  const alternates = map.alternates.flatMap((entry) => {
    const title = getCareerMapTitle(entry.titleId);
    return title ? [{ title, reason: entry.reason }] : [];
  });
  return { map, primary, line: getCareerMapLine(primary.line), alternates };
}

/** "Senior Marketing Manager → Go-to-Market Engineer" */
export function careerMapRouteLabel(map: CareerMap): string | null {
  const primary = getCareerMapTitle(map.primary.titleId);
  if (!primary) return null;
  return `${map.person.previousTitle} → ${primary.title}`;
}

function kicker(map: CareerMap, source: CareerMapSource) {
  const { drawn } = careerMapSourceWords(source);
  const name = map.person.displayName?.trim();
  return name ? `Career map for ${name} · ${drawn}` : `Your career map · ${drawn}`;
}

export function signupHref(signedIn: boolean) {
  return signedIn ? CAREER_MAP_SIGNED_IN_HREF : CAREER_MAP_SIGNUP_HREF;
}

function MapHeader({ shareUrl, showSave, cta }: { shareUrl: string; showSave: boolean; cta?: React.ReactNode }) {
  return (
    <header className="rm-header">
      <div className={`rm-container ${styles.wrap} ${styles.headerInner}`}>
        <div className={styles.headerBrand}>
          <RemapBrand />
        </div>
        <div className={styles.headerActions}>
          <CopyLinkButton url={shareUrl} />
          {showSave ? (
            <a href="#save" className="rm-btn rm-btn--primary rm-btn--sm" data-testid="career-map-save-link">
              Save my map
            </a>
          ) : (
            cta
          )}
        </div>
      </div>
    </header>
  );
}

export type CareerMapResultProps = {
  mapId: string;
  token: string;
  map: CareerMap;
  source: CareerMapSource;
  hasEmail: boolean;
  signedIn: boolean;
  viewer: CareerMapViewer;
  /** True when the browser created this map recently (`mast_cm` or `mast_cm_recent`). */
  isRecentOwner?: boolean;
  /** Optional earlier map token whose text overlaps >= 60% with this one. */
  overlapCompareToken?: string | null;
  /** Absolute share URL of this page. */
  shareUrl: string;
  /** The visitor came in through a Model Lab ad page: lead with Model Lab. */
  modelLabIntent?: boolean;
};

export function CareerMapResult({
  mapId,
  token,
  map,
  source,
  hasEmail,
  signedIn,
  viewer,
  isRecentOwner = false,
  overlapCompareToken = null,
  shareUrl,
  modelLabIntent = false,
}: CareerMapResultProps) {
  const resolved = resolveCareerMap(map);
  if (!resolved) {
    return <CareerMapFailedState reason="CAREER_MAP_INVALID_OUTPUT:UNKNOWN_TITLE_ID" />;
  }
  const { primary, line, alternates } = resolved;
  // Only the person who drew the map can save it by email; a visitor on a shared link cannot.
  const showEmailForm = !hasEmail && !signedIn && viewer === "owner";
  const canDelete = viewer === "owner" || isRecentOwner;
  // Visitors from a Model Lab ad came to train a model: their buttons open Model Lab, not the general Proof Studio hub.
  const labHref = signedIn ? MODEL_LAB_SIGNED_IN_HREF : MODEL_LAB_TRIAL_HREF;
  const ctaHref = modelLabIntent ? labHref : signupHref(signedIn);
  const evidenceCount = map.translations.length;
  const plan = map.proofPlan;
  const words = careerMapSourceWords(source);
  const primaryBench = formatBlsBenchmark(primary.id);
  const primaryProfile = getCareerMapRoleProfile(primary.id);
  const primaryVariants = map.primary.titleVariants?.length ? map.primary.titleVariants : primaryProfile?.titleVariants ?? [];
  const primaryWhatCounted = map.primary.whatCounted?.length
    ? map.primary.whatCounted
    : map.translations.map((row) => row.evidence);
  const primarySearches = map.primary.searchStrings?.length ? map.primary.searchStrings : primaryProfile?.defaultSearchStrings ?? [];
  const totalRolesCount = 1 + alternates.length;

  return (
    <div className={`rm ${styles.pageRoot} ${styles.narrowFooter}`} data-testid="career-map-result">
      <CareerMapViewTracking mapId={mapId} titleId={primary.id} fit={map.primary.fit} viewer={viewer} signedIn={signedIn} />
      <MapHeader
        shareUrl={shareUrl}
        showSave={showEmailForm}
        cta={
          <CareerMapCtaLink
            href={ctaHref}
            label={modelLabIntent ? (signedIn ? "Open Model Lab" : "Train it in Model Lab") : signedIn ? "Open Proof Studio" : "Start building"}
            mapId={mapId}
            titleId={primary.id}
            placement="header"
            className="rm-btn rm-btn--primary rm-btn--sm"
            testId="career-map-cta-header"
          />
        }
      />

      <main>
        {overlapCompareToken ? (
          <div className={`rm-container ${styles.wrap}`} style={{ paddingTop: 20 }}>
            <div className={styles.compareBanner} data-testid="career-map-overlap-banner">
              <span>
                Looks like a second version of {words.noun}. See which framing gets stronger roles?
              </span>
              <a
                href={`/map/compare?a=${encodeURIComponent(overlapCompareToken)}&b=${encodeURIComponent(token)}`}
                className="rm-btn rm-btn--secondary rm-btn--sm"
              >
                Compare the two →
              </a>
            </div>
          </div>
        ) : null}

        <section className={`rm-container ${styles.wrap} ${styles.titleBlock}`} aria-labelledby="career-map-title">
          <p className={styles.kicker}>
            {kicker(map, source)} · Here&apos;s where your experience fits.
          </p>
          <h1 id="career-map-title" className={`rm-h1 ${styles.title}`}>
            Your top match: <span className={`rm-accent ${styles.titleName}`}>{primary.title}</span>
          </h1>
          <p className={styles.lede}>
            {map.primary.summary} {totalRolesCount} roles ranked by how much of the job you&apos;ve already done.
          </p>
          <div className={styles.chips}>
            <span className={map.primary.fit === "stretch" ? "rm-chip" : "rm-chip rm-chip--green"} data-testid="career-map-fit" title={CAREER_MAP_FIT_DESCRIPTIONS[map.primary.fit]}>
              {CAREER_MAP_FIT_LABELS[map.primary.fit]}
            </span>
            {primaryBench ? (
              <span className="rm-chip" data-testid="career-map-bls-pay" title={primaryBench.citationText}>
                {primaryBench.rangeText} ({primaryBench.citationText})
              </span>
            ) : null}
            <span className={`rm-chip ${styles.chipQuiet}`}>
              Backed by {evidenceCount} line{evidenceCount === 1 ? "" : "s"} of {words.noun}
            </span>
          </div>
        </section>

        <section className={`rm-container ${styles.wrap} ${styles.routeSection}`} aria-label="Your route">
          <div className={styles.routeCard}>
            <RouteMap
              fromTitle={map.person.previousTitle}
              fromField={map.person.previousField}
              toTitle={primary.title}
              toLineId={primary.line}
              alternates={alternates.map((entry) => entry.title.title)}
              animate
            />
          </div>
        </section>

        {showEmailForm ? (
          <section id="save" className={`rm-container ${styles.wrap} ${styles.saveSection}`} aria-label="Keep this map">
            <CareerMapEmailForm token={token} mapId={mapId} topRoleTitle={primary.title} signupHref={ctaHref} />
          </section>
        ) : null}

        {/* 4 Matched Role Cards */}
        <section className={`rm-container ${styles.wrap} ${styles.sectionStack}`} aria-labelledby="career-map-roles">
          <h2 id="career-map-roles" className={styles.h2}>
            Your {totalRolesCount} matched roles
          </h2>
          <p className={styles.intro}>
            {totalRolesCount} roles ranked by how much of the work you already know. Open &ldquo;What counted&rdquo; on any card to check the exact lines from {words.noun}.
          </p>

          <div className={styles.roleCards} data-testid="career-map-role-cards">
            <article className={`${styles.roleCard} ${styles.roleCardPrimary}`} data-testid="career-map-primary-card">
              <div className={styles.roleCardHead}>
                <div>
                  <span className={styles.fieldLabelNew}>Top match · {CAREER_MAP_FIT_LABELS[map.primary.fit]}</span>
                  <h3 className={styles.h3}>{primary.title}</h3>
                  <p className="rm-small">{CAREER_MAP_FIT_DESCRIPTIONS[map.primary.fit]}</p>
                </div>
                {primaryBench ? (
                  <div className={styles.rolePayBox}>
                    <span className={styles.rolePayValue}>{primaryBench.rangeText}</span>
                    <span className="rm-small">{primaryBench.citationText}</span>
                  </div>
                ) : null}
              </div>
              {primaryVariants.length > 0 ? (
                <p className="rm-small">
                  <strong>Also hired as:</strong> {primaryVariants.join(" · ")}
                </p>
              ) : null}
              <p className="rm-p">{map.primary.summary}</p>
              <details className={styles.whatCountedDetails}>
                <summary className={styles.whatCountedSummary}>
                  What counted from {words.noun} ({primaryWhatCounted.length})
                </summary>
                <ul className={styles.whatCountedList}>
                  {primaryWhatCounted.map((quote) => (
                    <li key={quote}>&ldquo;{quote}&rdquo;</li>
                  ))}
                </ul>
              </details>
              {primarySearches.length > 0 ? (
                <div className={styles.searchGroup}>
                  <span className={styles.fieldLabel}>LinkedIn / Indeed search strings</span>
                  <ul className={styles.searchList}>
                    {primarySearches.map((query) => (
                      <li key={query} className={styles.searchStringRow}>
                        <code className={styles.searchCode}>{query}</code>
                        <CopyTextButton value={query} />
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {map.primary.honestNote ? (
                <div className={styles.honestCallout} data-testid="career-map-honest-note">
                  <strong>Honest note:</strong> {map.primary.honestNote}
                </div>
              ) : null}
            </article>

            {map.alternates.map((altEntry, altIndex) => {
              const titleObj = getCareerMapTitle(altEntry.titleId);
              if (!titleObj) return null;
              const altBench = formatBlsBenchmark(titleObj.id);
              const altProfile = getCareerMapRoleProfile(titleObj.id);
              const altFit = altEntry.fit ?? "good";
              const altVariants = altEntry.titleVariants?.length ? altEntry.titleVariants : altProfile?.titleVariants ?? [];
              const altWhatCounted = altEntry.whatCounted?.length ? altEntry.whatCounted : [];
              const altSearches = altEntry.searchStrings?.length ? altEntry.searchStrings : altProfile?.defaultSearchStrings ?? [];

              return (
                <article className={styles.roleCard} key={titleObj.id} data-testid="career-map-alternate">
                  <div className={styles.roleCardHead}>
                    <div>
                      <span className={styles.fieldLabel}>
                        Option {altIndex + 2} · {CAREER_MAP_FIT_LABELS[altFit]} · {getCareerMapLine(titleObj.line).label} line
                      </span>
                      <h3 className={styles.h3}>{titleObj.title}</h3>
                      <p className="rm-small">{CAREER_MAP_FIT_DESCRIPTIONS[altFit]}</p>
                    </div>
                    {altBench ? (
                      <div className={styles.rolePayBox}>
                        <span className={styles.rolePayValue}>{altBench.rangeText}</span>
                        <span className="rm-small">{altBench.citationText}</span>
                      </div>
                    ) : null}
                  </div>
                  {altVariants.length > 0 ? (
                    <p className="rm-small">
                      <strong>Also hired as:</strong> {altVariants.join(" · ")}
                    </p>
                  ) : null}
                  <p className="rm-p">{altEntry.reason}</p>
                  <p className="rm-small">{titleObj.blurb}</p>
                  {altWhatCounted.length > 0 ? (
                    <details className={styles.whatCountedDetails}>
                      <summary className={styles.whatCountedSummary}>
                        What counted from {words.noun} ({altWhatCounted.length})
                      </summary>
                      <ul className={styles.whatCountedList}>
                        {altWhatCounted.map((quote) => (
                          <li key={quote}>&ldquo;{quote}&rdquo;</li>
                        ))}
                      </ul>
                    </details>
                  ) : null}
                  {altSearches.length > 0 ? (
                    <div className={styles.searchGroup}>
                      <span className={styles.fieldLabel}>Job board searches</span>
                      <ul className={styles.searchList}>
                        {altSearches.slice(0, 2).map((query) => (
                          <li key={query} className={styles.searchStringRow}>
                            <code className={styles.searchCode}>{query}</code>
                            <CopyTextButton value={query} />
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {altEntry.honestNote ? (
                    <p className="rm-small">
                      <strong>Watch out for:</strong> {altEntry.honestNote}
                    </p>
                  ) : null}
                </article>
              );
            })}
          </div>
        </section>

        <section className={`rm-container ${styles.wrap} ${styles.sectionStack}`} aria-labelledby="career-map-translations">
          <h2 id="career-map-translations" className={styles.h2}>
            What you did, translated
          </h2>
          <p className={styles.intro}>
            Each row starts with a line from {words.noun}. &ldquo;{CAREER_MAP_DESTINATION_LABEL}&rdquo; is the AI-era skill that work can grow
            into, not something you already do; the gaps below say what you still have to show.
          </p>
          <ul className={styles.translations} data-testid="career-map-translations">
            {map.translations.map((row, index) => (
              <li className={styles.translation} key={`${row.now}-${index}`}>
                <div className={styles.translationFrom}>
                  <span className={styles.fieldLabel}>{words.fromLabel}</span>
                  <p className={styles.quote}>{`“${row.evidence}”`}</p>
                </div>
                <div className={styles.translationNow}>
                  <span className={styles.fieldLabelNew}>{CAREER_MAP_DESTINATION_LABEL}</span>
                  <span className={styles.now}>{row.now}</span>
                  <p className={styles.explanation}>{row.explanation}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {map.primary.bulletRewrites?.length ? (
          <section className={`rm-container ${styles.wrap} ${styles.sectionStack}`} aria-labelledby="career-map-rewrites" data-testid="career-map-bullet-rewrites">
            <h2 id="career-map-rewrites" className={styles.h2}>
              How to frame it on your résumé
            </h2>
            <p className={styles.intro}>
              We never invent metrics you didn&apos;t give us. Fill in any bracketed slot like <code className={styles.searchCode}>[add your number]</code> before sending.
            </p>
            <div className={styles.rewriteGrid}>
              {map.primary.bulletRewrites.map((rw, idx) => (
                <article key={`${rw.evidence}-${idx}`} className={styles.rewriteCard}>
                  <div className={styles.rewriteCol}>
                    <span className={styles.fieldLabel}>Before</span>
                    <p className="rm-p">{rw.before}</p>
                  </div>
                  <div className={styles.rewriteCol}>
                    <span className={styles.fieldLabelNew}>AI-era framing</span>
                    <p className="rm-p" style={{ fontWeight: 500, color: "var(--rm-ink)" }}>
                      {rw.after}
                    </p>
                    <CopyTextButton value={rw.after} label="Copy bullet" />
                  </div>
                </article>
              ))}
            </div>
          </section>
        ) : null}

        <section className={styles.band}>
          <div className={`rm-container ${styles.wrap} ${styles.bandInner}`}>
            {map.primary.polishChecklist?.length ? (
              <div className={styles.bandColumn} data-testid="career-map-polish-checklist">
                <h2 className={`${styles.h2} ${styles.h2Small}`}>Two-week skill polish checklist</h2>
                <ul className={styles.gapList}>
                  {map.primary.polishChecklist.map((item, idx) => (
                    <li className={styles.gap} key={`${item.skill}-${idx}`}>
                      <span aria-hidden="true" className={styles.gapRing} />
                      <span className={styles.gapText}>
                        <span>
                          <strong>{item.skill}</strong> ({item.durationLabel})
                        </span>
                        {item.stepHint ? <span className={styles.gapClose}>{item.stepHint}</span> : null}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className={styles.bandColumn}>
              <h2 className={`${styles.h2} ${styles.h2Small}`}>{words.gapsHeading}</h2>
              <ul className={styles.gapList}>
                {map.gaps.map((gap, index) => (
                  <li className={styles.gap} key={`${gap.gap}-${index}`}>
                    <span aria-hidden="true" className={styles.gapRing} />
                    <span className={styles.gapText}>
                      <span>{gap.gap}</span>
                      <span className={styles.gapClose}>Close it: {gap.closeWith}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section className={`rm-container ${styles.wrap} ${styles.proofSection}`} aria-labelledby="career-map-proof">
          <div className={styles.proofHead}>
            <h2 id="career-map-proof" className={styles.h2}>
              Your live proof project &amp; studio plan
            </h2>
            <p className="rm-p">
              {modelLabIntent
                ? "Build this concrete artifact, publish your site and build log, then train your model in Model Lab."
                : "Don't claim you can do the job — build one small artifact in your own field and show it."}
            </p>
          </div>

          {map.primary.liveProofProject ? (
            <article className={styles.liveProjectCard} data-testid="career-map-live-proof-project">
              <div className={styles.roleCardHead}>
                <div>
                  <span className={styles.fieldLabelNew}>
                    Recommended proof artifact · {map.primary.liveProofProject.artifactType}
                  </span>
                  <h3 className={styles.h3}>{map.primary.liveProofProject.title}</h3>
                </div>
                <span className="rm-chip rm-chip--green">Includes verified skill badge in Proof Studio</span>
              </div>
              <p className="rm-p">
                <strong>What it does:</strong> {map.primary.liveProofProject.whatItDoes}
              </p>
              <p className="rm-p">
                <strong>What it proves:</strong> {map.primary.liveProofProject.whatItProves}
              </p>
              <div>
                <span className={styles.fieldLabel}>Weekend build steps</span>
                <ol className={styles.whatCountedList}>
                  {map.primary.liveProofProject.buildSteps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </div>
              {map.primary.liveProofProject.interviewTalkTrack ? (
                <p className="rm-small">
                  <strong>How to explain this in an interview:</strong> {map.primary.liveProofProject.interviewTalkTrack}
                </p>
              ) : null}
            </article>
          ) : null}

          <ol className={styles.proofCards}>
            <li className={styles.proofCard}>
              <span className={styles.fieldLabelNew}>1. Live proof site</span>
              <h3 className={styles.h3}>{plan.site.headline}</h3>
              <p className="rm-p">{plan.site.summary}</p>
            </li>
            <li className={styles.proofCard}>
              <span className={styles.fieldLabelNew}>2. Voice model</span>
              <h3 className={styles.h3}>
                {plan.model.name}, tuned on your {plan.model.sampleType}
              </h3>
              <p className="rm-p">{plan.model.summary}</p>
              <p className="rm-small">
                How it is tuned: {VOICE_MODEL_METHOD_LABEL.toLowerCase()}. To change the model&apos;s weights, train the same samples in Model Lab.
              </p>
            </li>
            <li className={styles.proofCard}>
              <span className={styles.fieldLabelNew}>3. Build log</span>
              <h3 className={styles.h3}>{`“${plan.buildLog.firstPostTitle}”`}</h3>
              <p className="rm-p">{plan.buildLog.summary}</p>
            </li>
            {modelLabIntent ? (
              <li className={styles.proofCard} data-testid="career-map-model-lab-card">
                <span className={styles.fieldLabelNew}>Then: Model Lab</span>
                <h3 className={styles.h3}>Fine-tune a real model on your {plan.model.sampleType}</h3>
                <p className="rm-p">
                  Use the same samples to train a LoRA adapter on an open model, watch the loss curve, and compare your model with the untuned
                  base on any prompt. Real fine-tuning: the weights change.
                </p>
              </li>
            ) : null}
          </ol>

          <div className={styles.ctaRow}>
            <CareerMapCtaLink
              href={ctaHref}
              label={
                modelLabIntent
                  ? signedIn
                    ? "Open Model Lab"
                    : "Start the 7-day trial, open Model Lab"
                  : signedIn
                    ? "Start building in Proof Studio"
                    : `Start building for ${primary.title}, free for 7 days`
              }
              mapId={mapId}
              titleId={primary.id}
              placement="proof_plan"
              className="rm-btn rm-btn--primary rm-btn--lg"
              testId="career-map-cta-proof"
            />
            <span className={styles.ctaNote} data-testid="career-map-trial-clarity">
              {signedIn
                ? "Proof Studio is part of the Career Builder plan."
                : "Free for 7 days, then $49.99/month (or $299/year). Card required. Cancel any time before day 7 and you pay nothing."}
            </span>
          </div>
          {showEmailForm ? (
            <div className={styles.proofEmailWrap}>
              <CareerMapEmailForm
                token={token}
                mapId={mapId}
                placement="proof_plan"
                inputId="save-email-proof"
                testId="career-map-email-form-proof"
                heading="Just want the map? Email me a copy"
                description="Keep your free map link in your inbox so you can revisit your roles, search strings, and build steps any time."
                buttonVariant="ink"
              />
            </div>
          ) : null}
        </section>

        <section className={`rm-container ${styles.wrap} ${styles.saveSection}`} aria-label="Compare or manage your map">
          <div className={styles.footerManageRow}>
            <a href={`/map?compare=${encodeURIComponent(token)}`} className={styles.compareLink} data-testid="career-map-compare-cta">
              Have another version of {words.noun}? See which framing lands better →
            </a>
            {canDelete ? <DeleteCareerMapButton token={token} mapId={mapId} /> : null}
          </div>
          <p className={styles.disclaimer} data-testid="career-map-disclaimer">
            {CAREER_MAP_DISCLAIMER} National pay ranges cite U.S. Bureau of Labor Statistics OEWS wage data (May 2025, 25th–75th percentile).
          </p>
        </section>
      </main>
      <RemapSiteFooter />
    </div>
  );
}

function StatusShell({ children, testId }: { children: React.ReactNode; testId: string }) {
  return (
    <div className={`rm ${styles.pageRoot} ${styles.narrowFooter}`} data-testid={testId}>
      <header className="rm-header">
        <div className={`rm-container ${styles.wrap} ${styles.headerInner}`}>
          <div className={styles.headerBrand}>
            <RemapBrand />
          </div>
        </div>
      </header>
      <main className={`rm-container ${styles.wrap} ${styles.statusSection}`}>
        <div className={styles.statusCard}>{children}</div>
      </main>
      <RemapSiteFooter />
    </div>
  );
}

export function CareerMapGeneratingState() {
  return (
    <StatusShell testId="career-map-generating">
      <p className={styles.kicker}>Career map</p>
      <h1 className={`rm-h1 ${styles.inputH1}`}>Your map is still being drawn</h1>
      <p className={styles.lede}>It usually takes 10 to 30 seconds. This page will show the map as soon as it is ready.</p>
      <div className={styles.progressTrack} aria-hidden="true">
        <span className={styles.progressDot} />
        <span className={styles.progressLine} />
        <span className={`${styles.progressDot} ${styles.progressDotNew}`} />
      </div>
      <CareerMapAutoRefresh />
    </StatusShell>
  );
}

export function CareerMapFailedState({ reason }: { reason: string | null }) {
  return (
    <StatusShell testId="career-map-failed">
      <p className={styles.kicker}>Career map</p>
      <h1 className={`rm-h1 ${styles.inputH1}`}>We couldn&apos;t draw this map</h1>
      <p className={styles.lede}>{describeStoredFailure(reason)}</p>
      <p className="rm-p">We never show a map we can&apos;t back with your own words. Drawing it again is free.</p>
      <div className={styles.statusActions}>
        <a href="/map" className="rm-btn rm-btn--primary" data-testid="career-map-retry">
          Try again
        </a>
      </div>
    </StatusShell>
  );
}

export function CareerMapNotFoundState() {
  return (
    <StatusShell testId="career-map-not-found">
      <p className={styles.kicker}>Career map</p>
      <h1 className={`rm-h1 ${styles.inputH1}`}>We couldn&apos;t find that map</h1>
      <p className={styles.lede}>The link may be incomplete. You can draw a new map in 10 to 30 seconds.</p>
      <div className={styles.statusActions}>
        <a href="/map" className="rm-btn rm-btn--primary">
          Draw a new map
        </a>
      </div>
    </StatusShell>
  );
}
