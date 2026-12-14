import "server-only";
import { createHash } from "node:crypto";
import { appendUnsubscribeFooter, emailButton, emailParagraph, tutorEmail } from "@aitutor/shared";
import { getSiteUrl } from "./site";
import { prepareWebMarketingEmail } from "./email-unsubscribe";
import { recordCampaignDelivery, sendCampaignEmail } from "./campaign-email";
export const addressHash = (email: string) =>
  createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
const content = {
  return: [
    "Your link back to your project",
    "Open this link and sign in with the same account. Your latest saved draft and its tutor feedback are in Projects. Bookmark the page to come back any time.",
    "Resume my draft",
    "draft",
  ],
  day1: [
    "Give your draft a reader",
    "Who will use this work and what do they need to decide? Add one sentence to your draft. Open Ask tutor and ask what still needs evidence.",
    "Continue my project",
    "draft",
  ],
  day2: [
    "Make one improvement you can explain",
    "Check one claim against your source and record the change in Revision notes. Proof Studio lets you preview a project privately before you decide whether to share it.",
    "Review my project",
    "draft",
  ],
};
export async function deliver(id: string, email: string, kind: keyof typeof content, when: string) {
  const [subject, message, label, next] = content[kind];
  const campaignKey = "workspace_" + kind + "_" + new Date(when).getTime();
  const url = new URL("/workspace", getSiteUrl());
  url.search = new URLSearchParams({
    next,
    utm_medium: "email",
    utm_source: "workspace",
    utm_campaign: "workspace_" + kind,
  }).toString();
  let mail = {
    text: [subject, message, label + " " + url].join("\n\n"),
    html: tutorEmail({
      title: subject,
      category: "Your workspace",
      preview: message,
      contentHtml: emailParagraph(message) + emailButton(label, url.toString()),
    }),
  };
  let headers: Record<string, string> | undefined;
  if (kind !== "return") {
    const prep = await prepareWebMarketingEmail({ email, learnerProfileId: id });
    if (!prep.send) return prep.reason === "unsubscribed" || prep.reason === "provider_event" ? "skip" : "retry";
    headers = prep.headers;
    mail = appendUnsubscribeFooter(mail, prep.unsubscribeUrl);
  }
  const res = await sendCampaignEmail({
    to: email,
    subject,
    ...mail,
    headers,
    idempotencyKey: campaignKey + "-" + id,
  });
  await recordCampaignDelivery({
    learnerProfileId: id,
    campaignKey,
    subject,
    recipientEmail: email,
    emailSource: "workspace",
    status: res.ok ? "sent" : "failed",
    providerMessageId: res.ok ? res.messageId : null,
    sentAt: res.ok ? new Date().toISOString() : null,
  }).catch(() => console.error("Workspace email delivery record failed", kind));
  return res.ok ? "sent" : "retry";
}
