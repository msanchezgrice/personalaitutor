import type { Metadata } from "next";
import { HomePageTracking } from "@/components/home-page-tracking";
import { JobStudio } from "@/components/job-studio";
import { readFileSync } from "node:fs";
import { join } from "node:path";
const LANDING_META_TITLE = "Find your next job and get ready for it | My AI Skill Tutor";
const LANDING_META_DESCRIPTION = "Compare jobs with your experience and pay goals. Turn your work history into a tailored résumé and cover letter for a real opening.";
import {
  BRAND_NAME,
  BRAND_FACEBOOK_URL,
  BRAND_LINKEDIN_URL,
  BRAND_X_HANDLE,
  BRAND_X_URL,
  DEFAULT_OG_IMAGE_ALT,
  DEFAULT_OG_IMAGE_HEIGHT,
  DEFAULT_OG_IMAGE_PATH,
  DEFAULT_OG_IMAGE_WIDTH,
  getSiteUrl,
} from "@/lib/site";

const appBaseUrl = getSiteUrl();
const ogImageUrl = `${appBaseUrl}${DEFAULT_OG_IMAGE_PATH}`;

const organizationLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: BRAND_NAME,
  url: appBaseUrl,
  logo: `${appBaseUrl}/assets/branding/logo-mark.svg`,
  sameAs: [BRAND_X_URL, BRAND_LINKEDIN_URL, BRAND_FACEBOOK_URL],
};

const websiteLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: BRAND_NAME,
  url: appBaseUrl,
};

/** JSON for a <script type="application/ld+json">, with "<" escaped so no string can close the tag. */
function jsonLd(value: unknown) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

export const metadata: Metadata = {
  title: LANDING_META_TITLE,
  description: LANDING_META_DESCRIPTION,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: LANDING_META_TITLE,
    description: LANDING_META_DESCRIPTION,
    type: "website",
    siteName: BRAND_NAME,
    url: appBaseUrl,
    images: [
      {
        url: ogImageUrl,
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
    creator: BRAND_X_HANDLE,
    title: LANDING_META_TITLE,
    description: LANDING_META_DESCRIPTION,
    images: [ogImageUrl],
  },

};

export default function HomePage() {
  const intro = readFileSync(join(process.cwd(),"public","career-studio","intro.html"),"utf8");
  return (
    <>
      <JobStudio intro={intro} />
      <HomePageTracking variant="job_studio" />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(organizationLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(websiteLd) }} />
    </>
  );
}
