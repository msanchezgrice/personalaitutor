"use client";

import React, { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import styles from "./proof-tabs.module.css";

export type ProofTab = {
  id: string;
  label: string;
  /** Small caption under / beside the label, e.g. "4 tools". */
  caption?: string;
  content: ReactNode;
};

/**
 * Accessible tab set (WAI-ARIA tabs pattern, roving focus with arrow keys).
 * Every panel stays mounted (inactive ones are `hidden`) so in-progress work
 * in a builder is never thrown away when switching tabs, and server-rendered
 * HTML contains every panel. With `syncHash`, `#<id>` deep-links a tab.
 */
export function ProofTabs({
  tabs,
  ariaLabel,
  syncHash = false,
  variant = "pill",
  testId,
  initialTab,
}: {
  tabs: ProofTab[];
  ariaLabel: string;
  syncHash?: boolean;
  variant?: "pill" | "underline";
  testId?: string;
  initialTab?: string;
}) {
  const baseId = useId();
  const [active, setActive] = useState<string>(initialTab && tabs.some((tab) => tab.id === initialTab) ? initialTab : tabs[0]?.id ?? "");
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (!syncHash) return undefined;
    const fromHash = () => {
      const id = decodeURIComponent(window.location.hash.replace(/^#/, ""));
      if (tabs.some((tab) => tab.id === id)) setActive(id);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [syncHash, tabs]);

  function select(id: string, focus = false) {
    setActive(id);
    if (focus) tabRefs.current[id]?.focus();
    if (syncHash) {
      try {
        window.history.replaceState(null, "", `#${id}`);
      } catch {
        // ignore
      }
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next = -1;
    if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    if (next < 0) return;
    event.preventDefault();
    const tab = tabs[next];
    if (tab) select(tab.id, true);
  }

  return (
    <div className={styles.tabs} data-testid={testId}>
      <div className={`${styles.tabList} ${variant === "underline" ? styles.underline : styles.pill}`} role="tablist" aria-label={ariaLabel}>
        {tabs.map((tab, index) => {
          const selected = tab.id === active;
          return (
            <button
              key={tab.id}
              ref={(node) => {
                tabRefs.current[tab.id] = node;
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`${baseId}-panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              className={styles.tab}
              onClick={() => select(tab.id)}
              onKeyDown={(event) => onKeyDown(event, index)}
              data-testid={`proof-tab-${tab.id}`}
            >
              <span className={styles.tabLabel}>{tab.label}</span>
              {tab.caption ? <span className={styles.tabCaption}>{tab.caption}</span> : null}
            </button>
          );
        })}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`${baseId}-panel-${tab.id}`}
          aria-labelledby={`${baseId}-tab-${tab.id}`}
          hidden={tab.id !== active}
          className={styles.panel}
          data-testid={`proof-tab-panel-${tab.id}`}
        >
          {tab.content}
        </div>
      ))}
    </div>
  );
}

export default ProofTabs;
