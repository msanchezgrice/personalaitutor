import { NextRequest, NextResponse } from "next/server";
import { requireCronSecret } from "@/lib/cron-auth";
import { runApplicationMail } from "@/lib/application-mail";
export const maxDuration = 180;
export async function GET(req:NextRequest) {
  const denied = requireCronSecret(req);
  if (denied) return denied;
  return NextResponse.json(await runApplicationMail(), { headers: { "Cache-Control":"no-store" } });
}
