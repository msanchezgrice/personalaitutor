import { NextRequest } from "next/server";
import { z } from "zod";
import { jsonError, jsonOk } from "@aitutor/shared";
import { resolveProofSiteAccess } from "@/lib/proof/site-access";
import { listSandboxVersions, saveSandboxVersion } from "@/lib/proof/sandbox-store";
import { SANDBOX_MAX_BYTES, normalizeSandboxApp, sanitizeSandboxHtml, validateSandboxHtml } from "@/lib/proof/sandbox-templates";

/**
 * Sandbox app version history (same access rules as /api/proof/sandbox-generate).
 *  GET  ?limit=12 -> { versions: SandboxVersion[] }  (saved snapshots + past publishes, newest first)
 *  POST { app, label? } -> { version }               (save a snapshot; does not publish)
 *
 * Apps are normalized (sanitized + validated) before they are stored and again when read back.
 */

const themeIds = ["light", "dark", "forest", "amber"] as const;

const saveSchema = z.object({
  label: z.string().trim().max(120).optional(),
  app: z.object({
    templateId: z.string().max(40).optional(),
    title: z.string().trim().min(1).max(100),
    theme: z.enum(themeIds),
    html: z.string().min(1).max(SANDBOX_MAX_BYTES),
    prompt: z.string().max(800).optional(),
    role: z.string().max(120).optional(),
  }),
});

export async function GET(req: NextRequest) {
  try {
    const access = await resolveProofSiteAccess(req);
    if (!access.ok) return access.response;
    const limitParam = Number(new URL(req.url).searchParams.get("limit") ?? "12");
    const limit = Number.isFinite(limitParam) ? Math.max(1, Math.min(30, Math.floor(limitParam))) : 12;
    const versions = await listSandboxVersions(access.profile.id, limit);
    return jsonOk({ versions });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "UNKNOWN";
    return jsonError("SANDBOX_VERSIONS_LOAD_FAILED", "Unable to load your version history right now.", 500, { reason: reason.slice(0, 300) });
  }
}

export async function POST(req: NextRequest) {
  try {
    const access = await resolveProofSiteAccess(req);
    if (!access.ok) return access.response;
    const parsed = saveSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return jsonError("INVALID_BODY", "Please check your proof app and try again.", 400, { issues: parsed.error.issues });
    }
    const normalized = normalizeSandboxApp(parsed.data.app);
    if (!normalized) {
      const checks = validateSandboxHtml(sanitizeSandboxHtml(parsed.data.app.html).html);
      return jsonError("SANDBOX_APP_UNSAFE", checks.issues[0] ?? "This app can't run in the sandbox.", 422, { issues: checks.issues });
    }
    const version = await saveSandboxVersion({ learnerProfileId: access.profile.id, app: normalized, label: parsed.data.label });
    return jsonOk({ version });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "UNKNOWN";
    return jsonError("SANDBOX_VERSION_SAVE_FAILED", "Unable to save this version right now.", 500, { reason: reason.slice(0, 300) });
  }
}
