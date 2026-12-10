import React from "react";
import type { BuildLogPostPublic } from "@aitutor/shared";
import { listPublishedBuildLogPosts } from "@/lib/build-log/store";
import { buildLogDateLabel } from "@/lib/build-log/format";
import { ProofBuildLog } from "@/components/proof/site-page";

/**
 * The "Build log" list on the public proof page (/u/{handle}): date and title
 * per post, newest first, each linking to /u/{handle}/log/{slug}. Returns null
 * when the learner has no published posts (or the store is unavailable), so
 * the page simply leaves the section out. Drawn by the page's own
 * ProofBuildLog, so it follows the person's site style.
 */
export async function ProfileBuildLogSection(props: { learnerProfileId: string; handle: string; displayName: string }) {
  let posts: BuildLogPostPublic[] = [];
  try {
    posts = await listPublishedBuildLogPosts(props.learnerProfileId);
  } catch {
    return null;
  }
  if (!posts.some((post) => post.publishedAt)) return null;
  return <BuildLogSectionView posts={posts} handle={props.handle} displayName={props.displayName} />;
}

/** Pure view, exported for tests. */
export function BuildLogSectionView({
  posts,
  handle,
  displayName,
  headingId = "build-log",
}: {
  posts: Array<Pick<BuildLogPostPublic, "slug" | "title" | "publishedAt">>;
  handle: string;
  displayName: string;
  headingId?: string;
}) {
  const published = posts.filter((post) => post.publishedAt);
  if (published.length === 0) return null;
  const sorted = [...published].sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
  const firstPublishedAt = sorted[sorted.length - 1].publishedAt;
  return (
    <ProofBuildLog
      headingId={headingId}
      displayName={displayName}
      entries={sorted.map((post) => ({
        date: buildLogDateLabel(post.publishedAt, firstPublishedAt),
        title: post.title,
        href: `/u/${encodeURIComponent(handle)}/log/${encodeURIComponent(post.slug)}`,
      }))}
    />
  );
}
