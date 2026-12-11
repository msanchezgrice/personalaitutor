import "server-only";

import {
  resolveLearnerRoleLabel,
  type Project,
  type UserProfile,
} from "@aitutor/shared";
import {
  collectPublicArtifacts,
  gatePublicSkills,
  type PublicProfileProof,
} from "@/lib/public-profile-proof";
import { getProofSite } from "@/lib/proof/site-store";
import {
  countTutorSessionMilestones,
  listCompletedTutorSessionModuleTitles,
  type TutorSessionMilestones,
} from "@/lib/tutor-session";
import {
  runtimeFindUserByHandle,
  runtimeListProjectsByUser,
} from "@/lib/runtime";
import { BRAND_NAME } from "@/lib/site";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { getDemoBadgeById, getDemoBadges } from "@/lib/badges/demo-badges";
import {
  buildLearnerBadgeId,
  normalizeBadgeIdInput,
  parseLearnerBadgeId,
  slugifySkillName,
  VERIFIED_BADGE_STATUS_LABEL,
  type VerifiedSkillBadge,
} from "@/lib/badges/types";
import { computeBadgeVerificationCode } from "@/lib/badges/verification-code";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isSupabaseMode(): boolean {
  const explicit = process.env.PERSISTENCE_MODE?.toLowerCase();
  if (explicit === "memory") return false;
  if (explicit === "supabase") return true;
  return Boolean(
    (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY),
  );
}

/**
 * Anchors the displayed issue date to an immutable earliest qualifying
 * timestamp (the oldest verified proof artifact on the linked project or
 * profile, falling back to `profile.createdAt` — never mutable `updatedAt` or
 * the newest artifact). Combined with the timestamp-independent HMAC in
 * `verification-code.ts`, adding new artifacts later never mutates an already
 * shared badge date or verification code.
 */
function deriveStableBadgeIssuedAt(
  artifactDates: string[],
  profile: UserProfile,
): string {
  const validDates = artifactDates
    .filter((value) => Boolean(value) && !Number.isNaN(Date.parse(value)))
    .sort((a, b) => Date.parse(a) - Date.parse(b));

  if (validDates.length > 0) {
    return validDates[0];
  }
  if (profile.createdAt && !Number.isNaN(Date.parse(profile.createdAt))) {
    return profile.createdAt;
  }
  return "2026-12-01T00:00:00.000Z";
}

function pickLinkedProject(
  handle: string,
  projects: Project[],
  skillName: string,
): VerifiedSkillBadge["evidence"]["linkedProject"] {
  const publicArtifacts = collectPublicArtifacts(projects);
  if (!publicArtifacts.length) return null;

  const skillTokens = skillName
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 3);

  let bestProject: Project | null = null;
  let bestScore = -1;

  for (const project of projects) {
    const projectArtifacts = publicArtifacts.filter(
      (artifact) => artifact.projectSlug === project.slug,
    );
    if (!projectArtifacts.length) continue;

    const haystack = `${project.title} ${project.description}`.toLowerCase();
    const overlap = skillTokens.reduce(
      (acc, token) => acc + (haystack.includes(token) ? 1 : 0),
      0,
    );
    const score = overlap * 10 + projectArtifacts.length;
    if (score > bestScore) {
      bestScore = score;
      bestProject = project;
    }
  }

  if (!bestProject) return null;
  const artifactCount = publicArtifacts.filter(
    (artifact) => artifact.projectSlug === bestProject!.slug,
  ).length;

  return {
    title: bestProject.title,
    slug: bestProject.slug,
    href: `/u/${encodeURIComponent(handle)}/projects/${encodeURIComponent(bestProject.slug)}`,
    artifactCount,
  };
}

function buildEvidenceSummary(input: {
  skillName: string;
  completedModules: string[];
  linkedProject: VerifiedSkillBadge["evidence"]["linkedProject"];
}): string {
  const parts: string[] = [];
  if (input.completedModules.length > 0) {
    const primaryModule = input.completedModules[0];
    const extraCount = input.completedModules.length - 1;
    parts.push(
      extraCount > 0
        ? `Verified against completed tutor-session checkpoints on this profile (including "${primaryModule}" and ${extraCount} additional completed module${extraCount === 1 ? "" : "s"})`
        : `Verified against completed tutor-session checkpoints for "${primaryModule}"`,
    );
  } else {
    parts.push(
      `Verified against completed guided tutor checkpoints for ${input.skillName}`,
    );
  }

  if (input.linkedProject) {
    parts.push(
      `alongside linked profile proof project "${input.linkedProject.title}" (${input.linkedProject.artifactCount} inspectable artifact${input.linkedProject.artifactCount === 1 ? "" : "s"}).`,
    );
  } else {
    parts.push("alongside inspectable proof work published on this learner's profile.");
  }

  return parts.join(" ");
}

/**
 * Pure assembly of publicly verifiable skill badges from already-loaded
 * learner profile, projects, and re-gated proof state.
 * Only skills with `status === "verified"` after verification-gating are included.
 */
export function buildVerifiedBadgesForLearner(input: {
  profile: UserProfile;
  projects: Project[];
  proof: PublicProfileProof;
  targetRole?: string | null;
}): VerifiedSkillBadge[] {
  const verifiedSkills = input.proof.skills.filter(
    (entry) => entry.status === "verified",
  );
  if (!verifiedSkills.length) return [];

  // Never profile.headline (it can hold the old job title): the career-path label is the fallback.
  const targetRole =
    input.targetRole?.trim() ||
    resolveLearnerRoleLabel({
      careerPathId: input.profile.careerPathId,
    });

  const completedModules = input.proof.activity?.completedModules ?? [];
  const allPublicArtifactDates = input.proof.artifacts.map((artifact) => artifact.createdAt);

  return verifiedSkills.map((entry) => {
    const skillSlug = slugifySkillName(entry.skill);
    const badgeId = buildLearnerBadgeId(input.profile.handle, entry.skill);
    const linkedProject = pickLinkedProject(
      input.profile.handle,
      input.projects,
      entry.skill,
    );

    // Scope artifact labels to the linked project when available so we do not
    // overclaim unrelated profile artifacts as belonging solely to this skill.
    const scopedArtifacts = linkedProject
      ? input.proof.artifacts.filter(
          (artifact) => artifact.projectSlug === linkedProject.slug,
        )
      : input.proof.artifacts;

    const artifactLabels = scopedArtifacts
      .slice(0, 4)
      .map((artifact) => artifact.label);

    const evidenceCount =
      entry.evidenceCount > 0
        ? entry.evidenceCount
        : Math.max(linkedProject?.artifactCount ?? 0, 1);

    const issuedAt = deriveStableBadgeIssuedAt(
      scopedArtifacts.length > 0
        ? scopedArtifacts.map((artifact) => artifact.createdAt)
        : allPublicArtifactDates,
      input.profile,
    );

    const verificationCode = computeBadgeVerificationCode({
      subjectId: input.profile.id,
      learnerHandle: input.profile.handle,
      skillSlug,
      isDemo: false,
    });

    return {
      badgeId,
      verificationCode,
      skillName: entry.skill,
      skillSlug,
      learnerName: input.profile.name,
      learnerHandle: input.profile.handle,
      profilePath: `/u/${encodeURIComponent(input.profile.handle)}`,
      targetRole,
      status: "verified",
      statusLabel: VERIFIED_BADGE_STATUS_LABEL,
      issuerName: BRAND_NAME,
      issuedAt,
      evidence: {
        completedModules: completedModules.slice(0, 4),
        linkedProject,
        artifactLabels,
        evidenceCount,
        summary: buildEvidenceSummary({
          skillName: entry.skill,
          completedModules,
          linkedProject,
        }),
      },
      isDemo: false,
    };
  });
}

/**
 * Loads all verified skill badges for a learner profile. Reuses pre-assembled
 * `proof` if provided to avoid redundant database reads.
 */
export async function listVerifiedBadgesForLearner(input: {
  profile: UserProfile;
  projects: Project[];
  proof?: PublicProfileProof;
  targetRole?: string | null;
}): Promise<VerifiedSkillBadge[]> {
  if (!input.proof) {
    // Re-gating only preserves or downgrades skills; without a verified skill
    // row on the profile, no verified badge can be produced.
    const hasVerifiedCandidate = (input.profile.skills ?? []).some((entry) => entry.status === "verified");
    if (!hasVerifiedCandidate) return [];
  }

  const [proof, proofSite] = await Promise.all([
    input.proof
      ? Promise.resolve(input.proof)
      : (async (): Promise<PublicProfileProof> => {
          const [completedModules, milestones] = await Promise.all([
            listCompletedTutorSessionModuleTitles(input.profile.id).catch(() => [] as string[]),
            countTutorSessionMilestones(input.profile.id).catch(
              () => ({ started: 0, completed: 0, firstCompletedAt: null }) as TutorSessionMilestones,
            ),
          ]);
          const allArtifacts = input.projects.flatMap((project) => project.artifacts);
          const skills = gatePublicSkills(input.profile.skills, {
            artifacts: allArtifacts,
            checklistComplete: milestones.completed > 0,
          });
          return {
            readiness: null,
            plan: null,
            skills,
            artifacts: collectPublicArtifacts(input.projects),
            activity:
              milestones.completed > 0
                ? {
                    sessionsStarted: milestones.started,
                    sessionsCompleted: milestones.completed,
                    completedModules,
                  }
                : null,
            streak: null,
            level: null,
          };
        })(),
    input.targetRole !== undefined
      ? Promise.resolve(null)
      : getProofSite(input.profile.id).catch(() => null),
  ]);

  const targetRole = input.targetRole ?? proofSite?.newTitle ?? null;

  return buildVerifiedBadgesForLearner({
    profile: input.profile,
    projects: input.projects,
    proof,
    targetRole,
  });
}

/**
 * Loads public verified skill badges for a handle (suitable for `/u/[handle]`).
 * Returns the public showcase demo badges for `/u/demo` when no published DB
 * user owns that handle. Never exposes unpublished profiles.
 */
export async function listVerifiedBadgesByHandle(
  rawHandle: string,
): Promise<VerifiedSkillBadge[]> {
  const handle = rawHandle.trim().toLowerCase();
  if (!handle) return [];

  const profile = await runtimeFindUserByHandle(handle);
  if (!profile || !profile.published) {
    if (handle === "demo") {
      return getDemoBadges();
    }
    return [];
  }

  const projects = await runtimeListProjectsByUser(profile.id);
  return listVerifiedBadgesForLearner({ profile, projects });
}

async function resolveByEvidenceRowUuid(
  evidenceUuid: string,
): Promise<VerifiedSkillBadge | null> {
  if (!isSupabaseMode()) return null;
  try {
    const supabase = getSupabaseAdminClient();
    const { data: row, error } = await supabase
      .from("user_skill_evidence")
      .select("learner_profile_id,skill_name,status")
      .eq("id", evidenceUuid)
      .maybeSingle();

    if (error || !row || row.status !== "verified") return null;

    const { data: learner, error: learnerError } = await supabase
      .from("learner_profiles")
      .select("handle,published")
      .eq("id", row.learner_profile_id)
      .maybeSingle();

    if (learnerError || !learner || !learner.published || !learner.handle) {
      return null;
    }

    const badges = await listVerifiedBadgesByHandle(String(learner.handle));
    const targetSlug = slugifySkillName(String(row.skill_name));
    return badges.find((badge) => badge.skillSlug === targetSlug) ?? null;
  } catch (error) {
    console.warn(
      "[verified-badges] uuid lookup failed",
      error instanceof Error ? error.message : "unknown",
    );
    return null;
  }
}

/**
 * Resolves any public badge identifier (`/verify/[badgeId]` or `/api/badges/[badgeId]`):
 * 1. Public showcase demo badges (`demo-ai-workflow-ops`, alias `demo-ai-ops`, etc.)
 * 2. Real learner badges by `{handle}--{skill-slug}` (published + re-gated only)
 * 3. Real learner badges by `user_skill_evidence.id` UUID in Supabase mode
 */
export async function resolveVerifiedBadge(
  rawBadgeId: string,
): Promise<VerifiedSkillBadge | null> {
  const normalized = normalizeBadgeIdInput(rawBadgeId);
  if (!normalized) return null;

  const demoBadge = getDemoBadgeById(normalized);
  if (demoBadge) return demoBadge;

  const parsed = parseLearnerBadgeId(normalized);
  if (parsed) {
    if (parsed.handle === "demo") {
      const demoMatch = getDemoBadges().find(
        (badge) => badge.skillSlug === parsed.skillSlug,
      );
      if (demoMatch) return demoMatch;
    }

    const badges = await listVerifiedBadgesByHandle(parsed.handle);
    return badges.find((badge) => badge.skillSlug === parsed.skillSlug) ?? null;
  }

  if (UUID_PATTERN.test(normalized)) {
    return resolveByEvidenceRowUuid(normalized);
  }

  return null;
}
