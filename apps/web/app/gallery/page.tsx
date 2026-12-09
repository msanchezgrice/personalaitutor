import type { Metadata } from "next";
import { RemapSiteFooter, RemapSiteHeader } from "@/components/remap/site-chrome";
import { EXAMPLE_PROOF_SITE_HANDLE, exampleProofSiteData } from "@/components/proof/example-profile";
import { galleryIsSparse, type GalleryEntry } from "@/lib/gallery";
import { listGallerySites } from "@/lib/gallery-data";
import { getLearnerSitesDomain } from "@/lib/learner-sites";
import {
  BRAND_NAME,
  BRAND_X_HANDLE,
  DEFAULT_OG_IMAGE_ALT,
  DEFAULT_OG_IMAGE_HEIGHT,
  DEFAULT_OG_IMAGE_PATH,
  DEFAULT_OG_IMAGE_WIDTH,
  getSiteUrl,
} from "@/lib/site";
import styles from "./gallery.module.css";

/**
 * /gallery: public proof sites real learners published, each linked at its
 * own address ({handle}.myaiskilltutor.app). Which sites are listed is decided
 * in lib/gallery.ts; the fictional example sits in its own, labelled section.
 */

const PAGE_TITLE = `Sites learners built | ${BRAND_NAME}`;
const PAGE_DESCRIPTION =
  "Public proof sites published by learners on My AI Skill Tutor: their new title, what their old work has become, and what they built.";

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESCRIPTION,
  alternates: { canonical: "/gallery" },
  openGraph: {
    title: PAGE_TITLE,
    description: PAGE_DESCRIPTION,
    url: "/gallery",
    type: "website",
    images: [{ url: DEFAULT_OG_IMAGE_PATH, width: DEFAULT_OG_IMAGE_WIDTH, height: DEFAULT_OG_IMAGE_HEIGHT, alt: DEFAULT_OG_IMAGE_ALT, type: "image/png" }],
  },
  twitter: {
    card: "summary_large_image",
    site: BRAND_X_HANDLE,
    title: PAGE_TITLE,
    description: PAGE_DESCRIPTION,
    images: [DEFAULT_OG_IMAGE_PATH],
  },
};

function hostOf(url: string) {
  return url.replace(/^https:\/\//, "");
}

function GalleryCard({ entry }: { entry: GalleryEntry }) {
  return (
    <li className={`rm-card ${styles.card}`} data-testid="gallery-site">
      <div className={styles.cardHead}>
        <h2 className={`rm-h4 ${styles.name}`}>{entry.name}</h2>
        <p className={styles.title}>{entry.title}</p>
      </div>
      {entry.tagline ? <p className={`rm-p ${styles.tagline}`}>{entry.tagline}</p> : null}
      {entry.highlights.length ? (
        <ul className={styles.highlights} aria-label="What their old work became">
          {entry.highlights.map((line) => (
            <li key={line} className="rm-chip">
              {line}
            </li>
          ))}
        </ul>
      ) : null}
      <a href={entry.url} className={styles.visit} data-testid="gallery-site-link">
        Visit {hostOf(entry.url)}
      </a>
    </li>
  );
}

function sparseNote(count: number) {
  if (count === 0) return "Learner sites show up here as soon as their owners publish them. Until the first one goes live, here is a finished example.";
  return `The gallery is new. ${count === 1 ? "This is the one site" : `These are the ${count} sites`} learners have published so far.`;
}

/** The fictional example, shown in the grid's place while no learner site is live. */
function ExamplePreviewCard({ example }: { example: ReturnType<typeof exampleProofSiteData> }) {
  return (
    <li className={`rm-card ${styles.card}`} data-testid="gallery-example-preview">
      <span className={`rm-chip ${styles.exampleTag}`}>Example · fictional person</span>
      <div className={styles.cardHead}>
        <h2 className={`rm-h4 ${styles.name}`}>{example.name}</h2>
        <p className={styles.title}>{example.newTitle}</p>
      </div>
      <p className={`rm-p ${styles.tagline}`}>{example.tagline}</p>
      {example.translations.length ? (
        <ul className={styles.highlights} aria-label="What their old work became">
          {example.translations.slice(0, 2).map((row) => (
            <li key={row.now} className="rm-chip">
              {row.now}
            </li>
          ))}
        </ul>
      ) : null}
      <div className={styles.exampleActions}>
        <a href={`/u/${EXAMPLE_PROOF_SITE_HANDLE}`} className="rm-btn rm-btn--secondary rm-btn--sm" data-testid="gallery-example-link">
          Open the example site
        </a>
      </div>
    </li>
  );
}

export default async function GalleryPage() {
  const entries = await listGallerySites();
  const domain = getLearnerSitesDomain();
  const example = exampleProofSiteData();
  const appBaseUrl = getSiteUrl();
  const listLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Sites learners built",
    description: PAGE_DESCRIPTION,
    url: `${appBaseUrl}/gallery`,
    publisher: { "@type": "Organization", name: BRAND_NAME, url: appBaseUrl },
    mainEntity: {
      "@type": "ItemList",
      itemListElement: entries.map((entry, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: `${entry.name}, ${entry.title}`,
        url: entry.url,
      })),
    },
  };

  return (
    <div className="rm">
      <RemapSiteHeader active="gallery" />
      <main id="main">
        <section className={`rm-container ${styles.hero}`} aria-labelledby="gallery-heading">
          <p className="rm-kicker">Gallery</p>
          <h1 id="gallery-heading" className="rm-h1">
            Sites learners built
          </h1>
          <p className="rm-lede">
            Each learner on {BRAND_NAME} publishes a proof site: their new title, what their old work has become, and what they built. Each one lives at its own address on {domain}.
          </p>
        </section>

        <section className={`rm-container ${styles.list}`} aria-label="Published learner sites">
          {entries.length === 0 ? (
            <>
              <p className={`rm-p ${styles.sparse}`} data-testid="gallery-sparse-note">
                {sparseNote(0)}
              </p>
              <ul className={styles.grid} data-testid="gallery-sites">
                <ExamplePreviewCard example={example} />
              </ul>
            </>
          ) : (
            <>
              <ul className={styles.grid} data-testid="gallery-sites">
                {entries.map((entry) => (
                  <GalleryCard key={entry.handle} entry={entry} />
                ))}
              </ul>
              {galleryIsSparse(entries.length) ? (
                <p className={`rm-p ${styles.sparse}`} data-testid="gallery-sparse-note">
                  {sparseNote(entries.length)}
                </p>
              ) : null}
            </>
          )}
        </section>

        {entries.length ? (
        <section className={`rm-container ${styles.example}`} aria-labelledby="gallery-example-heading">
          <div className={`rm-card ${styles.exampleCard}`} data-testid="gallery-example">
            <span className="rm-chip">Example · fictional person</span>
            <h2 id="gallery-example-heading" className="rm-h3">
              See what a finished site looks like
            </h2>
            <p className="rm-p">
              {example.name} is a made-up learner we use to show a complete proof site ({example.newTitle}). This example is not part of the list above.
            </p>
            <a href={`/u/${EXAMPLE_PROOF_SITE_HANDLE}`} className="rm-btn rm-btn--secondary rm-btn--sm" data-testid="gallery-example-link">
              Open the example
            </a>
          </div>
        </section>
        ) : null}

        <section className={`rm-container ${styles.cta}`}>
          <h2 className="rm-h3">Build yours</h2>
          <p className="rm-p">Start with a free career map: paste your résumé or describe your last job, and see the new title it points to.</p>
          <a href="/map" className="rm-btn rm-btn--primary" data-testid="cta-map-career-gallery" data-agent-action="start-career-map">
            Find your new title
          </a>
        </section>
      </main>
      <RemapSiteFooter />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(listLd).replace(/</g, "\\u003c") }} />
    </div>
  );
}
