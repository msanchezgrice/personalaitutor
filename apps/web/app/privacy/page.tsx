import type { Metadata } from "next";
import { RemapSiteFooter, RemapSiteHeader } from "@/components/remap/site-chrome";
import { getAuthSeed } from "@/lib/auth";
import { buildBreadcrumbLd, toSafeJsonLd } from "@/lib/seo-schema";
import { BRAND_NAME, getSiteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: `Privacy Policy | ${BRAND_NAME}`,
  description:
    "How My AI Skill Tutor handles résumé text, Career Maps, Proof Studio sites, account records, billing, and deletion requests.",
  alternates: { canonical: `${getSiteUrl()}/privacy` },
};

export default async function PrivacyPage() {
  const seed = await getAuthSeed().catch(() => null);
  const breadcrumbLd = buildBreadcrumbLd([
    { name: "Home", path: "/" },
    { name: "Privacy Policy", path: "/privacy" },
  ]);

  return (
    <div className="rm" style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toSafeJsonLd(breadcrumbLd) }} />
      <RemapSiteHeader signedIn={Boolean(seed?.userId)} />
      <main className="rm-container" style={{ maxWidth: 820, paddingBlock: "4rem 5rem", flex: 1 }}>
        <p className="rm-kicker">Legal · Updated December 7, 2026</p>
        <h1 className="rm-h1" style={{ marginTop: "0.75rem" }}>
          Privacy Policy
        </h1>
        <p className="rm-lede" style={{ marginTop: "1rem" }}>
          We collect only the information needed to map your experience, run your Proof Studio workspace, and process subscriptions.
        </p>

        <section style={{ marginTop: "2.5rem", display: "grid", gap: "1.75rem" }}>
          <div>
            <h2 className="rm-h3">1. Résumé text and Career Maps</h2>
            <p className="rm-p" style={{ marginTop: "0.5rem" }}>
              When you paste a résumé, upload a file, or describe your past work on <code>/map</code>, we process that text solely to generate your Career Map and proof plan. Your generated map is accessible only via an unguessable tokenised link, marked <code>noindex</code> for search engines, and redacted from analytics paths and attribution cookies. We never sell your résumé or publish your map without your explicit action.
            </p>
          </div>

          <div>
            <h2 className="rm-h3">2. Accounts, email, and public Proof Sites</h2>
            <p className="rm-p" style={{ marginTop: "0.5rem" }}>
              Authentication is managed by Clerk. If you save a Career Map or assessment by email, we use Resend to send your link and optional onboarding follow-ups. Content you explicitly publish inside Proof Studio (your public profile page, voice model card, and build log posts) becomes publicly viewable at your chosen <code>/u/[handle]</code> URL until you unpublish or delete it.
            </p>
          </div>

          <div>
            <h2 className="rm-h3">3. Billing and payments</h2>
            <p className="rm-p" style={{ marginTop: "0.5rem" }}>
              Subscription payments for the Career Builder plan ($49.99/month or $299/year after a 7-day free trial) are processed by Stripe. My AI Skill Tutor never sees or stores your full payment card number.
            </p>
          </div>

          <div>
            <h2 className="rm-h3">4. Analytics and cookies</h2>
            <p className="rm-p" style={{ marginTop: "0.5rem" }}>
              We use PostHog, Google Analytics, and first-party attribution cookies (<code>ai_tutor_attribution_v1</code>) to understand which guides and campaigns help visitors reach useful Career Maps. Private map tokens are stripped before storage.
            </p>
          </div>

          <div>
            <h2 className="rm-h3">5. Data export and deletion</h2>
            <p className="rm-p" style={{ marginTop: "0.5rem" }}>
              To request a copy of your data, unsubscribe from emails, or permanently delete your Career Map or learner account, email{" "}
              <a href="mailto:hello@myaiskilltutor.com" style={{ textDecoration: "underline" }}>
                hello@myaiskilltutor.com
              </a>{" "}
              from the email address associated with your account.
            </p>
          </div>
        </section>
      </main>
      <RemapSiteFooter />
    </div>
  );
}
