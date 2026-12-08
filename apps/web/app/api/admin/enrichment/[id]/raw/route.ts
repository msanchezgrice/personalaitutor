import { requireAdminApi } from "@/lib/admin-api";
import { getContactEnrichmentWithRawById } from "@/lib/enrichment/store";
import { jsonError } from "@/lib/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Admin only. The provider's complete raw response for one enrichment, as a JSON download. */
export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const guard = await requireAdminApi(req);
  if (!guard.ok) return guard.response;
  const { id } = await context.params;
  if (!UUID.test(id ?? "")) return jsonError("NOT_FOUND", "Enrichment not found", 404);
  try {
    const record = await getContactEnrichmentWithRawById(id);
    if (!record) return jsonError("NOT_FOUND", "Enrichment not found", 404);
    return new Response(JSON.stringify(record.raw ?? null, null, 2), {
      status: 200,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": `attachment; filename="enrichment-${record.id}.json"`,
        "cache-control": "no-store, max-age=0",
        "x-robots-tag": "noindex",
      },
    });
  } catch (error) {
    return jsonError("ENRICHMENT_RAW_FAILED", "Could not load the raw response", 500, {
      reason: error instanceof Error ? error.message.split(":")[0] : "UNKNOWN",
    });
  }
}
