/**
 * Pure matching for the /roles filter box. The page renders every job in its
 * server HTML; the client filter only hides rows whose search text does not
 * contain every word typed. Kept free of React and the DOM so it can be tested.
 */

export function foldText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9+#.]+/g, " ")
    .trim();
}

export function queryWords(query: string): string[] {
  return foldText(query).split(" ").filter(Boolean);
}

/** The text a row is matched against: its title, every posted title and its field. */
export function roleSearchText(parts: readonly string[]): string {
  return foldText(parts.join(" "));
}

/** True when every word of the query appears in the row's search text. An empty query matches all. */
export function roleMatches(searchText: string, query: string): boolean {
  const words = queryWords(query);
  if (!words.length) return true;
  return words.every((word) => searchText.includes(word));
}

export type FilterRow = { id: string; field: string; search: string };

/** Which rows and which fields stay visible for a query. */
export function filterRoleRows(rows: readonly FilterRow[], query: string): { rowIds: Set<string>; fields: Set<string> } {
  const rowIds = new Set<string>();
  const fields = new Set<string>();
  for (const row of rows) {
    if (roleMatches(row.search, query)) {
      rowIds.add(row.id);
      fields.add(row.field);
    }
  }
  return { rowIds, fields };
}
