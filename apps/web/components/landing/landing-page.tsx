import { VOICE_MODEL_METHOD_LABEL } from "@aitutor/shared";
import { CAREER_MAP_SIGNED_IN_HREF, PRICING_SIGNUP_HREF } from "@/lib/career-map/constants";
import { RemapSiteFooter, RemapSiteHeader } from "@/components/remap/site-chrome";
import { TranslationList } from "@/components/remap/translation-list";
import { HeroForm } from "./hero-form";
import { HeroNetworkMap } from "./hero-network-map";
import { LaunchFilm } from "./launch-film";
import {
  LANDING_EXAMPLE,
  LANDING_FAQ_HEADING,
  LANDING_FAQS,
  LANDING_FILM,
  LANDING_FINAL,
  LANDING_GAP_HEADING,
  LANDING_HERO,
  LANDING_HOW_HEADING,
  LANDING_HOW_LEDE,
  LANDING_PRICING,
  LANDING_PROOF,
  LANDING_STATS,
  LANDING_STEPS,
} from "./landing-content";
import styles from "./landing.module.css";

/** A Remapped route as the landing page lists it. */
export type LandingRemappedRoute = { slug: string; fromTitle: string; toTitle: string };

/** A learn guide as the landing page lists it. */
export type LandingGuide = { slug: string; title: string; description: string; category: string; readingTime: string };

export type LandingPageProps = {
  signedIn: boolean;
  /** No longer shown on the homepage (Remapped and Guides live in the nav); kept so callers still compile. */
  remappedRoutes?: LandingRemappedRoute[];
  guides?: LandingGuide[];
};

const STAT_TONE_CLASS = { old: styles.statOld, new: styles.statNew, deep: styles.statDeep } as const;
const STEP_DOT_CLASS = { old: "rm-dot", new: "rm-dot rm-dot--new", arrived: "rm-dot rm-dot--arrived" } as const;

function ExampleChip() {
  return <span className={`rm-chip ${styles.exampleChip}`}>Example</span>;
}

export function LandingPage({ signedIn }: LandingPageProps) {
  const trialHref = signedIn ? CAREER_MAP_SIGNED_IN_HREF : PRICING_SIGNUP_HREF;
  const monthlyHref = signedIn
    ? "/dashboard?return_to=%2Fdashboard%2Fproof&plan=month"
    : "/sign-up?redirect_url=%2Fdashboard%3Freturn_to%3D%252Fdashboard%252Fproof%26plan%3Dmonth&from=pricing&plan=month";

  return (
    <div className={`rm ${styles.page}`} data-testid="landing-page" data-landing="remap">
      <RemapSiteHeader signedIn={signedIn} />

      <main id="main">
        {/* Hero */}
        <section id="top" className={`rm-container ${styles.hero}`} aria-labelledby="hero-heading">
          <div className={styles.heroCopy}>
            <p className="rm-kicker">{LANDING_HERO.kicker}</p>
            <h1 id="hero-heading" className="rm-h1">
              {LANDING_HERO.titleLead} <span className="rm-accent">{LANDING_HERO.titleAccent}</span>
            </h1>
            <p className={`rm-lede ${styles.heroLede}`}>{LANDING_HERO.lede}</p>
            <HeroForm />
          </div>
          <figure className={styles.heroMap}>
            <HeroNetworkMap />
            <figcaption className={`rm-small ${styles.heroCaption}`}>{LANDING_HERO.mapCaption}</figcaption>
          </figure>
        </section>

        {/* Trust strip */}
        <section className={styles.trustStripWrap} aria-label="Who this is built for" data-testid="landing-trust-strip">
          <div className="rm-container">
            <p className={styles.trustStrip}>{LANDING_HERO.trustStrip}</p>
          </div>
        </section>

        {/* Launch film */}
        <section className={`rm-container ${styles.film}`} aria-labelledby="film-heading">
          <div className={styles.filmHead}>
            <h2 id="film-heading" className={styles.filmTitle}>
              {LANDING_FILM.title}
            </h2>
            <p className="rm-p">{LANDING_FILM.summary}</p>
          </div>
          <LaunchFilm />
          <p className={`rm-small ${styles.filmNote}`}>{LANDING_FILM.note}</p>
        </section>

        {/* The gap, in three numbers */}
        <section className="rm-band" aria-labelledby="gap-heading" data-testid="landing-stats">
          <div className={`rm-container ${styles.bandInner} ${styles.gapInner}`}>
            <h2 id="gap-heading" className={`rm-h2 ${styles.gapHeading}`}>
              {LANDING_GAP_HEADING}
            </h2>
            <div className={styles.stats}>
              {LANDING_STATS.map((stat) => (
                <figure key={stat.value} className={`${styles.stat} ${STAT_TONE_CLASS[stat.tone]}`}>
                  <div className={styles.statValue}>{stat.value}</div>
                  <p className={styles.statLabel}>{stat.label}</p>
                  <figcaption className="rm-small">
                    Source: <cite className={styles.cite}>{stat.source}</cite>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        {/* How the map gets drawn */}
        <section id="how" className={`rm-container ${styles.section}`} aria-labelledby="how-heading">
          <div className={styles.intro}>
            <h2 id="how-heading" className="rm-h2">
              {LANDING_HOW_HEADING}
            </h2>
            <p className={styles.introLede}>{LANDING_HOW_LEDE}</p>
          </div>
          <ol className={styles.steps}>
            {LANDING_STEPS.map((step) => (
              <li key={step.title} className={styles.step}>
                <div className={styles.stepHead}>
                  <span className={`${STEP_DOT_CLASS[step.dot]} ${styles.stepDot}`} aria-hidden="true" />
                  <h3 className={styles.stepTitle}>{step.title}</h3>
                </div>
                <p className="rm-p">{step.body}</p>
              </li>
            ))}
          </ol>

          <article id="example" className={styles.example} aria-labelledby="example-heading" data-testid="landing-example">
            <div className={styles.exampleHead}>
              <h3 id="example-heading" className={styles.exampleTitle}>
                {LANDING_EXAMPLE.heading}
              </h3>
              <p className={`rm-small ${styles.exampleContext}`}>
                <ExampleChip />
                <span>{LANDING_EXAMPLE.context}</span>
              </p>
            </div>
            <TranslationList rows={LANDING_EXAMPLE.rows.map((row) => ({ before: row.before, now: row.now }))} />
            <div className={styles.exampleResult}>
              <div className={styles.exampleNewTitle}>
                <span className={styles.exampleNewTitleLabel}>{LANDING_EXAMPLE.newTitleLabel}</span>
                <span className={styles.exampleNewTitleValue}>{LANDING_EXAMPLE.newTitle}</span>
              </div>
              <a href="/map" className="rm-btn rm-btn--primary" data-testid="cta-map-career-example" data-agent-action="start-career-map" data-cta-location="example">
                {LANDING_EXAMPLE.cta}
              </a>
            </div>
          </article>
        </section>

        {/* Proof */}
        <section id="proof" className="rm-band" aria-labelledby="proof-heading">
          <div className={`rm-container ${styles.section}`}>
            <div className={styles.intro}>
              <h2 id="proof-heading" className="rm-h2">
                {LANDING_PROOF.heading}
              </h2>
              <p className={styles.introLede}>{LANDING_PROOF.lede}</p>
              <div className={styles.proofDemoLinks} data-testid="landing-proof-demo-links">
                <a href={LANDING_PROOF.liveDemoHref} className="rm-btn rm-btn--secondary rm-btn--sm" data-testid="landing-live-proof-demo-link">
                  {LANDING_PROOF.liveDemoLabel}
                </a>
                <a href={LANDING_PROOF.badgeDemoHref} className="rm-btn rm-btn--secondary rm-btn--sm" data-testid="landing-verified-badge-demo-link">
                  {LANDING_PROOF.badgeDemoLabel}
                </a>
              </div>
            </div>

            <div className={styles.proofRow}>
              <div className={styles.proofText}>
                <h3 className={styles.proofTitle}>{LANDING_PROOF.site.title}</h3>
                <p className="rm-p">{LANDING_PROOF.site.body}</p>
                <a href={LANDING_PROOF.liveDemoHref} className={styles.sampleLink}>
                  {LANDING_PROOF.site.demoCta}
                </a>
              </div>
              <figure className={`${styles.mock} ${styles.siteMock}`} aria-label="Example of a proof site">
                <div className={styles.browserBar}>
                  <span className={styles.browserUrl}>{LANDING_PROOF.site.url}</span>
                  <ExampleChip />
                  <span className="rm-chip rm-chip--green">Live</span>
                </div>
                <div className={styles.siteBody}>
                  <span className={styles.siteName}>{LANDING_PROOF.site.name}</span>
                  <span className={styles.siteHeadline}>{LANDING_PROOF.site.headline}</span>
                  <p className={styles.siteBio}>{LANDING_PROOF.site.bio}</p>
                </div>
              </figure>
            </div>

            <div className={`${styles.proofRow} ${styles.proofRowReverse}`}>
              <figure className={`${styles.mock} ${styles.cardMock}`} aria-label="Example of a voice model comparison">
                <div className={styles.modelHead}>
                  <span className={styles.modelName}>{LANDING_PROOF.model.name}</span>
                  <ExampleChip />
                </div>
                <div className={styles.modelBlock}>
                  <span className={styles.modelLabel}>{LANDING_PROOF.model.baseLabel}</span>
                  <span className={styles.modelBase}>{LANDING_PROOF.model.baseOutput}</span>
                </div>
                <div className={`${styles.modelBlock} ${styles.modelTuned}`}>
                  <span className={`${styles.modelLabel} ${styles.modelLabelNew}`}>{LANDING_PROOF.model.name}</span>
                  <span className={styles.modelOutput}>{LANDING_PROOF.model.tunedOutput}</span>
                </div>
                <p className={`rm-small ${styles.modelCard}`}>
                  {LANDING_PROOF.model.tunedOn}. Method: {VOICE_MODEL_METHOD_LABEL}.
                </p>
              </figure>
              <div className={styles.proofText}>
                <h3 className={styles.proofTitle}>{LANDING_PROOF.model.title}</h3>
                <p className="rm-p">{LANDING_PROOF.model.body}</p>
              </div>
            </div>

            <div className={styles.proofRow}>
              <div className={styles.proofText}>
                <h3 className={styles.proofTitle}>{LANDING_PROOF.log.title}</h3>
                <p className="rm-p">{LANDING_PROOF.log.body}</p>
              </div>
              <figure className={`${styles.mock} ${styles.cardMock}`} aria-label="Example of a build log post">
                <div className={styles.logByline}>
                  <ExampleChip />
                  <span>{LANDING_PROOF.log.byline}</span>
                </div>
                <span className={styles.logTitle}>{LANDING_PROOF.log.postTitle}</span>
                <ol className={styles.flow} aria-label="Workflow">
                  {LANDING_PROOF.log.steps.map((step, index) => (
                    <li key={step} className={styles.flowItem}>
                      {index > 0 ? <span className={styles.flowLink} aria-hidden="true" /> : null}
                      <span className={index === LANDING_PROOF.log.steps.length - 1 ? `${styles.flowStep} ${styles.flowStepNew}` : styles.flowStep}>{step}</span>
                    </li>
                  ))}
                </ol>
              </figure>
            </div>

            <div className={`${styles.proofRow} ${styles.proofRowReverse}`}>
              <figure className={`${styles.mock} ${styles.siteMock}`} aria-label="Example of a verified skill badge">
                <div className={styles.browserBar}>
                  <span className={styles.browserUrl}>{LANDING_PROOF.badge.url}</span>
                  <span className="rm-chip rm-chip--green">Checkable</span>
                </div>
                <div className={styles.siteBody}>
                  <span className={styles.modelLabelNew}>{LANDING_PROOF.badge.issuer}</span>
                  <span className={styles.siteName}>{LANDING_PROOF.badge.skill}</span>
                  <p className={styles.siteBio}>{LANDING_PROOF.badge.note}</p>
                </div>
              </figure>
              <div className={styles.proofText}>
                <h3 className={styles.proofTitle}>{LANDING_PROOF.badge.title}</h3>
                <p className="rm-p">{LANDING_PROOF.badge.body}</p>
                <a href={LANDING_PROOF.badgeDemoHref} className={styles.sampleLink}>
                  {LANDING_PROOF.badge.demoCta}
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className={`rm-container ${styles.section} ${styles.pricing}`} aria-labelledby="pricing-heading" data-testid="landing-pricing">
          <h2 id="pricing-heading" className="rm-h2">
            {LANDING_PRICING.heading}
          </h2>
          <div className={styles.plans}>
            <div className={styles.plan}>
              <h3 className={styles.planTitle}>{LANDING_PRICING.free.title}</h3>
              <div className={styles.planPrice}>{LANDING_PRICING.free.price}</div>
              <ul className={styles.planList}>
                {LANDING_PRICING.free.features.map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
              </ul>
              <a href="/map" className={`rm-btn rm-btn--secondary ${styles.planCta}`} data-testid="cta-map-career-pricing" data-agent-action="start-career-map" data-cta-location="pricing">
                {LANDING_PRICING.free.cta}
              </a>
            </div>
            <div className={`${styles.plan} ${styles.planPaid}`}>
              <div className={styles.planBadgeRow}>
                <span className={styles.planHighlightBadge}>
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M12 2.25l2.92 6.08 6.68.92-4.86 4.68 1.18 6.64L12 17.38l-5.92 3.19 1.18-6.64L2.4 9.25l6.68-.92L12 2.25z" />
                  </svg>
                  {LANDING_PRICING.paid.badge}
                </span>
              </div>
              <h3 className={styles.planTitle}>{LANDING_PRICING.paid.title}</h3>
              <div className={styles.planPriceRow}>
                <span className={styles.planPrice}>{LANDING_PRICING.paid.price}</span>
                <span className={styles.planCadence}>{LANDING_PRICING.paid.cadence}</span>
              </div>
              <p className={`rm-small ${styles.planGuarantee}`}>
                {LANDING_PRICING.paid.guaranteeNote}
              </p>
              <ul className={styles.planList}>
                {LANDING_PRICING.paid.features.map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
              </ul>
              <a
                href={trialHref}
                className={`rm-btn rm-btn--primary ${styles.planCta}`}
                data-testid="cta-start-trial-pricing"
                data-agent-action="start-pass-90d"
                data-cta-location="pricing"
              >
                {signedIn ? LANDING_PRICING.paid.ctaSignedIn : LANDING_PRICING.paid.cta}
              </a>
              <p className="rm-small">{LANDING_PRICING.paid.note}</p>
              <a
                href={monthlyHref}
                className={styles.planSecondaryLink}
                data-testid="cta-monthly-pricing"
                data-agent-action="start-monthly-trial"
                data-cta-location="pricing"
              >
                {LANDING_PRICING.paid.monthlyFallback}
              </a>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="rm-band" aria-labelledby="faq-heading" data-testid="landing-faq">
          <div className={`rm-container ${styles.section} ${styles.faq}`}>
            <h2 id="faq-heading" className={`rm-h2 ${styles.faqHeading}`}>
              {LANDING_FAQ_HEADING}
            </h2>
            <div className={styles.faqList}>
              {LANDING_FAQS.map((entry) => (
                <div key={entry.question} className={styles.faqItem}>
                  <h3 className="rm-h4">{entry.question}</h3>
                  <p className="rm-p">{entry.answer}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className={`rm-container ${styles.final}`} aria-labelledby="final-heading">
          <div className={styles.finalBar} aria-hidden="true" />
          <h2 id="final-heading" className={styles.finalHeading}>
            {LANDING_FINAL.heading}
          </h2>
          <p className="rm-lede">{LANDING_FINAL.body}</p>
          <a href="/map" className={`rm-btn rm-btn--primary rm-btn--lg ${styles.finalCta}`} data-testid="cta-map-career-bottom" data-agent-action="start-career-map" data-cta-location="bottom">
            {LANDING_FINAL.cta}
          </a>
        </section>
      </main>

      <RemapSiteFooter />
    </div>
  );
}
