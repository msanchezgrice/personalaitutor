import "server-only";
import { clerkClient } from "@clerk/nextjs/server";
import { appendUnsubscribeFooter, emailButton, emailParagraph, tutorEmail } from "@aitutor/shared";
import { prepareWebMarketingEmail } from "@/lib/email-unsubscribe";
import { recordCampaignDelivery, sendCampaignEmail } from "@/lib/campaign-email";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

const subject = "A new opening in your saved searches";
const url = "https://www.myaiskilltutor.com/?view=saved-searches&utm_source=job_search&utm_medium=email&utm_campaign=opening";

export function buildReminder(unsubscribeUrl: string) {
  const lead = "One of your saved searches found a new opening. Sign in to see what the employer asks for and compare it with your experience.";
  const close = "Check the pay and hours on the employer’s site before you apply. Openings can close at any time.";
  const reason = "You turned on daily job emails. You can pause a search or stop job emails in Saved searches.";
  return appendUnsubscribeFooter({
    text: [subject, lead, "Review openings " + url, close, reason].join("\n\n"),
    html: tutorEmail({
      title: subject,
      category: "Saved searches",
      preview: "See the requirements and decide whether to start an application.",
      contentHtml: emailParagraph(lead) + emailButton("Review openings", url) +
        emailParagraph(close) + emailParagraph(reason),
    }),
  }, unsubscribeUrl);
}

type Envelope = {
  to: string;
  headers: Record<string,string>;
  unsubscribeUrl: string;
  idempotencyKey: string;
  learnerProfileId?: string | null;
};

export const jobSearchMail = {
  async address(member: string) {
    const user = await (await clerkClient()).users.getUser(member);
    const primary = user.emailAddresses.find(a => a.id === user.primaryEmailAddressId);
    return user.id === member && primary?.verification?.status === "verified" ?
      primary.emailAddress.trim().toLowerCase() : null;
  },
  async prepare(email: string, member: string) {
    const { data, error } = await getSupabaseAdminClient()
      .from("learner_profiles").select("id").eq("external_user_id", member).maybeSingle();
    if (error) throw new Error("Account preferences unavailable");
    const learnerProfileId = data?.id ?? null;
    return { ...await prepareWebMarketingEmail({ email, learnerProfileId }), learnerProfileId };
  },
  async send({ to, headers, unsubscribeUrl, idempotencyKey, learnerProfileId }: Envelope) {
    const mail = buildReminder(unsubscribeUrl);
    const result = await sendCampaignEmail({ to, subject, headers, idempotencyKey, ...mail });
    if (result.ok && result.messageId && learnerProfileId) {
      await recordCampaignDelivery({
        learnerProfileId, campaignKey: idempotencyKey, subject, recipientEmail: to,
        emailSource: "job_search", status: "sent", providerMessageId: result.messageId,
        sentAt: new Date().toISOString(),
      }).catch(() => console.error("Could not log job alert receipt"));
    }
    return result;
  },
};
