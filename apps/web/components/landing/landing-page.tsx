import { VOICE_MODEL_METHOD_LABEL } from "@aitutor/shared";
import { RemapSiteFooter, RemapSiteHeader } from "@/components/remap/site-chrome";
import { TranslationList } from "@/components/remap/translation-list";
import { LaunchFilm } from "./launch-film";
import { ExamplePortrait } from "@/components/proof/example-portrait";
import { HeroForm } from "./hero-form";
import { landingCatalogFacts, landingCatalogStat } from "./landing-catalog-stat";
import { HeroNetworkMap } from "./hero-network-map";
import { PricingPlans } from "./pricing-plans";
import {
  LANDING_EXAMPLE,
  LANDING_FAQ_HEADING,
  LANDING_FAQS,
  LANDING_FEATURES,
  LANDING_FINAL,
  LANDING_GAP_HEADING,
  LANDING_FILM,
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

function ExampleChip() {
  return <span className={`rm-chip ${styles.exampleChip}`}>Example</span>;
}

export function LandingPage({ signedIn }: LandingPageProps) {
  // The catalog line is computed from the job-title catalog on every render.
  const stats = [LANDING_STATS[0], landingCatalogStat(), ...LANDING_STATS.slice(1)];
  const catalogFamilies = String(landingCatalogFacts().families);
  return (
    <div className={`rm ${styles.page}`} data-testid="landing-page" data-landing="remap">
      <a className="rm-skip" href="#main">Skip to content</a>
      <RemapSiteHeader signedIn={signedIn} />

      <main id="main">
        <section id="top" className={styles.hero} aria-labelledby="hero-heading">
          <div className={`rm-container ${styles.heroInner}`}>
            <div className={styles.heroCopy}>
              <h1 id="hero-heading">{LANDING_HERO.title}</h1>
              <p className={styles.heroLede}>{LANDING_HERO.lede}</p>
              <HeroForm />
            </div>
            <div className={styles.portrait} aria-hidden="true">
              <img
                src="/assets/studio/maya-800.webp"
                srcSet="/assets/studio/maya-480.webp 480w, /assets/studio/maya-800.webp 800w, /assets/studio/maya-1240.webp 1230w"
                sizes="(max-width: 700px) min(78vw, 350px), (max-width: 1280px) 46vw, 590px"
                fetchPriority="high"
                width="1230"
                height="1278"
                alt=""
              />
            </div>
          </div>
        </section>

        <section id="how" className={`rm-container ${styles.section}`} aria-labelledby="how-heading">
          <div className={styles.howRow}>
          <div className={styles.intro}>
            <h2 id="how-heading" className="rm-h2">{LANDING_HOW_HEADING}</h2>
            <p className={styles.introLede}>{LANDING_HOW_LEDE}</p>
          <ol className={styles.steps}>
            {LANDING_STEPS.map((step) => (
              <li key={step.title} className={styles.step}>
                <details name="map-steps" open={step === LANDING_STEPS[0]}>
                  <summary className={styles.stepTitle}>{step.title}</summary>
                  <p className="rm-p">{step.body}</p>
                </details>
              </li>
            ))}
          </ol>
          </div>
          <figure id="film" className={styles.tour}>
            <LaunchFilm />
            <figcaption><strong>{LANDING_FILM.title}</strong> {LANDING_FILM.note}</figcaption>
          </figure>
          </div>

          <article id="example" className={styles.example} aria-labelledby="example-heading" data-testid="landing-example">
            <div className={styles.exampleMap}>
              <HeroNetworkMap />
              <p className="rm-small">{LANDING_HERO.mapCaption}</p>
            </div>
            <div className={styles.exampleDetail}>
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
            </div>
          </article>
          <details className={styles.dataNote} data-testid="landing-stats">
            <summary>{LANDING_GAP_HEADING}</summary>
            <div className={styles.stats}>
              {stats.map((stat) => (
                <figure key={stat.value} className={styles.stat}>
                  <strong>{stat.value}</strong> {stat.label}
                  <figcaption>Source: <cite>{stat.source}</cite></figcaption>
                </figure>
              ))}
            </div>
          </details>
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

            <div className={styles.showcase}>
              <a className={styles.sampleFallback} href="/gallery">
                <ExamplePortrait handle="maya-ortiz" />
                <span>Explore example portfolios →</span>
              </a>
              <details name="projects" className={styles.proofRow} open>
                <summary>{LANDING_PROOF.site.title}</summary>
                <div className={styles.proofText}>
                <p className="rm-p">{LANDING_PROOF.site.body}</p>
                <a href="/u/maya-ortiz" className={styles.sampleLink}>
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
                  <div className={styles.mayaPortrait}><ExamplePortrait handle="maya-ortiz" /></div>
                  <span className={styles.siteName}>{LANDING_PROOF.site.name}</span>
                  <span className={styles.siteHeadline}>{LANDING_PROOF.site.headline}</span>
                  <p className={styles.siteBio}>{LANDING_PROOF.site.bio}</p>
                </div>
              </figure>
              </details>
              <details name="projects" className={styles.proofRow}>
                <summary>{LANDING_PROOF.model.title}</summary>
                <div className={styles.proofText}>
                <p className="rm-p">{LANDING_PROOF.model.body}</p>
              </div>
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
              </details>
              <details name="projects" className={styles.proofRow}>
                <summary>{LANDING_PROOF.log.title}</summary>
                <div className={styles.proofText}>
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
              </details>
              <details name="projects" className={styles.proofRow}>
                <summary>{LANDING_PROOF.badge.title}</summary>
                <div className={styles.proofText}>
                <p className="rm-p">{LANDING_PROOF.badge.body}</p>
                <a href={LANDING_PROOF.badgeDemoHref} className={styles.sampleLink}>
                  {LANDING_PROOF.badge.demoCta}
                </a>
              </div>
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
              </details>
            </div>
            <details className={styles.comparison}>
              <summary>Compare all features</summary>
              <div className={styles.featureLists} data-testid="landing-feature-lists">
              {[LANDING_FEATURES.free, LANDING_FEATURES.paid].map((group) => (
                <div key={group.heading} className={styles.featureList}>
                  <h3 className={styles.featureListHeading}>{group.heading}</h3>
                  <ul>
                    {group.items.map((item) => (
                      <li key={item.name} className="rm-p">
                        <strong>{item.href ? <a href={item.href}>{item.name}</a> : item.name}</strong>: {item.body.replace("{families}", catalogFamilies)}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              </div>
            </details>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className={`rm-container ${styles.section} ${styles.pricing}`} aria-labelledby="pricing-heading" data-testid="landing-pricing">
          <h2 id="pricing-heading" className="rm-h2">
            {LANDING_PRICING.heading}
          </h2>
          <PricingPlans signedIn={signedIn} />
        </section>

        {/* FAQ */}
        <section className="rm-band" aria-labelledby="faq-heading" data-testid="landing-faq">
          <div className={`rm-container ${styles.section} ${styles.faq}`}>
            <h2 id="faq-heading" className={`rm-h2 ${styles.faqHeading}`}>
              {LANDING_FAQ_HEADING}
            </h2>
            <div className={styles.faqList}>
              {LANDING_FAQS.map((entry) => (
                <details key={entry.question} className={styles.faqItem}>
                  <summary>{entry.question}</summary>
                  <p className="rm-p">{entry.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className={`rm-container ${styles.final}`} aria-labelledby="final-heading">
          <div className={styles.finalCard}>

          <h2 id="final-heading" className={styles.finalHeading}>
            {LANDING_FINAL.heading}
          </h2>
          <p className="rm-lede">{LANDING_FINAL.body}</p>
          <a href="/map" className={`rm-btn rm-btn--primary rm-btn--lg ${styles.finalCta}`} data-testid="cta-map-career-bottom" data-agent-action="start-career-map" data-cta-location="bottom">
            {LANDING_FINAL.cta}
          </a>
          </div>
          <img src="/assets/studio/ops-480.webp" srcSet="/assets/studio/ops-480.webp 480w, /assets/studio/ops-800.webp 800w" sizes="(max-width: 740px) 80vw, 420px" loading="lazy" width="480" height="480" alt="" />
        </section>
      </main>

      <RemapSiteFooter />
    </div>
  );
}
