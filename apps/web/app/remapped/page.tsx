import { StudioPrint } from "@/components/studio-print";
import type { Metadata } from "next";
import { RemapSiteFooter, RemapSiteHeader } from "@/components/remap/site-chrome";
import { MethodLine } from "@/components/roles/roles-parts";
import { ensureLiveTitleCounts } from "@/lib/career-catalog/live-counts";
import { getRemappedDestinationRole, listRemappedRoutes } from "@/lib/remapped/routes";
import {
  BRAND_NAME,
  BRAND_X_HANDLE,
  DEFAULT_OG_IMAGE_ALT,
  DEFAULT_OG_IMAGE_HEIGHT,
  DEFAULT_OG_IMAGE_PATH,
  DEFAULT_OG_IMAGE_WIDTH,
  getSiteUrl,
} from "@/lib/site";
import { RemappedMapCta, RemappedRouteList } from "./remapped-parts";
import styles from "./remapped.module.css";

// The list shows posting counts, which change at most daily; rebuild hourly like /roles.
export const revalidate = 3600;

const PAGE_TITLE = `Weekly career routes: from one job to a title employers post | ${BRAND_NAME}`;
const PAGE_DESCRIPTION =
  "Each week we take one job and draw its route to a job title employers post: which skills carry over, what is missing, and a first project you can finish in a week.";

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESCRIPTION,
  alternates: { canonical: "/remapped" },
  openGraph: {
    title: PAGE_TITLE,
    description: PAGE_DESCRIPTION,
    url: "/remapped",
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

export default async function RemappedIndexPage() {
  // Counts come from the career catalog; load the latest stored counts first (never throws).
  await ensureLiveTitleCounts();
  const routes = listRemappedRoutes(new Date());
  const appBaseUrl = getSiteUrl();
  const listLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Weekly career routes",
    description: PAGE_DESCRIPTION,
    url: `${appBaseUrl}/remapped`,
    publisher: { "@type": "Organization", name: BRAND_NAME, url: appBaseUrl },
    mainEntity: {
      "@type": "ItemList",
      itemListOrder: "https://schema.org/ItemListOrderDescending",
      itemListElement: routes.map((route, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: `${route.fromTitle} to ${getRemappedDestinationRole(route).postedTitle}`,
        url: `${appBaseUrl}/remapped/${route.slug}`,
      })),
    },
  };

  return (
    <div className="rm">
      <RemapSiteHeader />
      <main id="main">
        <section className={`rm-container ${styles.indexHero}`} aria-labelledby="remapped-heading">
          <div className={styles.indexIntro}>
            <p className="rm-kicker">Weekly career routes</p>
            <h1 id="remapped-heading" className={`rm-h1 ${styles.indexTitle}`}>
              One new career, remapped every week
            </h1>
            <p className="rm-lede">
              Follow one career change each week. See which skills carry over, what to search for and a project you could build first.
            </p>
            <p className="rm-small">New examples on Mondays. Each route is a starting point based on the everyday work of the first job.</p>
          </div>
          <StudioPrint kind="route" />
        </section>

        <section className={`rm-container ${styles.indexList}`} aria-label="Published routes, newest first">
          {routes.length ? (
            <>
              <RemappedRouteList routes={routes} latestSlug={routes[0]?.slug ?? null} showCounts />
              <MethodLine className={`rm-small ${styles.indexMethod}`} />
            </>
          ) : (
            <p className="rm-p">The first route goes up on Monday.</p>
          )}
        </section>

        <section className="rm-container" style={{ paddingBottom: "clamp(56px, 8vw, 88px)" }}>
          <RemappedMapCta
            title="Don't see your job? Map your own."
            body="Paste your résumé or describe your last job. We draw your route: 4 job titles employers post, the résumé lines behind every skill, and what to build first. Free, 10 to 30 seconds."
            testId="cta-map-career-remapped"
          />
        </section>
      </main>
      <RemapSiteFooter />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(listLd).replace(/</g, "\\u003c") }} />
    </div>
  );
}
