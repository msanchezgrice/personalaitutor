import { observeWorkspaceMail } from "@/lib/workspace-receipts";
import { NextRequest } from "next/server";
import { requireCronSecret } from "@/lib/cron-auth";
import { addressHash, deliver } from "@/lib/workspace-mail";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
export const maxDuration = 300;
export async function GET(req: NextRequest) {
  const unauthorized = requireCronSecret(req);
  if (unauthorized) return unauthorized;
  const db = getSupabaseAdminClient(),
    ago = (h: number) => new Date(Date.now() - 3600000 * h).toISOString();
  let sent = 0,
    failed = 0;
  for (const second of [false, true]) {
    const field = second ? "second_reminder" : "first_reminder";
    const { data, error } = await db
      .from("learner_workspaces")
      .select(
        "learner_profile_id,reminders_from,reminder_address_hash,updated_at,published_at,learner_profiles!inner(contact_email)",
      )
      .lte("reminders_from", ago(second ? 48 : 24))
      .gt("reminders_from", ago(second ? 60 : 44))
      .is(field, null)
      .order("reminders_from")
      .limit(80);
    if (error) return Response.json({ error: "queue" }, { status: 503 });
    for (const item of data || []) {
      const profile = Array.isArray(item.learner_profiles) ? item.learner_profiles[0] : item.learner_profiles;
      const email = profile?.contact_email,
        id = item.learner_profile_id,
        now = new Date().toISOString();
      const match = { learner_profile_id: id, reminders_from: item.reminders_from };
      const claim = await db
        .from("learner_workspaces")
        .update({ [field]: now })
        .match(match)
        .is(field, null)
        .select("learner_profile_id")
        .maybeSingle();
      if (claim.error) {
        failed++;
        continue;
      }
      if (
        !claim.data ||
        !email ||
        addressHash(email) !== item.reminder_address_hash ||
        item.published_at ||
        Date.parse(item.updated_at) > Date.now() - 12 * 3600000
      )
        continue;
      const result = await deliver(id, email, second ? "day2" : "day1", item.reminders_from).catch(() => "retry");
      if (result === "retry") {
        failed++;
        await db
          .from("learner_workspaces")
          .update({ [field]: null })
          .match(match)
          .eq(field, now);
      } else if (result === "sent") sent++;
    }
  }
  const receipts = await observeWorkspaceMail().catch(() => ({ errors: 1 }));
  return Response.json({ sent, failed, receipts }, { status: failed || receipts.errors ? 503 : 200 });
}
