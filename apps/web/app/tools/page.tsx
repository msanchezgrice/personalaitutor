import type { Metadata } from "next";
import { RemapSiteFooter, RemapSiteHeader } from "@/components/remap/site-chrome";
import { catalogMetadata } from "@/components/roles/metadata";
import { Crumbs, JsonLd, MapCta } from "@/components/roles/roles-parts";
import { buildRolesIndex } from "@/lib/career-catalog/pages";
import { ensureLiveTitleCounts } from "@/lib/career-catalog/live-counts";
import { getSiteUrl } from "@/lib/site";

export const revalidate = 3600;

const PATH = "/tools";
const DESCRIPTION =
  "Free tools built on job titles employers actually post: update your résumé wording, translate an old job title, search jobs by exact title and browse every title with its posting count. No account.";

export const metadata: Metadata = catalogMetadata({ title: "Free career tools: job titles, résumé wording and job search", description: DESCRIPTION, path: PATH });

type Tool = { href: string; name: string; body: string; action: string; testId: string };

export default async function ToolsHubPage() {
  await ensureLiveTitleCounts();
  const index = buildRolesIndex();
  const tools: Tool[] = [
    {
      href: "/tools/resume-updater",
      name: "Résumé updater",
      body: "Paste a few lines from your résumé. For each one, see what postings call that task now, the line in current wording (with nothing added that you did not write) and the tools postings expect.",
      action: "Update my résumé lines",
      testId: "tools-hub-resume-updater",
    },
    {
      href: "/tools/job-title-translator",
      name: "Job-title translator",
      body: "Type a job title. See whether employers still post it, the other titles the same job is posted under, and a count for each.",
      action: "Translate a job title",
      testId: "tools-hub-translator",
    },
    {
      href: "/tools/job-search",
      name: "Job search by exact title",
      body: "Pick a job and, if you like, a place. Get exact-title searches on LinkedIn, Indeed and Google for every title that job is posted under.",
      action: "Build my searches",
      testId: "tools-hub-job-search",
    },
    {
      href: "/roles",
      name: "Job-title index",
      body: `${index.familyCount} jobs and the ${index.titleCount} titles they are posted under, with US posting counts. Free to download as CSV or JSON.`,
      action: "Browse job titles",
      testId: "tools-hub-roles",
    },
    {
      href: "/tools/career-remapping",
      name: "Career remapping exercises",
      body: "Five guided exercises in your browser: list the tasks you did, look into possible directions, draft résumé evidence and plan a proof project, with notes you can download.",
      action: "Open the exercises",
      testId: "tools-hub-career-remapping",
    },
    {
      href: "/map",
      name: "Career Map",
      body: "Paste your résumé or describe your last job. Get the posted title your work fits, two alternates, the résumé line behind each skill and what to learn next.",
      action: "Draw my Career Map",
      testId: "tools-hub-career-map",
    },
  ];
  const siteUrl = getSiteUrl();
  const listLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Free career tools",
    url: `${siteUrl}${PATH}`,
    itemListElement: tools.map((tool, position) => ({ "@type": "ListItem", position: position + 1, name: tool.name, url: `${siteUrl}${tool.href}` })),
  };

  return (
    <div className="rm">
      <RemapSiteHeader />
      <main id="main">
        <header className="rm-container rm-catalog-hero">
          <Crumbs items={[{ href: "/", label: "Home" }, { label: "Free tools" }]} />
          <h1 className="rm-h1">Free career tools</h1>
          <p className="rm-lede">Built on the job titles employers actually post, with counts. No account, and nothing you type is stored.</p>
        </header>
        <section className="rm-container rm-catalog-section" aria-label="Tools">
          <ul className="rm-catalog-grid">
            {tools.map((tool) => (
              <li key={tool.href} className="rm-card rm-catalog-card">
                <h2 className="rm-h4 rm-catalog-title">
                  <a href={tool.href}>{tool.name}</a>
                </h2>
                <p className="rm-p">{tool.body}</p>
                <div style={{ marginTop: "auto" }}>
                  <a className="rm-btn rm-btn--secondary rm-btn--sm" href={tool.href} data-testid={tool.testId}>
                    {tool.action}
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </section>
        <section className="rm-container rm-catalog-section" aria-label="Map your own career">
          <MapCta
            title="Want the whole picture?"
            body="The free Career Map reads your résumé and matches your work to the titles employers post, with the line behind every skill."
            testId="cta-map-career-tools"
          />
        </section>
      </main>
      <RemapSiteFooter>
        <a href="/roles">Job titles</a>
      </RemapSiteFooter>
      <JsonLd data={listLd} />
    </div>
  );
}
