import "server-only";
import { clerkClient } from "@clerk/nextjs/server";
import { getSupabaseAdminClient } from "./supabase-admin";
import { jobSearchMail } from "./job-search-mail";
import { sendCampaignEmail } from "./campaign-email";
import { deliver, identity } from "../../../prototypes/career-search/draft-reminders.mjs";
import { applicationMessage } from "./application-message";

export const applicationMailEnabled = () =>
  process.env.VERCEL_ENV === "production" && process.env.APPLICATION_REMINDERS === "enabled";

export async function reminderSetting(id: string, change: unknown, qa: boolean) {
  const preview = process.env.VERCEL_ENV === "preview";
  if (!preview && !applicationMailEnabled() && change !== false) return { available: false };
  const { users } = await clerkClient();
  const user = await users.getUser(id);
  const current = identity(user, Date.now());
  if (!current || user.id !== id) return { available: false };
  if (typeof change !== "boolean") return { available: true, enabled: current.enabled, preview };
  if (change && !preview && (qa || !(await jobSearchMail.prepare(current.email,id)).send)) {
    return { available: false };
  }
  // Merge only consent fields. Do not erase receipts, even after an off/on cycle.
  await users.updateUserMetadata(id, { privateMetadata: { applicationRemindersV1: {
    enabled: change, fingerprint: current.fingerprint, changed: Date.now(), qa: preview || qa,
  } } });
  return { available: true, enabled: change, preview };
}

export async function runApplicationMail() {
  if (!applicationMailEnabled()) return { enabled: false };
  const db = getSupabaseAdminClient();
  const { users } = await clerkClient();
  const totals = { skip: 0, accepted: 0, failed: 0, held: 0 };
  const since = Date.now() - 72 * 3600000;
  for (let offset = 0; ; offset += 100) {
    const page = await users.getUserList({ orderBy: "-created_at", offset, limit: 100 });
    for (const user of page.data) {
      if (user.createdAt < since || !identity(user, Date.now())?.enabled) continue;
      try {
        const outcome = await deliver<Awaited<ReturnType<typeof jobSearchMail.prepare>>>(user.id, {
          get: id => users.getUser(id),
          prepare: jobSearchMail.prepare,
          async progress(owner) {
            const [drafts, orders] = await Promise.all([
              db.from("job_studio_items").select("stage").eq("owner",owner).not("draft","is",null),
              db.from("job_search_orders").select("paid").eq("sid",owner).eq("paid",1).limit(1),
            ]);
            if (drafts.error || orders.error) throw Error("Progress unavailable");
            return { stages: drafts.data.map(d => d.stage), paid: !!orders.data.length };
          },
          async send({rule,to,key,mail}) {
            if (!mail.send) return { ok: false };
            return sendCampaignEmail({ to, idempotencyKey: key, headers: mail.headers,
              ...applicationMessage(rule, mail.unsubscribeUrl) });
          },
          async record(id, name, receipt) {
            await users.updateUserMetadata(id, {privateMetadata:{applicationRemindersV1:{[name]:receipt}}});
          },
        });
        totals[outcome]++;
      } catch { totals.failed++; }
    }
    if (page.data.length < 100 || page.data.at(-1)!.createdAt < since) break;
  }
  return totals;
}
