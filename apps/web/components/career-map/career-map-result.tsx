import React from "react";
import {
  CAREER_MAP_FIT_DESCRIPTIONS,
  CAREER_MAP_FIT_LABELS,
  CAREER_MAP_VISITOR_PROOF_PLAN,
  describeCareerMapRole,
  describeCareerMapRoles,
  getCareerMapLine,
  type CareerMap,
  type CareerMapFit,
  type CareerMapLineId,
  type CareerMapRoleDescription,
  type CareerMapSource,
  VOICE_MODEL_METHOD_LABEL,
} from "@aitutor/shared";
import { RouteMap } from "@/components/remap/route-map";
import { ResumeUpdateBlock, ResumeUpdateIntro, hasResumeUpdate } from "@/components/remap/resume-update";
import { RemapBrand, RemapSiteFooter } from "@/components/remap/site-chrome";
import {
  CAREER_MAP_OFFER_CTA,
  CAREER_MAP_OFFER_NAME,
  CAREER_MAP_OFFER_PRICE_SENTENCE,
  CAREER_MAP_SIGNED_IN_HREF,
  CAREER_MAP_SIGNED_IN_LABEL,
  MODEL_LAB_SIGNED_IN_LABEL,
  careerMapSignupHref,
} from "@/lib/career-map/constants";
import { MODEL_LAB_SIGNED_IN_HREF, MODEL_LAB_TRIAL_HREF } from "@/lib/model-lab/intent";
import {
  CareerMapAutoRefresh,
  CareerMapCtaLink,
  CareerMapEmailForm,
  CareerMapMobileBar,
  CareerMapViewTracking,
  CopyLinkButton,
  DeleteCareerMapButton,
  type CareerMapViewer,
} from "./career-map-actions";
import { CAREER_MAP_DESTINATION_LABEL, careerMapEvidenceLabel, careerMapSourceWords, describeStoredFailure } from "./input-helpers";
import { RoleAboutLink, RoleCount, RoleDetails, RoleLabels, RoleSearch } from "./role-facts";
import styles from "./career-map.module.css";

/**
 * One line under the top match saying how close it is. A job the person already
 * holds is not "under a different title", and a later step already carries its
 * barrier sentence, so those cases get their own wording or none.
 */
export function primaryFitSentence(fit: CareerMapFit, role: { moveType: string | null; reach: string } | null): string | null {
  if (role?.moveType === "same-title") {
    return fit === "stretch" ? CAREER_MAP_FIT_DESCRIPTIONS.stretch : "Employers still post this job under the title you hold. What changed is the work postings describe.";
  }
  if (role && role.reach !== "open") return null;
  return CAREER_MAP_FIT_DESCRIPTIONS[fit];
}

/**
 * The career map result: 4 matched roles (primary + 3 alternates), each card
 * led by the job title employers post, its dated posting count and exact-title
 * job searches built in code, with quoted lines ("What counted"); grounded
 * skill translations with optional résumé-updater lines (owner only); gaps;
 * live proof & badge plan; two-step save + transparent offer; and delete. Old
 * maps with retired title ids render through the catalog's legacy resolver.
 * A visitor on a shared link sees neither the previous title nor the previous
 * field, nor the translation rows, and sees a general proof plan in place of
 * the person's own.
 */

export { CAREER_MAP_OFFER_NAME, CAREER_MAP_OFFER_PRICE_SENTENCE };

/** Paid call-to-action label: the offer's one name, with the price where there is room. */
const OFFER_CTA = CAREER_MAP_OFFER_CTA;

/** id of the top-match card; the mobile purchase bar appears once the reader has scrolled past it. */
const TOP_MATCH_CARD_ID = "career-map-primary-card";

export const CAREER_MAP_DISCLAIMER =
  "This map is a starting hypothesis drawn from the text you gave us. It is not a hiring prediction, and the title is a suggestion, not a credential.";

export type ResolvedCareerMapAlternate = {
  role: CareerMapRoleDescription;
  entry: CareerMap["alternates"][number];
};

export type ResolvedCareerMap = {
  map: CareerMap;
  primary: CareerMapRoleDescription;
  line: { id: CareerMapLineId; label: string; color: string };
  alternates: ResolvedCareerMapAlternate[];
};

/**
 * Describes every role through the catalog (live and retired ids alike).
 * Returns null only when the primary id is unknown to every catalog; unknown
 * alternates are left out. Model-written search queries on old maps are never
 * used: searches are rebuilt from the posted title.
 */
export function resolveCareerMap(map: CareerMap): ResolvedCareerMap | null {
  const roles = describeCareerMapRoles(map);
  if (!roles.primary) return null;
  const options = { previousTitle: map.person?.previousTitle ?? null };
  const alternates = (map.alternates ?? []).slice(0, 3).flatMap((entry) => {
    const role = describeCareerMapRole(entry, options);
    return role ? [{ role, entry }] : [];
  });
  return { map, primary: roles.primary, line: getCareerMapLine(roles.primary.line), alternates };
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

/**
 * Shown in place of the previous job title on the route drawing for anyone but
 * the person who drew the map: their previous title is private.
 */
export const CAREER_MAP_VISITOR_FROM_LABEL = "Earlier experience";

/**
 * Heading of the proof plan section for anyone but the map's owner: they see
 * the general plan (CAREER_MAP_VISITOR_PROOF_PLAN), not this person's own.
 */
export const CAREER_MAP_VISITOR_PROOF_HEADING = "How a career map becomes live proof";

/** The previous job title for the map's owner; a neutral label for everyone else. */
export function careerMapFromTitle(map: CareerMap, viewer: CareerMapViewer): string {
  return viewer === "owner" ? map.person.previousTitle : CAREER_MAP_VISITOR_FROM_LABEL;
}

/**
 * The previous field label for the map's owner; null for everyone else, so the
 * route drawing leaves the old line unlabelled. The field is private too.
 */
export function careerMapFromField(map: CareerMap, viewer: CareerMapViewer): string | null {
  return viewer === "owner" ? formatCareerMapFieldLabel(map.person.previousField) : null;
}

function kicker(map: CareerMap, source: CareerMapSource) {
  const { drawn } = careerMapSourceWords(source);
  const name = map.person.displayName?.trim();
  return name ? `Career map for ${name} · ${drawn}` : `Your career map · ${drawn}`;
}

/** `claim`: the owner's signed claim (app/map/[token]/page.tsx), so sign-up links this map to the new account. */
export function signupHref(signedIn: boolean, claim?: string | null) {
  return signedIn ? CAREER_MAP_SIGNED_IN_HREF : careerMapSignupHref(claim);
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
  /** Signed claim for the owner's sign-up link (signed-out owner of an unlinked map only). */
  claim?: string | null;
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
  claim = null,
}: CareerMapResultProps) {
  const resolved = resolveCareerMap(map);
  if (!resolved) {
    return <CareerMapFailedState reason="CAREER_MAP_INVALID_OUTPUT:UNKNOWN_TITLE_ID" />;
  }
  const { primary, alternates } = resolved;
  // Only the person who drew the map can save or delete it; a visitor on a shared link cannot.
  const showEmailForm = !hasEmail && !signedIn && viewer === "owner";
  const canDelete = viewer === "owner";
  // The "then → posted as" rows show how the person's own work is worded now: private to the owner.
  const showTranslations = viewer === "owner";
  const labHref = signedIn ? MODEL_LAB_SIGNED_IN_HREF : MODEL_LAB_TRIAL_HREF;
  // A claim is only honoured for the owner; never put one in a visitor's links.
  const ctaHref = modelLabIntent ? labHref : signupHref(signedIn, viewer === "owner" ? claim : null);
  const signedInCtaLabel = modelLabIntent ? MODEL_LAB_SIGNED_IN_LABEL : CAREER_MAP_SIGNED_IN_LABEL;
  // The person's own plan names their old field and role: private to the owner. Visitors see the general plan.
  const plan = viewer === "owner" ? map.proofPlan : CAREER_MAP_VISITOR_PROOF_PLAN;
  const words = careerMapSourceWords(source);
  const mapTitleIds = [map.primary.titleId, ...(map.alternates ?? []).map((entry) => entry.titleId)];
  // Falls back to the translation rows' quoted résumé lines only (never their before/now wording).
  const primaryWhatCounted = map.primary.whatCounted?.length
    ? map.primary.whatCounted
    : map.translations.map((row) => row.evidence);
  // Counts the quotes listed in the top-match card, so the chip and the list always agree.
  const evidenceLabel = careerMapEvidenceLabel(primaryWhatCounted, words.noun);
  const firstGap = map.gaps[0] ?? null;
  const totalRolesCount = 1 + alternates.length;

  return (
    <div className={`rm ${styles.pageRoot} ${styles.resultPageRoot} ${styles.narrowFooter}`} data-testid="career-map-result">
      <CareerMapViewTracking mapId={mapId} titleId={primary.titleId} fit={map.primary.fit} viewer={viewer} signedIn={signedIn} />
      <MapHeader
        shareUrl={shareUrl}
        showSave={showEmailForm}
        cta={
          <CareerMapCtaLink
            href={ctaHref}
            label={signedIn ? signedInCtaLabel : CAREER_MAP_OFFER_NAME}
            mapId={mapId}
            titleId={primary.titleId}
            placement="header"
            className="rm-btn rm-btn--primary rm-btn--sm"
            testId="career-map-cta-header"
          />
        }
      />

      <main>
        <section className={`rm-container ${styles.wrap} ${styles.titleBlock}`} aria-labelledby="career-map-title">
          <p className={styles.kicker}>
            {kicker(map, source)}
          </p>
          <h1 id="career-map-title" className={`rm-h1 ${styles.title}`}>
            Your top match: <span className={`rm-accent ${styles.titleName}`}>{primary.postedTitle}</span>
          </h1>
          <p className={styles.lede}>
            {map.primary.summary} {totalRolesCount} job titles employers post, ranked by how closely your work fits.
          </p>
          <div className={styles.chips}>
            <span className={map.primary.fit === "stretch" ? "rm-chip" : "rm-chip rm-chip--green"} data-testid="career-map-fit" title={primaryFitSentence(map.primary.fit, primary) ?? undefined}>
              {CAREER_MAP_FIT_LABELS[map.primary.fit]}
            </span>
            {evidenceLabel ? <span className={`rm-chip ${styles.chipQuiet}`}>{evidenceLabel}</span> : null}
          </div>
          <nav className={styles.mapLinks} aria-label="Explore your map">
            <a href="#career-map-roles">Job matches →</a>
            {showTranslations && <a href="#career-map-translations">Experience →</a>}
            <a href="#career-map-skills">Skill gaps →</a>
            <a href="#career-map-proof">Project plan →</a>
          </nav>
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
              topRoleId={primary.titleId}
              topRoleTitle={primary.postedTitle}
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
                  ? `Ready to build proof for ${primary.postedTitle}?`
                  : `Build live proof for ${primary.postedTitle} in 90 days`}
              </p>
              <p className="rm-small">
                {signedIn
                  ? "Build your portfolio site, live proof tool and verified LinkedIn badges, with an AI coach that knows your map."
                  : `Portfolio site, live proof tool and verified LinkedIn badges. ${CAREER_MAP_OFFER_PRICE_SENTENCE}`}
              </p>
            </div>
            <CareerMapCtaLink
              href={ctaHref}
              label={signedIn ? signedInCtaLabel : OFFER_CTA}
              mapId={mapId}
              titleId={primary.titleId}
              placement="verdict"
              className="rm-btn rm-btn--primary rm-btn--sm"
              testId="career-map-cta-verdict"
            />
          </div>
        </section>

        <section className={`rm-container ${styles.wrap} ${styles.routeSection}`} aria-label="Your route">
          <div className={styles.routeCard}>
            <RouteMap
              fromTitle={careerMapFromTitle(map, viewer)}
              fromField={careerMapFromField(map, viewer)}
              toTitle={primary.postedTitle}
              toLineId={primary.line}
              alternates={alternates.map((entry) => entry.role.postedTitle)}
            />
          </div>
        </section>

        {/* 4 Matched Role Cards: title, labels, count and job searches first; details after. */}
        <section className={`rm-container ${styles.wrap} ${styles.sectionStack}`} aria-labelledby="career-map-roles">
          <h2 id="career-map-roles" className={styles.h2}>
            Your {totalRolesCount} matched job titles
          </h2>
          <p className={styles.intro}>
            Ranked by how closely what you have done carries over. Each card shows the title as employers post it, how many US postings used it
            recently, job searches for that exact title and what counted from {words.noun}.
          </p>

          <div className={styles.roleCards} data-testid="career-map-role-cards">
            <article id={TOP_MATCH_CARD_ID} className={`${styles.roleCard} ${styles.roleCardPrimary}`} data-testid="career-map-primary-card">
              <div className={styles.roleCardHead}>
                <div className={styles.roleCardHeadStack}>
                  <span className={styles.fieldLabelNew}>Top match · {CAREER_MAP_FIT_LABELS[map.primary.fit]}</span>
                  <h3 className={styles.h3}>{primary.postedTitle}</h3>
                  <RoleLabels role={primary} />
                </div>
              </div>
              <RoleCount role={primary} showMethod={Boolean(primary.count)} />
              <RoleSearch role={primary} showNote />
              {primaryFitSentence(map.primary.fit, primary) ? <p className="rm-small" data-testid="career-map-fit-sentence">{primaryFitSentence(map.primary.fit, primary)}</p> : null}
              <RoleDetails role={primary} />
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
              {firstGap ? (
                <dl className={styles.topMatchNext}>
                  <div data-testid="career-map-primary-missing">
                    <dt className={styles.fieldLabel}>Still missing</dt>
                    <dd>{firstGap.gap}</dd>
                  </div>
                  <div data-testid="career-map-primary-next-step">
                    <dt className={styles.fieldLabelNew}>Next step</dt>
                    <dd>{firstGap.closeWith}</dd>
                  </div>
                </dl>
              ) : null}
              <RoleAboutLink role={primary} />
            </article>

            {alternates.map(({ role, entry }, altIndex) => {
              const altFit = entry.fit ?? "good";
              const altWhatCounted = entry.whatCounted?.length ? entry.whatCounted : [];
              // The method line sits next to the first count on the page only.
              const showMethod = !primary.count && altIndex === alternates.findIndex((alt) => alt.role.count);

              return (
                <article className={styles.roleCard} key={`${role.titleId}-${altIndex}`} data-testid="career-map-alternate">
                  <div className={styles.roleCardHead}>
                    <div className={styles.roleCardHeadStack}>
                      <span className={styles.fieldLabel}>
                        Option {altIndex + 2} · {CAREER_MAP_FIT_LABELS[altFit]} · {getCareerMapLine(role.line).label} line
                      </span>
                      <h3 className={styles.h3}>{role.postedTitle}</h3>
                      <RoleLabels role={role} />
                    </div>
                  </div>
                  <RoleCount role={role} showMethod={showMethod} />
                  <RoleSearch role={role} />
                  <p className="rm-p">{entry.reason}</p>
                  <p className="rm-small">{role.blurb}</p>
                  <RoleDetails role={role} />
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
                  <RoleAboutLink role={role} />
                </article>
              );
            })}
          </div>
        </section>

        {showTranslations ? (
          <section className={`rm-container ${styles.wrap} ${styles.sectionStack}`} aria-labelledby="career-map-translations">
            <h2 id="career-map-translations" className={styles.h2}>
              What you did, translated
            </h2>
            <p className={styles.intro}>
              Each row pairs a line from {words.noun} with a skill you could develop. Look under &ldquo;{CAREER_MAP_DESTINATION_LABEL}&rdquo; for what to practice.
            </p>
            <ResumeUpdateIntro show={map.translations.some(hasResumeUpdate)} />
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
                    <ResumeUpdateBlock row={row} index={index} titleIds={mapTitleIds} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className={styles.band}>
          <div className={`rm-container ${styles.wrap} ${styles.bandInner}`}>
            <div className={styles.bandColumn}>
              <h2 id="career-map-skills" className={`${styles.h2} ${styles.h2Small}`}>{words.gapsHeading}</h2>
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
              {viewer === "owner" ? <>Your live proof &amp; badge plan</> : CAREER_MAP_VISITOR_PROOF_HEADING}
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
              <h3 className={styles.h3}>{viewer === "owner" ? `“${plan.buildLog.firstPostTitle}”` : plan.buildLog.firstPostTitle}</h3>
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
              label={signedIn ? signedInCtaLabel : OFFER_CTA}
              mapId={mapId}
              titleId={primary.titleId}
              placement="proof_plan"
              className="rm-btn rm-btn--primary rm-btn--lg"
              testId="career-map-cta-proof"
            />
            <span className={styles.ctaNote} data-testid="career-map-trial-clarity">
              {signedIn
                ? "Your public portfolio site, live proof tools, verified skill badges, guided skill modules, and build logs are ready in your dashboard."
                : CAREER_MAP_OFFER_PRICE_SENTENCE}
            </span>
          </div>
          {showEmailForm ? (
            <div className={styles.proofEmailWrap}>
              <CareerMapEmailForm
                token={token}
                mapId={mapId}
                topRoleId={primary.titleId}
                topRoleTitle={primary.postedTitle}
                totalRolesCount={totalRolesCount}
                signupHref={ctaHref}
                placement="proof_plan"
                inputId="save-email-proof"
                testId="career-map-email-form-proof"
                heading="Not ready yet? Email me my free map"
                description={`Keep your free map link in your inbox so you can revisit your ${totalRolesCount} job titles, job searches, translations, and build plan anytime.`}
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
      <CareerMapMobileBar revealAfterId={TOP_MATCH_CARD_ID}>
        {showEmailForm ? (
          <a href="#save" className="rm-btn rm-btn--secondary rm-btn--sm" data-testid="career-map-mobile-save">
            Save my map
          </a>
        ) : null}
        <CareerMapCtaLink
          href={ctaHref}
          label={signedIn ? signedInCtaLabel : CAREER_MAP_OFFER_NAME}
          mapId={mapId}
          titleId={primary.titleId}
          placement="mobile_bar"
          className="rm-btn rm-btn--primary rm-btn--sm"
          testId="career-map-mobile-pass"
        />
      </CareerMapMobileBar>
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
      <p className={styles.lede}>This page will show the map as soon as it is ready.</p>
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
      <p className={styles.lede}>The link may be incomplete. You can draw a new map for free.</p>
      <div className={styles.statusActions}>
        <a href="/map" className="rm-btn rm-btn--primary">
          Draw a new map
        </a>
      </div>
    </StatusShell>
  );
}
