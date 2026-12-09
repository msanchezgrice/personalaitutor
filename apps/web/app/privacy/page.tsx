import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";
import { PRIVACY_POLICY } from "@/components/legal/privacy-content";
import { BRAND_NAME, DEFAULT_OG_IMAGES, getSiteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: PRIVACY_POLICY.metaTitle,
  description: PRIVACY_POLICY.description,
  alternates: { canonical: `${getSiteUrl()}${PRIVACY_POLICY.path}` },
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    title: PRIVACY_POLICY.metaTitle,
    description: PRIVACY_POLICY.description,
    url: `${getSiteUrl()}${PRIVACY_POLICY.path}`,
    siteName: BRAND_NAME,
    images: DEFAULT_OG_IMAGES,
  },
};

export default function PrivacyPage() {
  return <LegalPage doc={PRIVACY_POLICY} otherDoc={{ href: "/terms", label: "Terms of Service" }} />;
}
