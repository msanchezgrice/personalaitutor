import type { Metadata } from "next";
import { AnonymousAssessment } from "@/components/anonymous-assessment";
import { RemapSiteFooter, RemapSiteHeader } from "@/components/remap/site-chrome";
import styles from "@/components/assessment.module.css";
import { getAuthSeed } from "@/lib/auth";
import { buildBreadcrumbLd, buildWebApplicationLd, toSafeJsonLd } from "@/lib/seo-schema";
import {
  BRAND_NAME,
  BRAND_X_HANDLE,
  DEFAULT_OG_IMAGE_ALT,
  DEFAULT_OG_IMAGE_HEIGHT,
  DEFAULT_OG_IMAGE_PATH,
  DEFAULT_OG_IMAGE_WIDTH,
} from "@/lib/site";

export const metadata: Metadata = {
  title: `${BRAND_NAME} | Free AI-Readiness Assessment`,
  description:
    "Take the free AI assessment — no account required. Get your 0-100 AI-readiness score, your skill gaps ranked by market impact, and a 30-day plan.",
  alternates: {
    canonical: "/assessment",
  },
  openGraph: {
    title: `${BRAND_NAME} | Free AI-Readiness Assessment`,
    description:
      "Get your 0-100 AI-readiness score, your skill gaps ranked by market impact, and a 30-day plan. No account required.",
    url: "/assessment",
    images: [{
      url: DEFAULT_OG_IMAGE_PATH,
      width: DEFAULT_OG_IMAGE_WIDTH,
      height: DEFAULT_OG_IMAGE_HEIGHT,
      alt: DEFAULT_OG_IMAGE_ALT,
      type: "image/png",
    }],
  },
  twitter: {
    card: "summary_large_image",
    site: BRAND_X_HANDLE,
    creator: BRAND_X_HANDLE,
    title: `${BRAND_NAME} | Free AI-Readiness Assessment`,
    description:
      "Get your 0-100 AI-readiness score, your skill gaps ranked by market impact, and a 30-day plan. No account required.",
    images: [DEFAULT_OG_IMAGE_PATH],
  },
};

export default async function AssessmentPage() {
  // Signed-in users retake without the lead-gen funnel: the flow adapts its
  // copy and skips email capture; the submit route links the report to their
  // account. Anonymous visitors get the unchanged flow.
  const seed = await getAuthSeed().catch(() => null);
  const viewer = seed?.userId
    ? { name: seed.name ?? null, email: seed.email ?? null }
    : null;
  const appLd = buildWebApplicationLd({
    name: `${BRAND_NAME} Free AI-Readiness Assessment`,
    description:
      "Take the free AI assessment — no account required. Get your 0-100 AI-readiness score, your skill gaps ranked by market impact, and a 30-day plan.",
    path: "/assessment",
    featureList: [
      "0-100 AI-readiness baseline score",
      "Skill gap ranking by market impact",
      "Personalized 30-day proof build plan",
    ],
  });
  const breadcrumbLd = buildBreadcrumbLd([
    { name: "Home", path: "/" },
    { name: "AI-Readiness Assessment", path: "/assessment" },
  ]);

  return (
    <div className="rm">
      <RemapSiteHeader signedIn={Boolean(viewer)} />
      <main id="main" className={`rm-container ${styles.page}`}>
        <AnonymousAssessment viewer={viewer} />
      </main>
      <RemapSiteFooter />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toSafeJsonLd(appLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toSafeJsonLd(breadcrumbLd) }} />
    </div>
  );
}
