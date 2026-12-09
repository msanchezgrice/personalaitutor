import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RemapSiteFooter, RemapSiteHeader } from "@/components/remap/site-chrome";
import { VignetteRunner } from "@/components/vignettes/vignette-runner";
import { getAuthSeed } from "@/lib/auth";
import { buildBreadcrumbLd, toSafeJsonLd } from "@/lib/seo-schema";
import { BRAND_NAME, DEFAULT_OG_IMAGES, getSiteUrl } from "@/lib/site";
import { VIGNETTES, getVignetteBySlug, toVignettePublic } from "@/lib/vignettes/catalog";
import styles from "@/components/vignettes/vignettes.module.css";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const vignette = getVignetteBySlug(slug);
  if (!vignette) return { title: `Vignette not found | ${BRAND_NAME}` };
  const title = `${vignette.title}: interactive AI vignette | ${BRAND_NAME}`;
  const description = `${vignette.summary} Play the ${vignette.role}, find the flaws in the AI draft and get an instant rubric score.`;
  const url = `${getSiteUrl()}/vignettes/${vignette.slug}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", title, description, url, siteName: BRAND_NAME, images: DEFAULT_OG_IMAGES },
  };
}

export default async function VignettePage({ params }: Params) {
  const { slug } = await params;
  const vignette = getVignetteBySlug(slug);
  if (!vignette) notFound();

  const seed = await getAuthSeed().catch(() => null);
  const signedIn = Boolean(seed?.userId);
  const index = VIGNETTES.findIndex((item) => item.slug === vignette.slug);
  const nextVignette = VIGNETTES[(index + 1) % VIGNETTES.length];
  const next = nextVignette && nextVignette.slug !== vignette.slug ? { slug: nextVignette.slug, title: nextVignette.title } : null;
  const breadcrumbLd = buildBreadcrumbLd([
    { name: "Home", path: "/" },
    { name: "AI workplace vignettes", path: "/vignettes" },
    { name: vignette.title, path: `/vignettes/${vignette.slug}` },
  ]);

  return (
    <div className="rm">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toSafeJsonLd(breadcrumbLd) }} />
      <RemapSiteHeader signedIn={signedIn} />
      <main>
        <section className={`rm-container ${styles.hero}`} aria-labelledby="vignette-title">
          <p className="rm-small">
            <a href="/vignettes">All vignettes</a> / {vignette.industry}
          </p>
          <div className="rm-row" style={{ gap: 8 }}>
            <span className="rm-chip">{vignette.industry}</span>
            <span className="rm-chip">{vignette.difficulty}</span>
            <span className="rm-small">About {vignette.minutes} minutes</span>
          </div>
          <h1 id="vignette-title" className={`rm-h1 ${styles.heroH1}`}>
            {vignette.title}
          </h1>
          <p className="rm-lede">{vignette.summary}</p>
        </section>
        <section className={`rm-container ${styles.pageBody}`} aria-label="Vignette runner">
          <VignetteRunner vignette={toVignettePublic(vignette)} signedIn={signedIn} next={next} />
        </section>
      </main>
      <RemapSiteFooter />
    </div>
  );
}
