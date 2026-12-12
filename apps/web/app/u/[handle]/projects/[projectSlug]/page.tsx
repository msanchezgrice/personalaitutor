import React from "react";
import styles from "./project.module.css";
import type { Metadata } from "next";
import { resolveLearnerRoleLabel } from "@aitutor/shared";
import { notFound, redirect } from "next/navigation";
import { getAuthSeed } from "@/lib/auth";
import { isSyntheticOrQaHandle } from "@/lib/handle-hygiene";
import { learnerSiteCanonical } from "@/lib/learner-site-canonical";
import { isPublicArtifact } from "@/lib/public-profile-proof";
import { describePublicArtifact } from "@/lib/public-artifact-display";
import { publicProfileShareTitle } from "@/lib/og/public-share";
import { publicBuildLogEntries } from "@/lib/proof/public-build-log";
import { runtimeFindUserByHandle, runtimeFindUserById, runtimeListProjectsByUser } from "@/lib/runtime";
import {
  BRAND_NAME,
  BRAND_X_HANDLE,
  DEFAULT_OG_IMAGE_ALT,
  DEFAULT_OG_IMAGE_HEIGHT,
  DEFAULT_OG_IMAGE_PATH,
  DEFAULT_OG_IMAGE_WIDTH,
  getSiteUrl,
} from "@/lib/site";
import {
  EXAMPLE_PROFILE_HANDLE,
  EXAMPLE_PROJECT_SLUG,
  exampleProfile,
  exampleProjects,
  prettyProjectState,
  safeHttpUrl,
} from "@/app/u/public-profile-utils";

export const revalidate = 300;

async function resolveProjectView(handle: string, projectSlug: string) {
  const profile = await runtimeFindUserByHandle(handle);
  if (handle === EXAMPLE_PROFILE_HANDLE && (!profile || !profile.published)) {
    // Every project on the example profile has its own page; unknown slugs 404.
    const sampleProject = exampleProjects().find((entry) => entry.slug === projectSlug) ?? null;
    if (!sampleProject) return { profile: null, project: null, canView: false, isExample: false };
    return { profile: exampleProfile(), project: sampleProject, canView: true, isExample: true };
  }

  let canView = false;
  if (profile && !profile.published) {
    const seed = await getAuthSeed();
    if (seed?.userId) {
      const viewerProfile = await runtimeFindUserById(seed.userId);
      canView = Boolean(viewerProfile && viewerProfile.id === profile.id);
    }
  }

  if (!profile || (!profile.published && !canView)) {
    return { profile: null, project: null, canView: false, isExample: false };
  }

  const projects = await runtimeListProjectsByUser(profile.id);
  const project = projects.find((entry) => entry.slug === projectSlug) ?? null;
  if (!project && projectSlug === EXAMPLE_PROJECT_SLUG && projects[0]) {
    redirect((`/u/${profile.handle}/projects/${projects[0].slug}`) as never);
  }

  return { profile, project, canView: Boolean(project), isExample: false };
}

export async function generateMetadata({ params }: { params: Promise<{ handle: string; projectSlug: string }> }): Promise<Metadata> {
  const { handle, projectSlug } = await params;
  const view = await resolveProjectView(handle, projectSlug);
  if (!view.profile || !view.project) {
    return {
      title: "Project not found",
      robots: {
        index: false,
        follow: false,
      },
    };
  }

  if (view.isExample) {
    return {
      title: `Example project: ${view.project.title} | ${BRAND_NAME}`,
      description: view.project.description,
      alternates: { canonical: `/u/${view.profile.handle}/projects/${view.project.slug}` },
      robots: { index: false, follow: true },
    };
  }

  const projectPath = `/projects/${view.project.slug}`;
  const canonical =
    learnerSiteCanonical({ handle: view.profile.handle, isPublic: view.profile.published, path: projectPath }) ??
    `/u/${view.profile.handle}${projectPath}`;
  // PNG share image (project title, one line, builder) first; the brand image is the fallback.
  const shareImageUrl = `/api/og/project/${view.profile.handle}/${view.project.slug}/image`;
  return {
    title: `${view.project.title} | ${view.profile.name}`,
    description: view.project.description,
    alternates: { canonical },
    openGraph: {
      title: `${view.project.title} | project proof`,
      description: view.project.description,
      url: `/u/${view.profile.handle}/projects/${view.project.slug}`,
      type: "article",
      images: [
        {
          url: shareImageUrl,
          width: DEFAULT_OG_IMAGE_WIDTH,
          height: DEFAULT_OG_IMAGE_HEIGHT,
          alt: `${view.project.title} project preview`,
          type: "image/png",
        },
        {
          url: DEFAULT_OG_IMAGE_PATH,
          width: DEFAULT_OG_IMAGE_WIDTH,
          height: DEFAULT_OG_IMAGE_HEIGHT,
          alt: DEFAULT_OG_IMAGE_ALT,
          type: "image/png",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      site: BRAND_X_HANDLE,
      creator: BRAND_X_HANDLE,
      title: `${view.project.title} | project proof`,
      description: view.project.description,
      images: [shareImageUrl],
    },
    robots: view.profile.published && !isSyntheticOrQaHandle(view.profile.handle) ? undefined : { index: false, follow: false },
  };
}

export default async function PublicProjectPage({ params }: { params: Promise<{ handle: string; projectSlug: string }> }) {
  const { handle, projectSlug } = await params;
  const view = await resolveProjectView(handle, projectSlug);
  if (!view.profile || !view.project || !view.canView) {
    notFound();
  }

  const profile = view.profile;
  const project = view.project;
  // The same public title as the profile page and the share images (the example profile has no stored title).
  const builderRole = view.isExample
    ? resolveLearnerRoleLabel({ headline: profile.headline, careerPathId: profile.careerPathId })
    : await publicProfileShareTitle(profile);
  // Only shipped-work entries are public; private tutor-chat traffic never renders here.
  const publicBuildLog = publicBuildLogEntries(project?.buildLog);
  // Trust surface: only artifacts with persisted generated content or
  // user-submitted proof render publicly — placeholder-era rows are dropped.
  const publicArtifacts = project.artifacts.filter(isPublicArtifact);
  const avatarUrl = safeHttpUrl(profile.avatarUrl ?? undefined);
  const creativeWorkLd = {
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    name: project.title,
    description: project.description,
    url: `${getSiteUrl()}/u/${profile.handle}/projects/${project.slug}`,
    creator: {
      "@type": "Person",
      name: profile.name,
      url: `${getSiteUrl()}/u/${profile.handle}`,
    },
  };

  const initials = profile.name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("");
  return (
    <div className={`rm ${styles.page}`}>
      <a className="rm-skip" href="#main">Skip to project</a>
      <header className={styles.nav}>
        <a className={styles.person} href={`/u/${profile.handle}`}>
          {avatarUrl ? <img src={avatarUrl} alt="" width={44} height={44} /> : <span aria-hidden="true">{initials}</span>}
          <span><strong>{profile.name}</strong>{builderRole ? <small>{builderRole}</small> : null}</span>
        </a>
        {!view.isExample && !profile.published ? (
          <a href="/dashboard/projects" className={styles.more}>Dashboard</a>
        ) : (
          <a href="/map" className={styles.more} data-testid="cta-map-career-project" data-agent-action="start-career-map">
            Map your own career
          </a>
        )}
      </header>
      <main id="main">
        <section className={styles.intro} aria-labelledby="project-heading">
          <div className={styles.wrap}>
            <div className={styles.copy}>
              <div className={styles.byline}>
                {view.isExample ? <span data-testid="example-project-label">Example project · fictional person</span> : null}
                <span>{prettyProjectState(project.state)}</span>
              </div>
              <h1 id="project-heading">{project.title}</h1>
              {project.description ? <p>{project.description}</p> : null}
              <div className={styles.actions}>
                {publicArtifacts.length ? <a className="rm-btn rm-btn--primary" href="#work">See the work <span aria-hidden="true">↓</span></a> : null}
                <a href={`/u/${profile.handle}`}>View portfolio <span aria-hidden="true">→</span></a>
              </div>
            </div>
            <svg aria-hidden="true" viewBox="0 0 300 300" fill="none">
              <circle cx="205" cy="85" r="71" fill="#ffbd17"/>
              <path d="M28 193 175 91l94 53-147 104z" fill="#192eac"/>
              <path d="m28 193 147-102 4-56L32 136zm94 55 147-104-4 56-147 104z" fill="#2245e8"/>
            </svg>
          </div>
        </section>
        <div className={styles.columns}>
          <section id="work" aria-labelledby="work-heading">
            <h2 id="work-heading">Proof artifacts</h2>
            {publicArtifacts.length ? (
              <div className={styles.files}>
                {publicArtifacts.map((artifact, index) => {
                  const display = describePublicArtifact(artifact);
                  const key = `${artifact.kind}-${artifact.createdAt}-${index}`;
                  if (display.image && display.href) {
                    return (
                      <figure key={key} data-testid="public-artifact-image" className={styles.image}>
                        <img src={display.href} alt={`${display.name}, uploaded as proof for ${project.title}`} width={1200}
                          height={750} loading="lazy" decoding="async" />
                        <figcaption>
                          <span>{display.name}</span>
                          {display.openHref ? (
                            <a href={display.openHref} target="_blank" rel="noreferrer">Open full image <span aria-hidden="true">↗</span></a>
                          ) : null}
                        </figcaption>
                      </figure>
                    );
                  }
                  const body = (
                    <>
                      <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
                        <path d="M5 3h9l5 5v13H5zM13 3v6h6M8 13h8m-8 4h5"/>
                      </svg>
                      <span>{display.name}</span>
                      {display.openHref ? <span aria-hidden="true">↗</span> : null}
                    </>
                  );
                  return display.openHref ? (
                    <a key={key} href={display.openHref} target="_blank" rel="noreferrer" className={styles.file}>{body}</a>
                  ) : (
                    <div key={key} className={styles.file}>{body}</div>
                  );
                })}
              </div>
            ) : <p>No files or links have been shared yet.</p>}
          </section>
          <section aria-labelledby="history-heading">
            <h2 id="history-heading">Build log</h2>
            {publicBuildLog.length ? (
              <ol className={styles.history}>
                {publicBuildLog.map((entry) => (
                  <li key={entry.id}>
                    <time dateTime={entry.createdAt}>
                      {new Date(entry.createdAt).toLocaleDateString("en-US", {month: "short", day: "numeric", year: "numeric", timeZone: "UTC"})}
                    </time>
                    <p>{entry.message}</p>
                  </li>
                ))}
              </ol>
            ) : <p>No public updates yet.</p>}
          </section>
        </div>
      </main>
      <footer className={styles.foot}>
        <a href={`/u/${profile.handle}`}>← Back to {profile.name}</a>
        <a href="/">Made with {BRAND_NAME}</a>
      </footer>
      {profile.published || view.isExample ? (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(creativeWorkLd).replace(/</g, "\\u003c") }} />
      ) : null}
    </div>
  );
}
