// Run from a trusted management environment with pnpm --filter @aitutor/worker exec tsx scripts/workspace-receipts.ts.
// Dry run by default. Use --record to save verified observations. No email is sent.
import { createClient } from "@supabase/supabase-js";
import { deliveryObservation, receiptPending } from "../../web/lib/workspace";

// This is a shared Resend management account. Fetch only message IDs in this
// product's own ledger. Keep the observation time explicit. Never retain the body.
export async function observeWorkspaceMail() {
  const key = process.env.RESEND_MANAGEMENT_KEY?.trim();
  if (!key) throw Error("Missing email service");
  const url = process.env.SUPABASE_URL,
    apiKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !apiKey) throw Error("Missing product database credentials");
  const db = createClient(url, apiKey, { auth: { persistSession: false, autoRefreshToken: false } });
  let verified = 0;
  const { data, error } = await db
    .from("learner_email_deliveries")
    .select(
      "id,learner_profile_id,campaign_key,provider_message_id,email_source,email_campaign,email_medium,learner_email_events(event_type)",
    )
    .eq("provider", "resend")
    .eq("status", "sent")
    .not("provider_message_id", "is", null)
    .or("campaign_key.eq.welcome,campaign_key.like.workspace_*")
    .gte("sent_at", new Date(Date.now() - 72 * 3600000).toISOString())
    .order("sent_at", { ascending: false })
    .limit(600);
  if (error) throw Error("Delivery lookup failed");
  let recorded = 0,
    checked = 0,
    errors = 0;
  const due = (data || []).filter(
    (row) => receiptPending(row.learner_email_events),
  );
  for (const row of due) {
    const id = row.provider_message_id;
    if (!id || !/^[a-f0-9-]{36}$/i.test(id)) continue;
    if (checked++) await new Promise((resolve) => setTimeout(resolve, 550));
    try {
      const res = await fetch("https://api.resend.com/emails/" + encodeURIComponent(id), {
        headers: { authorization: "Bearer " + key },
        cache: "no-store",
        signal: AbortSignal.timeout(4500),
      });
      if (!res.ok) {
        errors++;
        if ([429, 403, 401].includes(res.status)) break;
        continue;
      }
      const kind = deliveryObservation(await res.json(), id);
      if (!kind) continue;
      verified++;
      if (!process.argv.includes("--record") ||
        row.learner_email_events?.some((event: { event_type: string }) => event.event_type === kind)) continue;
      const observed = new Date().toISOString();
      const result = await db.from("learner_email_events").insert({
        delivery_id: row.id,
        learner_profile_id: row.learner_profile_id,
        campaign_key: row.campaign_key,
        provider: "resend",
        provider_message_id: id,
        provider_event_id: "workspace-observed-" + id + "-" + kind,
        event_type: kind,
        event_at: observed,
        email_source: row.email_source,
        email_medium: row.email_medium,
        email_campaign: row.email_campaign,
        payload: { source: "resend_last_event", observed_at: observed },
      });
      if (!result.error) recorded++;
      else if (result.error.code !== "23505") errors++;
    } catch {
      errors++;
    }
  }
  return { checked, verified, recorded, errors };
}

observeWorkspaceMail()
  .then((summary) => {
    console.log(summary);
    if (summary.errors) process.exitCode = 1;
  })
  .catch(() => {
    console.error("Could not verify workspace email deliveries");
    process.exitCode = 1;
  });
