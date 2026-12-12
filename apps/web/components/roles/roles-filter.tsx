"use client";

import React, { useEffect, useState } from "react";
import { filterRoleRows, type FilterRow } from "./roles-filter-logic";

/**
 * The filter box on /roles. The list itself is server-rendered (every job and
 * link is in the HTML); this only sets `hidden` on rows and fields that do not
 * match. Without JavaScript the box does nothing and the full list shows.
 */
export function RolesFilter({ listId, total }: { listId: string; total: number }) {
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(total);

  useEffect(() => {
    const root = document.getElementById(listId);
    if (!root) return;
    const rowEls = Array.from(root.querySelectorAll<HTMLElement>("[data-role-row]"));
    const rows: FilterRow[] = rowEls.map((el) => ({
      id: el.dataset.roleRow ?? "",
      field: el.dataset.roleField ?? "",
      search: el.dataset.roleSearch ?? "",
    }));
    const { rowIds, fields } = filterRoleRows(rows, query);
    for (const el of rowEls) el.hidden = !rowIds.has(el.dataset.roleRow ?? "");
    for (const group of Array.from(root.querySelectorAll<HTMLElement>("[data-role-group]"))) {
      group.hidden = !fields.has(group.dataset.roleGroup ?? "");
    }
    const tools = root.parentElement?.querySelector(".rm-roles-tools");
    if (tools) {
      for (const link of tools.querySelectorAll<HTMLElement>("[data-role-jump]")) {
        const field = link.dataset.roleJump ?? "";
        link.hidden = !fields.has(field);
        const count = link.querySelector(".rm-catalog-fieldnav__count");
        if (count) count.textContent = String(rows.filter(row => row.field === field && rowIds.has(row.id)).length);
      }
    }
    const empty = root.querySelector<HTMLElement>("[data-role-empty]");
    if (empty) empty.hidden = rowIds.size > 0;
    setShown(rowIds.size);
  }, [listId, query]);

  return (
    <div className="rm-roles-filter" role="search">
      <div>
        <label className="rm-label" htmlFor="roles-filter-input">
          Filter jobs by title
        </label>
        <div className="rm-roles-filter__box">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" />
          </svg>
        <input
          id="roles-filter-input"
          className="rm-input"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="e.g. marketing, nurse, data"
          autoComplete="off"
          aria-controls={listId}
          data-testid="roles-filter-input"
        />
        </div>
      </div>
      <p className="rm-small rm-roles-filter__status" role="status" aria-live="polite">
        {query.trim() ? `${shown.toLocaleString("en-US")} of ${total.toLocaleString("en-US")} jobs` : `${total.toLocaleString("en-US")} jobs`}
      </p>
    </div>
  );
}
