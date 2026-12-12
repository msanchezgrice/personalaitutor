import { StudioPortrait } from "@/components/studio-portrait";
import type { Metadata } from "next";
import { RemapSiteFooter, RemapSiteHeader } from "@/components/remap/site-chrome";
import { runtimeListTalent } from "@/lib/runtime";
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
import styles from "./employers.module.css";

export const metadata: Metadata = {
  title: `${BRAND_NAME} | Employer Portal`,
  description:
    "Hire verified AI-native talent with proof-backed project history, build logs, and validated skill signals.",
  alternates: {
    canonical: "/employers",
  },
  openGraph: {
    title: `${BRAND_NAME} | Employer Portal`,
    description:
      "Browse and hire AI-native talent with proof-backed skills and project execution history.",
    url: "/employers",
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
    title: `${BRAND_NAME} | Employer Portal`,
    description:
      "Browse and hire AI-native talent with proof-backed skills and project execution history.",
    images: [DEFAULT_OG_IMAGE_PATH],
  },
};

export default async function EmployersPage() {
  const featuredTalent = (await runtimeListTalent({ realOnly: true })).slice(0, 4);
  const baseUrl = getSiteUrl();
  const webPageLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: `${BRAND_NAME} Employer Portal`,
    description:
      "Hire verified AI-native talent with proof-backed project history, build logs, and validated skill signals.",
    url: `${baseUrl}/employers`,
    publisher: { "@type": "Organization", name: BRAND_NAME, url: baseUrl },
  };
  const breadcrumbLd = buildBreadcrumbLd([
    { name: "Home", path: "/" },
    { name: "For Employers", path: "/employers" },
  ]);

  return (
    <div className="rm">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toSafeJsonLd(webPageLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toSafeJsonLd(breadcrumbLd) }} />
      <RemapSiteHeader
        primaryAction={{ href: "/employers/talent", label: "Browse talent", testId: "cta-employers-nav", agentAction: "browse-talent" }}
      />

      <main id="main" className={`rm-container ${styles.page}`}>
        <section className={styles.employerLead} aria-labelledby="employers-title">
          <div className={styles.hero}>
          <span className={`rm-chip rm-chip--green ${styles.chip}`}>For employers</span>
          <h1 id="employers-title" className={`rm-h1 ${styles.title}`}>
            See a candidate’s <span className="rm-accent">work in action.</span>
          </h1>
          <p className="rm-lede">
            Open a portfolio, try a working tool and see how a candidate used AI to solve a problem.
          </p>
          <div className={styles.ctaRow}>
            <a href="/employers/talent" className="rm-btn rm-btn--primary rm-btn--lg">
              Browse example profiles
            </a>
            <a href="#how" className="rm-btn rm-btn--secondary rm-btn--lg">
              See how it works
            </a>
          </div>
          <p className={styles.note}>
            <span className={`${styles.badge} ${styles.badgeExample}`}>Example preview</span>
            <span>
              The talent pool is opening soon. <a href="/map">Join as a candidate</a>
            </span>
          </p>
          </div>
          <StudioPortrait name="ops" className={styles.employerPortrait} />
        </section>

        <section className={styles.block} aria-label="What employers see">
          <div className={styles.grid3}>
            <div className={`rm-card ${styles.card}`}>
              <h2 className="rm-h4">See the build log</h2>
              <p className="rm-p">Inspect the prompts, shipped artifacts, and technical choices a candidate made while building with the tutor.</p>
            </div>
            <div className={`rm-card ${styles.card}`}>
              <h2 className="rm-h4">Verified execution</h2>
              <p className="rm-p">Signals move from in-progress to verified only after real project milestones, not self-reported claims.</p>
            </div>
            <div className={`rm-card ${styles.card}`}>
              <h2 className="rm-h4">Faster screening</h2>
              <p className="rm-p">Shortlist builders who already use AI tools in production-like workflows instead of screening on theory alone.</p>
            </div>
          </div>
        </section>

        <section id="how" className={styles.block} aria-labelledby="employers-how-title" style={{ scrollMarginTop: 96 }}>
          <div className={styles.sectionHead}>
            <div>
              <p className="rm-kicker">How it works</p>
              <h2 id="employers-how-title" className="rm-h2">How verification works</h2>
              <p className="rm-p">Every candidate signal is grounded in execution data, artifacts, and build momentum.</p>
            </div>
          </div>
          <div className={styles.grid3}>
            <div className={`rm-card ${styles.card}`}>
              <span className={styles.stepNo}>Step 1</span>
              <h3 className="rm-h4">Capture build signals</h3>
              <p className="rm-p">We track project milestones, tool usage, prompts, and shipped outputs as the learner builds with the AI tutor.</p>
            </div>
            <div className={`rm-card ${styles.card}`}>
              <span className={styles.stepNo}>Step 2</span>
              <h3 className="rm-h4">Score against role rubrics</h3>
              <p className="rm-p">Signals are evaluated against role-specific competency criteria and promoted when standards are actually met.</p>
            </div>
            <div className={`rm-card ${styles.card}`}>
              <span className={styles.stepNo}>Step 3</span>
              <h3 className="rm-h4">Publish the evidence</h3>
              <p className="rm-p">Recruiters can inspect proof pages, project artifacts, and verification freshness before outreach.</p>
            </div>
          </div>
        </section>

        <section id="talent" aria-labelledby="employers-talent-title" style={{ scrollMarginTop: 96 }}>
          <div className={styles.sectionHead}>
            <div>
              <p className="rm-kicker">Example candidates</p>
              <h2 id="employers-talent-title" className="rm-h2">What proof-backed profiles look like</h2>
              <p className="rm-p">
                These are example profiles showing what employers will see. The live talent pool is opening soon.
              </p>
            </div>
            <a href="/employers/talent">
              See more examples <span aria-hidden>→</span>
            </a>
          </div>
          {featuredTalent.length ? (
            <div className={`${styles.grid4} ${styles.cards}`}>
              {featuredTalent.map((candidate) => (
                <a key={candidate.handle} href={`/u/${candidate.handle}`} className={`rm-card ${styles.candidate}`}>
                  <span className={styles.candidateTop}>
                    <img src={candidate.avatarUrl || "/assets/avatar.png"} alt="" className={styles.avatar} />
                    <span className={styles.badges}>
                      <span className={`${styles.badge} ${styles.badgeExample}`}>Example</span>
                      <span className={`${styles.badge} ${styles.badgeGreen}`}>{candidate.evidenceScore}% proof</span>
                    </span>
                  </span>
                  <h3 className={styles.name}>{candidate.name}</h3>
                  <p className={styles.role}>{candidate.role}</p>
                  <p className={styles.muted}>{candidate.careerType}</p>
                  <span className={styles.tags}>
                    {candidate.topSkills.slice(0, 2).map((skill) => (
                      <span key={skill} className={styles.tag}>{skill}</span>
                    ))}
                  </span>
                  <p className={styles.muted}>{candidate.topTools.slice(0, 3).join(" · ")}</p>
                </a>
              ))}
            </div>
          ) : (
            <p className="rm-p">No public profiles to show yet.</p>
          )}
        </section>
      </main>
      <RemapSiteFooter />
    </div>
  );
}
