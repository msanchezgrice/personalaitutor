import { RemapSiteFooter } from "@/components/remap/site-chrome";
import { getLearnArticles } from "@/lib/learn-content";
import {
  getLatestLearningArticles,
  getLearningCollectionsWithArticles,
} from "@/lib/learning-taxonomy";
import styles from "./learning-pages.module.css";

type LearningFooterProps = {
  currentSlug?: string;
};

/**
 * Bottom of /learn, the guide pages and /tools: a next-step band (career map
 * first), the guide collections and three recent guides, then the shared site
 * footer (which carries the Privacy and Terms links). Render inside `.rm`.
 */
export function LearningFooter({ currentSlug }: LearningFooterProps) {
  const articles = getLearnArticles();
  const collections = getLearningCollectionsWithArticles(articles);
  const latestArticles = getLatestLearningArticles(articles, 5).filter((article) => article.slug !== currentSlug).slice(0, 3);

  return (
    <>
      <section className={`rm-band ${styles.next}`} aria-labelledby="learning-next-title" data-testid="learning-footer">
        <div className={`rm-container ${styles.nextInner}`}>
          <div className={styles.nextLead}>
            <p className="rm-kicker">Next step</p>
            <h2 id="learning-next-title" className="rm-h3">
              What would you like to work on?
            </h2>
            <p className="rm-p">
              Describe your last job or paste a résumé. Your free Career Map suggests four job titles and shows the skills to practice next.
            </p>
            <div className={styles.ctaRow}>
              <a href="/map" className="rm-btn rm-btn--primary" data-learn-cta="footer-map">
                Get my free map
              </a>
              <a href="/assessment" className="rm-btn rm-btn--secondary" data-learn-cta="footer-assessment">
                Take the AI skills assessment
              </a>
            </div>
          </div>

          <nav aria-labelledby="learning-explore-title">
            <h3 id="learning-explore-title" className={styles.footHeading}>Explore</h3>
            <ul className={styles.footList}>
              <li><a href="/learn#latest">Start here</a></li>
              <li><a href="/learn#all-guides">All guides</a></li>
              {collections.map((collection) => (
                <li key={collection.id}>
                  <a href={collection.href}>{collection.label}</a>
                </li>
              ))}
              <li><a href="/tools">Free career tools</a></li>
              <li><a href="/remapped">Weekly career routes</a></li>
              <li><a href="/u/maya-ortiz">Example profile</a></li>
              <li><a href="/gallery">Sites learners built</a></li>
            </ul>
          </nav>

          <div>
            <h3 className={styles.footHeading}>Read next</h3>
            <ul className={`${styles.footList} ${styles.readNext}`}>
              {latestArticles.map((article) => (
                <li key={article.slug}>
                  <a href={`/learn/${article.slug}`}>
                    <span>{article.category}</span>
                    {article.title}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
      <RemapSiteFooter />
    </>
  );
}
