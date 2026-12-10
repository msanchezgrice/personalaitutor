import type { Metadata } from "next";
import { HomePageTracking } from "@/components/home-page-tracking";
import { LANDING_FAQ_HEADING, LANDING_FAQS, LANDING_PRICING } from "@/components/landing/landing-content";
import { PricingPlans } from "@/components/landing/pricing-plans";
import { RemapSiteFooter, RemapSiteHeader } from "@/components/remap/site-chrome";
import { getAuthSeed } from "@/lib/auth";
import { buildBreadcrumbLd, toSafeJsonLd } from "@/lib/seo-schema";
import {
  BRAND_NAME,
  BRAND_X_HANDLE,
  DEFAULT_OG_IMAGE_ALT,
  DEFAULT_OG_IMAGE_HEIGHT,
  DEFAULT_OG_IMAGE_PATH,
  DEFAULT_OG_IMAGE_WIDTH,
  getSiteUrl,
} from "@/lib/site";
import styles from "@/components/landing/landing.module.css";

const PAGE_TITLE = `Pricing | ${BRAND_NAME}`;
const PAGE_DESCRIPTION =
  "Start with a free 4-role Career Map, or unlock your portfolio site, live proof tool, verified badges & AI coach for $99 (90 days) or $49.99/mo.";

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESCRIPTION,
  alternates: {
    canonical: "/pricing",
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    title: PAGE_TITLE,
    description: PAGE_DESCRIPTION,
    url: `${getSiteUrl()}/pricing`,
    type: "website",
    siteName: BRAND_NAME,
    images: [
      {
        url: DEFAULT_OG_IMAGE_PATH,
        width: DEFAULT_OG_IMAGE_WIDTH,
        height: DEFAULT_OG_IMAGE_HEIGHT,
        alt: DEFAULT_OG_IMAGE_ALT,
        type: "image/png",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    site: BRAND_X_HANDLE,
    title: PAGE_TITLE,
    description: PAGE_DESCRIPTION,
    images: [DEFAULT_OG_IMAGE_PATH],
  },
};

export const dynamic = "force-dynamic";

export default async function PricingPage() {
  const seed = await getAuthSeed().catch(() => null);
  const signedIn = Boolean(seed?.userId);

  const breadcrumbLd = buildBreadcrumbLd([
    { name: "Home", path: "/" },
    { name: "Pricing", path: "/pricing" },
  ]);

  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: LANDING_FAQS.map((entry) => ({
      "@type": "Question",
      name: entry.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: entry.answer,
      },
    })),
  };

  return (
    <div className={`rm ${styles.page}`} data-testid="pricing-page">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toSafeJsonLd(breadcrumbLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toSafeJsonLd(faqLd) }} />
      <RemapSiteHeader active="pricing" signedIn={signedIn} />

      <main id="main">
        <section className={`rm-container ${styles.pricingPageSection}`} aria-labelledby="pricing-page-heading" data-testid="landing-pricing">
          <div className={styles.pricingPageHead}>
            <p className="rm-kicker">Pricing</p>
            <h1 id="pricing-page-heading" className="rm-h1">
              {LANDING_PRICING.heading}
            </h1>
            <p className="rm-lede">
              Draw your 4-role Career Map for free with no account. Upgrade only when you are ready to build your public portfolio site, live proof tool, and verified skill badges.
            </p>
          </div>
          <PricingPlans signedIn={signedIn} ctaLocation="pricing_page" headingLevel="h2" />
        </section>

        <section className="rm-band" aria-labelledby="pricing-faq-heading" data-testid="landing-faq">
          <div className={`rm-container ${styles.section} ${styles.faq}`}>
            <h2 id="pricing-faq-heading" className={`rm-h2 ${styles.faqHeading}`}>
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
      </main>

      <RemapSiteFooter />
      <HomePageTracking location="pricing" variant="pricing_page" />
    </div>
  );
}
