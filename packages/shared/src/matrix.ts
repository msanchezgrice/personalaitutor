import type { CareerPath, ModuleTrack } from "./types";
import { getCurriculumTrack, trackModuleTitles, canonicalModuleTitle } from "./curriculum";

/** Course rebuild (2026-12-08): modules, tools and core skill come from the curriculum. */
function fromCurriculum(id: string) {
  const track = getCurriculumTrack(id);
  if (!track) throw new Error(`Missing curriculum track for ${id}`);
  return { coreSkillDomain: track.coreSkillDomain, modules: trackModuleTitles(id), tools: track.tools };
}

export const CAREER_PATHS: CareerPath[] = [
  {
    id: "product-management",
    name: "Product Management",
    ...fromCurriculum("product-management"),
    roles: ["Product Manager", "Product Lead", "Growth PM"],
  },
  {
    id: "marketing-seo",
    name: "Marketing & SEO",
    ...fromCurriculum("marketing-seo"),
    roles: ["Marketing Lead", "SEO Manager", "Content Strategist"],
  },
  {
    id: "branding-design",
    name: "Branding & Design",
    ...fromCurriculum("branding-design"),
    roles: ["Brand Designer", "Creative Director", "Visual Designer"],
  },
  {
    id: "quality-assurance",
    name: "Quality Assurance",
    ...fromCurriculum("quality-assurance"),
    roles: ["QA Engineer", "Test Automation Engineer", "Quality Lead"],
  },
  {
    id: "sales-revops",
    name: "Sales / RevOps",
    ...fromCurriculum("sales-revops"),
    roles: ["RevOps Manager", "Sales Manager", "Outbound Lead"],
  },
  {
    id: "customer-support",
    name: "Customer Support",
    ...fromCurriculum("customer-support"),
    roles: ["Support Lead", "Customer Success Manager", "Support Operations"],
  },
  {
    id: "operations",
    name: "Operations (Ops)",
    ...fromCurriculum("operations"),
    roles: ["Operations Manager", "BizOps Lead", "Process Analyst"],
  },
  {
    id: "human-resources",
    name: "Human Resources",
    ...fromCurriculum("human-resources"),
    roles: ["HR Manager", "People Ops Lead", "Talent Partner"],
  },
  {
    id: "software-engineering",
    name: "Software Engineering",
    ...fromCurriculum("software-engineering"),
    roles: ["Software Engineer", "Tech Lead", "Full-Stack Engineer"],
  },
];

export const MODULE_TRACKS: ModuleTrack[] = CAREER_PATHS.flatMap((path) =>
  path.modules.map((module, index) => ({
    id: `${path.id}-${index + 1}`,
    careerPathId: path.id,
    title: module,
    summary: `${module} module for ${path.name}`,
  })),
);

export function getCareerPath(id: string) {
  return CAREER_PATHS.find((entry) => entry.id === id) ?? null;
}

export function getOnboardingCareerOptions() {
  return CAREER_PATHS.map((path) => ({
    id: path.id,
    label: path.name,
    description: path.coreSkillDomain,
  }));
}

function uniqueValues(values: string[]) {
  return Array.from(new Set(values)).sort((a, b) => a.localeCompare(b));
}

export function getEmployerFilterFacets() {
  const modules = uniqueValues(CAREER_PATHS.flatMap((path) => path.modules));
  return {
    careerPaths: CAREER_PATHS.map((path) => ({ id: path.id, name: path.name })),
    roles: uniqueValues(CAREER_PATHS.flatMap((path) => path.roles)),
    modules,
    skills: modules,
    tools: uniqueValues(CAREER_PATHS.flatMap((path) => path.tools)),
    skillDomains: uniqueValues(CAREER_PATHS.map((path) => path.coreSkillDomain)),
  };
}

export function getModuleTracksForCareerPath(careerPathId: string) {
  return MODULE_TRACKS.filter((track) => track.careerPathId === careerPathId);
}

/**
 * Order module tracks by the learner's 30-day-plan module sequence (spine
 * phase 2). Tracks named by the plan come first, in plan order; the rest keep
 * catalog order. An empty/unknown plan leaves the catalog order untouched, so
 * users without a plan see exactly the pre-spine sequence. Never mutates.
 */
export function orderModuleTracksByPlan<T extends { title: string }>(
  tracks: T[],
  planModuleTitles: Array<string | null | undefined>,
): T[] {
  const rank = new Map<string, number>();
  for (const title of planModuleTitles) {
    // Plans written before the course rebuild use old module titles.
    const key = (title ? canonicalModuleTitle(title) : "").trim().toLowerCase();
    if (key && !rank.has(key)) rank.set(key, rank.size);
  }
  if (!rank.size) return [...tracks];

  return [...tracks].sort((a, b) => {
    const rankA = rank.get(a.title.trim().toLowerCase());
    const rankB = rank.get(b.title.trim().toLowerCase());
    if (rankA !== undefined && rankB !== undefined) return rankA - rankB;
    if (rankA !== undefined) return -1;
    if (rankB !== undefined) return 1;
    return 0; // stable sort keeps catalog order for the rest
  });
}

/**
 * "AI Builder" was the legacy default persona written into `headline` at
 * profile creation. It is an internal string, not something the user chose —
 * UX audit F7 (2026-07-07): never show it. Treat it as "no headline".
 */
export const LEGACY_PERSONA_HEADLINE = "AI Builder";

export function isLegacyPersonaHeadline(headline: string | null | undefined) {
  return (headline ?? "").trim().toLowerCase() === LEGACY_PERSONA_HEADLINE.toLowerCase();
}

/**
 * User-facing role label: the learner's real headline when they set one,
 * otherwise their career-path name (e.g. "Product Management"), never the
 * legacy "AI Builder" persona string.
 */
export function resolveLearnerRoleLabel(input: {
  headline?: string | null;
  careerPathId?: string | null;
}): string {
  const headline = input.headline?.trim();
  if (headline && !isLegacyPersonaHeadline(headline)) return headline;
  const careerPath = input.careerPathId ? getCareerPath(input.careerPathId) : null;
  return careerPath?.name ?? "Learner";
}
