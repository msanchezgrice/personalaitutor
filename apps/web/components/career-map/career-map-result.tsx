import React from "react";
import {
  CAREER_MAP_FIT_DESCRIPTIONS,
  CAREER_MAP_FIT_LABELS,
  getCareerMapLine,
  getCareerMapTitle,
  type CareerMap,
  type CareerMapLineId,
  type CareerMapSearchQuery,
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
  DeleteCareerMapButton,
  type CareerMapViewer,
} from "./career-map-actions";
import { CAREER_MAP_DESTINATION_LABEL, careerMapSourceWords, describeStoredFailure } from "./input-helpers";
import styles from "./career-map.module.css";

/**
 * The career map result: 4 matched AI-era roles (primary + 3 alternates)
 * with quoted lines ("What counted") and suggested LinkedIn/Indeed search strings
 * on every role card, grounded skill translations, gaps, live proof & badge plan,
 * two-step save + transparent trial offer, and delete.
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
  const alternates = map.alternates.slice(0, 3).flatMap((entry) => {
    const title = getCareerMapTitle(entry.titleId);
    return title ? [{ title, reason: entry.reason }] : [];
  });
  return { map, primary, line: getCareerMapLine(primary.line), alternates };
}

function RoleSearchQueries({
  queries,
  testId,
}: {
  queries?: CareerMapSearchQuery[];
  testId: string;
}) {
  if (!queries?.length) return null;
  return (
    <div className={styles.searchQueriesBlock} data-testid={testId}>
      <p className={styles.searchQueriesLabel}>
        Suggested job searches <span className={styles.searchQueriesHint}>(search live boards yourself)</span>
      </p>
      <ul className={styles.searchQueriesList}>
        {queries.map((item) => (
          <li key={item.query} className={styles.searchQueryRow}>
            <span className={styles.searchQueryText}>&ldquo;{item.query}&rdquo;</span>
            <span className={styles.searchQueryLinks}>
              <a
                href={item.linkedinUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.searchQueryLink}
              >
                LinkedIn →
              </a>
              <a
                href={item.indeedUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.searchQueryLink}
              >
                Indeed →
              </a>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const FIELD_LABEL_ACRONYMS: Record<string, string> = {
  ai: "AI",
  b2b: "B2B",
  b2c: "B2C",
  crm: "CRM",
  cx: "CX",
  erp: "ERP",
  hr: "HR",
  it: "IT",
  ml: "ML",
  pr: "PR",
  qa: "QA",
  saas: "SaaS",
  seo: "SEO",
  ux: "UX",
  wfm: "WFM",
};

/**
 * Formats raw kebab-case or snake_case industry slugs (e.g. "healthcare-ops", "it_support")
 * into clean Title Case ("Healthcare Ops", "IT Support") while preserving human-formatted
 * labels like "Game Studio" or "B2B SaaS".
 */
export function formatCareerMapFieldLabel(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return trimmed;
  const looksLikeSlug = /^[a-z0-9]+(?:[-_][a-z0-9]+)+$/.test(trimmed) || /^[a-z0-9]+$/.test(trimmed);
  if (!looksLikeSlug) return trimmed;
  return trimmed
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => FIELD_LABEL_ACRONYMS[part.toLowerCase()] ?? `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join(" ");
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
  /** True when the map was drawn from a brief one-line description. */
  isShortInput?: boolean;
  /** Absolute share URL of this page. */
  shareUrl: string;
  /** The visitor came in through a fine-tuning ad page: lead with hands-on AI studio. */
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
  isShortInput = false,
  shareUrl,
  modelLabIntent = false,
}: CareerMapResultProps) {
  const resolved = resolveCareerMap(map);
  if (!resolved) {
    return <CareerMapFailedState reason="CAREER_MAP_INVALID_OUTPUT:UNKNOWN_TITLE_ID" />;
  }
  const { primary, alternates } = resolved;
  // Only the person who drew the map can save or delete it; a visitor on a shared link cannot.
  const showEmailForm = !hasEmail && !signedIn && viewer === "owner";
  const canDelete = viewer === "owner";
  const labHref = signedIn ? MODEL_LAB_SIGNED_IN_HREF : MODEL_LAB_TRIAL_HREF;
  const ctaHref = modelLabIntent ? labHref : signupHref(signedIn);
  const evidenceCount = map.translations.length;
  const plan = map.proofPlan;
  const words = careerMapSourceWords(source);
  const primaryWhatCounted = map.primary.whatCounted?.length
    ? map.primary.whatCounted
    : map.translations.map((row) => row.evidence);
  const displayedAlternates = map.alternates.slice(0, 3);
  const totalRolesCount = 1 + alternates.length;

  return (
    <div className={`rm ${styles.pageRoot} ${styles.resultPageRoot} ${styles.narrowFooter}`} data-testid="career-map-result">
      <CareerMapViewTracking mapId={mapId} titleId={primary.id} fit={map.primary.fit} viewer={viewer} signedIn={signedIn} />
      <MapHeader
        shareUrl={shareUrl}
        showSave={showEmailForm}
        cta={
          <CareerMapCtaLink
            href={ctaHref}
            label={signedIn ? "Open Career Builder" : modelLabIntent ? "Get 90-Day Access" : "Start building"}
            mapId={mapId}
            titleId={primary.id}
            placement="header"
            className="rm-btn rm-btn--primary rm-btn--sm"
            testId="career-map-cta-header"
          />
        }
      />

      <main>
        <section className={`rm-container ${styles.wrap} ${styles.titleBlock}`} aria-labelledby="career-map-title">
          <p className={styles.kicker}>
            {kicker(map, source)} · Here&apos;s where your experience fits.
          </p>
          <h1 id="career-map-title" className={`rm-h1 ${styles.title}`}>
            Your top match: <span className={`rm-accent ${styles.titleName}`}>{primary.title}</span>
          </h1>
          <p className={styles.lede}>
            {map.primary.summary} {totalRolesCount} matched AI-era roles ranked by how closely your work fits.
          </p>
          <div className={styles.chips}>
            <span className={map.primary.fit === "stretch" ? "rm-chip" : "rm-chip rm-chip--green"} data-testid="career-map-fit" title={CAREER_MAP_FIT_DESCRIPTIONS[map.primary.fit]}>
              {CAREER_MAP_FIT_LABELS[map.primary.fit]}
            </span>
            <span className={`rm-chip ${styles.chipQuiet}`}>
              Backed by {evidenceCount} line{evidenceCount === 1 ? "" : "s"} of {words.noun}
            </span>
          </div>
          {isShortInput && viewer === "owner" ? (
            <p className="rm-small" data-testid="career-map-short-input-hint">
              Mapped from a quick summary — <a href="/map">add more detail to sharpen your matches →</a>
            </p>
          ) : null}
        </section>

        {showEmailForm ? (
          <section id="save" className={`rm-container ${styles.wrap} ${styles.saveTopSection}`} aria-label="Keep this map">
            <CareerMapEmailForm
              token={token}
              mapId={mapId}
              topRoleId={primary.id}
              topRoleTitle={primary.title}
              totalRolesCount={totalRolesCount}
              signupHref={ctaHref}
            />
          </section>
        ) : null}

        <section className={`rm-container ${styles.wrap} ${styles.verdictPassSection}`} aria-label="Next step: build live proof">
          <div className={styles.verdictPassCard} data-testid="career-map-verdict-pass-cta">
            <div className={styles.verdictPassCopy}>
              <p className={styles.verdictPassTitle}>
                {signedIn
                  ? `Ready to build proof for ${primary.title}?`
                  : `Build live proof for ${primary.title} in 90 days`}
              </p>
              <p className="rm-small">
                {signedIn
                  ? "Open Career Builder for your portfolio site, live proof tool, verified LinkedIn badges, and AI coach."
                  : "$99 one-time · no subscription · 7-day money-back guarantee. Portfolio site + live proof tool + verified LinkedIn badges. Prefer monthly? $49.99/mo."}
              </p>
            </div>
            <CareerMapCtaLink
              href={ctaHref}
              label={signedIn ? "Open Career Builder" : "Get 90-Day Access — $99"}
              mapId={mapId}
              titleId={primary.id}
              placement="verdict"
              className="rm-btn rm-btn--primary rm-btn--sm"
              testId="career-map-cta-verdict"
            />
          </div>
        </section>

        <section className={`rm-container ${styles.wrap} ${styles.routeSection}`} aria-label="Your route">
          <div className={styles.routeCard}>
            <RouteMap
              fromTitle={map.person.previousTitle}
              fromField={formatCareerMapFieldLabel(map.person.previousField)}
              toTitle={primary.title}
              toLineId={primary.line}
              alternates={alternates.map((entry) => entry.title.title)}
            />
          </div>
        </section>

        {/* 4 Matched Role Cards */}
        <section className={`rm-container ${styles.wrap} ${styles.sectionStack}`} aria-labelledby="career-map-roles">
          <h2 id="career-map-roles" className={styles.h2}>
            Your {totalRolesCount} matched AI-era roles
          </h2>
          <p className={styles.intro}>
            Ranked by how closely what you have done carries over. Each card quotes what counted from {words.noun} and gives suggested LinkedIn and Indeed search strings.
          </p>

          <div className={styles.roleCards} data-testid="career-map-role-cards">
            <article className={`${styles.roleCard} ${styles.roleCardPrimary}`} data-testid="career-map-primary-card">
              <div className={styles.roleCardHead}>
                <div>
                  <span className={styles.fieldLabelNew}>Top match · {CAREER_MAP_FIT_LABELS[map.primary.fit]}</span>
                  <h3 className={styles.h3}>{primary.title}</h3>
                  <p className="rm-small">{CAREER_MAP_FIT_DESCRIPTIONS[map.primary.fit]}</p>
                </div>
              </div>
              <p className="rm-p">{map.primary.summary}</p>
              <details className={styles.whatCountedDetails} open data-testid="career-map-what-counted-primary">
                <summary className={styles.whatCountedSummary}>
                  What counted from {words.noun} ({primaryWhatCounted.length})
                </summary>
                <ul className={styles.whatCountedList}>
                  {primaryWhatCounted.map((quote) => (
                    <li key={quote}>&ldquo;{quote}&rdquo;</li>
                  ))}
                </ul>
              </details>
              <RoleSearchQueries queries={map.primary.searchQueries} testId="career-map-search-queries-primary" />
            </article>

            {displayedAlternates.map((altEntry, altIndex) => {
              const titleObj = getCareerMapTitle(altEntry.titleId);
              if (!titleObj) return null;
              const altFit = altEntry.fit ?? "good";
              const altWhatCounted = altEntry.whatCounted?.length ? altEntry.whatCounted : [];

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
                  </div>
                  <p className="rm-p">{altEntry.reason}</p>
                  <p className="rm-small">{titleObj.blurb}</p>
                  {altWhatCounted.length > 0 ? (
                    <details className={styles.whatCountedDetails} data-testid={`career-map-what-counted-alt-${altIndex}`}>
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
                  <RoleSearchQueries queries={altEntry.searchQueries} testId={`career-map-search-queries-alt-${altIndex}`} />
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

        <section className={styles.band}>
          <div className={`rm-container ${styles.wrap} ${styles.bandInner}`}>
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
              Your live proof &amp; badge plan
            </h2>
            <p className="rm-p">
              Don&apos;t just claim you fit the title — work through guided skill modules with an AI coach, publish your own public portfolio site (yourname.myaiskilltutor.app) with a live, interactive proof tool, earn verified skill badges anyone can check, and keep a public build log.
            </p>
            <div className={styles.liveDemoBar} data-testid="career-map-live-demos">
              <a href="/u/demo" className="rm-btn rm-btn--secondary rm-btn--sm" data-testid="career-map-live-tool-demo">
                Try live interactive proof tool demo →
              </a>
              <a href="/verify/demo-ai-workflow-ops" className="rm-btn rm-btn--secondary rm-btn--sm" data-testid="career-map-verified-badge-demo">
                Inspect checkable verified badge →
              </a>
            </div>
          </div>

          <ol className={styles.proofCards}>
            <li className={styles.proofCard}>
              <span className={styles.fieldLabelNew}>1. Public portfolio site &amp; interactive live tool</span>
              <h3 className={styles.h3}>{plan.site.headline}</h3>
              <p className="rm-p">{plan.site.summary}</p>
              <p className="rm-small">
                Includes a live, interactive proof tool on your public portfolio site (yourname.myaiskilltutor.app) that hiring managers can run directly.{" "}
                <a href="/u/demo">See live demo</a>.
              </p>
            </li>
            <li className={styles.proofCard}>
              <span className={styles.fieldLabelNew}>2. Custom AI writing &amp; workflow style</span>
              <h3 className={styles.h3}>
                {plan.model.name}, tuned on your {plan.model.sampleType}
              </h3>
              <p className="rm-p">{plan.model.summary}</p>
              <p className="rm-small">
                How it is tuned: {VOICE_MODEL_METHOD_LABEL.toLowerCase()}.
              </p>
            </li>
            <li className={styles.proofCard}>
              <span className={styles.fieldLabelNew}>3. Build log</span>
              <h3 className={styles.h3}>{`“${plan.buildLog.firstPostTitle}”`}</h3>
              <p className="rm-p">{plan.buildLog.summary}</p>
            </li>
            <li className={styles.proofCard} data-testid="career-map-verified-badge-card">
              <span className={styles.fieldLabelNew}>4. Verified skill badge</span>
              <h3 className={styles.h3}>Verified skill badges anyone can check — add them to LinkedIn</h3>
              <p className="rm-p">
                Complete a guided skill module and linked artifact to earn a Verified Skill Badge with its own verification code, embeddable SVG, and Add to LinkedIn link. Earned badges stay verifiable forever.
              </p>
              <p className="rm-small">
                No sign-in required for employers to check.{" "}
                <a href="/verify/demo-ai-workflow-ops">Inspect example badge</a>.
              </p>
            </li>
            {modelLabIntent ? (
              <li className={styles.proofCard} data-testid="career-map-model-lab-card">
                <span className={styles.fieldLabelNew}>Then: Hands-on AI tuning studio</span>
                <h3 className={styles.h3}>Fine-tune a real open model on your {plan.model.sampleType}</h3>
                <p className="rm-p">
                  Use the same samples to train an open AI model, watch the loss curve, and compare your model with the untuned
                  base on any prompt. Real fine-tuning: the weights change.
                </p>
              </li>
            ) : null}
          </ol>

          <div className={styles.ctaRow}>
            <CareerMapCtaLink
              href={ctaHref}
              label={signedIn ? "Open Career Builder" : "Get 90-Day Access — $99"}
              mapId={mapId}
              titleId={primary.id}
              placement="proof_plan"
              className="rm-btn rm-btn--primary rm-btn--lg"
              testId="career-map-cta-proof"
            />
            <span className={styles.ctaNote} data-testid="career-map-trial-clarity">
              {signedIn
                ? "Your public portfolio site, live proof tools, verified skill badges, guided skill modules, and build logs are ready in Career Builder."
                : "$99 one-time for 90 days · no subscription · 7-day money-back guarantee. Prefer monthly? $49.99/mo with a 7-day trial."}
            </span>
          </div>
          {showEmailForm ? (
            <div className={styles.proofEmailWrap}>
              <CareerMapEmailForm
                token={token}
                mapId={mapId}
                topRoleId={primary.id}
                topRoleTitle={primary.title}
                totalRolesCount={totalRolesCount}
                signupHref={ctaHref}
                placement="proof_plan"
                inputId="save-email-proof"
                testId="career-map-email-form-proof"
                heading="Not ready yet? Email me my free map"
                description={`Keep your free map link in your inbox so you can revisit your ${totalRolesCount} roles, search strings, translations, and build plan anytime.`}
                buttonVariant="ink"
              />
            </div>
          ) : null}
        </section>

        <section className={`rm-container ${styles.wrap} ${styles.saveSection}`} aria-label="Manage your map">
          <div className={styles.footerManageRow}>
            {canDelete ? <DeleteCareerMapButton token={token} mapId={mapId} /> : null}
          </div>
          <p className={styles.disclaimer} data-testid="career-map-disclaimer">
            {CAREER_MAP_DISCLAIMER}
          </p>
        </section>
      </main>
      <div className={styles.mobileStickyBar} role="region" aria-label="Quick actions" data-testid="career-map-mobile-bar">
        {showEmailForm ? (
          <a href="#save" className="rm-btn rm-btn--secondary rm-btn--sm" data-testid="career-map-mobile-save">
            Save my map
          </a>
        ) : null}
        <CareerMapCtaLink
          href={ctaHref}
          label={signedIn ? "Open Career Builder" : "$99 90-Day Pass"}
          mapId={mapId}
          titleId={primary.id}
          placement="mobile_bar"
          className="rm-btn rm-btn--primary rm-btn--sm"
          testId="career-map-mobile-pass"
        />
      </div>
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
