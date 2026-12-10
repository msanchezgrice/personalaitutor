import React, { cache } from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import {
  CAREER_MAP_COOKIE_NAME,
  CAREER_MAP_OWNER_COOKIE_NAME,
  isShortOneLineCareerMapInput,
  type CareerMapRecord,
} from "@aitutor/shared";
import { CareerMapFailedState, CareerMapGeneratingState, CareerMapResult } from "@/components/career-map/career-map-result";
import { careerMapPrimaryTitle } from "@/components/career-map/role-titles";
import { getAuthSeed } from "@/lib/auth";
import { ensureLiveTitleCounts } from "@/lib/career-catalog/live-counts";
import { MODEL_LAB_INTENT_COOKIE, MODEL_LAB_INTENT_VALUE } from "@/lib/model-lab/intent";
import { findCareerMapByToken, verifyCareerMapOwnerKey } from "@/lib/career-map/store";
import { BRAND_NAME, getSiteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{8,200}$/;

/** One store read per request, shared by generateMetadata and the page. */
const loadCareerMap = cache(async (rawToken: string): Promise<CareerMapRecord | null> => {
  let token: string;
  try {
    token = decodeURIComponent(rawToken).trim();
  } catch {
    return null;
  }
  if (!TOKEN_PATTERN.test(token)) return null;
  return findCareerMapByToken(token);
});

const NOINDEX = { index: false, follow: false } as const;

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const record = await loadCareerMap(token).catch(() => null);
  if (!record) {
    return { title: `Career map not found | ${BRAND_NAME}`, robots: NOINDEX };
  }
  // The posted title; old maps with retired ids resolve to it too.
  const primaryTitle = record.status === "completed" && record.map ? careerMapPrimaryTitle(record.map) : null;
  const primary = primaryTitle ? { title: primaryTitle } : null;
  if (!record.map || !primary) {
    return { title: `Your career map | ${BRAND_NAME}`, robots: NOINDEX };
  }

  // A map that keeps the person's title does not read "X → X".
  const sameTitle = (record.map.person.previousTitle ?? "").trim().toLowerCase() === primary.title.trim().toLowerCase();
  const title = sameTitle
    ? `${primary.title}: same title, updated work | ${BRAND_NAME}`
    : `${record.map.person.previousTitle} → ${primary.title} | ${BRAND_NAME}`;
  const description = record.map.primary.summary;
  const pageUrl = `${getSiteUrl()}/map/${encodeURIComponent(record.token)}`;
  const image = {
    url: `${getSiteUrl()}/api/og/map/${encodeURIComponent(record.token)}`,
    width: 1200,
    height: 630,
    alt: sameTitle ? `Career map for ${primary.title}` : `Career route from ${record.map.person.previousTitle} to ${primary.title}`,
  };
  return {
    title,
    description,
    robots: NOINDEX,
    alternates: { canonical: pageUrl },
    openGraph: { type: "website", title, description, url: pageUrl, siteName: BRAND_NAME, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
  };
}

async function readSessionCookies(): Promise<{
  ownerToken: string | null;
  ownerKey: string | null;
  modelLabIntent: boolean;
}> {
  try {
    const jar = await cookies();
    const ownerToken = jar.get(CAREER_MAP_COOKIE_NAME)?.value ?? null;
    const ownerKey = jar.get(CAREER_MAP_OWNER_COOKIE_NAME)?.value ?? null;
    const modelLabIntent = jar.get(MODEL_LAB_INTENT_COOKIE)?.value === MODEL_LAB_INTENT_VALUE;
    return { ownerToken, ownerKey, modelLabIntent };
  } catch {
    return { ownerToken: null, ownerKey: null, modelLabIntent: false };
  }
}

export default async function CareerMapPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const record = await loadCareerMap(token);
  if (!record) notFound();

  if (record.status === "generating") return <CareerMapGeneratingState />;
  if (record.status === "failed" || !record.map) return <CareerMapFailedState reason={record.failureReason} />;

  // Role cards show posting counts: load the latest stored counts first (never throws).
  const [seed, sessionCookies] = await Promise.all([
    getAuthSeed().catch(() => null),
    readSessionCookies(),
    ensureLiveTitleCounts(),
  ]);
  const signedIn = Boolean(seed?.userId);
  const isOwner = record.ownerKeyHash
    ? verifyCareerMapOwnerKey(sessionCookies.ownerKey, record.ownerKeyHash)
    : sessionCookies.ownerToken === record.token;
  const viewer = isOwner ? "owner" : "visitor";

  return (
    <CareerMapResult
      mapId={record.id}
      token={record.token}
      map={record.map}
      source={record.source}
      hasEmail={Boolean(record.email)}
      signedIn={signedIn}
      viewer={viewer}
      isShortInput={isShortOneLineCareerMapInput(record.inputText)}
      shareUrl={`${getSiteUrl()}/map/${encodeURIComponent(record.token)}`}
      modelLabIntent={sessionCookies.modelLabIntent}
    />
  );
}
