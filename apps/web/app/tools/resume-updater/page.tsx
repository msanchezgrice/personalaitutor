import type { Metadata } from "next";
import { RemapSiteFooter, RemapSiteHeader } from "@/components/remap/site-chrome";
import { catalogMetadata } from "@/components/roles/metadata";
import { Crumbs, FaqList, JsonLd, MapCta } from "@/components/roles/roles-parts";
import { buildFaqLd, type FaqItem } from "@/lib/career-catalog/pages";
import { buildBreadcrumbLd, buildWebApplicationLd } from "@/lib/seo-schema";
import { ResumeUpdaterTool } from "./resume-updater-tool";
import styles from "./resume-updater.module.css";

const PATH = "/tools/resume-updater";
const DESCRIPTION =
  "Paste a few lines from an older résumé and see what each task is called in current job postings, the line reworded in current wording, and what postings for that kind of job now ask for. Free, no account.";

export const metadata: Metadata = catalogMetadata({ title: "Résumé updater: old résumé lines in today's wording", description: DESCRIPTION, path: PATH });

const RESUME_UPDATER_PRIVACY_LINE = "Your résumé lines are used only to answer this request: we do not store them or keep them in our logs.";

const FAQ: readonly FaqItem[] = [
  {
    question: "Will the résumé updater add skills or results I did not have?",
    answer:
      "No. It only rewords what you wrote. A reworded line that adds a number, a tool, a team, a leadership verb such as led or managed, or AI use you did not mention is thrown out, and you see your own line instead.",
  },
  {
    question: "Where does the current wording come from?",
    answer:
      "From our list of job titles employers post, with the tasks each job's postings describe. Each line is matched to one of those tasks, and the result names the job it came from with a dated count of US postings.",
  },
  {
    question: "What does 'Postings for this kind of role often ask for' mean?",
    answer:
      "It is a tool or skill that job postings for that task often name. It is what employers ask for, not something you did. Put it on your résumé only if you have actually used it.",
  },
  {
    question: "Do you keep what I paste?",
    answer:
      "No. Your lines are sent to a language model to do the rewording and are not stored or logged. You do not need an account. Each visitor can run the tool a few times a day.",
  },
];

export default function ResumeUpdaterPage() {
  const appLd = buildWebApplicationLd({
    name: "Résumé updater",
    description: DESCRIPTION,
    path: PATH,
    featureList: [
      "What each résumé task is called in current job postings",
      "Each line reworded in current wording, with nothing added",
      "Tools and skills postings for that kind of job ask for",
    ],
  });
  const faqLd = buildFaqLd(FAQ);
  const breadcrumbLd = buildBreadcrumbLd([
    { name: "Free tools", path: "/tools" },
    { name: "Résumé updater", path: PATH },
  ]);

  return (
    <div className="rm">
      <RemapSiteHeader />
      <main id="main">
        <header className="rm-container rm-catalog-hero">
          <Crumbs items={[{ href: "/tools", label: "Free tools" }, { label: "Résumé updater" }]} />
          <h1 className="rm-h1">Update old résumé lines to today&apos;s wording</h1>
          <p className="rm-lede">
            Paste a few lines from an older résumé. For each one we show what that task is called in job postings now, the same line in current wording, and
            what postings for that kind of job now ask for. It rewords what you wrote; it never adds experience you did not have.
          </p>
          <p className="rm-small" id="resume-updater-privacy" data-testid="resume-updater-privacy">
            {RESUME_UPDATER_PRIVACY_LINE}
          </p>
        </header>

        <section className="rm-container rm-catalog-section" aria-label="Résumé updater">
          <ResumeUpdaterTool />
        </section>

        <section className="rm-container rm-catalog-section" aria-labelledby="how-it-works">
          <div className={styles.static}>
            <h2 className="rm-h2" id="how-it-works">
              How it works
            </h2>
            <p className="rm-p">
              We read your lines and your job title, if you give one, and pick up to three kinds of work from our list of job titles employers post. A language
              model then matches each line to one task those postings describe and rewords the line using your own words. Code checks every answer before you see
              it, and anything that fails a check is left out.
            </p>
          </div>
        </section>

        <section className="rm-container rm-catalog-section" aria-labelledby="what-it-will-not-do">
          <div className={styles.static}>
            <h2 className="rm-h2" id="what-it-will-not-do">
              What it will not do
            </h2>
            <p className="rm-p">
              It will not invent experience. A reworded line may not add a number, a tool, a bigger scope, a more senior role, a result or AI use that is not in
              your line. When a line does not clearly match a task, we say so instead of guessing. The tools postings ask for are shown apart from your line, as
              what employers expect, not as something you did.
            </p>
          </div>
        </section>

        <section className="rm-container rm-catalog-section" aria-labelledby="resume-updater-faq">
          <div className={styles.static}>
            <h2 className="rm-h2" id="resume-updater-faq">
              Questions
            </h2>
            <FaqList items={FAQ} />
          </div>
        </section>

        <section className="rm-container rm-catalog-section" aria-label="Map your own career">
          <MapCta
            title="Your lines are only part of it"
            body="The free Career Map reads your whole résumé and matches it to the titles employers post, with the résumé line behind every skill."
            testId="cta-map-resume-updater"
          />
        </section>
      </main>
      <RemapSiteFooter>
        <a href="/tools">Free tools</a>
        <a href="/roles">Job titles</a>
        <a href="/tools/job-search">Job search by title</a>
      </RemapSiteFooter>
      <JsonLd data={appLd} />
      <JsonLd data={faqLd} />
      <JsonLd data={breadcrumbLd} />
    </div>
  );
}
