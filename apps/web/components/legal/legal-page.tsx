import React from "react";
import type { LegalDocument, LegalInline } from "@/components/legal/legal-types";
import { LEGAL_LAST_UPDATED_ISO } from "@/components/legal/legal-types";
import { RemapSiteFooter, RemapSiteHeader } from "@/components/remap/site-chrome";
import styles from "./legal.module.css";

/**
 * Long-form layout for /privacy and /terms on the rm design system: header,
 * title and date, "The short version" box, a table of contents, then one h2
 * section per entry. Server component, no client JS.
 */

function Inline({ value }: { value: LegalInline }) {
  if (typeof value === "string") return <>{value}</>;
  return (
    <>
      {value.map((part, index) =>
        typeof part === "string" ? (
          <React.Fragment key={index}>{part}</React.Fragment>
        ) : (
          <a key={index} href={part.href}>
            {part.text}
          </a>
        ),
      )}
    </>
  );
}

export function LegalPage({ doc, otherDoc }: { doc: LegalDocument; otherDoc: { href: string; label: string } }) {
  const headingId = `${doc.path.slice(1)}-title`;
  return (
    <div className="rm">
      <RemapSiteHeader />
      <main id="main" className={`rm-container ${styles.page}`} data-testid={`legal-page-${doc.path.slice(1)}`}>
        <article className={styles.article} aria-labelledby={headingId}>
          <header className={styles.head}>
            <p className="rm-kicker">Legal</p>
            <h1 id={headingId} className={`rm-h1 ${styles.title}`}>
              {doc.title}
            </h1>
            <p className="rm-small" data-testid="legal-last-updated">
              Last updated: <time dateTime={doc.path === "/privacy" ? "2026-12-14" : LEGAL_LAST_UPDATED_ISO}>{doc.lastUpdated}</time>
            </p>
          </header>

          <section className={styles.summary} aria-labelledby="short-version">
            <h2 id="short-version" className={styles.summaryTitle}>
              The short version
            </h2>
            <ul className={styles.summaryList}>
              {doc.summary.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>

          <nav className={styles.toc} aria-labelledby="toc-title">
            <h2 id="toc-title" className={styles.tocTitle}>
              Contents
            </h2>
            <ol className={styles.tocList}>
              {doc.sections.map((section) => (
                <li key={section.id}>
                  <a href={`#${section.id}`}>{section.title}</a>
                </li>
              ))}
            </ol>
          </nav>

          {doc.sections.map((section) => (
            <section
              key={section.id}
              id={section.id}
              className={styles.section}
              aria-labelledby={`${section.id}-heading`}
              data-editor-note={section.editorNote ? "1" : undefined}
            >
              <h2 id={`${section.id}-heading`} className={`rm-h3 ${styles.sectionTitle}`}>
                {section.title}
              </h2>
              {section.blocks.map((block, index) => {
                if (block.kind === "h3") {
                  return (
                    <h3 key={index} className={`rm-h4 ${styles.subTitle}`}>
                      {block.text}
                    </h3>
                  );
                }
                if (block.kind === "list") {
                  return (
                    <ul key={index} className={styles.list}>
                      {block.items.map((item, itemIndex) => (
                        <li key={itemIndex}>
                          <Inline value={item} />
                        </li>
                      ))}
                    </ul>
                  );
                }
                return (
                  <p key={index} className={styles.p}>
                    <Inline value={block.text} />
                  </p>
                );
              })}
            </section>
          ))}

          <p className={`rm-small ${styles.other}`}>
            See also: <a href={otherDoc.href}>{otherDoc.label}</a>
          </p>
        </article>
      </main>
      <RemapSiteFooter />
    </div>
  );
}
