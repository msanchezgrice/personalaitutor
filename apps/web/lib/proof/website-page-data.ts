import "server-only";
import { resolveLearnerRoleLabel, type Project, type ProofSite, type UserProfile } from "@aitutor/shared";
import type { ProofSitePageData, ProofSitePageWebsite } from "@/components/proof/site-page";
import { collectPublicArtifacts } from "@/lib/public-profile-proof";
import type { ProofWebsiteConfig } from "@/lib/proof/website-config";

/**
 * Shared assembly for the proof page data, used by the public page
 * (/u/{handle}) and the Website Builder preview in /dashboard/proof so both
 * render exactly the same thing.
 */

function safeHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function safeArtifactHref(url: string): string | null {
  if (url.startsWith("/") && !url.startsWith("//")) return url;
  return safeHttpUrl(url);
}

/** "Things I built": real projects that have at least one public artifact, artifacts as links. */
export function builtItemsFor(handle: string, projects: Project[]): ProofSitePageData["built"] {
  const artifacts = collectPublicArtifacts(projects);
  const items: ProofSitePageData["built"] = [];
  for (const project of projects) {
    const links = artifacts.filter((artifact) => artifact.projectSlug === project.slug);
    if (!links.length) continue;
    items.push({
      title: project.title,
      description: project.description,
      href: `/u/${handle}/projects/${project.slug}`,
      steps: links.map((artifact) => ({ label: artifact.label, href: safeArtifactHref(artifact.url) })),
    });
  }
  return items;
}

/**
 * Page data for a learner. With a proof site the copy comes from it; without
 * one (a learner who designed their website before drafting the site) it
 * falls back to the profile's own name, role and bio. Website overrides
 * (target title, story) win when set.
 */
export function buildProofPageData(input: {
  profile: UserProfile;
  site: ProofSite | null;
  projects: Project[];
  website?: ProofWebsiteConfig | null;
  /** Fallback title when there is no proof site (career-map title or role label). */
  fallbackTitle?: string | null;
}): ProofSitePageData {
  const { profile, site, projects, website } = input;
  const baseTitle = site?.newTitle || input.fallbackTitle || resolveLearnerRoleLabel({ headline: profile.headline, careerPathId: profile.careerPathId }) || "AI-era professional";
  return {
    handle: profile.handle,
    name: profile.name,
    newTitle: website?.targetTitle || baseTitle,
    previousRole: site?.previousRole ?? null,
    tagline: site?.tagline ?? "",
    bio: website?.story || (site ? site.bio : profile.bio || ""),
    translations: site?.translations ?? [],
    contactEmail: site?.contactEmail ?? null,
    linkedinUrl: safeHttpUrl(site?.linkedinUrl ?? undefined),
    built: builtItemsFor(profile.handle, projects),
  };
}

export function websiteRenderProps(config: ProofWebsiteConfig): ProofSitePageWebsite {
  return {
    theme: config.theme,
    heroHeadline: config.heroHeadline,
    caseStudies: config.caseStudies,
    showTranslations: config.sections.translations,
  };
}
