import type { Metadata } from "next";
import { RemapSiteFooter, RemapSiteHeader } from "@/components/remap/site-chrome";
import { catalogMetadata } from "@/components/roles/metadata";
import { Crumbs, FaqList, JsonLd, MapCta } from "@/components/roles/roles-parts";
import { buildFaqLd, type FaqItem } from "@/lib/career-catalog/pages";
import { buildBreadcrumbLd, buildWebApplicationLd } from "@/lib/seo-schema";
import { ResumeUpdaterTool } from "./resume-updater-tool";
import styles from "./resume-updater.module.css";

const PATH = "/tools/resume-updater";
const NAME = "Résumé line lookup";
const DESCRIPTION =
  "Paste a few lines from an older résumé and see what each task is called in job postings now, which job title it belongs to with a dated count of US postings, and what those postings ask for. A reference for you, not a rewrite. Free, no account.";

export const metadata: Metadata = catalogMetadata({ title: "What your old résumé lines are called now", description: DESCRIPTION, path: PATH });

const RESUME_UPDATER_PRIVACY_LINE = "Your résumé lines are used only to answer this request: we do not store them or keep them in our logs.";

const FAQ: readonly FaqItem[] = [
  {
    question: "Does it rewrite my résumé lines?",
    answer:
      "No. It shows your line as you wrote it and, next to it, what that task is called in job postings now. It is a reference for you: it helps you recognise your work in postings and search for it. Your résumé should still describe what you did.",
  },
  {
    question: "Where do the task names come from?",
    answer:
      "From our list of job titles employers post, with the tasks each job's postings describe. Each line is matched to one of those tasks, and the result names the job title it belongs to with a dated count of US postings.",
  },
  {
    question: "What does 'What employers ask for' mean?",
    answer:
      "It is a tool or skill that job postings for that task often name. It is what employers ask for, not something you did. Only list a tool or skill on your résumé if you have used it.",
  },
  {
    question: "Do you keep what I paste?",
    answer:
      "No. Your lines are sent to a language model to match them to tasks and are not stored or logged. You do not need an account. Each visitor can run the tool a few times a day.",
  },
];

export default function ResumeUpdaterPage() {
  const appLd = buildWebApplicationLd({
    name: NAME,
    description: DESCRIPTION,
    path: PATH,
    featureList: [
      "What each old résumé task is called in job postings now",
      "The job title each task belongs to, with a dated count of US postings",
      "Tools and skills postings for that job ask for, shown apart from your own work",
    ],
  });
  const faqLd = buildFaqLd(FAQ);
  const breadcrumbLd = buildBreadcrumbLd([
    { name: "Free tools", path: "/tools" },
    { name: NAME, path: PATH },
  ]);

  return (
    <div className="rm">
      <RemapSiteHeader />
      <main id="main" className="rm-page--read">
        <header className="rm-container rm-catalog-hero">
          <Crumbs items={[{ href: "/tools", label: "Free tools" }, { label: NAME }]} />
          <h1 className="rm-h1">What your old résumé lines are called now</h1>
          <p className="rm-lede">
            Paste a few lines from an older résumé. For each one we show what that task is called in job postings now, the job title it belongs to, and what
            postings for that job ask for. It is a reference for you, so you can spot your work in postings and search for it. It does not rewrite your lines.
          </p>
          <p className="rm-small" id="resume-updater-privacy" data-testid="resume-updater-privacy">
            {RESUME_UPDATER_PRIVACY_LINE}
          </p>
        </header>

        <section className="rm-container rm-catalog-section" aria-label={NAME}>
          <ResumeUpdaterTool />
        </section>

        <section className="rm-container rm-catalog-section" aria-labelledby="how-it-works">
          <div className={styles.static}>
            <h2 className="rm-h2" id="how-it-works">
              How it works
            </h2>
            <p className="rm-p">
              We read your lines and your job title, if you give one, and pick up to three jobs from our list of job titles employers post. A language model then
              matches each line to one task those postings describe, or says there is no clear match. Code checks that every task and tool it names is on our
              list, and leaves out anything that is not. You see your line as you wrote it, the task name postings use now, the job title with its count of US
              postings, and what those postings ask for.
            </p>
          </div>
        </section>

        <section className="rm-container rm-catalog-section" aria-labelledby="what-it-will-not-do">
          <div className={styles.static}>
            <h2 className="rm-h2" id="what-it-will-not-do">
              What it will not do
            </h2>
            <p className="rm-p">
              It will not rewrite your lines or invent experience. A newer name for a task you did is for you to search with; it does not mean you did the newer
              version of the work. When a line does not clearly match a task, we say so instead of guessing. The tools postings ask for are shown apart from your
              line, as what employers expect, not as something you did. Only claim the tools and skills you have used.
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
      <RemapSiteFooter />
      <JsonLd data={appLd} />
      <JsonLd data={faqLd} />
      <JsonLd data={breadcrumbLd} />
    </div>
  );
}
