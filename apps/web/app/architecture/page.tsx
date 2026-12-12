import type { Metadata } from "next";
import { RemapSiteFooter, RemapSiteHeader } from "@/components/remap/site-chrome";
import { StudioPrint } from "@/components/studio-print";

export const metadata: Metadata = {
  title: "How My AI Skill Tutor works",
  description: "Explore the job catalog, Career Map, guided practice and published portfolios.",
  robots: { index: false, follow: false },
};

const stages = [
  ["Explore job titles", "Look up the names employers use for the work you do. Each posting count includes a date and links to searches you can check.", "/roles", "Browse job titles"],
  ["Make a Career Map", "Describe your role or upload a résumé to find four matching job titles. The map connects each match to your experience and highlights skills to practice.", "/map", "Get a free map"],
  ["Practice a skill", "Try a workplace exercise. Review a draft against the brief and decide which details need a human check.", "/vignettes", "Try an exercise"],
  ["Build a portfolio", "The paid workspace includes a course, tutor and website editor. You choose which projects and build notes to make public.", "/gallery", "See example sites"],
  ["Check a credential", "A shared badge links to a verification record with the skill, evidence and date. You can inspect a sample without signing in.", "/verify", "Explore verification"],
] as const;

export default function ArchitecturePage() {
  return <div className="rm">
    <RemapSiteHeader />
    <main id="main" className="rm-page--read">
      <header className="rm-container rm-catalog-hero rm-catalog-hero--print">
        <StudioPrint kind="route" />
        <h1 className="rm-h1">How the tutor works</h1>
        <p className="rm-lede">Start with the work you already do. Find a role, practice what it requires and share a project that shows your skills.</p>
      </header>
      {stages.map(([title, description, href, link]) => (
        <section key={href} className="rm-container rm-catalog-section">
          <h2 className="rm-h2">{title}</h2>
          <p className="rm-p">{description}</p>
          <a className="rm-link" href={href}>{link} <span aria-hidden>→</span></a>
        </section>
      ))}
    </main>
    <RemapSiteFooter />
  </div>;
}
