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
      <p className="rm-small rm-roles-filter__status" role="status" aria-live="polite">
        {query.trim() ? `${shown.toLocaleString("en-US")} of ${total.toLocaleString("en-US")} jobs` : `${total.toLocaleString("en-US")} jobs`}
      </p>
    </div>
  );
}
