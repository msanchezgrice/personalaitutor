import { tools as applicationTools } from "@/lib/application-workbench";
import { StudioPrint, type PrintKind } from "@/components/studio-print";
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
  "Free tools built on job titles employers actually post: see what your old résumé tasks are called now, translate an old job title, search jobs by exact title and browse every title with its posting count. No account.";

export const metadata: Metadata = catalogMetadata({ title: "Free career tools: job titles, résumé tasks and job search", description: DESCRIPTION, path: PATH });

type Tool = { illustration: PrintKind; href: string; name: string; body: string; action: string; testId: string };

export default async function ToolsHubPage() {
  await ensureLiveTitleCounts();
  const index = buildRolesIndex();
  const tools: Tool[] = [
    ...applicationTools.map((t): Tool => ({
      href: "/tools/" + t.slug,
      name: t.title,
      illustration: t.id === "skills" ? "translate" : "inspect",
      body: t.summary,
      action: t.action,
      testId: "tools-hub-" + t.id,
    })),
    {
      href: "/application-examples",
      name: "Résumé and cover letter examples",
      illustration: "inspect",
      body: "See how a task from work becomes a résumé bullet. Pick a job and download your worksheet.",
      action: "See application examples",
      testId: "tools-hub-applications",
    },
    {
      href: "/tools/resume-updater",
      name: "Résumé line lookup",
      illustration: "inspect",
      body: "Compare your résumé with the terms in job postings. See where each task fits.",
      action: "Look up my résumé lines",
      testId: "tools-hub-resume-updater",
    },
    {
      href: "/tools/job-title-translator",
      name: "Job-title translator",
      illustration: "translate",
      body: "Look up a job title and compare the other names employers use for the same work.",
      action: "Translate a job title",
      testId: "tools-hub-translator",
    },
    {
      href: "/tools/job-search",
      name: "Job search by exact title",
      illustration: "search",
      body: "Build searches for LinkedIn, Indeed and Google using exact job titles and a location.",
      action: "Build my searches",
      testId: "tools-hub-job-search",
    },
    {
      href: "/roles",
      name: "Job-title index",
      illustration: "catalog",
      body: `Browse ${index.familyCount} jobs and ${index.titleCount} posted titles. Download the counts as CSV or JSON.`,
      action: "Browse job titles",
      testId: "tools-hub-roles",
    },
    {
      href: "/tools/career-remapping",
      name: "Career remapping exercises",
      illustration: "log",
      body: "Work through five short exercises to list your skills, explore options and plan a project.",
      action: "Open the exercises",
      testId: "tools-hub-career-remapping",
    },
    {
      href: "/map",
      name: "Career Map",
      illustration: "route",
      body: "Describe your last job. Get four matching job titles, see which skills transfer and decide what to learn next.",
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
      <RemapSiteHeader active="tools" />
      <main id="main">
        <header className="rm-container rm-catalog-hero">
          <Crumbs items={[{ href: "/", label: "Home" }, { label: "Free tools" }]} />
          <h1 className="rm-h1">Free career tools</h1>
          <p className="rm-lede">Find the words for work you already do, compare job titles or start your search. No sign-up needed.</p>
        </header>
        <section className="rm-container rm-catalog-section" aria-label="Tools">
          <ul className="rm-catalog-grid rm-tools-grid">
            {tools.map((tool) => (
              <li key={tool.href} className="rm-card rm-catalog-card">
                <span className="rm-tool-print"><StudioPrint kind={tool.illustration} /></span>
                <h2 className="rm-h3 rm-catalog-title">
                  {tool.name}
                </h2>
                <p className="rm-p">{tool.body}</p>
                <div style={{ marginTop: "auto" }}>
                  <a className="rm-tool-action" href={tool.href} data-testid={tool.testId}>
                    {tool.action}
                    <span aria-hidden="true">→</span>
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
      <RemapSiteFooter />
      <JsonLd data={listLd} />
    </div>
  );
}
