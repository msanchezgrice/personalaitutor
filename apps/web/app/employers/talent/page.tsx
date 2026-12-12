import type { Metadata } from "next";
import { RemapSiteFooter, RemapSiteHeader } from "@/components/remap/site-chrome";
import { getEmployerFacets, runtimeListTalent } from "@/lib/runtime";
import { buildBreadcrumbLd, toSafeJsonLd } from "@/lib/seo-schema";
import {
  BRAND_NAME,
  BRAND_X_HANDLE,
  DEFAULT_OG_IMAGE_ALT,
  DEFAULT_OG_IMAGE_HEIGHT,
  DEFAULT_OG_IMAGE_PATH,
  DEFAULT_OG_IMAGE_WIDTH,
  getSiteUrl,
} from "@/lib/site";
import styles from "../employers.module.css";

export const metadata: Metadata = {
  title: `${BRAND_NAME} | Talent Marketplace`,
  description:
    "Search AI-native candidates by verified skills, tools, and project evidence from public proof profiles.",
  alternates: {
    canonical: "/employers/talent",
  },
  openGraph: {
    title: `${BRAND_NAME} | Talent Marketplace`,
    description:
      "Search AI-native candidates by verified skills, tools, and project evidence from public proof profiles.",
    url: "/employers/talent",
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
    title: `${BRAND_NAME} | Talent Marketplace`,
    description:
      "Search AI-native candidates by verified skills, tools, and project evidence from public proof profiles.",
    images: [DEFAULT_OG_IMAGE_PATH],
  },
};

function readParam(value: string | string[] | undefined) {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

function statusLabel(value: string) {
  switch (value) {
    case "verified":
      return "Verified";
    case "built":
      return "Built";
    case "in_progress":
      return "In progress";
    case "not_started":
      return "Not started";
    default:
      return value;
  }
}

function statusTone(value: string) {
  return value === "verified" || value === "built" ? `${styles.badge} ${styles.badgeGreen}` : styles.badge;
}

export default async function TalentPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const q = readParam(params.q).trim();
  const role = readParam(params.role).trim();
  const skill = readParam(params.skill).trim();
  const tool = readParam(params.tool).trim();
  const status = readParam(params.status).trim();

  const rows = await runtimeListTalent({
      q: q || undefined,
      role: role || undefined,
      skill: skill || undefined,
      tool: tool || undefined,
      status: (status as "not_started" | "in_progress" | "built" | "verified" | "") || undefined,
      realOnly: true,
  });
  const facets = getEmployerFacets(rows);
  const counts = new Map<string, number>();
  for (const row of rows) {
    for (const label of row.topSkills) counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const skillFilters = (facets.skills?.length ? facets.skills : facets.modules)
    .filter(label => counts.has(label))
    .sort((a, b) => Number(b === skill) - Number(a === skill) || (counts.get(b) ?? 0) - (counts.get(a) ?? 0))
    .slice(0, 8);
  function skillHref(entry: string) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries({ q, role, tool, status, skill: entry === skill ? "" : entry })) {
      if (value) query.set(key, value);
    }
    return query.size ? `/employers/talent?${query.toString()}` : "/employers/talent";
  }

  return (
    <div className="rm">
      <RemapSiteHeader />

      <main id="main" className={`rm-container ${styles.page}`}>
        <div className={styles.sectionHead}>
          <div>
            <a href="/employers" className={styles.back}>
              <span aria-hidden>←</span> For employers
            </a>
            <h1 className={`rm-h1 ${styles.title}`}>Browse the talent pool</h1>
            <p className="rm-lede">Filter public proof profiles by role, toolset, and skill signals.</p>
            {rows.length > 0 && rows.every(row => /^candidate-\d+$/.test(row.handle)) && <p className={styles.note}>
              <span className={`${styles.badge} ${styles.badgeExample}`}>Example candidates</span>
              <span>Explore the search with sample profiles.</span>
            </p>}
          </div>
        </div>

        <section className="rm-card" aria-label="Search the talent pool" style={{ marginBottom: 32 }}>
          <form className={styles.filters} method="get">
            <label>
              <span className="rm-label">Search</span>
              <input type="text" name="q" defaultValue={q} placeholder="Role, skill, tool, or handle" className="rm-input" />
            </label>
            <label>
              <span className="rm-label">Role</span>
              <select name="role" defaultValue={role} className="rm-select">
                <option value="">All roles</option>
                {facets.roles.map((entry) => (
                  <option key={entry} value={entry}>{entry}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="rm-label">Skill</span>
              <select name="skill" defaultValue={skill} className="rm-select">
                <option value="">All skills</option>
                {facets.skills.map((entry) => (
                  <option key={entry} value={entry}>{entry}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="rm-label">Tool</span>
              <select name="tool" defaultValue={tool} className="rm-select">
                <option value="">All tools</option>
                {facets.tools.map((entry) => (
                  <option key={entry} value={entry}>{entry}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="rm-label">Status</span>
              <select name="status" defaultValue={status} className="rm-select">
                <option value="">All statuses</option>
                <option value="verified">Verified</option>
                <option value="built">Built</option>
                <option value="in_progress">In progress</option>
                <option value="not_started">Not started</option>
              </select>
            </label>
            <div className={styles.filterActions}>
              <button type="submit" className="rm-btn rm-btn--primary">Apply</button>
              <a href="/employers/talent" className="rm-btn rm-btn--secondary">Clear</a>
            </div>
          </form>
        </section>

        <div className={styles.sectionHead}>
          <div>
            <p className="rm-kicker">Results</p>
            <h2 className="rm-h3">{rows.length} candidate{rows.length === 1 ? "" : "s"} {rows.length === 1 ? "matches" : "match"} your criteria</h2>
          </div>
          {(q || role || skill || tool || status) ? (
            <div className={styles.activeFilters}>
              {q ? <span className={styles.tag}>Search: {q}</span> : null}
              {role ? <span className={styles.tag}>Role: {role}</span> : null}
              {skill ? <span className={styles.tag}>Skill: {skill}</span> : null}
              {tool ? <span className={styles.tag}>Tool: {tool}</span> : null}
              {status ? <span className={styles.tag}>Status: {statusLabel(status)}</span> : null}
            </div>
          ) : null}
        </div>

        {rows.length ? (
          <div className={styles.results}>
            <aside className={`rm-card ${styles.card}`}>
              <h2 className={styles.label}>Filter by skill</h2>
              <ul className={styles.quickFilters}>
                {skillFilters.map((entry) => (
                  <li key={entry}>
                    <a href={skillHref(entry)} data-skill={entry} aria-current={skill === entry ? "true" : undefined}>
                      <span>{entry}</span>
                      <span aria-hidden="true" className={styles.count}>{skill === entry ? "×" : counts.get(entry)}</span>
                    </a>
                  </li>
                ))}
              </ul>
              <p className={styles.muted}>
                {skillFilters.length ? "Select a skill to filter these results. Select it again to clear it." : "Use the search above to change your criteria."}
              </p>
            </aside>

            <div>
              <h2 className="rm-sr-only">Talent cards</h2>
              <div className={`${styles.grid4} ${styles.cards}`}>
                {rows.map((candidate) => (
                  <a key={candidate.handle} href={`/employers/talent/${candidate.handle}`} className={`rm-card ${styles.candidate}`}>
                    <span className={styles.candidateTop}>
                      <span className={styles.person}>
                        <img src={candidate.avatarUrl || "/assets/avatar.png"} alt="" className={styles.avatar} />
                        <span>
                          <span className={styles.name} style={{ display: "block" }}>{candidate.name}</span>
                          <span className={styles.role} style={{ display: "block" }}>{candidate.role}</span>
                        </span>
                      </span>
                      <span className={statusTone(candidate.status)}>{statusLabel(candidate.status)}</span>
                    </span>
                    <p className={styles.muted}>{candidate.careerType}</p>
                    <div>
                      <div className={styles.meterLabel}>
                        <span>Evidence score</span>
                        <span>{candidate.evidenceScore}%</span>
                      </div>
                      <div className={styles.meter}>
                        <span style={{ width: `${Math.max(8, candidate.evidenceScore)}%` }}></span>
                      </div>
                    </div>
                    <span className={styles.tags}>
                      {candidate.topSkills.slice(0, 3).map((entry) => (
                        <span key={entry} className={styles.tag}>{entry}</span>
                      ))}
                    </span>
                    <p className={styles.muted}>{candidate.topTools.slice(0, 3).join(" · ")}</p>
                    <span className={styles.more}>
                      View talent detail <span aria-hidden>→</span>
                    </span>
                  </a>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <section className={`rm-card ${styles.empty}`}>
            <h3 className="rm-h4">No candidates matched those filters</h3>
            <p className="rm-p">Broaden the search or clear the filters to see the full talent pool.</p>
            <a href="/employers/talent" className="rm-btn rm-btn--primary">Reset filters</a>
          </section>
        )}
      </main>
      <RemapSiteFooter />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: toSafeJsonLd({
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            name: `${BRAND_NAME} Talent Marketplace`,
            description:
              "Search AI-native candidates by verified skills, tools, and project evidence from public proof profiles.",
            url: `${getSiteUrl()}/employers/talent`,
          }),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: toSafeJsonLd(
            buildBreadcrumbLd([
              { name: "Home", path: "/" },
              { name: "For Employers", path: "/employers" },
              { name: "Talent Marketplace", path: "/employers/talent" },
            ]),
          ),
        }}
      />
    </div>
  );
}
