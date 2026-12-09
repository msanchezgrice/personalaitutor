import { RemapSiteHeader } from "@/components/remap/site-chrome";
import {
  getLearningCollections,
  type LearningCollectionId,
} from "@/lib/learning-taxonomy";
import styles from "./learning-header.module.css";

type LearningHeaderProps = {
  active?: "learning" | "proof" | "employers";
  activeTab?: "start-here" | LearningCollectionId | null;
  secondaryAction?: {
    href: string;
    label: string;
  };
};

/**
 * Header for /learn, guide pages and /tools: the same sticky site header as
 * the home page, /map and /remapped, then one scrollable row of guide
 * collections that scrolls away with the page. Render it inside the page's
 * `.rm` wrapper so the header sticks for the whole page and never covers the
 * content under it (QA 2026-12-09 #10, #33).
 */
export function LearningHeader({ active = "learning", activeTab = null, secondaryAction }: LearningHeaderProps) {
  const collections = getLearningCollections();
  const tabClass = (isActive: boolean) => (isActive ? `${styles.tab} ${styles.tabActive}` : styles.tab);

  return (
    <>
      <RemapSiteHeader active={active === "learning" ? "guides" : null} />
      <div className={styles.tabs} data-testid="learning-header">
        <nav className={`rm-container ${styles.tabsInner}`} aria-label="Guide collections">
          <a href="/learn#latest" className={tabClass(activeTab === "start-here")} aria-current={activeTab === "start-here" ? "page" : undefined}>
            Start here
          </a>
          {collections.map((collection) => (
            <a
              key={collection.id}
              href={collection.href}
              className={tabClass(activeTab === collection.id)}
              aria-current={activeTab === collection.id ? "page" : undefined}
            >
              {collection.label}
            </a>
          ))}
          {secondaryAction ? (
            <a href={secondaryAction.href} className={styles.secondary} data-learn-cta="header-secondary">
              {secondaryAction.label}
            </a>
          ) : null}
        </nav>
      </div>
    </>
  );
}
