import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getAuthSeed } from "@/lib/auth";
import { isSyntheticOrQaHandle } from "@/lib/handle-hygiene";
import { learnerSiteCanonical } from "@/lib/learner-site-canonical";
import { runtimeFindUserByHandle, runtimeFindUserById, runtimeListProjectsByUser } from "@/lib/runtime";
import { getPublicProfileProof, type PublicProfileProof } from "@/lib/public-profile-proof";
import { getLatestCareerMapForProfile } from "@/lib/career-map/store";
import { getTutorSessionForProject } from "@/lib/tutor-session";
import { getProofSite } from "@/lib/proof/site-store";
import { isProofSiteLive } from "@/lib/proof/site-publication";
import { ProofSitePage } from "@/components/proof/site-page";
import { InteractiveProofTool } from "@/components/proof/interactive-proof-tool";
import { getProofToolConfig } from "@/components/proof/proof-tool-store";
import { SandboxPreviewFrame } from "@/components/proof/sandbox-preview-frame";
import { getPublishedSandboxApp } from "@/lib/proof/sandbox-store";
import { DEMO_SANDBOX_APP } from "@/lib/proof/sandbox-templates";
import { DEMO_PROOF_WEBSITE_CONFIG, type ProofWebsiteConfig } from "@/lib/proof/website-config";
import { getProofWebsiteConfig } from "@/lib/proof/website-store";
import { buildProofPageData, publicLearnerTitle, websiteRenderProps } from "@/lib/proof/website-page-data";
import { ProofTabs } from "@/components/proof/proof-tabs";
import { VerifiedBadgesStrip } from "@/components/badges/verified-badges-strip";
import { getDemoBadges } from "@/lib/badges/demo-badges";
import { listVerifiedBadgesForLearner } from "@/lib/badges/resolve-badge";
import {
  DEMO_PROOF_SITE_FOOTER,
  DEMO_PROOF_SITE_HANDLE,
  exampleFooterFor,
  demoProofSiteData,
  findExampleProfile,
  type ExampleProfile,
} from "@/components/proof/example-profile";
import { SITE_FONT_CLASSNAME } from "./site-fonts";
import { ProfileVoiceModelSection } from "@/components/proof/profile-voice-model-section";
import { ProfileBuildLogSection } from "@/components/proof/profile-build-log-section";
import { ProfileModelLabSection } from "@/components/proof/profile-model-lab-section";
import type { CareerMap, Project, ProofSite, UserProfile } from "@aitutor/shared";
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
  exampleProfile,
  exampleProfileProof,
  exampleProjects,
  safeHttpUrl,
} from "@/app/u/public-profile-utils";

export const revalidate = 300;

async function resolveProfileView(handle: string) {
  const profile = await runtimeFindUserByHandle(handle);
  if (handle === EXAMPLE_PROFILE_HANDLE && (!profile || !profile.published)) {
    return {
      profile: exampleProfile(),
      projects: exampleProjects(),
      canView: true,
      isExample: true,
    };
  }
  // Fictional example profiles (Maya Ortiz and the others): static pages, unless a real published learner holds the handle.
  const example = findExampleProfile(handle);
  if (example && (!profile || !profile.published)) {
    return { profile: null, projects: [], canView: true, isExample: true, isProofSiteExample: true, example };
  }
  if (handle === DEMO_PROOF_SITE_HANDLE && (!profile || !profile.published)) {
    return { profile: null, projects: [], canView: true, isExample: true, isDemoProofSite: true };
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
    return { profile: null, projects: [], canView: false, isExample: false };
  }

  return {
    profile,
    projects: await runtimeListProjectsByUser(profile.id),
    canView: true,
    isExample: false,
  };
}

export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }): Promise<Metadata> {
  const { handle } = await params;
  const view = await resolveProfileView(handle);
  if ("example" in view && view.example) {
    return proofSiteExampleMetadata(view.example);
  }
  if ("isDemoProofSite" in view && view.isDemoProofSite) {
    return demoProofSiteMetadata();
  }
  const profile = view.profile;
  if (!profile) {
    return {
      title: "Profile not found",
      robots: {
        index: false,
        follow: false,
      },
    };
  }

  // No owner preview for metadata: a draft's title and tagline never reach crawlers.
  const proofSite = await resolveProofSite(view, { allowOwnerPreview: false });
  if (proofSite) {
    const website = await findWebsiteConfig(view);
    return proofSiteMetadata(profile, {
      newTitle: publicLearnerTitle({ website, site: proofSite.site }),
      description: proofSite.site.tagline || website?.story || proofSite.site.bio,
    });
  }
  const websiteOnly = await resolveWebsiteOnlyPage(view, { allowOwnerPreview: false });
  if (websiteOnly) {
    const data = buildProofPageData({ profile, site: null, projects: [], website: websiteOnly.website });
    return proofSiteMetadata(profile, { newTitle: data.newTitle, description: websiteOnly.website.heroHeadline || data.bio });
  }

  if (view.isExample) {
    // The older fictional example: labelled in the title and kept out of search.
    return {
      title: `Example profile: ${profile.name} | ${BRAND_NAME}`,
      description: `An example profile of a fictional learner on ${BRAND_NAME}.`,
      alternates: { canonical: `/u/${profile.handle}` },
      robots: { index: false, follow: true },
    };
  }

  return {
    title: `${profile.name} | ${BRAND_NAME} Profile`,
    description: profile.bio,
    alternates: { canonical: publicProfileCanonical(profile) },
    openGraph: {
      title: `${profile.name} | ${BRAND_NAME} Profile`,
      description: profile.bio,
      url: `/u/${profile.handle}`,
      type: "profile",
      images: profileShareImages(profile),
    },
    twitter: {
      card: "summary_large_image",
      site: BRAND_X_HANDLE,
      creator: BRAND_X_HANDLE,
      title: `${profile.name} | ${BRAND_NAME} Profile`,
      description: profile.bio,
      images: [profileShareImageUrl(profile)],
    },
    robots: profile.published && !isSyntheticOrQaHandle(profile.handle) ? undefined : { index: false, follow: false },
  };
}

/**
 * Proof site (Proof Studio) for this learner, or null. A failed read falls
 * back to the profile page every learner already had, which is real data, so
 * a proof_sites outage never takes a public profile down.
 */
async function findProofSite(view: { profile: UserProfile | null; isExample: boolean }): Promise<ProofSite | null> {
  if (!view.profile || view.isExample) return null;
  try {
    return await getProofSite(view.profile.id);
  } catch (error) {
    console.error("[u/handle] proof site read failed", error instanceof Error ? error.message : error);
    return null;
  }
}

type ProofSiteVariant = "public" | "preview";

async function viewerOwnsProfile(profile: UserProfile): Promise<boolean> {
  const seed = await getAuthSeed();
  if (!seed?.userId) return false;
  const viewerProfile = await runtimeFindUserById(seed.userId);
  return Boolean(viewerProfile && viewerProfile.id === profile.id);
}

/**
 * Which proof site, if any, this request renders:
 *  - unpublished profile (only the owner gets this far): the draft, as a preview
 *  - published profile and the site was published from the editor: public
 *  - published profile but the site is still a draft (the learner was public
 *    before they used the editor): visitors get the earlier page; the owner
 *    gets a preview of the draft
 */
async function resolveProofSite(
  view: { profile: UserProfile | null; isExample: boolean },
  options: { allowOwnerPreview: boolean },
): Promise<{ site: ProofSite; variant: ProofSiteVariant } | null> {
  const site = await findProofSite(view);
  if (!site || !view.profile) return null;
  if (!view.profile.published) return { site, variant: "preview" };
  if (await isProofSiteLive({ site, profilePublished: true })) return { site, variant: "public" };
  if (options.allowOwnerPreview && (await viewerOwnsProfile(view.profile))) return { site, variant: "preview" };
  return null;
}

/** The learner's Website Builder design, or null (none saved, example pages, or a failed read). */
async function findWebsiteConfig(view: { profile: UserProfile | null; isExample: boolean }): Promise<ProofWebsiteConfig | null> {
  if (!view.profile || view.isExample) return null;
  try {
    return await getProofWebsiteConfig(view.profile.id);
  } catch (error) {
    console.error("[u/handle] website config read failed", error instanceof Error ? error.message : error);
    return null;
  }
}

/**
 * No proof site, but a saved website design: the published profile renders
 * the designed page; an unpublished profile only shows it to its owner as a
 * preview (crawlers and metadata never see a draft).
 */
async function resolveWebsiteOnlyPage(
  view: { profile: UserProfile | null; isExample: boolean },
  options: { allowOwnerPreview: boolean },
): Promise<{ website: ProofWebsiteConfig; variant: ProofSiteVariant } | null> {
  if (!view.profile || view.isExample) return null;
  if (!view.profile.published && !options.allowOwnerPreview) return null;
  const website = await findWebsiteConfig(view);
  if (!website) return null;
  return { website, variant: view.profile.published ? "public" : "preview" };
}

/** The learner's own address (https://{handle}.myaiskilltutor.app) once the page is public and indexable; else /u/{handle}. */
function publicProfileCanonical(profile: UserProfile) {
  return learnerSiteCanonical({ handle: profile.handle, isPublic: profile.published }) ?? `/u/${profile.handle}`;
}

/** The learner's PNG share image (name and public title), then the brand image as a fallback. */
function profileShareImageUrl(profile: UserProfile) {
  return `/api/og/profile/${profile.handle}/image`;
}

function profileShareImages(profile: UserProfile) {
  return [
    {
      url: profileShareImageUrl(profile),
      width: DEFAULT_OG_IMAGE_WIDTH,
      height: DEFAULT_OG_IMAGE_HEIGHT,
      alt: `${profile.name} profile preview`,
      type: "image/png",
    },
    {
      url: DEFAULT_OG_IMAGE_PATH,
      width: DEFAULT_OG_IMAGE_WIDTH,
      height: DEFAULT_OG_IMAGE_HEIGHT,
      alt: DEFAULT_OG_IMAGE_ALT,
      type: "image/png",
    },
  ];
}

function proofSiteTitle(name: string, newTitle: string) {
  return newTitle.trim() ? `${name}, ${newTitle} | ${BRAND_NAME}` : `${name} | ${BRAND_NAME}`;
}

function proofSiteMetadata(profile: UserProfile, copy: { newTitle: string; description: string }): Metadata {
  const title = proofSiteTitle(profile.name, copy.newTitle);
  const description = copy.description;
  return {
    title,
    description,
    alternates: { canonical: publicProfileCanonical(profile) },
    openGraph: {
      title,
      description,
      url: `/u/${profile.handle}`,
      type: "profile",
      images: profileShareImages(profile),
    },
    twitter: {
      card: "summary_large_image",
      site: BRAND_X_HANDLE,
      title,
      description,
      images: [profileShareImageUrl(profile)],
    },
    robots: profile.published && !isSyntheticOrQaHandle(profile.handle) ? undefined : { index: false, follow: false },
  };
}

function demoProofSiteMetadata(): Metadata {
  const data = demoProofSiteData();
  const title = `Live Proof Demo: ${proofSiteTitle(data.name, data.newTitle)}`;
  const description = `Try interactive AI-era proof tools and checkable skill badges live on ${BRAND_NAME}. ${data.tagline}`;
  return {
    title,
    description,
    alternates: { canonical: `/u/${DEMO_PROOF_SITE_HANDLE}` },
    openGraph: {
      title,
      description,
      url: `/u/${DEMO_PROOF_SITE_HANDLE}`,
      type: "profile",
      images: [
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
      title,
      description,
      images: [DEFAULT_OG_IMAGE_PATH],
    },
  };
}

function proofSiteExampleMetadata(example: ExampleProfile): Metadata {
  const data = example.data();
  const title = `Example profile: ${proofSiteTitle(data.name, data.newTitle)}`;
  const description = `An example proof page on ${BRAND_NAME}. ${data.tagline}`;
  return {
    title,
    description,
    alternates: { canonical: `/u/${example.handle}` },
    openGraph: {
      title,
      description,
      url: `/u/${example.handle}`,
      type: "profile",
      images: [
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
      title,
      description,
      images: [DEFAULT_OG_IMAGE_PATH],
    },
  };
}

/** Checked skills and the assessment score; null when the read fails (the page then leaves those out). */
async function loadPublicProof(profile: UserProfile, projects: Project[]): Promise<PublicProfileProof | null> {
  try {
    return await getPublicProfileProof(profile, projects);
  } catch (error) {
    console.error("[u/handle] public proof read failed", error instanceof Error ? error.message : error);
    return null;
  }
}

/** The learner's latest Career Map, for the posted title when there is no proof site. Null on any failure. */
async function loadLatestMap(profile: UserProfile): Promise<CareerMap | null> {
  try {
    return (await getLatestCareerMapForProfile(profile.id))?.map ?? null;
  } catch {
    return null;
  }
}

/**
 * Module chip per built project (naming clarity, external QA finding A): the
 * module a project ran comes from its tutor-session snapshot. Missing
 * session = no module, never guessed.
 */
async function loadModuleTitles(profile: UserProfile, projects: Project[]): Promise<Map<string, string>> {
  const titles = new Map<string, string>();
  await Promise.all(
    projects.map(async (project) => {
      const session = await getTutorSessionForProject({
        projectId: project.id,
        learnerProfileId: profile.id,
        includeCompleted: true,
      }).catch(() => null);
      if (session?.moduleTitle) titles.set(project.id, session.moduleTitle);
    }),
  );
  return titles;
}

/**
 * Every real learner's page: proof site, website-only design or neither.
 * `legacy` keeps the older profile page's behaviour where it differs: its
 * Person JSON-LD (always rendered), its owner link to the profile dashboard
 * and its analytics id on the map link.
 */
async function renderProofSite(
  profile: UserProfile,
  site: ProofSite | null,
  projects: Project[],
  variant: ProofSiteVariant | "example",
  website: ProofWebsiteConfig | null,
  options: { legacy?: boolean; proof?: PublicProfileProof | null } = {},
) {
  const isExample = variant === "example";
  const [proof, map, moduleTitles] = await Promise.all([
    options.proof !== undefined ? Promise.resolve(options.proof) : loadPublicProof(profile, projects),
    site || isExample ? Promise.resolve(null) : loadLatestMap(profile),
    isExample ? Promise.resolve(new Map<string, string>()) : loadModuleTitles(profile, projects),
  ]);
  const data = buildProofPageData({ profile, site, projects, website, proof, map, moduleTitles });
  const sections = website?.sections ?? { tool: true, sandbox: true, badges: true, translations: false };
  const sectionProps = { learnerProfileId: profile.id, handle: profile.handle, displayName: profile.name };
  const [savedToolConfig, publishedSandboxApp, verifiedBadges] = isExample
    ? [null, null, []]
    : await Promise.all([
        sections.tool ? getProofToolConfig(profile.id).catch(() => null) : Promise.resolve(null),
        sections.sandbox ? getPublishedSandboxApp(profile.id).catch(() => null) : Promise.resolve(null),
        sections.badges
          ? listVerifiedBadgesForLearner(
              options.legacy && proof ? { profile, projects, proof, targetRole: data.newTitle || null } : { profile, projects, targetRole: data.newTitle },
            ).catch(() => [])
          : Promise.resolve([]),
      ]);

  // The before -> now mapping is private, so knowsAbout lists checked skills, never translations.
  const personLd = options.legacy
    ? {
        "@context": "https://schema.org",
        "@type": "Person",
        name: profile.name,
        // Never profile.headline: it can hold the person's old job title.
        ...(data.newTitle ? { description: data.newTitle } : {}),
        url: `${getSiteUrl()}/u/${profile.handle}`,
        sameAs: [
          safeHttpUrl(profile.socialLinks.linkedin),
          safeHttpUrl(profile.socialLinks.website),
          safeHttpUrl(profile.socialLinks.github),
          safeHttpUrl(profile.socialLinks.x),
        ].filter(Boolean),
        knowsAbout: (proof?.skills ?? []).map((entry) => entry.skill),
      }
    : {
        "@context": "https://schema.org",
        "@type": "Person",
        name: profile.name,
        ...(data.newTitle ? { jobTitle: data.newTitle } : {}),
        description: data.tagline || data.bio,
        url: `${getSiteUrl()}/u/${profile.handle}`,
        sameAs: [data.linkedinUrl].filter(Boolean),
        knowsAbout: (data.skills ?? []).map((skill) => skill.name),
      };
  const showPersonLd = options.legacy || variant === "public";

  return (
    <>
      <ProofSitePage
        data={data}
        variant={variant}
        website={website ? websiteRenderProps(website) : undefined}
        fontClassName={SITE_FONT_CLASSNAME}
        previewEditHref={options.legacy ? "/dashboard/profile" : undefined}
        mapCtaTestId={options.legacy ? "cta-map-career-profile" : undefined}
        interactiveToolSection={
          savedToolConfig ? (
            <InteractiveProofTool
              templateId={savedToolConfig.templateId}
              title={savedToolConfig.title}
              scenarioNote={savedToolConfig.scenarioNote}
              customSampleCsv={savedToolConfig.customSampleCsv}
              ownerName={profile.name}
              ownerRole={data.newTitle}
              contained={true}
            />
          ) : null
        }
        sandboxSection={
          publishedSandboxApp ? (
            <section
              id="sandbox-app"
              className="rm-container rm-container--narrow"
              style={{ paddingBottom: 48, display: "flex", flexDirection: "column", gap: 16 }}
              aria-labelledby="proof-sandbox-heading"
              data-testid="proof-sandbox-section"
            >
              <div>
                <p className="rm-kicker">Interactive Proof Mini-App</p>
                <h2 id="proof-sandbox-heading" className="rm-h3">
                  {publishedSandboxApp.title}
                </h2>
              </div>
              <SandboxPreviewFrame app={publishedSandboxApp} label={`${profile.name}'s interactive proof mini-app`} />
            </section>
          ) : null
        }
        verifiedBadgesSection={
          verifiedBadges.length > 0 ? (
            <VerifiedBadgesStrip
              badges={verifiedBadges}
              surface="remap"
              contained={true}
              showLinkedInAction={false}
              siteUrl={getSiteUrl()}
            />
          ) : null
        }
        voiceSection={isExample ? null : <ProfileVoiceModelSection {...sectionProps} />}
        modelLabSection={isExample ? null : <ProfileModelLabSection {...sectionProps} />}
        buildLogSection={isExample ? null : <ProfileBuildLogSection {...sectionProps} />}
        footerNote={
          isExample
            ? exampleFooterFor(profile.name)
            : variant === "public"
              ? `${profile.name} wrote and published this page with ${BRAND_NAME}.`
              : ""
        }
      />
      {showPersonLd ? (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(personLd).replace(/</g, "\\u003c") }} />
      ) : null}
    </>
  );
}

function renderProofSiteExample(example: ExampleProfile) {
  const data = example.data();
  return (
    <ProofSitePage
      data={data}
      variant="example"
      style={example.style}
      accent={example.accent}
      fontClassName={SITE_FONT_CLASSNAME}
      footerNote={exampleFooterFor(data.name)}
    />
  );
}

function renderDemoProofSite() {
  const data = demoProofSiteData();
  const demoBadges = getDemoBadges();
  const website = DEMO_PROOF_WEBSITE_CONFIG;
  return (
    <ProofSitePage
      data={{ ...data, newTitle: website.targetTitle || data.newTitle }}
      variant="example"
      website={websiteRenderProps(website)}
      themeSwitcher={true}
      fontClassName={SITE_FONT_CLASSNAME}
      interactiveToolSection={
        <section
          id="live-project"
          className="rm-container rm-container--narrow"
          style={{ paddingBottom: 48, display: "flex", flexDirection: "column", gap: 16 }}
          aria-labelledby="demo-showcase-heading"
          data-testid="proof-showcase"
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <p className="rm-kicker">Try the proof live</p>
            <h2 id="demo-showcase-heading" className="rm-h2" style={{ margin: 0 }}>
              Interactive proof showcase
            </h2>
            <p className="rm-p" style={{ margin: 0, maxWidth: "44em" }}>
              Two kinds of live proof a learner can host on their page. Switch tabs: four ready-made workbench tools, and a custom mini-app built and refined in the Proof Studio sandbox.
            </p>
          </div>
          <ProofTabs
            ariaLabel="Interactive proof showcase"
            variant="underline"
            testId="proof-showcase-tabs"
            tabs={[
              {
                id: "workbench",
                label: "Proof Workbench",
                caption: "4 live tools",
                content: (
                  <InteractiveProofTool
                    templateId="ops-triage-analyzer"
                    ownerName={data.name}
                    ownerRole={website.targetTitle || data.newTitle}
                    isDemo={true}
                    allowTemplateSwitch={true}
                    contained={false}
                  />
                ),
              },
              {
                id: "sandbox-app",
                label: "Published Sandbox App",
                caption: "Built & refined in the sandbox",
                content: (
                  <div
                    id="sandbox-app"
                    style={{ display: "flex", flexDirection: "column", gap: 12 }}
                    aria-labelledby="demo-sandbox-heading"
                    data-testid="proof-sandbox-section"
                  >
                    <div>
                      <p className="rm-kicker">Custom Sandbox Mini-App</p>
                      <h3 id="demo-sandbox-heading" className="rm-h3">
                        {DEMO_SANDBOX_APP.title}
                      </h3>
                      <p className="rm-p">
                        Built from a plain-English prompt, refined in the Proof Studio sandbox, then published with one click. It runs in a locked, zero-cookie iframe: no network, no storage, no access to this page.
                      </p>
                    </div>
                    <SandboxPreviewFrame app={DEMO_SANDBOX_APP} label="Live AI workflow ROI calculator sandbox demo" />
                  </div>
                ),
              },
            ]}
          />
        </section>
      }
      verifiedBadgesSection={
        <VerifiedBadgesStrip
          badges={demoBadges}
          heading="Checkable verified skill badges"
          subtitle="Click any badge below to inspect its public verification record, verification code, and embeddable SVG — no sign-in required."
          surface="remap"
          contained={true}
          showLinkedInAction={false}
          siteUrl={getSiteUrl()}
        />
      }
      footerNote={DEMO_PROOF_SITE_FOOTER}
    />
  );
}

export default async function PublicProfilePage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const view = await resolveProfileView(handle);
  if ("example" in view && view.example) {
    return renderProofSiteExample(view.example);
  }
  if ("isDemoProofSite" in view && view.isDemoProofSite) {
    return renderDemoProofSite();
  }
  const profile = view.profile;
  if (!profile || !view.canView) {
    notFound();
  }

  const projects = view.projects;
  const proofSite = await resolveProofSite(view, { allowOwnerPreview: true });
  if (proofSite) {
    return renderProofSite(profile, proofSite.site, projects, proofSite.variant, await findWebsiteConfig(view));
  }
  // A learner who designed their website in the builder before drafting a
  // proof site still gets the designed page (built from their profile).
  const websiteOnly = await resolveWebsiteOnlyPage(view, { allowOwnerPreview: true });
  if (websiteOnly) {
    return renderProofSite(profile, null, projects, websiteOnly.variant, websiteOnly.website);
  }
  // No proof site and no design: the same page, built from the profile, its
  // checked skills and its built projects (the older fictional example goes
  // through the same gated assembly). Nothing is fabricated at render time.
  const proof = view.isExample ? exampleProfileProof() : await loadPublicProof(profile, projects);
  const variant = view.isExample ? "example" : profile.published ? "public" : "preview";
  return renderProofSite(profile, null, projects, variant, null, { legacy: true, proof });
}
