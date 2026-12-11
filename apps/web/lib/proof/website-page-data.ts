import "server-only";
import {
  type CareerMap,
  type Project,
  type ProofSite,
  type UserProfile,
} from "@aitutor/shared";
import { careerMapPrimaryTitle } from "@/components/career-map/role-titles";
import { cleanToolNames, type ProofPageFact, type ProofSitePageData, type ProofSitePageWebsite } from "@/components/proof/site-page";
import { collectPublicArtifacts, type PublicProfileProof } from "@/lib/public-profile-proof";
import type { ProofWebsiteConfig } from "@/lib/proof/website-config";

/**
 * Shared assembly for the proof page data, used by the public page
 * (/u/{handle}) for every real learner (with or without a proof site) and by
 * the Website Builder preview in /dashboard/proof, so both render the same
 * thing.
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

function shortDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

/** Planned, idea and archived projects are never portfolio, even with a stray artifact. */
const NOT_BUILT_STATES = new Set<string>(["idea", "planned", "archived"]);

/**
 * "Things I built": real projects that are past planning and have at least
 * one public artifact a stranger can open. Each opens its project page; the
 * artifacts are listed as links in the meta line.
 */
export function builtItemsFor(
  handle: string,
  projects: Project[],
  moduleTitles?: ReadonlyMap<string, string>,
): ProofSitePageData["built"] {
  const artifacts = collectPublicArtifacts(projects);
  const items: ProofSitePageData["built"] = [];
  for (const project of projects) {
    if (NOT_BUILT_STATES.has(project.state)) continue;
    const links = artifacts.filter((artifact) => artifact.projectSlug === project.slug);
    if (!links.length) continue;
    const checked = shortDate(links[0]?.createdAt);
    // The module a project ran comes from its tutor-session snapshot; missing session = no module, never guessed.
    const moduleTitle = moduleTitles?.get(project.id);
    const meta = [moduleTitle ? `Module: ${moduleTitle}` : null, checked ? `Checked ${checked}` : null].filter(Boolean).join(" · ");
    items.push({
      title: project.title,
      description: project.description,
      href: `/u/${handle}/projects/${project.slug}`,
      meta: meta || undefined,
      steps: links.map((artifact) => ({ label: artifact.label, href: safeArtifactHref(artifact.url) })),
    });
  }
  return items;
}

/**
 * Projects that are not portfolio yet (planned, ideas, or nothing to open):
 * one plain "Working on next" line. The auto-created starter scaffold is left
 * out entirely.
 */
export function workingOnNextFor(projects: Project[]): string[] {
  const builtSlugs = new Set(collectPublicArtifacts(projects).map((artifact) => artifact.projectSlug));
  return projects
    .filter((project) => project.state !== "archived" && project.slug !== "starter-build")
    .filter((project) => NOT_BUILT_STATES.has(project.state) || !builtSlugs.has(project.slug))
    .map((project) => project.title.trim())
    .filter(Boolean)
    .slice(0, 4);
}

/** The posted title on the learner's Career Map (retired ids resolve through the shared helper), or null. */
export function careerMapPostedTitle(map: CareerMap | null | undefined): string | null {
  if (!map?.primary) return null;
  return careerMapPrimaryTitle(map);
}

/**
 * The title a learner's public pages may show: one they chose for public
 * display (a website design's target title, then their proof site's new
 * title), else the posted title on their Career Map. Never `profile.headline`:
 * the legacy onboarding intake fills it with the person's current job title,
 * which no public surface may print. With none of these, no title (""),
 * rather than the old one.
 */
export function publicLearnerTitle(input: {
  website?: { targetTitle?: string | null } | null;
  site?: { newTitle?: string | null } | null;
  map?: CareerMap | null;
}): string {
  return input.website?.targetTitle?.trim() || input.site?.newTitle?.trim() || careerMapPostedTitle(input.map)?.trim() || "";
}

/**
 * Page data for a learner. With a proof site the copy comes from it; without
 * one it comes from the profile, with the title from the Career Map. Website
 * overrides (target title, story) win when set. `proof` adds the checked
 * skills, the assessment score and the last build date; nothing is shown as
 * zero.
 */
export function buildProofPageData(input: {
  profile: UserProfile;
  site: ProofSite | null;
  projects: Project[];
  website?: ProofWebsiteConfig | null;
  /**
   * Fallback title when there is no proof site and no map. Private surfaces
   * only (the owner's dashboard preview): public pages never pass one.
   */
  fallbackTitle?: string | null;
  proof?: PublicProfileProof | null;
  map?: CareerMap | null;
  /** Project id -> tutor module title, for the "Module:" note on built work. */
  moduleTitles?: ReadonlyMap<string, string>;
}): ProofSitePageData {
  const { profile, site, projects, website, proof, map } = input;
  // Never profile.headline: it can hold the person's old job title (see publicLearnerTitle).
  const newTitle = publicLearnerTitle({ website, site, map }) || input.fallbackTitle?.trim() || "";

  // Facts a stranger can check. No "before -> now" title pair: that mapping is the learner's private cheat sheet.
  const facts: ProofPageFact[] = [];
  const checkedSkills = (proof?.skills ?? []).filter((skill) => skill.status === "verified").length;
  if (checkedSkills > 0) facts.push({ label: "Skills checked", value: String(checkedSkills) });
  if (proof?.readiness && Number.isFinite(proof.readiness.score) && proof.readiness.score > 0) {
    facts.push({ label: "AI skills assessment", value: `${proof.readiness.score} of 100` });
  }
  const lastBuild = shortDate(collectPublicArtifacts(projects)[0]?.createdAt);
  if (lastBuild) facts.push({ label: "Last build", value: lastBuild });

  const social = profile.socialLinks ?? {};
  const links = [
    { label: "Website", href: safeHttpUrl(social.website) },
    { label: "GitHub", href: safeHttpUrl(social.github) },
    { label: "X", href: safeHttpUrl(social.x) },
  ].filter((link): link is { label: string; href: string } => Boolean(link.href));

  return {
    handle: profile.handle,
    name: profile.name,
    newTitle,
    tagline: site?.tagline ?? "",
    bio: website?.story || (site ? site.bio : profile.bio || ""),
    translations: site?.translations ?? [],
    contactEmail: site?.contactEmail ?? null,
    linkedinUrl: safeHttpUrl(site ? (site.linkedinUrl ?? undefined) : social.linkedin),
    built: builtItemsFor(profile.handle, projects, input.moduleTitles),
    facts,
    skills: (proof?.skills ?? []).map((skill) => ({ name: skill.skill, status: skill.status === "verified" ? ("checked" as const) : ("built" as const) })),
    links,
    tools: cleanToolNames(profile.tools),
    workingOnNext: workingOnNextFor(projects),
  };
}

export function websiteRenderProps(config: ProofWebsiteConfig): ProofSitePageWebsite {
  return {
    theme: config.theme,
    style: config.style,
    accent: config.accent,
    heroHeadline: config.heroHeadline,
    ...(config.coverImage ? { coverImage: config.coverImage } : {}),
    caseStudies: config.caseStudies,
  };
}
