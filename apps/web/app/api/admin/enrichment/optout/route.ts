import { z } from "zod";
import { requireAdminApi } from "@/lib/admin-api";
import { addEnrichmentOptout, removeEnrichmentOptout } from "@/lib/enrichment/optout";
import { jsonError, jsonOk } from "@/lib/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const addSchema = z.object({
  email: z.string().trim().email().max(320),
  note: z.string().trim().max(500).optional(),
});
const removeSchema = z.object({ email: z.string().trim().email().max(320) });

/** Admin only. POST `{ email, note? }`: stop looking this email up and delete what we stored. */
export async function POST(req: Request) {
  const guard = await requireAdminApi(req);
  if (!guard.ok) return guard.response;
  const parsed = addSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return jsonError("INVALID_BODY", "Enter a valid email address", 400, { issues: parsed.error.issues });
  }
  try {
    const result = await addEnrichmentOptout({ email: parsed.data.email, note: parsed.data.note ?? null });
    if (!result) return jsonError("INVALID_BODY", "Enter a valid email address", 400);
    return jsonOk({ optedOut: true, deletedRecords: result.deleted });
  } catch (error) {
    return jsonError("ENRICHMENT_OPTOUT_FAILED", "Could not save the opt-out", 500, {
      reason: error instanceof Error ? error.message.split(":")[0] : "UNKNOWN",
    });
  }
}

/** Admin only. DELETE `{ email }`: undo an opt-out (does not start a lookup). */
export async function DELETE(req: Request) {
  const guard = await requireAdminApi(req);
  if (!guard.ok) return guard.response;
  const parsed = removeSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return jsonError("INVALID_BODY", "Enter a valid email address", 400, { issues: parsed.error.issues });
  }
  try {
    const removed = await removeEnrichmentOptout(parsed.data.email);
    return jsonOk({ removed: Boolean(removed) });
  } catch (error) {
    return jsonError("ENRICHMENT_OPTOUT_FAILED", "Could not remove the opt-out", 500, {
      reason: error instanceof Error ? error.message.split(":")[0] : "UNKNOWN",
    });
  }
}
