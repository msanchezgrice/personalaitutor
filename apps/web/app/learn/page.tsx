import { GuideSearch } from "@/components/guide-search";
import { StudioPortrait } from "@/components/studio-portrait";
import { StudioPrint } from "@/components/studio-print";
import type { Metadata } from "next";
import { LearnPageTracking } from "@/components/learn-page-tracking";
import { LearningFooter } from "@/components/learning-footer";
import { LearningHeader } from "@/components/learning-header";
import { getLearnArticles } from "@/lib/learn-content";
import { getLearningCollectionsWithArticles } from "@/lib/learning-taxonomy";
import styles from "@/components/learning-pages.module.css";
import {
  BRAND_NAME,
  BRAND_X_HANDLE,
  DEFAULT_OG_IMAGE_ALT,
  DEFAULT_OG_IMAGE_HEIGHT,
  DEFAULT_OG_IMAGE_PATH,
  DEFAULT_OG_IMAGE_WIDTH,
  getSiteUrl,
} from "@/lib/site";

const appBaseUrl = getSiteUrl();
const learnArticles = getLearnArticles();
const quickStartSlugs = [
  "ai-upskilling-roadmap",
  "how-to-build-an-ai-portfolio",
  "prove-ai-skills-to-employers",
];

export const metadata: Metadata = {
  title: `AI Upskilling Guides and Career Playbooks | ${BRAND_NAME}`,
  description:
    "Learn to use AI in your day-to-day work. Browse practical guides by role or skill, try a project and see how to explain it in a portfolio.",
  alternates: {
    canonical: "/learn",
  },
  openGraph: {
    title: `AI Upskilling Guides and Career Playbooks | ${BRAND_NAME}`,
    description:
      "Read practical guides on learning AI for work, building an AI portfolio, and proving AI skills to employers.",
    url: "/learn",
    type: "website",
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
    title: `AI Upskilling Guides and Career Playbooks | ${BRAND_NAME}`,
    description:
      "Read practical guides on learning AI for work, building an AI portfolio, and proving AI skills to employers.",
    images: [DEFAULT_OG_IMAGE_PATH],
  },
  keywords: [
    "AI upskilling",
    "AI portfolio",
    "AI skills",
    "learn AI for work",
    "prove AI skills",
  ],
};

function buildLearnHubLd() {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `${BRAND_NAME} learning hub`,
    itemListElement: learnArticles.map((article, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: article.title,
      url: `${appBaseUrl}/learn/${article.slug}`,
    })),
  };
}

export default function LearnHubPage() {
  const itemListLd = buildLearnHubLd();
  const collections = getLearningCollectionsWithArticles(learnArticles);
  const quickStartArticles = quickStartSlugs
    .map((slug) => learnArticles.find((article) => article.slug === slug))
    .filter((article): article is NonNullable<typeof article> => Boolean(article));

  return (
    <div className="rm">
      <LearnPageTracking />
      <LearningHeader
        active="learning"
        activeTab="start-here"
        secondaryAction={{ href: "/u/maya-ortiz", label: "See an example profile" }}
      />

      <main id="main" className={`rm-container ${styles.page}`}>
        <section className={styles.libraryHero} aria-labelledby="learn-title">
          <div className={styles.heroMain}>
            <p className="rm-kicker">Free guides</p>
            <h1 id="learn-title" className={`rm-h1 ${styles.heroTitle}`}>
              Learn AI through work <span className="rm-accent">you already do.</span>
            </h1>
            <p className="rm-lede">
              Pick a task from your field. Follow a worked example, check the output and turn what you learned into a portfolio project.
            </p>
            <div className={styles.ctaRow}>
              <a href="/map" className="rm-btn rm-btn--primary rm-btn--lg" data-learn-cta="hub-hero-map">
                Get my free map
              </a>
              <a href="#all-guides" className="rm-btn rm-btn--secondary rm-btn--lg">
                Browse guides
              </a>
            </div>
            <p className={styles.textLinks}>
              <a href="/tools">Free career tools</a>
              <a href="/assessment" data-learn-cta="hub-hero-assessment">Take the AI skills assessment</a>
            </p>
          </div>

          <StudioPortrait name="lab" className={styles.libraryPortrait} />
        </section>

        <section id="latest" className={`${styles.block} ${styles.anchor}`} aria-labelledby="learn-latest-title">
          <div className={styles.sectionHead}>
            <div>
              <p className="rm-kicker">Start here</p>
              <h2 id="learn-latest-title" className="rm-h2">Three guides to read first</h2>
            </div>
          </div>
          <div className={`${styles.grid} ${styles.quick}`}>
            {quickStartArticles.map((article, index) => (
              <a key={article.slug} href={`/learn/${article.slug}`} className={`rm-card ${styles.rmCardLink}`}>
                <StudioPrint kind={index === 0 ? "route" : index === 1 ? "site" : "badge"} />
                <span className={styles.cardTop}>
                  <span className={styles.cardKicker}>Step {index + 1}</span>
                  <span>{article.readingTime}</span>
                </span>
                <h3 className="rm-h4">{article.title}</h3>
                <p className={styles.cardText}>{article.description}</p>
                <span className={styles.cardMore}>
                  Open guide <span aria-hidden>→</span>
                </span>
              </a>
            ))}
          </div>
        </section>

        <section id="all-guides" className={`${styles.block} ${styles.anchor}`} aria-labelledby="learn-all-title">
          <div className={styles.sectionHead}>
            <div>
              <p className="rm-kicker">All guides</p>
              <h2 id="learn-all-title" className="rm-h2">Browse every guide</h2>
            </div>
            <GuideSearch total={learnArticles.length} />
          </div>
          <ul className={styles.guideList} id="guide-list">
            {learnArticles.map(article => (
              <li key={article.slug} data-guide-row={article.slug}>
                <a href={`/learn/${article.slug}`}>
                  <span className={styles.cardKicker}>{article.category}</span>
                  <h3 className="rm-h3">{article.title}</h3>
                  <span className="rm-small">{article.readingTime}</span>
                  <span aria-hidden="true">→</span>
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section id="collections" className={styles.grid} aria-label="Guide collections">
          {collections.map((collection) => (
            <div
              key={collection.id}
              id={`collection-${collection.id}`}
              className={`rm-card ${styles.collection} ${styles.anchor}`}
            >
              <span className={styles.cardTop}>
                <span className={styles.cardKicker}>{collection.label}</span>
                <span>
                  {collection.articleCount} {collection.articleCount === 1 ? "guide" : "guides"}
                </span>
              </span>
              <h3 className="rm-h4">{collection.title}</h3>
              <p className={styles.cardText}>{collection.description}</p>
              <ul className={styles.linkList}>
                {collection.articles.slice(0, 3).map((article) => (
                  <li key={article.slug}>
                    <a href={`/learn/${article.slug}`}>{article.title}</a>
                  </li>
                ))}
              </ul>
              <a
                href={collection.articles[0] ? `/learn/${collection.articles[0].slug}` : "/learn#all-guides"}
                className={`rm-btn rm-btn--secondary rm-btn--sm ${styles.bottom}`}
              >
                {collection.ctaLabel}
              </a>
            </div>
          ))}
        </section>
      </main>

      <LearningFooter />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListLd) }} />
    </div>
  );
}
