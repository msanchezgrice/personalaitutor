import { BRAND_NAME } from "@/lib/site";
import {
  VERIFIED_BADGE_STATUS_LABEL,
  type VerifiedSkillBadge,
} from "@/lib/badges/types";

/**
 * Canonical public showcase demo badges.
 *
 * Uses a 100% fictional, non-cohort persona ("Jordan Ellis" on `/u/demo`) so
 * hiring managers and prospective learners can click and verify a live badge
 * immediately without signing in.
 */
export const DEMO_PRIMARY_BADGE_ID = "demo-ai-workflow-ops";

/** Supported short aliases for demo verification links. */
export const DEMO_BADGE_ALIASES: Readonly<Record<string, string>> = {
  "demo-ai-ops": DEMO_PRIMARY_BADGE_ID,
};

const DEMO_BADGE_LIST: readonly VerifiedSkillBadge[] = [
  {
    badgeId: DEMO_PRIMARY_BADGE_ID,
    verificationCode: "MAST-SAMPLE-8869-2B1B",
    skillName: "AI Workflow Operations",
    skillSlug: "ai-workflow-ops",
    learnerName: "Jordan Ellis",
    learnerHandle: "demo",
    profilePath: "/u/demo",
    targetRole: "AI Operations Specialist",
    status: "demo",
    statusLabel: VERIFIED_BADGE_STATUS_LABEL,
    issuerName: BRAND_NAME,
    issuedAt: "2026-12-08T16:00:00.000Z",
    evidence: {
      completedModules: [
        "AI Workflow Triage & Escalation Design",
        "Human-in-the-Loop QA & Runbook Verification",
      ],
      linkedProject: {
        title: "Interactive Ops Triage Analyzer",
        slug: "ops-triage-analyzer",
        href: "/u/demo",
        artifactCount: 3,
      },
      artifactLabels: [
        "Live Ops Triage Workbench",
        "Escalation Runbook Brief (PDF)",
        "Pareto Priority Threshold Spec",
      ],
      evidenceCount: 3,
      summary:
        "Completed guided tutor-session checkpoints and shipped a live Operations Triage Analyzer proof workbench with documented priority weights and escalation handoff rules.",
    },
    isDemo: true,
  },
  {
    badgeId: "demo-policy-audit-automation",
    verificationCode: "MAST-SAMPLE-455B-818F",
    skillName: "Policy & Eligibility Audit Automation",
    skillSlug: "policy-audit-automation",
    learnerName: "Jordan Ellis",
    learnerHandle: "demo",
    profilePath: "/u/demo",
    targetRole: "AI Operations Specialist",
    status: "demo",
    statusLabel: VERIFIED_BADGE_STATUS_LABEL,
    issuerName: BRAND_NAME,
    issuedAt: "2026-12-06T14:30:00.000Z",
    evidence: {
      completedModules: ["Structured Policy Rule Verification"],
      linkedProject: {
        title: "Eligibility & Policy Audit Workbench",
        slug: "workflow-audit-checker",
        href: "/u/demo",
        artifactCount: 2,
      },
      artifactLabels: [
        "Live Eligibility Audit Checker",
        "Audit Trail Decision Rubric",
      ],
      evidenceCount: 2,
      summary:
        "Completed structured policy-checking module milestones and published a working eligibility workbench with transparent pass, flag, and override audit trails.",
    },
    isDemo: true,
  },
  {
    badgeId: "demo-risk-triage-qa",
    verificationCode: "MAST-SAMPLE-C6F6-F163",
    skillName: "Human-in-the-Loop Risk QA",
    skillSlug: "risk-triage-qa",
    learnerName: "Jordan Ellis",
    learnerHandle: "demo",
    profilePath: "/u/demo",
    targetRole: "AI Operations Specialist",
    status: "demo",
    statusLabel: VERIFIED_BADGE_STATUS_LABEL,
    issuerName: BRAND_NAME,
    issuedAt: "2026-12-04T18:15:00.000Z",
    evidence: {
      completedModules: ["Threshold Tuning & False-Positive Audits"],
      linkedProject: {
        title: "Flagged-Case Risk Review Auditor",
        slug: "risk-review-auditor",
        href: "/u/demo",
        artifactCount: 2,
      },
      artifactLabels: [
        "Risk Threshold Simulator",
        "Queue Escalation QA Log",
      ],
      evidenceCount: 2,
      summary:
        "Completed precision/recall review checkpoints and documented human-override criteria across flagged operational cases.",
    },
    isDemo: true,
  },
];

const DEMO_BADGE_MAP = new Map<string, VerifiedSkillBadge>(
  DEMO_BADGE_LIST.map((badge) => [badge.badgeId, badge]),
);

function cloneBadge(badge: VerifiedSkillBadge): VerifiedSkillBadge {
  return {
    ...badge,
    evidence: {
      ...badge.evidence,
      completedModules: [...badge.evidence.completedModules],
      artifactLabels: [...badge.evidence.artifactLabels],
      linkedProject: badge.evidence.linkedProject ? { ...badge.evidence.linkedProject } : null,
    },
  };
}

/** Returns all public showcase demo badges (useful for `/u/demo`). */
export function getDemoBadges(): VerifiedSkillBadge[] {
  return DEMO_BADGE_LIST.map(cloneBadge);
}

/** Resolves a demo badge ID (or supported alias like `demo-ai-ops`), or null. */
export function getDemoBadgeById(rawBadgeId: string): VerifiedSkillBadge | null {
  const normalized = rawBadgeId.trim().toLowerCase();
  const canonicalId = DEMO_BADGE_ALIASES[normalized] ?? normalized;
  const found = DEMO_BADGE_MAP.get(canonicalId);
  return found ? cloneBadge(found) : null;
}
