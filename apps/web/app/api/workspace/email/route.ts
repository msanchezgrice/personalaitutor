import { member, requestData, reply } from "@/lib/workspace-server";
import { addressHash, deliver } from "@/lib/workspace-mail";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

export async function POST(req: Request) {
  const { reminders } = (await requestData(req, 512)) || {};
  if (typeof reminders !== "boolean") return reply({ error: "Choose your reminder preference." }, 400);
  const user = await member();
  if (!user?.email) return reply({ error: "Sign in with an email address first." }, 401);
  const db = getSupabaseAdminClient();
  const now = new Date().toISOString(),
    cutoff = new Date(Date.now() - 600000).toISOString();
  const { data, error } = await db
    .from("learner_workspaces")
    .update({
      link_requested_at: now,
      reminders_from: reminders ? now : null,
      first_reminder: null,
      second_reminder: null,
      reminder_address_hash: reminders ? addressHash(user.email) : null,
    })
    .eq("learner_profile_id", user.id)
    .or("link_requested_at.is.null,link_requested_at.lt." + cutoff)
    .select("learner_profile_id")
    .maybeSingle();
  if (error) return reply({ error: "Couldn’t save your preference." }, 503);
  if (!data) return reply({ error: "Save your project first and wait ten minutes between requests." }, 429);
  if ((await deliver(user.id, user.email, "return", now)) !== "sent") {
    await db
      .from("learner_workspaces")
      .update({ reminders_from: null, reminder_address_hash: null })
      .eq("learner_profile_id", user.id)
      .eq("link_requested_at", now);
    return reply({ error: "Couldn’t send that email. Your project is saved." }, 503);
  }
  return reply({ ok: true });
}
