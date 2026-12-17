import type { Metadata } from "next";
import { HomePageTracking } from "@/components/home-page-tracking";
import { LANDING_FAQ_HEADING } from "@/components/landing/landing-content";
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
import pricing from "./pricing.module.css";

const PAGE_TITLE = `Pricing | ${BRAND_NAME}`;
const PAGE_DESCRIPTION =
  "Your first job application is free. More tailored applications cost $19 for 30 days. Separate training plans cost $99 for 90 days or $49.99/mo.";

const PRICING_FAQS = [
  {
    question: "Do I need a pass to apply?",
    answer: "No. You can browse openings and visit employers for free. Your first tailored résumé and cover letter are free, too. You submit your application on the employer’s website.",
  },
  {
    question: "When would I pay $19?",
    answer: "If you want help tailoring a second application, a single payment covers 30 days of new drafts and interview prep. The pass does not renew.",
  },
  {
    question: "What happens to my résumé?",
    answer: "We use the experience you share to find jobs and prepare drafts. We send application details to OpenAI and save your drafts so you can come back to edit them. You choose what to share with employers.",
  },
  {
    question: "Do I need a training plan?",
    answer: "No. Training plans are separate. Choose one if you want guided projects, an AI tutor and a portfolio to show your work.",
  },
] as const;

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
    mainEntity: PRICING_FAQS.map((entry) => ({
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
              Start your job search for free.
            </h1>
            <p className="rm-lede">
              Explore career paths, compare openings and apply directly with an employer for free.
            </p>
          </div>
          <section className={pricing.search} data-testid="job-search-pricing" aria-label="Job search">
            <div>
              <h2>First application</h2>
              <p className={pricing.price}>Free</p>
              <p>Choose a job and tailor your résumé and cover letter. Download both, then practice for the interview. No card needed.</p>
              <a href="/" className="rm-btn rm-btn--primary">Find jobs that fit me</a>
            </div>
            <div>
              <h2>Job search pass</h2>
              <p className={pricing.price}>$19 <span>for 30 days</span></p>
              <p>Get a new résumé, cover letter and interview questions for each opening you choose. Pay once when you want a second tailored application.</p>
              <strong>No automatic renewal</strong>
            </div>
          </section>
          <div className={styles.pricingPageHead}>
            <h2 className="rm-h2">Training and portfolio</h2>
            <p className="rm-lede">These plans are separate from the job search pass. Explore the four-role Career Map for free or choose guided projects, an AI tutor and a portfolio site.</p>
          </div>
          <PricingPlans signedIn={signedIn} ctaLocation="pricing_page" headingLevel="h2" />
        </section>

        <section className="rm-band" aria-labelledby="pricing-faq-heading" data-testid="landing-faq">
          <div className={`rm-container ${styles.section} ${styles.faq}`}>
            <h2 id="pricing-faq-heading" className={`rm-h2 ${styles.faqHeading}`}>
              {LANDING_FAQ_HEADING}
            </h2>
            <div className={styles.faqList}>
              {PRICING_FAQS.map((entry) => (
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
