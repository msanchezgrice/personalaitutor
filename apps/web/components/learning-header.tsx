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
 * Header for /learn, guide pages and /tools: the same site header as the
 * home page, /map and /remapped (logo, nav, "Find your new title"), plus one
 * scrollable row of guide collections. Replaces the older two-row header that
 * overlapped itself on phones (QA 2026-12-09 #10).
 */
export function LearningHeader({ active = "learning", activeTab = null, secondaryAction }: LearningHeaderProps) {
  const collections = getLearningCollections();
  const tabClass = (isActive: boolean) => (isActive ? `${styles.tab} ${styles.tabActive}` : styles.tab);

  return (
    // Inline: .rm sets a page background and min-height for full pages.
    <div className={`rm ${styles.wrap}`} style={{ minHeight: 0, background: "transparent" }} data-testid="learning-header">
      <RemapSiteHeader active={active === "learning" ? "guides" : null} />
      <div className={styles.tabs}>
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
    </div>
  );
}
