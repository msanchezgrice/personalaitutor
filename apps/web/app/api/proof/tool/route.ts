import { NextRequest } from "next/server";
import { z } from "zod";
import { jsonError, jsonOk } from "@aitutor/shared";
import { resolveProofSiteAccess } from "@/lib/proof/site-access";
import { revalidatePublicProfile } from "@/lib/proof/site-api";
import { getProofToolConfig, saveProofToolConfig } from "@/components/proof/proof-tool-store";
import {
  PROOF_TOOL_TEMPLATE_LIST,
  selectDefaultProofToolTemplate,
} from "@/components/proof/proof-tool-templates";

const proofToolUpdateSchema = z.object({
  templateId: z.enum([
    "ops-triage-analyzer",
    "workflow-audit-checker",
    "risk-review-auditor",
    "scheduling-workflow-optimizer",
  ]),
  title: z.string().trim().max(100).optional(),
  scenarioNote: z.string().trim().max(400).optional(),
  customSampleCsv: z.string().max(15000).nullable().optional(),
});

export async function GET(req: NextRequest) {
  try {
    const access = await resolveProofSiteAccess(req);
    if (!access.ok) return access.response;

    const saved = await getProofToolConfig(access.profile.id);
    const defaultTemplateId = selectDefaultProofToolTemplate({
      careerPathId: access.profile.careerPathId,
      headline: access.profile.headline,
    });

    return jsonOk({
      config: saved ?? { templateId: defaultTemplateId },
      saved: Boolean(saved),
      defaultTemplateId,
      templates: PROOF_TOOL_TEMPLATE_LIST,
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "UNKNOWN";
    return jsonError("PROOF_TOOL_LOAD_FAILED", "Unable to load your live proof tool settings right now.", 500, {
      reason: reason.slice(0, 300),
    });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const access = await resolveProofSiteAccess(req);
    if (!access.ok) return access.response;

    const parsed = proofToolUpdateSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return jsonError("INVALID_BODY", "Please check your proof tool settings and try again.", 400, {
        issues: parsed.error.issues,
      });
    }

    const saved = await saveProofToolConfig({
      learnerProfileId: access.profile.id,
      config: {
        templateId: parsed.data.templateId,
        title: parsed.data.title || undefined,
        scenarioNote: parsed.data.scenarioNote || undefined,
        customSampleCsv: parsed.data.customSampleCsv?.trim() ? parsed.data.customSampleCsv.trim() : null,
      },
    });

    await revalidatePublicProfile([access.profile.handle]);

    return jsonOk({
      config: saved,
      publicUrl: `/u/${access.profile.handle}`,
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "UNKNOWN";
    return jsonError("PROOF_TOOL_SAVE_FAILED", "Unable to save your live proof tool settings right now.", 500, {
      reason: reason.slice(0, 300),
    });
  }
}
