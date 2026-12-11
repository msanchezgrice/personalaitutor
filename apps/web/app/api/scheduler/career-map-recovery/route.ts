import { NextRequest } from "next/server";
import { jsonError, jsonOk } from "@aitutor/shared";
import { requireCronSecret } from "@/lib/cron-auth";
import { runCareerMapRecoverySweep } from "@/lib/career-map/recovery";

export const maxDuration = 300;

/**
 * Career Map follow-up sweep (lib/career-map/recovery.ts). Vercel cron sends
 * GET once a day; POST stays for manual triggering. Both are guarded by
 * CRON_SECRET, the same as /api/scheduler/winback. Safe to re-run: every
 * (map, touch) is claimed before it is sent. A missing setting or table is a
 * 503 with its name, and nothing is sent.
 */
async function runSweep() {
  const result = await runCareerMapRecoverySweep();
  if (!result.ok) {
    return jsonError(result.errorCode, "Career Map follow-ups were not sent", 503, {
      evaluatedAt: result.evaluatedAt,
      detail: result.detail ?? null,
    });
  }
  return jsonOk(result);
}

export async function GET(req: NextRequest) {
  const unauthorized = requireCronSecret(req);
  if (unauthorized) return unauthorized;
  return runSweep();
}

export async function POST(req: NextRequest) {
  const unauthorized = requireCronSecret(req);
  if (unauthorized) return unauthorized;
  return runSweep();
}
