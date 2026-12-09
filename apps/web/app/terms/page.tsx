import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";
import { TERMS_OF_SERVICE } from "@/components/legal/terms-content";
import { BRAND_NAME, DEFAULT_OG_IMAGES, getSiteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: TERMS_OF_SERVICE.metaTitle,
  description: TERMS_OF_SERVICE.description,
  alternates: { canonical: `${getSiteUrl()}${TERMS_OF_SERVICE.path}` },
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    title: TERMS_OF_SERVICE.metaTitle,
    description: TERMS_OF_SERVICE.description,
    url: `${getSiteUrl()}${TERMS_OF_SERVICE.path}`,
    siteName: BRAND_NAME,
    images: DEFAULT_OG_IMAGES,
  },
};

export default function TermsPage() {
  return <LegalPage doc={TERMS_OF_SERVICE} otherDoc={{ href: "/privacy", label: "Privacy Policy" }} />;
}
