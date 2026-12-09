import { NextRequest } from "next/server";
import { z } from "zod";
import { getAuthSeed } from "@/lib/auth";
import { jsonError, jsonOk, runtimeGetBillingAccessState } from "@/lib/runtime";
import {
  appendAssessmentReport,
  captureAssessmentEmail,
  findAnonymousAssessmentByToken,
  getLatestAssessmentReport,
  linkAnonymousAssessmentsToProfile,
  submitAnonymousAssessment,
} from "@/lib/anonymous-assessment";
import {
  computeDeterministicAssessmentScore,
  generateAssessmentReport,
} from "@/lib/assessment-report";
import {
  ANONYMOUS_RATE_LIMIT_MAX_PER_IP,
  consumeDurableRateLimit,
  consumeRateLimit,
  extractClientIp,
  rateLimitedResponse,
} from "../_rate-limit";

const goalEnum = z.enum([
  "build_business",
  "upskill_current_job",
  "find_new_role",
  "showcase_for_job",
  "learn_foundations",
  "ship_ai_projects",
]);

const schema = z.object({
  sessionToken: z.string().min(20).max(200),
  careerPathId: z.string().min(1).max(80),
  careerCategoryLabel: z.string().min(1).max(120).optional().nullable(),
  jobTitle: z.string().min(1).max(160).optional().nullable(),
  yearsExperience: z.enum(["0-1", "1-3", "3-5", "5-10", "10+"]).optional().nullable(),
  companySize: z.enum(["startup", "small", "medium", "large"]).optional().nullable(),
  situation: z.enum(["employed", "unemployed", "student", "founder", "freelancer", "career_switcher"]),
  goals: z.array(goalEnum).min(1),
  aiComfort: z.number().int().min(1).max(5).optional().nullable(),
  linkedinUrl: z.string().url().max(500).optional().nullable(),
  resumeText: z.string().max(20000).optional().nullable(),
  answers: z
    .array(z.object({ questionId: z.string().min(1).max(80), value: z.number().min(0).max(5) }))
    .min(1)
    .max(12),
});

export async function POST(req: NextRequest) {
  try {
    const ip = extractClientIp(req);
    const parsed = schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      const invalidLimit = consumeRateLimit({
        scope: "assessment-submit-invalid",
        keys: [{ label: "ip", value: ip, max: ANONYMOUS_RATE_LIMIT_MAX_PER_IP }],
      });
      if (!invalidLimit.ok) {
        return rateLimitedResponse("Too many requests. Please wait a few minutes and try again.", invalidLimit.retryAfterSeconds);
      }
      return jsonError("INVALID_BODY", "Invalid assessment submission", 400, { issues: parsed.error.issues });
    }
    const payload = parsed.data;

    const limit = await consumeDurableRateLimit({
      scope: "assessment-submit",
      ip,
      maxPerIpBurst: ANONYMOUS_RATE_LIMIT_MAX_PER_IP,
      extraKeys: [{ label: "session", value: payload.sessionToken, max: 3 }],
    });
    if (!limit.ok) {
      return rateLimitedResponse(
        "Too many assessment submissions. Please wait a few minutes before retrying.",
        limit.retryAfterSeconds,
      );
    }

    const existing = await findAnonymousAssessmentByToken(payload.sessionToken);
    if (!existing) {
      return jsonError("SESSION_NOT_FOUND", "Assessment session not found", 404, {
        recoveryAction: "Restart the assessment",
      });
    }

    // Prevent LLM replay abuse on an already-scored anonymous assessment session.
    if (existing.submittedAt) {
      const cachedReport = await getLatestAssessmentReport(existing.id);
      if (cachedReport) {
        return jsonOk({
          assessment: {
            id: existing.id,
            status: existing.status,
            submittedAt: existing.submittedAt,
          },
          score: cachedReport.readinessScore,
          report: cachedReport.report,
          reportId: cachedReport.id,
          reportPath: `/assessment/report/${encodeURIComponent(existing.sessionToken)}`,
          reused: true,
        });
      }
    }

    const submitted = await submitAnonymousAssessment({
      sessionToken: payload.sessionToken,
      careerPathId: payload.careerPathId,
      careerCategoryLabel: payload.careerCategoryLabel,
      jobTitle: payload.jobTitle,
      yearsExperience: payload.yearsExperience,
      companySize: payload.companySize,
      situation: payload.situation,
      goals: payload.goals,
      aiComfort: payload.aiComfort,
      linkedinUrl: payload.linkedinUrl,
      resumeText: payload.resumeText,
      answers: payload.answers,
    });
    if (!submitted) {
      return jsonError("ASSESSMENT_SUBMIT_FAILED", "Unable to save assessment answers", 409, {
        recoveryAction: "Retry in a few seconds",
      });
    }

    const deterministicScore = computeDeterministicAssessmentScore(payload.answers);

    // HARD FAILURE contract: a failed LLM generation fails loudly.
    // There is intentionally no fallback to rule-based report text.
    let generated;
    try {
      generated = await generateAssessmentReport({
        role: {
          careerPathId: submitted.careerPathId,
          careerCategoryLabel: submitted.careerCategoryLabel,
          jobTitle: submitted.jobTitle,
          yearsExperience: submitted.yearsExperience,
          companySize: submitted.companySize,
          situation: submitted.situation,
        },
        goals: submitted.goals,
        aiComfort: submitted.aiComfort,
        answers: submitted.answers,
        linkedinUrl: submitted.linkedinUrl,
        resumeText: submitted.resumeText,
        deterministicScore,
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : "UNKNOWN";
      const code = reason.startsWith("OPENAI_CONFIG_MISSING") ? "OPENAI_CONFIG_MISSING" : "ASSESSMENT_REPORT_FAILED";
      return jsonError(code, "Unable to generate your report right now", 502, {
        reason: reason.slice(0, 300),
        recoveryAction: "Retry the analysis in a minute",
      });
    }

    // Signed-in retake: attach the report to the account directly — the
    // finale skips email capture for authenticated users, so the email-match
    // linking that normally runs on dashboard load must happen here instead.
    // Failure is non-fatal: the report is still generated and returned, and
    // dashboard-load linking will heal the association once the email is set.
    let linkedLearnerProfileId = submitted.learnerProfileId ?? null;
    try {
      const seed = await getAuthSeed(req).catch(() => null);
      if (seed?.userId && seed.email) {
        await captureAssessmentEmail({
          sessionToken: payload.sessionToken,
          email: seed.email,
        });
        const billing = await runtimeGetBillingAccessState({
          userId: seed.userId,
          seed: {
            name: seed.name,
            email: seed.email,
            avatarUrl: seed.avatarUrl ?? null,
            handleBase: seed.handleBase,
          },
        });
        if (billing.profile?.id) {
          await linkAnonymousAssessmentsToProfile({
            learnerProfileId: billing.profile.id,
            email: seed.email,
          });
          linkedLearnerProfileId = billing.profile.id;
        }
      }
    } catch (error) {
      console.warn(
        "[assessment] authed retake linking failed",
        error instanceof Error ? error.message : "unknown",
      );
    }

    const reportRecord = await appendAssessmentReport({
      anonymousAssessmentId: submitted.id,
      learnerProfileId: linkedLearnerProfileId,
      readinessScore: generated.report.readinessScore,
      deterministicScore,
      model: generated.model,
      report: generated.report,
    });

    return jsonOk({
      assessment: {
        id: submitted.id,
        status: submitted.status,
        submittedAt: submitted.submittedAt,
      },
      score: generated.report.readinessScore,
      report: generated.report,
      reportId: reportRecord.id,
      reportPath: `/assessment/report/${encodeURIComponent(submitted.sessionToken)}`,
    });
  } catch (error) {
    return jsonError("ASSESSMENT_SUBMIT_FAILED", "Failed to submit assessment", 500, {
      reason: error instanceof Error ? error.message : "UNKNOWN",
    });
  }
}
