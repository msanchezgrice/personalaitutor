"use client";

import React, { useEffect, useState } from "react";
import { foldText } from "./roles/roles-filter-logic";
import styles from "./learning-pages.module.css";

/** Enhance server-rendered links in place. No article text in the JS bundle. */
export function GuideSearch({ total }: { total: number }) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState(total);
  useEffect(() => {
    const words = foldText(query).split(" ").filter(Boolean);
    let count = 0;
    for (const row of document.querySelectorAll<HTMLElement>("#guide-list [data-guide-row]")) {
      const text = foldText(row.textContent ?? "");
      row.hidden = !words.every(word => text.includes(word));
      if (!row.hidden) count += 1;
    }
    setFound(count);
  }, [query]);

  return (
    <div className={styles.search} role="search">
      <div>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" />
        </svg>
        <input className="rm-input" type="search" autoComplete="off" aria-controls="guide-list" aria-label="Search guides"
          placeholder="Search by role or skill" value={query} onChange={e => setQuery(e.target.value)} />
      </div>
      <span role="status" className="rm-small">
        {found ? `${found} ${found === 1 ? "guide" : "guides"}` : "No matches. Try another role or skill."}
      </span>
    </div>
  );
}
