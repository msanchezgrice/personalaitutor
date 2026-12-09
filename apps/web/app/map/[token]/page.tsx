import React, { cache } from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { CAREER_MAP_COOKIE_NAME, computeResumeOverlap, getCareerMapTitle, type CareerMapRecord } from "@aitutor/shared";
import { CareerMapFailedState, CareerMapGeneratingState, CareerMapResult } from "@/components/career-map/career-map-result";
import { getAuthSeed } from "@/lib/auth";
import { MODEL_LAB_INTENT_COOKIE, MODEL_LAB_INTENT_VALUE } from "@/lib/model-lab/intent";
import { CAREER_MAP_RECENT_COOKIE_NAME, parseRecentCareerMapsCookie } from "@/lib/career-map/recent";
import { findCareerMapByToken } from "@/lib/career-map/store";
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
  const primary = record.status === "completed" && record.map ? getCareerMapTitle(record.map.primary.titleId) : null;
  if (!record.map || !primary) {
    return { title: `Your career map | ${BRAND_NAME}`, robots: NOINDEX };
  }

  const title = `${record.map.person.previousTitle} → ${primary.title} | ${BRAND_NAME}`;
  const description = record.map.primary.summary;
  const pageUrl = `${getSiteUrl()}/map/${encodeURIComponent(record.token)}`;
  const image = {
    url: `${getSiteUrl()}/api/og/map/${encodeURIComponent(record.token)}`,
    width: 1200,
    height: 630,
    alt: `Career route from ${record.map.person.previousTitle} to ${primary.title}`,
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
  recentTokens: string[];
  modelLabIntent: boolean;
}> {
  try {
    const jar = await cookies();
    const ownerToken = jar.get(CAREER_MAP_COOKIE_NAME)?.value ?? null;
    const recentHeader = jar.get(CAREER_MAP_RECENT_COOKIE_NAME)?.value;
    const recentEntries = recentHeader
      ? parseRecentCareerMapsCookie(`${CAREER_MAP_RECENT_COOKIE_NAME}=${recentHeader}`)
      : [];
    const modelLabIntent = jar.get(MODEL_LAB_INTENT_COOKIE)?.value === MODEL_LAB_INTENT_VALUE;
    return {
      ownerToken,
      recentTokens: recentEntries.map((entry) => entry.token),
      modelLabIntent,
    };
  } catch {
    return { ownerToken: null, recentTokens: [], modelLabIntent: false };
  }
}

async function detectOverlapCompareToken(record: CareerMapRecord, recentTokens: string[]): Promise<string | null> {
  const candidates = recentTokens.filter((entry) => entry !== record.token).slice(0, 2);
  for (const candidateToken of candidates) {
    const candidate = await findCareerMapByToken(candidateToken).catch(() => null);
    if (!candidate || candidate.status !== "completed" || !candidate.map) continue;
    if (computeResumeOverlap(record.inputText, candidate.inputText) >= 0.6) {
      return candidate.token;
    }
  }
  return null;
}

export default async function CareerMapPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const record = await loadCareerMap(token);
  if (!record) notFound();

  if (record.status === "generating") return <CareerMapGeneratingState />;
  if (record.status === "failed" || !record.map) return <CareerMapFailedState reason={record.failureReason} />;

  const [seed, sessionCookies] = await Promise.all([getAuthSeed().catch(() => null), readSessionCookies()]);
  const signedIn = Boolean(seed?.userId);
  const isRecentOwner =
    sessionCookies.ownerToken === record.token || sessionCookies.recentTokens.includes(record.token);
  const overlapCompareToken = isRecentOwner
    ? await detectOverlapCompareToken(record, sessionCookies.recentTokens)
    : null;

  return (
    <CareerMapResult
      mapId={record.id}
      token={record.token}
      map={record.map}
      source={record.source}
      hasEmail={Boolean(record.email)}
      signedIn={signedIn}
      viewer={sessionCookies.ownerToken === record.token ? "owner" : "visitor"}
      isRecentOwner={isRecentOwner}
      overlapCompareToken={overlapCompareToken}
      shareUrl={`${getSiteUrl()}/map/${encodeURIComponent(record.token)}`}
      modelLabIntent={sessionCookies.modelLabIntent}
    />
  );
}
