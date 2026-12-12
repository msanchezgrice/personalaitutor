import { StudioPrint } from "@/components/studio-print";
import { Breadcrumbs } from "@/components/remap/breadcrumbs";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LearnPageTracking } from "@/components/learn-page-tracking";
import { LearningFooter } from "@/components/learning-footer";
import { LearningHeader } from "@/components/learning-header";
import { LearnContentBlocks } from "@/components/learn-content-blocks";
import { CareerTools } from "@/components/career-tools";
import {
  getLearnArticleBySlug,
  getLearnArticles,
} from "@/lib/learn-content";
import { getLearningCollectionIdForCategory } from "@/lib/learning-taxonomy";
import { isLinkableRemappedHref } from "@/lib/remapped/routes";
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

function formatDate(input: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(new Date(`${input}T12:00:00Z`));
}

function renderInlineLinks(text: string) {
  return text
    .split(/(\[[^\]]+\]\([^)]+\))/g)
    .filter(Boolean)
    .map((part, index) => {
      const match = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);

      if (!match) {
        return <span key={`${index}-${part.slice(0, 24)}`}>{part}</span>;
      }

      const [, label, href] = match;
      // A Remapped route that is not live yet is named, not linked (it would 404).
      if (!isLinkableRemappedHref(href)) {
        return <span key={`${index}-${label.slice(0, 24)}`}>{label}</span>;
      }
      if (href.startsWith("/")) {
        return (
          <a key={`${index}-${href}`} href={href}>
            {label}
          </a>
        );
      }

      return (
        <a key={`${index}-${href}`} href={href} target="_blank" rel="noreferrer">
          {label}
        </a>
      );
    });
}

export const dynamicParams = false;

export function generateStaticParams() {
  return getLearnArticles().map((article) => ({ slug: article.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const article = getLearnArticleBySlug(slug);

  if (!article) {
    return {
      title: "Guide not found",
      robots: {
        index: false,
        follow: false,
      },
    };
  }

  const pageTitle = `${article.metaTitle ?? article.title} | ${BRAND_NAME}`;

  return {
    title: pageTitle,
    description: article.description,
    alternates: {
      canonical: `/learn/${article.slug}`,
    },
    openGraph: {
      title: pageTitle,
      description: article.description,
      url: `/learn/${article.slug}`,
      type: "article",
      publishedTime: `${article.publishedAt}T12:00:00Z`,
      modifiedTime: `${article.updatedAt}T12:00:00Z`,
      authors: [BRAND_NAME],
      tags: article.keywords,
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
      title: pageTitle,
      description: article.description,
      images: [DEFAULT_OG_IMAGE_PATH],
    },
    keywords: article.keywords,
    ...(article.draft ? { robots: { index: false, follow: false } } : {}),
  };
}

export default async function LearnArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const article = getLearnArticleBySlug(slug);

  if (!article) notFound();

  const relatedArticles = article.relatedSlugs
    .map((relatedSlug) => getLearnArticleBySlug(relatedSlug))
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
  const articleUrl = `${appBaseUrl}/learn/${article.slug}`;
  const activeTab = getLearningCollectionIdForCategory(article.category);

  const articleLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.description,
    datePublished: `${article.publishedAt}T12:00:00Z`,
    dateModified: `${article.updatedAt}T12:00:00Z`,
    author: {
      "@type": "Organization",
      name: BRAND_NAME,
      url: appBaseUrl,
    },
    publisher: {
      "@type": "Organization",
      name: BRAND_NAME,
      url: appBaseUrl,
      logo: {
        "@type": "ImageObject",
        url: `${appBaseUrl}/assets/branding/logo-mark.svg`,
      },
    },
    mainEntityOfPage: articleUrl,
    image: [`${appBaseUrl}${DEFAULT_OG_IMAGE_PATH}`],
    keywords: article.keywords.join(", "),
  };

  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: article.faq.map((entry) => ({
      "@type": "Question",
      name: entry.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: entry.answer,
      },
    })),
  };

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: appBaseUrl,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Learn",
        item: `${appBaseUrl}/learn`,
      },
      {
        "@type": "ListItem",
        position: 3,
        name: article.title,
        item: articleUrl,
      },
    ],
  };

  return (
    <div className="rm">
      <LearnPageTracking slug={article.slug} category={article.category} />
      <LearningHeader
        active="learning"
        activeTab={activeTab}
        secondaryAction={{ href: "/learn", label: "All guides" }}
      />

      <main id="main" className={`rm-container ${styles.page}`}>
        <section className={styles.hero} aria-labelledby="guide-title">
          <div className={styles.heroMain}>
            <Breadcrumbs items={[{ href: "/", label: "Home" }, { href: "/learn", label: "Guides" }, { label: article.title }]} />
            <span className={`rm-chip rm-chip--green ${styles.chip}`}>{article.category}</span>
            <h1 id="guide-title" className={`rm-h1 ${styles.heroTitle}`}>{article.title}</h1>
            <p className="rm-lede">{article.heroSummary}</p>
            <p className={styles.meta}>
              <span>Published {formatDate(article.publishedAt)}</span>
              <span>Updated {formatDate(article.updatedAt)}</span>
              <span>{article.readingTime}</span>
            </p>
            <div className={styles.ctaRow}>
              <a href="/map" className="rm-btn rm-btn--primary" data-learn-cta="article-hero-map">
                Map my career, free
              </a>
              {article.resource ? (
                <a
                  href={article.resource.href}
                  download={article.resource.download || undefined}
                  className="rm-btn rm-btn--secondary"
                  data-testid="career-workbook-cta"
                >
                  {article.resource.label}
                </a>
              ) : null}
              {article.tool ? (
                <a href="#career-tool" className="rm-btn rm-btn--secondary">
                  Try the free exercise
                </a>
              ) : null}
            </div>
            <p className={styles.textLinks}>
              <a href="/assessment" data-learn-cta="article-hero-assessment">Take the AI skills assessment</a>
              <a href="/u/maya-ortiz" data-learn-cta="article-hero-example">See an example profile</a>
            </p>
          </div>

          {article.takeaways.length ? (
            <aside className={`rm-card ${styles.sideCard} ${styles.summary}`} aria-labelledby="guide-takeaways-title">
              <StudioPrint kind={article.category === "Role Guide" ? "route" : article.category === "Skill Guide" ? "lab" : article.category === "AI Portfolio" ? "site" : "course"} />
              <h2 id="guide-takeaways-title" className="rm-h4">In this guide</h2>
              <ul className={styles.takeaways}>
                {article.takeaways.map((takeaway) => (
                  <li key={takeaway}>{takeaway}</li>
                ))}
              </ul>
            </aside>
          ) : null}
        </section>

        {article.tool ? <CareerTools initialMode={article.tool} /> : null}

        <div className={styles.layout}>
          <article className={styles.article}>
            {article.sections.map((section) => (
              <section key={section.id} id={section.id} className={`rm-card ${styles.section}`}>
                <h2 className={`rm-h3 ${styles.sectionTitle}`}>{section.title}</h2>
                {section.blocks ? (
                  <LearnContentBlocks blocks={section.blocks} label={section.title} />
                ) : (
                  <div className={styles.prose}>
                    {section.paragraphs.map((paragraph, paragraphIndex) => (
                      <p key={`${section.id}-paragraph-${paragraphIndex}`}>{renderInlineLinks(paragraph)}</p>
                    ))}
                  </div>
                )}
                {section.bullets?.length ? (
                  <ul className={styles.bullets}>
                    {section.bullets.map((bullet, bulletIndex) => (
                      <li key={`${section.id}-bullet-${bulletIndex}`}>{renderInlineLinks(bullet)}</li>
                    ))}
                  </ul>
                ) : null}
              </section>
            ))}

            {article.faq.length ? (
              <section className="rm-card" aria-labelledby="guide-faq-title">
                <h2 id="guide-faq-title" className={`rm-h3 ${styles.sectionTitle}`}>Frequently asked questions</h2>
                <div className={styles.faq}>
                  {article.faq.map((entry) => (
                    <div key={entry.question} className={styles.faqItem}>
                      <h3>{entry.question}</h3>
                      <p>{entry.answer}</p>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}
          </article>

          <aside className={styles.aside}>
            {article.resource ? (
              <section className={`rm-card ${styles.sideCard}`} aria-labelledby="guide-resource-title">
                <h2 id="guide-resource-title" className="rm-h4">Put this into practice</h2>
                <p className="rm-p">{article.resource.description}</p>
                <a href={article.resource.href} download={article.resource.download || undefined} className="rm-btn rm-btn--secondary">
                  {article.resource.label}
                </a>
              </section>
            ) : null}

            <nav className={`rm-card ${styles.sideCard} ${styles.sticky}`} aria-labelledby="guide-outline-title">
              <h2 id="guide-outline-title" className="rm-h4">In this guide</h2>
              <ol className={styles.outline}>
                {article.sections.map((section) => (
                  <li key={section.id}>
                    <a href={`#${section.id}`}>{section.title}</a>
                  </li>
                ))}
              </ol>
            </nav>

            {relatedArticles.length ? (
              <section className={`rm-card ${styles.sideCard}`} aria-labelledby="guide-related-title">
                <h2 id="guide-related-title" className="rm-h4">Read next</h2>
                <ul className={`${styles.footList} ${styles.readNext}`}>
                  {relatedArticles.map((related) => (
                    <li key={related.slug}>
                      <a href={`/learn/${related.slug}`}>
                        <span>{related.category}</span>
                        {related.title}
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <section className={`rm-card ${styles.sideCard}`} aria-labelledby="guide-proof-title">
              <p className="rm-kicker">Turn this into proof</p>
              <h2 id="guide-proof-title" className="rm-h4">Build the workflow, then show the evidence.</h2>
              <p className="rm-p">
                One guide becomes one workflow, one workflow becomes one project, and one project becomes something an employer can look at.
              </p>
              <div className={styles.stackButtons}>
                <a href="/map" className="rm-btn rm-btn--primary" data-learn-cta="article-sidebar-map">
                  Map my career, free
                </a>
                <a href="/remapped" className="rm-btn rm-btn--secondary" data-learn-cta="article-sidebar-remapped">
                  Browse weekly career routes
                </a>
              </div>
              <p className={styles.textLinks}>
                <a href="/assessment" data-learn-cta="article-sidebar-assessment">Take the AI skills assessment</a>
                <a href="/u/maya-ortiz" data-learn-cta="article-sidebar-example">See an example profile</a>
              </p>
            </section>
          </aside>
        </div>
      </main>

      <LearningFooter currentSlug={article.slug} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />
    </div>
  );
}
