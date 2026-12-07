import type { Metadata } from "next";
import { RemapSiteFooter, RemapSiteHeader } from "@/components/remap/site-chrome";
import { getAuthSeed } from "@/lib/auth";
import { buildBreadcrumbLd, toSafeJsonLd } from "@/lib/seo-schema";
import { BRAND_NAME, getSiteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: `Terms of Service | ${BRAND_NAME}`,
  description:
    "Terms of Service for My AI Skill Tutor, including free Career Maps, 7-day free trials, Career Builder billing, and public proof guidelines.",
  alternates: { canonical: `${getSiteUrl()}/terms` },
};

export default async function TermsPage() {
  const seed = await getAuthSeed().catch(() => null);
  const breadcrumbLd = buildBreadcrumbLd([
    { name: "Home", path: "/" },
    { name: "Terms of Service", path: "/terms" },
  ]);

  return (
    <div className="rm" style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toSafeJsonLd(breadcrumbLd) }} />
      <RemapSiteHeader signedIn={Boolean(seed?.userId)} />
      <main className="rm-container" style={{ maxWidth: 820, paddingBlock: "4rem 5rem", flex: 1 }}>
        <p className="rm-kicker">Legal · Updated December 7, 2026</p>
        <h1 className="rm-h1" style={{ marginTop: "0.75rem" }}>
          Terms of Service
        </h1>
        <p className="rm-lede" style={{ marginTop: "1rem" }}>
          Clear, plain-language terms for using {BRAND_NAME} Career Maps, guides, and the Career Builder subscription.
        </p>

        <section style={{ marginTop: "2.5rem", display: "grid", gap: "1.75rem" }}>
          <div>
            <h2 className="rm-h3">1. Free tools and Career Builder subscription</h2>
            <p className="rm-p" style={{ marginTop: "0.5rem" }}>
              Career Maps (<code>/map</code>), the AI-readiness assessment (<code>/assessment</code>), and our guides are free to use without an account. Paid access to Proof Studio, weekly build plans, and the 24/7 AI tutor is provided through the Career Builder plan at $49.99/month or $299/year after a 7-day free trial.
            </p>
          </div>

          <div>
            <h2 className="rm-h3">2. Free trial, renewal, and cancellation</h2>
            <p className="rm-p" style={{ marginTop: "0.5rem" }}>
              A valid payment method is required to start the 7-day free trial. You may cancel at any time through the Stripe billing portal in your dashboard before day 7 and pay nothing. Subscriptions renew automatically at your chosen monthly or annual cadence until canceled.
            </p>
          </div>

          <div>
            <h2 className="rm-h3">3. Truthful career proof and no job guarantee</h2>
            <p className="rm-p" style={{ marginTop: "0.5rem" }}>
              {BRAND_NAME} helps you translate real experience and build inspectable portfolio projects. We do not guarantee job offers, interviews, or salary outcomes. You are responsible for reviewing every Career Map translation, voice model output, and public build log post to confirm it accurately represents your work.
            </p>
          </div>

          <div>
            <h2 className="rm-h3">4. Acceptable use and ownership</h2>
            <p className="rm-p" style={{ marginTop: "0.5rem" }}>
              You retain ownership of the writing, résumé inputs, and project artifacts you create or upload. You agree not to submit confidential third-party data without permission, abuse rate limits, or impersonate another person on public profile pages.
            </p>
          </div>

          <div>
            <h2 className="rm-h3">5. Contact</h2>
            <p className="rm-p" style={{ marginTop: "0.5rem" }}>
              Questions about billing, refunds, or these terms? Contact us at{" "}
              <a href="mailto:hello@myaiskilltutor.com" style={{ textDecoration: "underline" }}>
                hello@myaiskilltutor.com
              </a>
              .
            </p>
          </div>
        </section>
      </main>
      <RemapSiteFooter />
    </div>
  );
}
