import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { VerifiedBadgeCard } from "@/components/badges/verified-badge-card";
import styles from "@/components/badges/badges.module.css";
import { resolveVerifiedBadge } from "@/lib/badges/resolve-badge";
import {
  buildBadgeSvgPath,
  buildBadgeVerifyPath,
  buildBadgeVerifyUrl,
  formatBadgeDate,
} from "@/lib/badges/types";
import {
  BRAND_NAME,
  BRAND_X_HANDLE,
  DEFAULT_OG_IMAGE_ALT,
  DEFAULT_OG_IMAGE_HEIGHT,
  DEFAULT_OG_IMAGE_PATH,
  DEFAULT_OG_IMAGE_WIDTH,
  getSiteUrl,
} from "@/lib/site";

export const revalidate = 300;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ badgeId: string }>;
}): Promise<Metadata> {
  const { badgeId } = await params;
  const badge = await resolveVerifiedBadge(badgeId);

  if (!badge) {
    return {
      title: `Verified Skill Badge Not Found | ${BRAND_NAME}`,
      robots: { index: false, follow: false },
    };
  }

  const canonicalPath = buildBadgeVerifyPath(badge.badgeId);
  const svgPath = buildBadgeSvgPath(badge.badgeId);

  if (badge.isDemo) {
    const title = `Sample Verified Skill Badge: ${badge.skillName} | ${BRAND_NAME}`;
    const description = `Public showcase sample badge for ${badge.skillName} (${badge.targetRole}) demonstrating how ${BRAND_NAME} credential verification works. Not an active individual credential. Sample code: ${badge.verificationCode}.`;
    return {
      title,
      description,
      alternates: { canonical: canonicalPath },
      robots: { index: false, follow: false },
      openGraph: {
        title,
        description,
        url: canonicalPath,
        type: "website",
        images: [
          {
            url: DEFAULT_OG_IMAGE_PATH,
            width: DEFAULT_OG_IMAGE_WIDTH,
            height: DEFAULT_OG_IMAGE_HEIGHT,
            alt: DEFAULT_OG_IMAGE_ALT,
            type: "image/png",
          },
          {
            url: svgPath,
            width: 560,
            height: 204,
            alt: `Sample verified badge showcase for ${badge.skillName}`,
            type: "image/svg+xml",
          },
        ],
      },
      twitter: {
        card: "summary_large_image",
        site: BRAND_X_HANDLE,
        title,
        description,
        images: [DEFAULT_OG_IMAGE_PATH],
      },
    };
  }

  const title = `${badge.skillName} — Verified Skill Badge | ${BRAND_NAME}`;
  const description = `${badge.learnerName} (@${badge.learnerHandle}) earned a ${badge.statusLabel} skill badge for ${badge.skillName} (${badge.targetRole}). Issued ${formatBadgeDate(badge.issuedAt)}. Code: ${badge.verificationCode}.`;

  return {
    title,
    description,
    alternates: { canonical: canonicalPath },
    openGraph: {
      title,
      description,
      url: canonicalPath,
      type: "website",
      images: [
        {
          url: DEFAULT_OG_IMAGE_PATH,
          width: DEFAULT_OG_IMAGE_WIDTH,
          height: DEFAULT_OG_IMAGE_HEIGHT,
          alt: DEFAULT_OG_IMAGE_ALT,
          type: "image/png",
        },
        {
          url: svgPath,
          width: 560,
          height: 204,
          alt: `${badge.skillName} verified badge for ${badge.learnerName}`,
          type: "image/svg+xml",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      site: BRAND_X_HANDLE,
      title,
      description,
      images: [DEFAULT_OG_IMAGE_PATH],
    },
  };
}

export default async function VerifyBadgePage({
  params,
}: {
  params: Promise<{ badgeId: string }>;
}) {
  const { badgeId } = await params;
  const badge = await resolveVerifiedBadge(badgeId);

  if (!badge) {
    notFound();
  }

  const siteUrl = getSiteUrl();
  const verifyUrl = buildBadgeVerifyUrl(badge.badgeId, siteUrl);

  // Only emit EducationalOccupationalCredential JSON-LD for real earned
  // learner badges — never for public showcase samples.
  const credentialLd = badge.isDemo
    ? null
    : {
        "@context": "https://schema.org",
        "@type": "EducationalOccupationalCredential",
        name: badge.skillName,
        credentialCategory: "Verified Skill Badge",
        description: badge.evidence.summary,
        url: verifyUrl,
        dateCreated: badge.issuedAt,
        identifier: badge.verificationCode,
        recognizedBy: {
          "@type": "Organization",
          name: BRAND_NAME,
          url: siteUrl,
        },
        competencyRequired: badge.targetRole,
      };

  return (
    <div
      className="rm"
      style={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}
      data-testid="verify-badge-page"
    >
      <header className={styles.topbar}>
        <div className={`rm-container rm-container--narrow ${styles.topbarInner}`}>
          <Link href="/" className={styles.topbarBrand}>
            <img
              src="/assets/branding/logo-mark.svg"
              alt=""
              width={28}
              height={28}
            />
            <span>
              Credential verification · <strong>{BRAND_NAME}</strong>
            </span>
          </Link>
          <Link
            href="/map"
            className={styles.topbarLink}
            data-testid="verify-page-map-cta"
          >
            Map your own career
          </Link>
        </div>
      </header>

      {badge.isDemo ? (
        <div className={styles.demoBanner} data-testid="demo-badge-notice">
          <div className="rm-container rm-container--narrow">
            <p className={styles.demoBannerText}>
              <strong>Public showcase sample:</strong> This fictional sample demonstrates
              how hiring managers verify real learner skills, completed tutor checkpoints,
              and shipped work on {BRAND_NAME} without signing in. It is not an active
              individual credential.
            </p>
          </div>
        </div>
      ) : null}

      <main className="rm-container rm-container--narrow" style={{ flex: "1 0 auto" }}>
        <VerifiedBadgeCard badge={badge} siteUrl={siteUrl} />
      </main>

      <footer className={styles.footer}>
        <div className={`rm-container rm-container--narrow ${styles.footerInner}`}>
          <span>
            Verified publicly by <strong>{BRAND_NAME}</strong> · No login required to
            inspect credentials.
          </span>
          <Link href="/map" className="rm-btn rm-btn--secondary rm-btn--sm">
            Build your own verified proof
          </Link>
        </div>
      </footer>

      {credentialLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(credentialLd).replace(/</g, "\\u003c"),
          }}
        />
      ) : null}
    </div>
  );
}
