import { StudioPrint } from "@/components/studio-print";
import {
  CAREER_MAP_SIGNED_IN_HREF,
  PRICING_MONTHLY_SIGNED_IN_HREF,
  PRICING_MONTHLY_SIGNUP_HREF,
  PRICING_SIGNUP_HREF,
} from "@/lib/career-map/constants";
import { LANDING_PRICING } from "./landing-content";
import styles from "./landing.module.css";

/**
 * Shared two-column pricing grid (Free Career Map + 90-Day Career Switch pass
 * with secondary Monthly fallback). Reused on `/` (`#pricing`) and `/pricing`.
 */
export function PricingPlans({
  signedIn,
  ctaLocation = "pricing",
  headingLevel = "h3",
}: {
  signedIn: boolean;
  ctaLocation?: string;
  headingLevel?: "h2" | "h3";
}) {
  const PlanHeading = headingLevel;
  const passHref = signedIn ? CAREER_MAP_SIGNED_IN_HREF : PRICING_SIGNUP_HREF;
  const monthlyHref = signedIn ? PRICING_MONTHLY_SIGNED_IN_HREF : PRICING_MONTHLY_SIGNUP_HREF;

  return (
    <div className={styles.plans} data-testid="pricing-plans">
      <div className={styles.plan}>
        <div className={styles.planBadgeRow}><StudioPrint kind="route" /><span className={styles.planHighlightBadge}>No account needed</span></div>
        <PlanHeading className={styles.planTitle}>{LANDING_PRICING.free.title}</PlanHeading>
        <div className={styles.planPrice}>{LANDING_PRICING.free.price}</div>
        <p className={`rm-small ${styles.planGuarantee}`}>Start with a résumé or a few lines about your last job.</p>
        <ul className={styles.planList}>
          {LANDING_PRICING.free.features.map((feature) => (
            <li key={feature}>{feature}</li>
          ))}
        </ul>
        <a
          href="/map"
          className={`rm-btn rm-btn--secondary ${styles.planCta}`}
          data-testid="cta-map-career-pricing"
          data-agent-action="start-career-map"
          data-cta-location={ctaLocation}
        >
          {LANDING_PRICING.free.cta}
        </a>
        <a className={styles.planSecondaryLink} href="/roles">Browse job titles and posting counts →</a>
      </div>
      <div className={`${styles.plan} ${styles.planPaid}`}>
        <div className={styles.planBadgeRow}>
          <StudioPrint kind="course" />
          <span className={styles.planHighlightBadge}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 2.25l2.92 6.08 6.68.92-4.86 4.68 1.18 6.64L12 17.38l-5.92 3.19 1.18-6.64L2.4 9.25l6.68-.92L12 2.25z" />
            </svg>
            {LANDING_PRICING.paid.badge}
          </span>
        </div>
        <PlanHeading className={styles.planTitle}>{LANDING_PRICING.paid.title}</PlanHeading>
        <div className={styles.planPriceRow}>
          <span className={styles.planPrice}>{LANDING_PRICING.paid.price}</span>
          <span className={styles.planCadence}>{LANDING_PRICING.paid.cadence}</span>
        </div>
        <p className={`rm-small ${styles.planGuarantee}`}>{LANDING_PRICING.paid.guaranteeNote}</p>
        <ul className={styles.planList}>
          {LANDING_PRICING.paid.features.map((feature) => (
            <li key={feature}>{feature}</li>
          ))}
        </ul>
        <a
          href={passHref}
          className={`rm-btn rm-btn--primary ${styles.planCta}`}
          data-testid="cta-start-trial-pricing"
          data-agent-action="start-pass-90d"
          data-cta-location={ctaLocation}
        >
          {signedIn ? LANDING_PRICING.paid.ctaSignedIn : LANDING_PRICING.paid.cta}
        </a>
        <a
          href={monthlyHref}
          className={styles.planSecondaryLink}
          data-testid="cta-monthly-pricing"
          data-agent-action="start-monthly-trial"
          data-cta-location={ctaLocation}
        >
          {LANDING_PRICING.paid.monthlyFallback}
        </a>
      </div>
    </div>
  );
}
