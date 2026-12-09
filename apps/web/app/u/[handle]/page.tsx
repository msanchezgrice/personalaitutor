import React from "react";
import Link from "next/link";
import { resolveLearnerRoleLabel } from "@aitutor/shared";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getAuthSeed } from "@/lib/auth";
import { isSyntheticOrQaHandle } from "@/lib/handle-hygiene";
import { learnerSiteCanonical } from "@/lib/learner-site-canonical";
import { runtimeFindUserByHandle, runtimeFindUserById, runtimeListProjectsByUser } from "@/lib/runtime";
import { getTutorSessionForProject } from "@/lib/tutor-session";
import {
  collectPublicArtifacts,
  getPublicProfileProof,
  isPublicArtifact,
  type PublicProfileProof,
} from "@/lib/public-profile-proof";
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
import { buildProofPageData, websiteRenderProps } from "@/lib/proof/website-page-data";
import { ProofTabs } from "@/components/proof/proof-tabs";
import { VerifiedBadgesStrip } from "@/components/badges/verified-badges-strip";
import { getDemoBadges } from "@/lib/badges/demo-badges";
import { listVerifiedBadgesForLearner } from "@/lib/badges/resolve-badge";
import {
  DEMO_PROOF_SITE_FOOTER,
  DEMO_PROOF_SITE_HANDLE,
  EXAMPLE_PROOF_SITE_FOOTER,
  EXAMPLE_PROOF_SITE_HANDLE,
  ExampleBuildLogSection,
  ExampleVoiceModelSection,
  demoProofSiteData,
  exampleProofSiteData,
} from "@/components/proof/example-profile";
import { ProfileVoiceModelSection } from "@/components/proof/profile-voice-model-section";
import { ProfileBuildLogSection } from "@/components/proof/profile-build-log-section";
import { ProfileModelLabSection } from "@/components/proof/profile-model-lab-section";
import type { Project, ProofSite, UserProfile } from "@aitutor/shared";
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
  prettyProjectState,
  safeHttpUrl,
  skillTone,
  stateTone,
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
  if (handle === EXAMPLE_PROOF_SITE_HANDLE && (!profile || !profile.published)) {
    return { profile: null, projects: [], canView: true, isExample: true, isProofSiteExample: true };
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
  if ("isProofSiteExample" in view && view.isProofSiteExample) {
    return proofSiteExampleMetadata();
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
      newTitle: website?.targetTitle || proofSite.site.newTitle,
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
      images: [
        {
          url: DEFAULT_OG_IMAGE_PATH,
          width: DEFAULT_OG_IMAGE_WIDTH,
          height: DEFAULT_OG_IMAGE_HEIGHT,
          alt: DEFAULT_OG_IMAGE_ALT,
          type: "image/png",
        },
        {
          url: `/api/og/profile/${profile.handle}`,
          width: DEFAULT_OG_IMAGE_WIDTH,
          height: DEFAULT_OG_IMAGE_HEIGHT,
          alt: `${profile.name} profile preview`,
          type: "image/svg+xml",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      site: BRAND_X_HANDLE,
      creator: BRAND_X_HANDLE,
      title: `${profile.name} | ${BRAND_NAME} Profile`,
      description: profile.bio,
      images: [DEFAULT_OG_IMAGE_PATH],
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

function proofSiteTitle(name: string, newTitle: string) {
  return `${name}, ${newTitle} | ${BRAND_NAME}`;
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
      images: [
        {
          url: DEFAULT_OG_IMAGE_PATH,
          width: DEFAULT_OG_IMAGE_WIDTH,
          height: DEFAULT_OG_IMAGE_HEIGHT,
          alt: DEFAULT_OG_IMAGE_ALT,
          type: "image/png",
        },
        {
          url: `/api/og/profile/${profile.handle}`,
          width: DEFAULT_OG_IMAGE_WIDTH,
          height: DEFAULT_OG_IMAGE_HEIGHT,
          alt: `${profile.name} profile preview`,
          type: "image/svg+xml",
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

function proofSiteExampleMetadata(): Metadata {
  const data = exampleProofSiteData();
  const title = `Example profile: ${proofSiteTitle(data.name, data.newTitle)}`;
  const description = `An example proof page on ${BRAND_NAME}. ${data.tagline}`;
  return {
    title,
    description,
    alternates: { canonical: `/u/${EXAMPLE_PROOF_SITE_HANDLE}` },
    openGraph: {
      title,
      description,
      url: `/u/${EXAMPLE_PROOF_SITE_HANDLE}`,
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

async function renderProofSite(
  profile: UserProfile,
  site: ProofSite | null,
  projects: Project[],
  variant: ProofSiteVariant,
  website: ProofWebsiteConfig | null,
) {
  const data = buildProofPageData({ profile, site, projects, website });
  const sections = website?.sections ?? { tool: true, sandbox: true, badges: true, translations: true };
  const sectionProps = { learnerProfileId: profile.id, handle: profile.handle, displayName: profile.name };
  const [savedToolConfig, publishedSandboxApp, verifiedBadges] = await Promise.all([
    sections.tool ? getProofToolConfig(profile.id).catch(() => null) : Promise.resolve(null),
    sections.sandbox ? getPublishedSandboxApp(profile.id).catch(() => null) : Promise.resolve(null),
    sections.badges ? listVerifiedBadgesForLearner({ profile, projects, targetRole: data.newTitle }).catch(() => []) : Promise.resolve([]),
  ]);

  const personLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: profile.name,
    jobTitle: data.newTitle,
    description: data.tagline || data.bio,
    url: `${getSiteUrl()}/u/${profile.handle}`,
    sameAs: [data.linkedinUrl].filter(Boolean),
    knowsAbout: data.translations.map((row) => row.now),
  };

  return (
    <>
      <ProofSitePage
        data={data}
        variant={variant}
        website={website ? websiteRenderProps(website) : undefined}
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
        voiceSection={<ProfileVoiceModelSection {...sectionProps} />}
        modelLabSection={<ProfileModelLabSection {...sectionProps} />}
        buildLogSection={<ProfileBuildLogSection {...sectionProps} />}
        footerNote={`${profile.name} wrote and published this page with ${BRAND_NAME}.`}
      />
      {variant === "public" ? (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(personLd).replace(/</g, "\\u003c") }} />
      ) : null}
    </>
  );
}

function renderProofSiteExample() {
  const data = exampleProofSiteData();
  return (
    <ProofSitePage
      data={data}
      variant="example"
      interactiveToolSection={
        <InteractiveProofTool
          templateId="ops-triage-analyzer"
          title="Launch Incident & Ops Triage Analyzer"
          scenarioNote="Interactive sample tool showing how launch-day incidents and support logs get grouped by Pareto cost impact. Load sample data or paste your own CSV."
          ownerName={data.name}
          ownerRole={data.newTitle}
          isDemo={true}
          contained={true}
        />
      }
      voiceSection={<ExampleVoiceModelSection />}
      buildLogSection={<ExampleBuildLogSection />}
      footerNote={EXAMPLE_PROOF_SITE_FOOTER}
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

function formatDate(value: string | null | undefined) {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function readinessDeltaText(readiness: NonNullable<PublicProfileProof["readiness"]>) {
  if (readiness.delta === null) return "First assessment on record";
  if (readiness.delta > 0) return `+${readiness.delta} since first assessment`;
  if (readiness.delta < 0) return `${readiness.delta} since first assessment`;
  return "Holding steady since first assessment";
}

export default async function PublicProfilePage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const view = await resolveProfileView(handle);
  if ("isProofSiteExample" in view && view.isProofSiteExample) {
    return renderProofSiteExample();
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
  // Every proof number is assembled from real tables (or, for the labeled
  // example profile, through the same gated assembly) — nothing on this page
  // is fabricated at render time.
  const proof: PublicProfileProof = view.isExample
    ? exampleProfileProof()
    : await getPublicProfileProof(profile, projects);

  const [savedToolConfig, legacySandboxApp, legacyVerifiedBadges] = view.isExample
    ? [null, null, []]
    : await Promise.all([
        getProofToolConfig(profile.id).catch(() => null),
        getPublishedSandboxApp(profile.id).catch(() => null),
        listVerifiedBadgesForLearner({ profile, projects, proof }).catch(() => []),
      ]);
  const legacyRoleLabel = resolveLearnerRoleLabel({ headline: profile.headline, careerPathId: profile.careerPathId });

  // Module chip per project card (naming clarity, external QA finding A):
  // the module a project ran comes from its tutor-session snapshot. Missing
  // session = no chip — never guessed.
  const projectModuleTitles = new Map<string, string>();
  if (!view.isExample) {
    await Promise.all(
      projects.map(async (project) => {
        const session = await getTutorSessionForProject({
          projectId: project.id,
          learnerProfileId: profile.id,
          includeCompleted: true,
        }).catch(() => null);
        if (session?.moduleTitle) projectModuleTitles.set(project.id, session.moduleTitle);
      }),
    );
  }

  const avatarUrl = safeHttpUrl(profile.avatarUrl ?? undefined) || profile.avatarUrl || "/assets/avatar.png";
  const linkedInUrl = safeHttpUrl(profile.socialLinks.linkedin);
  const websiteUrl = safeHttpUrl(profile.socialLinks.website);
  const githubUrl = safeHttpUrl(profile.socialLinks.github);
  const xUrl = safeHttpUrl(profile.socialLinks.x);
  const isWarmupPreview = !profile.published
    && projects.length <= 1
    && projects.every((project) => project.slug === "starter-build" && project.state === "planned" && !project.artifacts.length && !project.buildLog.length)
    && profile.skills.every((entry) => entry.status === "in_progress" || entry.status === "not_started");
  const projectCount = isWarmupPreview ? 0 : projects.length;
  const verifiedCount = isWarmupPreview ? 0 : proof.skills.filter((entry) => entry.status === "verified").length;
  const proofCount = isWarmupPreview ? 0 : proof.artifacts.length;
  const readiness = isWarmupPreview ? null : proof.readiness;
  const plan = isWarmupPreview ? null : proof.plan;
  const showMomentum = !isWarmupPreview && Boolean(proof.level || proof.streak || proof.activity);
  const personLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: profile.name,
    description: profile.headline,
    url: `${getSiteUrl()}/u/${profile.handle}`,
    sameAs: [linkedInUrl, websiteUrl, githubUrl, xUrl].filter(Boolean),
    knowsAbout: proof.skills.map((entry) => entry.skill),
  };

  const previewLabel = view.isExample
    ? "Example profile · fictional person"
    : profile.published
      ? "Public proof profile"
      : "Private owner preview";

  return (
    <>
      <main data-gemini-shell="1" className="gemini-light-shell public-profile-shell relative min-h-screen flex flex-col pt-20">
        <div className="bg-glow top-[-200px] left-[-120px] opacity-45"></div>
        <div
          className="bg-glow top-[18%] right-[-220px] opacity-35"
          style={{ background: "radial-gradient(circle, var(--secondary-glow) 0%, rgba(0,0,0,0) 70%)" }}
        ></div>

        <header className="glass fixed top-0 z-50 w-full rounded-none border-x-0 border-t-0 bg-opacity-80 backdrop-blur-xl">
          <div className="container nav py-4">
            <Link href="/" className="flex items-center gap-3">
              <img src="/assets/branding/logo-mark.svg" alt={BRAND_NAME} className="h-11 w-11 object-contain" />
              <span className="font-[Outfit] text-[1.85rem] font-bold leading-none tracking-tight text-slate-900">
                {BRAND_NAME}
              </span>
            </Link>
            <div className="flex gap-4">
              {/* Only the owner reaches an unpublished profile, so only they get Dashboard. */}
              {!view.isExample && !profile.published ? (
                <Link href="/dashboard/profile" className="btn btn-primary py-2 px-4 shadow-[0_4px_14px_0_var(--primary-glow)]">
                  Dashboard
                </Link>
              ) : (
                <a href="/map" className="btn btn-primary py-2 px-4 shadow-[0_4px_14px_0_var(--primary-glow)]" data-testid="cta-map-career-profile" data-agent-action="start-career-map">
                  Map your own career
                </a>
              )}
            </div>
          </div>
        </header>

        <div className="container max-w-6xl flex-grow py-12">
          <section className="glass-panel relative mb-12 overflow-hidden p-8 md:p-12">
            <div className="pointer-events-none absolute right-0 top-0 translate-x-12 -translate-y-12 p-8 opacity-5">
              <i className="fa-solid fa-certificate text-[250px] text-white"></i>
            </div>

            <div className="relative z-10 grid gap-8 xl:grid-cols-[1.2fr,0.8fr] xl:items-start">
              <div className="flex flex-col gap-8 md:flex-row md:items-start">
                <div className="relative shrink-0">
                  <img src={avatarUrl} alt={profile.name} className="relative z-10 h-32 w-32 rounded-full border-4 border-white/20 object-cover shadow-[0_0_30px_rgba(79,70,229,0.25)]" />
                  {/* The check is earned: only shown once at least one skill is verified. */}
                  {verifiedCount > 0 ? (
                    <div
                      className="absolute -bottom-2 -right-2 z-20 rounded-full bg-black/40 p-1"
                      title={`${verifiedCount} verified skill${verifiedCount === 1 ? "" : "s"}`}
                      data-testid="profile-verified-check"
                    >
                      <div className="flex h-8 w-8 items-center justify-center rounded-full border border-emerald-500/50 bg-emerald-500/20 text-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.35)]">
                        <i className="fa-solid fa-check text-sm font-bold" aria-hidden="true"></i>
                        <span className="sr-only">Has verified skills</span>
                      </div>
                    </div>
                  ) : null}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="mb-5 inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.24em] text-emerald-400">
                    {previewLabel}
                  </div>
                  <h1 className="mb-2 text-4xl font-[Outfit] text-white md:text-5xl">{profile.name}</h1>
                  <p className="mb-5 text-lg font-medium text-emerald-400">{resolveLearnerRoleLabel({ headline: profile.headline, careerPathId: profile.careerPathId })}</p>
                  <p className="max-w-2xl border-l-2 border-white/10 py-1 pl-4 text-sm leading-relaxed text-gray-300 md:text-base">
                    {isWarmupPreview
                      ? "Your public proof site is connected, but the portfolio is still warming up. Ship the first real milestone or artifact from the dashboard and these sections will swap from starter scaffolding into verified public proof."
                      : profile.bio}
                  </p>
                  <div className="mt-6 flex flex-wrap gap-3">
                    {linkedInUrl ? (
                      <a href={linkedInUrl} target="_blank" rel="noreferrer" className="btn bg-[#0077b5] px-5 py-3 shadow-[0_10px_30px_rgba(10,119,181,0.22)]">
                        LinkedIn
                      </a>
                    ) : null}
                    {websiteUrl ? (
                      <a href={websiteUrl} target="_blank" rel="noreferrer" className="btn btn-secondary px-5 py-3">
                        Website
                      </a>
                    ) : null}
                    {githubUrl ? (
                      <a href={githubUrl} target="_blank" rel="noreferrer" className="btn btn-secondary px-5 py-3">
                        GitHub
                      </a>
                    ) : null}
                    {xUrl ? (
                      <a href={xUrl} target="_blank" rel="noreferrer" className="btn btn-secondary px-5 py-3">
                        X / Twitter
                      </a>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3 xl:grid-cols-1">
                {readiness ? (
                  <div className="glass p-6 rounded-2xl border border-emerald-500/20 bg-black/30">
                    <p className="mb-2 text-sm text-gray-400">AI-readiness score</p>
                    <div className="flex items-baseline gap-2">
                      <span className="text-4xl font-[Outfit] text-white">{readiness.score}</span>
                      <span className="text-sm text-gray-500">/ 100</span>
                    </div>
                    <p className={`mt-1 text-xs ${readiness.delta && readiness.delta > 0 ? "text-emerald-400" : "text-gray-400"}`}>
                      {readinessDeltaText(readiness)}
                    </p>
                  </div>
                ) : (
                  <div className="glass p-6 rounded-2xl border border-white/10 bg-black/30">
                    <p className="mb-2 text-sm text-gray-400">{isWarmupPreview ? "Published projects" : "Projects"}</p>
                    <div className="text-4xl font-[Outfit] text-white">{projectCount}</div>
                  </div>
                )}
                <div className="glass p-6 rounded-2xl border border-white/10 bg-black/30">
                  <p className="mb-2 text-sm text-gray-400">Verified skills</p>
                  <div className="text-4xl font-[Outfit] text-white">{verifiedCount}</div>
                </div>
                <div className="glass p-6 rounded-2xl border border-white/10 bg-black/30">
                  <p className="mb-2 text-sm text-gray-400">{isWarmupPreview ? "Proof artifacts shipped" : "Proof artifacts"}</p>
                  <div className="text-4xl font-[Outfit] text-white">{proofCount}</div>
                </div>
              </div>
            </div>
          </section>

          <div className="grid gap-8 lg:grid-cols-3">
            <div className="space-y-8">
              {plan ? (
                <section className="glass rounded-2xl p-6">
                  <h2 className="mb-6 flex items-center gap-2 border-b border-white/10 pb-3 text-lg font-[Outfit] text-white">
                    <i className="fa-solid fa-route text-emerald-400"></i>
                    30-Day Plan
                  </h2>
                  <div className="mb-4 flex items-baseline justify-between">
                    <span className="text-2xl font-[Outfit] text-white">
                      Week {plan.currentWeek} <span className="text-base text-gray-500">of {plan.totalWeeks}</span>
                    </span>
                  </div>
                  <div className="mb-4 flex gap-2">
                    {plan.weeks.map((week) => (
                      <div
                        key={week.week}
                        title={`Week ${week.week}`}
                        className={`h-1.5 flex-1 rounded-full ${
                          week.completed
                            ? "bg-emerald-500"
                            : week.isCurrent
                              ? "bg-gradient-to-r from-emerald-500 to-cyan-400"
                              : "bg-white/10"
                        }`}
                      ></div>
                    ))}
                  </div>
                  <div className="rounded-xl border border-white/10 bg-black/30 p-4">
                    <div className="mb-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-gray-500">This week&apos;s focus</div>
                    <p className="text-sm leading-6 text-white">{plan.focus}</p>
                    {plan.moduleTitle ? (
                      <p className="mt-2 text-xs text-gray-400">
                        <i className="fa-solid fa-graduation-cap mr-1 text-emerald-400"></i>
                        Module: {plan.moduleTitle}
                      </p>
                    ) : null}
                  </div>
                </section>
              ) : null}

              <section className="glass rounded-2xl p-6">
                <h2 className="mb-6 flex items-center gap-2 border-b border-white/10 pb-3 text-lg font-[Outfit] text-white">
                  <i className="fa-solid fa-layer-group text-teal-400"></i>
                  {isWarmupPreview ? "Proof status" : "Verified Skill Stack"}
                </h2>
                <div className="space-y-6">
                  {isWarmupPreview ? (
                    <>
                      <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-4">
                        <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-emerald-500">
                          <i className="fa-solid fa-wand-magic-sparkles"></i>
                          Public proof is still warming up
                        </div>
                        <p className="text-sm leading-7 text-gray-400">
                          This profile is connected, but it has not shipped enough real work yet to populate verified proof cards.
                        </p>
                      </div>
                      <div className="space-y-3">
                        <div className="rounded-xl border border-white/10 bg-black/30 p-4">
                          <div className="mb-1 text-sm font-medium text-white">First shipped milestone</div>
                          <p className="text-xs leading-6 text-gray-400">Complete the first real project step from the dashboard to replace the starter scaffolding.</p>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-black/30 p-4">
                          <div className="mb-1 text-sm font-medium text-white">Artifact generation</div>
                          <p className="text-xs leading-6 text-gray-400">Once build logs or artifacts exist, verified skill and project proof sections will populate automatically.</p>
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <div>
                        <div className="mb-3 text-xs font-bold uppercase tracking-wider text-gray-500">Verified and built skills</div>
                        {proof.skills.length ? (
                          <div className="flex flex-wrap gap-2">
                            {proof.skills.map((entry) => (
                              <div key={entry.skill} className="flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5">
                                <i className={`fa-solid ${entry.status === "verified" ? "fa-award" : "fa-check-double"} text-xs text-emerald-400`}></i>
                                <span className="text-sm font-medium text-white">{entry.skill}</span>
                                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${skillTone(entry.status)}`}>
                                  {entry.status === "verified" ? "Verified" : "Built"}
                                </span>
                                <span className="text-[10px] text-gray-400">
                                  {entry.evidenceCount} proof{entry.evidenceCount === 1 ? "" : "s"}
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-sm leading-6 text-gray-400">
                            No verified skills yet. Skills appear here only after tutor-session proof and real
                            generated artifacts back them — nothing on this page is self-reported.
                          </p>
                        )}
                      </div>

                      <div>
                        <div className="mb-3 text-xs font-bold uppercase tracking-wider text-gray-500">Tools and systems</div>
                        <div className="flex flex-wrap gap-2">
                          {profile.tools.length ? profile.tools.map((tool) => (
                            <span key={tool} className="rounded bg-white/5 px-2.5 py-1 text-xs text-gray-300 border border-white/10">{tool}</span>
                          )) : <span className="text-sm text-gray-400">No tools listed yet.</span>}
                        </div>
                      </div>

                      <div className="rounded-xl border border-white/5 bg-black/30 p-4 text-center">
                        <i className="fa-solid fa-shield-halved mb-2 text-2xl text-gray-500"></i>
                        <p className="text-xs text-gray-400">
                          Verified requires a completed tutor session plus a real generated artifact or submitted
                          proof. Built requires the artifact or proof. Unverified claims never render here.
                        </p>
                      </div>
                    </>
                  )}
                </div>
              </section>

              {showMomentum ? (
                <section className="glass rounded-2xl p-6">
                  <h2 className="mb-6 flex items-center gap-2 border-b border-white/10 pb-3 text-lg font-[Outfit] text-white">
                    <i className="fa-solid fa-bolt text-amber-400"></i>
                    Momentum
                  </h2>
                  <div className="space-y-3 text-sm text-gray-300">
                    {proof.level ? (
                      <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 p-4">
                        <div>
                          <div className="text-sm font-medium text-white">{proof.level.label}</div>
                          <div className="text-xs text-gray-400">{proof.level.subtitle}</div>
                        </div>
                        <div className="text-right text-xs text-gray-400">{proof.level.xpTotal.toLocaleString("en-US")} XP</div>
                      </div>
                    ) : null}
                    {proof.streak ? (
                      <div className="grid grid-cols-2 gap-3">
                        <div className="rounded-xl border border-white/10 bg-black/30 p-4">
                          <div className="mb-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-gray-500">Current streak</div>
                          <div className="text-2xl font-[Outfit] text-white">
                            {proof.streak.current}
                            <span className="ml-1 text-xs text-gray-400">day{proof.streak.current === 1 ? "" : "s"}</span>
                          </div>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-black/30 p-4">
                          <div className="mb-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-gray-500">Longest streak</div>
                          <div className="text-2xl font-[Outfit] text-white">
                            {proof.streak.longest}
                            <span className="ml-1 text-xs text-gray-400">day{proof.streak.longest === 1 ? "" : "s"}</span>
                          </div>
                        </div>
                      </div>
                    ) : null}
                    {proof.activity ? (
                      <div className="rounded-xl border border-white/10 bg-black/30 p-4">
                        <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-gray-500">Tutor-session build activity</div>
                        <p className="text-sm text-white">
                          {proof.activity.sessionsCompleted} tutor session{proof.activity.sessionsCompleted === 1 ? "" : "s"} completed
                        </p>
                        {proof.activity.completedModules.length ? (
                          <div className="mt-2 flex flex-wrap gap-2">
                            {proof.activity.completedModules.map((moduleTitle) => (
                              <span key={moduleTitle} className="rounded border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] text-gray-300">
                                {moduleTitle}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </section>
              ) : null}

              <section className="glass rounded-2xl p-6">
                <h2 className="mb-6 flex items-center gap-2 border-b border-white/10 pb-3 text-lg font-[Outfit] text-white">
                  <i className="fa-solid fa-satellite-dish text-cyan-400"></i>
                  Tooling and signals
                </h2>
                <div className="space-y-4 text-sm text-gray-300">
                  <div className="rounded-xl border border-white/10 bg-black/30 p-4">
                    <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-gray-500">Public URL</div>
                    <div className="break-all">{learnerSiteCanonical({ handle: profile.handle, isPublic: profile.published }) ?? `${getSiteUrl()}/u/${profile.handle}`}</div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-black/30 p-4">
                    <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-gray-500">Profile handle</div>
                    <div>@{profile.handle}</div>
                  </div>
                  {!profile.published ? (
                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-amber-400">
                      This is an owner preview. Publish from the dashboard when you are ready to expose the profile publicly.
                    </div>
                  ) : null}
                </div>
              </section>
            </div>

            <div className="space-y-8 lg:col-span-2">
              {!isWarmupPreview && savedToolConfig ? (
                <section id="live-project" aria-label="Live interactive proof project">
                  <InteractiveProofTool
                    templateId={savedToolConfig.templateId}
                    title={savedToolConfig.title}
                    scenarioNote={savedToolConfig.scenarioNote}
                    customSampleCsv={savedToolConfig.customSampleCsv}
                    ownerName={profile.name}
                    ownerRole={legacyRoleLabel}
                    theme="dark"
                  />
                </section>
              ) : null}

              {!isWarmupPreview && legacySandboxApp ? (
                <section id="sandbox-app" className="space-y-3" aria-label="Interactive proof mini-app" data-testid="proof-sandbox-section">
                  <h2 className="text-2xl font-[Outfit] text-white">{legacySandboxApp.title}</h2>
                  <SandboxPreviewFrame app={legacySandboxApp} label={`${profile.name}'s interactive proof mini-app`} />
                </section>
              ) : null}

              {!isWarmupPreview && legacyVerifiedBadges.length > 0 ? (
                <VerifiedBadgesStrip
                  badges={legacyVerifiedBadges}
                  surface="dark"
                  contained={false}
                  showLinkedInAction={false}
                  siteUrl={getSiteUrl()}
                />
              ) : null}

              {!isWarmupPreview && proof.artifacts.length ? (
                <section className="space-y-4">
                  <h2 className="flex items-center gap-3 text-2xl font-[Outfit] text-white">
                    <i className="fa-solid fa-file-shield text-emerald-400"></i>
                    Proof Artifacts
                  </h2>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {proof.artifacts.map((artifact, index) => (
                      <a
                        key={`${artifact.url}-${index}`}
                        href={artifact.url}
                        target="_blank"
                        rel="noreferrer"
                        className="glass block rounded-2xl border border-white/10 bg-white/5 p-5 transition hover:border-emerald-500/40 hover:bg-white/10"
                      >
                        <div className="mb-2 flex items-center justify-between gap-3">
                          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                            {artifact.source === "generated" ? "Generated artifact" : "Submitted proof"}
                          </span>
                          {formatDate(artifact.createdAt) ? (
                            <span className="text-xs text-gray-500">{formatDate(artifact.createdAt)}</span>
                          ) : null}
                        </div>
                        <div className="mb-1 text-base font-medium text-white">{artifact.label}</div>
                        <p className="text-xs text-gray-400">
                          {artifact.projectTitle}
                          <i className="fa-solid fa-arrow-up-right-from-square ml-2 text-[10px] text-gray-500"></i>
                        </p>
                      </a>
                    ))}
                  </div>
                  <p className="text-xs text-gray-500">
                    Every artifact above opens the real output. Artifacts without stored generated content never
                    appear on this page.
                  </p>
                </section>
              ) : null}

              <section className="space-y-8">
                <h2 className="flex items-center gap-3 text-2xl font-[Outfit] text-white">
                  <i className="fa-solid fa-folder-tree text-amber-400"></i>
                  {isWarmupPreview ? "Project pipeline" : "Project Portfolio"}
                </h2>

                {projects.length ? (
                  projects.map((project) => {
                    const projectProofCount = project.artifacts.filter(isPublicArtifact).length;
                    return (
                      <a
                        key={project.id}
                        href={`/u/${profile.handle}/projects/${project.slug}`}
                        className="group relative block overflow-hidden rounded-2xl border border-white/10 bg-white/5 p-6 sm:p-8 transition hover:bg-white/10 hover:border-emerald-500/40 glass"
                      >
                        <div className="pointer-events-none absolute right-0 top-0 h-full w-64 bg-gradient-to-l from-emerald-500/5 to-transparent opacity-0 transition-opacity group-hover:opacity-100"></div>
                        <div className="flex flex-col gap-6 sm:flex-row">
                          <div className="relative h-32 w-full shrink-0 overflow-hidden rounded-xl border border-white/10 bg-black/50 sm:w-48">
                            <div className="absolute inset-0 bg-gradient-to-br from-emerald-900/40 to-teal-900/40 opacity-80 transition duration-500 group-hover:scale-105"></div>
                            <div className="relative flex h-full w-full items-center justify-center">
                              <i className={`fa-solid ${project.state === "building" ? "fa-headset" : project.state === "built" || project.state === "showcased" ? "fa-spider" : "fa-diagram-project"} text-3xl ${project.state === "building" ? "text-amber-400" : "text-emerald-400"}`}></i>
                            </div>
                          </div>

                          <div className="flex flex-1 flex-col justify-center">
                            <div className="mb-2 flex items-start justify-between gap-4">
                              <h3 className="text-xl font-medium text-white transition group-hover:text-emerald-400">{project.title}</h3>
                              <span className={`hidden whitespace-nowrap rounded-full border px-2 py-1 text-[10px] font-bold uppercase tracking-wider sm:block ${stateTone(project.state)}`}>
                                {prettyProjectState(project.state)}
                              </span>
                            </div>
                            <p className="mb-4 line-clamp-3 text-sm text-gray-400">
                              {isWarmupPreview
                                ? "Starter build detected. Public proof cards activate after the first real milestone, artifact, or shipped workflow is recorded."
                                : project.description}
                            </p>
                            <div className="flex flex-wrap gap-2 text-[10px]">
                              {projectModuleTitles.get(project.id) ? (
                                <span className="rounded border border-emerald-500/20 bg-emerald-500/5 px-2 py-0.5 text-emerald-300/90">
                                  Module: {projectModuleTitles.get(project.id)}
                                </span>
                              ) : null}
                              <span className="rounded border border-white/10 bg-white/5 px-2 py-0.5 text-gray-400">{projectProofCount} proof artifact{projectProofCount === 1 ? "" : "s"}</span>
                              <span className="rounded border border-white/10 bg-white/5 px-2 py-0.5 text-gray-400">{project.buildLog.length} build log entr{project.buildLog.length === 1 ? "y" : "ies"}</span>
                            </div>
                          </div>
                        </div>
                      </a>
                    );
                  })
                ) : (
                  <div className="glass rounded-2xl p-6 text-gray-400">
                    No public projects are attached to this profile yet.
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      </main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(personLd).replace(/</g, "\\u003c") }} />
    </>
  );
}
