import { NextRequest, NextResponse } from "next/server";
import { requireCronSecret } from "@/lib/cron-auth";
import { jobSearchMail } from "@/lib/job-search-mail";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { updateSearches } from "@/lib/job-studio.mjs";

export const maxDuration = 300;

export async function GET(req: NextRequest) {
  const denied = requireCronSecret(req);
  if (denied) return denied;
  if (process.env.JOB_SEARCH_ALERTS !== "enabled") return NextResponse.json({ enabled: false });
  return NextResponse.json(await updateSearches(getSupabaseAdminClient(),jobSearchMail), {
    headers: { "Cache-Control": "no-store" }
  });
}
