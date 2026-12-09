import type { Metadata } from "next";
import { CareerTools } from "@/components/career-tools";
import { LearningHeader } from "@/components/learning-header";
import { LearningFooter } from "@/components/learning-footer";
import styles from "@/components/learning-pages.module.css";
import { buildBreadcrumbLd, buildWebApplicationLd, toSafeJsonLd } from "@/lib/seo-schema";
import { BRAND_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: "Free Career Remapping Tools: Skills, Resume and Project Plans | My AI Skill Tutor",
  description: "Map your past tasks to possible career directions, draft resume evidence, and plan a proof project. Five free browser exercises with downloadable notes and no account required.",
  alternates: { canonical: "/tools/career-remapping" },
  openGraph: { title: "Free Career Remapping Tools", description: "Map experience, draft honest project evidence, and choose a next step.", url: "/tools/career-remapping", type: "website" },
};

export default function CareerRemappingToolsPage() {
  const appLd = buildWebApplicationLd({
    name: `${BRAND_NAME} Free Career Remapping Tools`,
    description:
      "Map your past tasks to possible career directions, draft resume evidence, and plan a proof project. Five free browser exercises with downloadable notes and no account required.",
    path: "/tools/career-remapping",
  });
  const breadcrumbLd = buildBreadcrumbLd([
    { name: "Home", path: "/" },
    { name: "Guides", path: "/learn" },
    { name: "Career Remapping Tools", path: "/tools/career-remapping" },
  ]);

  return (
    <div className="rm">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toSafeJsonLd(appLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toSafeJsonLd(breadcrumbLd) }} />
      <LearningHeader active="learning" activeTab="career-proof" secondaryAction={{ href: "/learn", label: "All guides" }} />
      <main id="main" className={`rm-container ${styles.page}`}>
        <div className={`${styles.heroMain} ${styles.block}`}>
          <nav aria-label="Breadcrumb">
            <ol className={styles.crumbs}>
              <li><a href="/learn">Guides</a></li>
              <li aria-current="page">Career tools</li>
            </ol>
          </nav>
          <h1 className={`rm-h1 ${styles.heroTitle}`}>Your next move starts with the work you already know.</h1>
          <p className="rm-lede">
            Five practical exercises for a changing job market. Start with real tasks, investigate possible directions, and build evidence you can explain.
          </p>
        </div>
        <CareerTools />
        <section aria-labelledby="career-guides-title" className={`rm-card ${styles.sideCard}`}>
          <h2 id="career-guides-title" className="rm-h3">Read the guides behind the exercises</h2>
          <ul className={styles.linkList}>
            <li><a href="/learn/career-mapping-transferable-skills">Map old job titles to possible new directions</a></li>
            <li><a href="/learn/ai-skills-for-resume">Reframe your resume around real AI skills and evidence</a></li>
            <li><a href="/learn/my-job-is-disappearing">Choose a next step when your work is changing</a></li>
            <li><a href="/learn/career-change-after-gaming-layoff">Restart your search after a gaming layoff</a></li>
            <li><a href="/learn/how-to-get-a-job-in-the-age-of-ai">Build inspectable proof for an AI-era job search</a></li>
          </ul>
        </section>
      </main>
      <LearningFooter />
    </div>
  );
}
