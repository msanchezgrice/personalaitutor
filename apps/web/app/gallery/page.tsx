import type { Metadata } from "next";
import { RemapSiteFooter, RemapSiteHeader } from "@/components/remap/site-chrome";
import { ExamplePortrait } from "@/components/proof/example-portrait";
import { EXAMPLE_PROFILES, type ExampleProfile } from "@/components/proof/example-profile";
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
  "Public proof sites published by learners on My AI Skill Tutor: their title, what they built and the skills they have had checked.";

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
      <a href={entry.url} className={styles.visit} data-testid="gallery-site-link">
        Visit {hostOf(entry.url)}
      </a>
    </li>
  );
}

function sparseNote(count: number) {
  if (count === 0) return "Learner sites show up here as soon as their owners publish them. Explore four fictional examples below.";
  return `The gallery is new. ${count === 1 ? "This is the one site" : `These are the ${count} sites`} learners have published so far.`;
}

/** A fictional example, shown in the grid's place while no learner site is live. */
function ExamplePreviewCard({ example }: { example: ExampleProfile }) {
  const data = example.data();
  return (
    <li className={`rm-card ${styles.card}`} data-testid="gallery-example-preview">
      <div className={styles.portrait}><ExamplePortrait handle={example.handle} /></div>
      <span className={`rm-chip ${styles.exampleTag}`}>Example · fictional person</span>
      <div className={styles.cardHead}>
        <h2 className={`rm-h4 ${styles.name}`}>{data.name}</h2>
        <p className={styles.title}>{data.newTitle}</p>
      </div>
      <p className={`rm-p ${styles.tagline}`}>{example.summary}</p>
      <div className={styles.exampleActions}>
        <a href={`/u/${example.handle}`} className="rm-btn rm-btn--secondary rm-btn--sm" data-testid="gallery-example-link">
          Open {data.name.split(" ")[0]}&apos;s example site
        </a>
      </div>
    </li>
  );
}

export default async function GalleryPage() {
  const entries = await listGallerySites();
  const domain = getLearnerSitesDomain();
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
          <p className="rm-kicker">Portfolio gallery</p>
          <h1 id="gallery-heading" className="rm-h1">
            Sites learners built
          </h1>
          <p className="rm-lede">
            See how people turn everyday work into a portfolio. Each published site gets its own address on {domain}.
          </p>
          <a className={styles.try} href="/u/demo">Try the interactive portfolio demo <span aria-hidden="true">→</span></a>
        </section>

        <section className={`rm-container ${styles.list}`} aria-label="Published learner sites">
          {entries.length === 0 ? (
            <>
              <p className={`rm-p ${styles.sparse}`} data-testid="gallery-sparse-note">
                {sparseNote(0)}
              </p>
              <ul className={styles.grid} data-testid="gallery-sites">
                {EXAMPLE_PROFILES.map((example) => (
                  <ExamplePreviewCard key={example.handle} example={example} />
                ))}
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
            <h2 id="gallery-example-heading" className="rm-h3">Four fictional examples</h2>
            <ul className={styles.grid}>
              {EXAMPLE_PROFILES.map((example) => <ExamplePreviewCard key={example.handle} example={example} />)}
            </ul>
          </div>
        </section>
        ) : null}

        <section className={`rm-container ${styles.cta}`}>
          <h2 className="rm-h3">Build yours</h2>
          <p className="rm-p">Paste your résumé or describe your last job. A free Career Map gives you four job titles and a project to start with.</p>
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
