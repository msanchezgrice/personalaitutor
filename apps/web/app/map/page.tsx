import React from "react";
import type { Metadata } from "next";
import { careerCatalogTotals } from "@aitutor/shared";
import { CareerMapInput } from "@/components/career-map/career-map-input";
import { RemapSiteFooter, RemapSiteHeader } from "@/components/remap/site-chrome";
import { adLandingMapPlaceholder, getAdLandingById } from "@/lib/ad-landings";
import { getAuthSeed } from "@/lib/auth";
import { CAREER_MAP_OFFER_CTA, MODEL_LAB_SIGNED_IN_LABEL } from "@/lib/career-map/constants";
import { MODEL_LAB_SIGNED_IN_HREF, MODEL_LAB_TRIAL_HREF, isModelLabFrom } from "@/lib/model-lab/intent";
import { buildBreadcrumbLd, buildWebApplicationLd, toSafeJsonLd } from "@/lib/seo-schema";
import { BRAND_NAME, DEFAULT_OG_IMAGES, getSiteUrl } from "@/lib/site";
import styles from "@/components/career-map/career-map.module.css";

export const dynamic = "force-dynamic";

const TITLE = `Map your career: find your new job title for the AI era | ${BRAND_NAME}`;
const DESCRIPTION =
  "Paste your résumé, upload it, or describe your last job. We match what you did to 4 job titles employers post, with quoted résumé lines and suggested LinkedIn and Indeed search strings. Free, no account needed.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${getSiteUrl()}/map` },
  openGraph: { type: "website", title: TITLE, description: DESCRIPTION, url: `${getSiteUrl()}/map`, siteName: BRAND_NAME, images: DEFAULT_OG_IMAGES },
};

function first(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

export default async function CareerMapInputPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const seed = await getAuthSeed().catch(() => null);
  const from = first(params.from);
  const startWithUpload = first(params.upload) === "1";
  const fromModelLab = isModelLabFrom(from);
  const signedIn = Boolean(seed?.userId);
  const totals = careerCatalogTotals();

  const appLd = buildWebApplicationLd({
    name: `${BRAND_NAME} Career Map`,
    description: DESCRIPTION,
    path: "/map",
    featureList: [
      "Résumé and experience matching to 4 job titles employers post",
      "Quoted résumé lines on every role card and suggested LinkedIn and Indeed search strings",
      "Skill gaps, live interactive proof tool plan, and shareable career map link",
    ],
  });
  const breadcrumbLd = buildBreadcrumbLd([
    { name: "Home", path: "/" },
    { name: "Career Map", path: "/map" },
  ]);

  return (
    <div className={`rm ${styles.pageRoot}`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toSafeJsonLd(appLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toSafeJsonLd(breadcrumbLd) }} />
      <RemapSiteHeader signedIn={signedIn} hidePrimaryAction />
      <main>
        <section className={`rm-container ${styles.inputSection}`} aria-labelledby="career-map-input-title">
          <div className={styles.inputIntro}>
            <p className="rm-kicker">Career map · free</p>
            <h1 id="career-map-input-title" className={`rm-h1 ${styles.inputH1}`}>
              What did you do before?
            </h1>
            <p className={`rm-lede ${styles.inputLede}`}>
              We match what you actually did to 4 job titles employers post, with quoted lines and job search strings.
            </p>
            {fromModelLab ? (
              <p className="rm-p" data-testid="career-map-model-lab-note" style={{ marginTop: 12 }}>
                Ready to build hands-on AI proof? The map picks the workflows worth building for your new title, and your result links straight to the fine-tuning studio. Already know what to build?{" "}
                <a href={signedIn ? MODEL_LAB_SIGNED_IN_HREF : MODEL_LAB_TRIAL_HREF} data-testid="career-map-model-lab-skip">
                  {signedIn ? MODEL_LAB_SIGNED_IN_LABEL : CAREER_MAP_OFFER_CTA}
                </a>
                .
              </p>
            ) : null}
          </div>
          <div className={styles.inputPanel}>
            <CareerMapInput from={from} startWithUpload={startWithUpload} lp={first(params.lp)} chip={first(params.chip)} placeholder={from === "lp" ? adLandingMapPlaceholder(getAdLandingById(first(params.lp))) : null} />
            <p className="rm-small" style={{ marginTop: 12 }} data-testid="career-map-privacy-link">
              What we store and who sees it:{" "}
              <a href="/privacy#career-map" className={styles.privacyLink}>
                Privacy Policy
              </a>
            </p>
          </div>
          <div className={styles.inputSteps}>
            <ol className={styles.steps} aria-label="What you get">
              <li className={styles.step}>
                <span className={styles.stepNum} aria-hidden="true">
                  1
                </span>
                <span>
                  <span className={styles.stepTitle}>4 matched job titles</span>
                  One strongest match and three alternates, chosen from {totals.families} job families ({totals.postedTitles} posted job titles) across {totals.fields} fields, each with LinkedIn and Indeed searches for the exact title.
                </span>
              </li>
              <li className={styles.step}>
                <span className={styles.stepNum} aria-hidden="true">
                  2
                </span>
                <span>
                  <span className={styles.stepTitle}>Every role card quotes what counted</span>
                  Quoted lines from your résumé behind every matched role and translated skill.
                </span>
              </li>
              <li className={styles.step}>
                <span className={styles.stepNum} aria-hidden="true">
                  3
                </span>
                <span>
                  <span className={styles.stepTitle}>Live proof &amp; checkable badge path</span>
                  See the gaps to close first, try a{" "}
                  <a href="/u/demo">live interactive proof tool</a>, or inspect a{" "}
                  <a href="/verify/demo-ai-workflow-ops">verified skill badge</a>.
                </span>
              </li>
            </ol>
          </div>
        </section>
      </main>
      <RemapSiteFooter />
    </div>
  );
}
