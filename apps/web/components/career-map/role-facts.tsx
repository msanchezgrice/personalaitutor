import React from "react";
import { THIN_MAX_POSTINGS, type CareerMapRoleDescription } from "@aitutor/shared";
import { COUNT_METHOD_LINE } from "@/lib/career-catalog/pages";
import styles from "./role-facts.module.css";

/**
 * The facts every role card shows (build spec §3), shared by the public map
 * result and the dashboard map. Everything comes from `describeCareerMapRole`,
 * so old maps with retired ids render with the real posted title too.
 *
 * Order on a card: labels, posted title (the caller's heading), count line,
 * job-search buttons; then also-posted-as, the barrier, the legacy note and the
 * link to the role page.
 */

/** Plain reach labels for roles that are not open to a direct move. */
export const ROLE_REACH_LABELS: Record<"stretch" | "advanced", string> = {
  stretch: "A later step",
  advanced: "Needs more experience first",
};

/** Shown once per page, next to the first count. */
export const ROLE_COUNT_METHOD = COUNT_METHOD_LINE;

/** LinkedIn has no title-only operator; say what each button searches. */
export const ROLE_SEARCH_NOTE = "LinkedIn searches the quoted words anywhere in a posting. Indeed searches job titles only.";

const SEARCH_BOARDS = [
  { key: "linkedin", label: "LinkedIn" },
  { key: "indeed", label: "Indeed" },
  { key: "google", label: "Google" },
] as const;

/** "A small title: only 39 postings." when the posted title has fewer than 100. */
export function roleSmallTitleNote(role: Pick<CareerMapRoleDescription, "count">): string | null {
  const count = role.count?.count;
  if (typeof count !== "number" || count > THIN_MAX_POSTINGS) return null;
  return `A small title: only ${count.toLocaleString("en-US")} ${count === 1 ? "posting" : "postings"}.`;
}

/** Move label ("Same title, updated work" / "Adjacent move" / "New title") and the reach label for stretch and advanced roles. */
export function RoleLabels({ role }: { role: CareerMapRoleDescription }) {
  const reach = role.reach === "open" ? null : ROLE_REACH_LABELS[role.reach];
  if (!role.moveTypeLabel && !reach) return null;
  return (
    <span className={styles.labels}>
      {role.moveTypeLabel ? (
        <span className={styles.moveLabel} data-testid="role-move-label">
          {role.moveTypeLabel}
        </span>
      ) : null}
      {reach ? (
        <span className={styles.reachLabel} data-testid="role-reach-label">
          {reach}
        </span>
      ) : null}
    </span>
  );
}

/** The count line with its date, and the one-line method when `showMethod` (once per page). */
export function RoleCount({ role, showMethod = false }: { role: CareerMapRoleDescription; showMethod?: boolean }) {
  if (!role.count) return null;
  const small = roleSmallTitleNote(role);
  return (
    <div className={styles.countBlock}>
      <p className={styles.count} data-testid="role-count">
        {role.count.label}.{small ? <span className={styles.small}> {small}</span> : null}
      </p>
      {showMethod ? (
        <p className={styles.method} data-testid="role-count-method">
          {ROLE_COUNT_METHOD}
        </p>
      ) : null}
    </div>
  );
}

function SearchLinks({ title, links, compact = false }: { title: string; links: CareerMapRoleDescription["searchLinks"][number]["links"]; compact?: boolean }) {
  return (
    <span className={compact ? styles.searchButtonsCompact : styles.searchButtons}>
      {SEARCH_BOARDS.map((board) => (
        <a
          key={board.key}
          href={links[board.key]}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.searchButton}
          aria-label={`Search ${board.label} for “${title}” (opens in a new tab)`}
          data-testid={`role-search-${board.key}`}
        >
          {board.label}
        </a>
      ))}
    </span>
  );
}

/** Job-search buttons for the posted title, and a compact row for up to two other posted strings. */
export function RoleSearch({ role, showNote = false }: { role: CareerMapRoleDescription; showNote?: boolean }) {
  const [main, ...others] = role.searchLinks;
  if (!main) return null;
  return (
    <div className={styles.search} data-testid="role-search">
      <p className={styles.searchLabel}>
        Search postings for <span className={styles.searchTitle}>&ldquo;{main.title}&rdquo;</span>
      </p>
      <SearchLinks title={main.title} links={main.links} />
      {others.length ? (
        <ul className={styles.searchOthers}>
          {others.slice(0, 2).map((entry) => (
            <li key={entry.title} className={styles.searchOther}>
              <span className={styles.searchOtherTitle}>&ldquo;{entry.title}&rdquo;</span>
              <SearchLinks title={entry.title} links={entry.links} compact />
            </li>
          ))}
        </ul>
      ) : null}
      {showNote ? <p className={styles.method}>{ROLE_SEARCH_NOTE}</p> : null}
    </div>
  );
}

/** "Also posted as" (up to three), the barrier for stretch/advanced roles, the legacy note and the role-page link. */
export function RoleDetails({ role }: { role: CareerMapRoleDescription }) {
  const also = role.alsoPostedAs.slice(0, 3).map((entry) => entry.title);
  const reach = role.reach === "open" ? null : ROLE_REACH_LABELS[role.reach];
  return (
    <>
      {role.barrier ? (
        <p className={styles.barrier} data-testid="role-barrier">
          <span className={styles.barrierLabel}>{reach ?? "A later step"}: </span>
          {role.barrier}
        </p>
      ) : null}
      {also.length ? (
        <p className={styles.also} data-testid="role-also-posted-as">
          <span className={styles.alsoLabel}>Also posted as </span>
          {also.join(", ")}
        </p>
      ) : null}
      {role.legacyNote ? (
        <p className={styles.legacy} data-testid="role-legacy-note">
          {role.legacyNote}
        </p>
      ) : null}
    </>
  );
}

export function RoleAboutLink({ role }: { role: CareerMapRoleDescription }) {
  return (
    <a href={`/roles/${encodeURIComponent(role.familyId)}`} className={styles.about} data-testid="role-about-link">
      About this role <span aria-hidden="true">→</span>
    </a>
  );
}
