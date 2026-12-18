import { appendUnsubscribeFooter, emailButton, emailParagraph, tutorEmail } from "@aitutor/shared";
import type { Reminder } from "../../../prototypes/career-search/draft-reminders.mjs";

export function applicationMessage(rule: Reminder, unsubscribeUrl: string, base = "https://www.myaiskilltutor.com") {
  const link = new URL(rule.path,base);
  link.searchParams.set("utm_medium","email");
  link.searchParams.set("utm_source","application");
  link.searchParams.set("utm_campaign",rule.id);
  const reason = "You asked for application reminders when you joined My AI Skill Tutor.";
  return {subject:rule.subject,...appendUnsubscribeFooter({
    text: [rule.subject,rule.body,rule.cta+" "+link.href,reason].join("\n\n"),
    html: tutorEmail({title:rule.subject,category:"Applications",preview:rule.body,
      contentHtml:emailParagraph(rule.body)+emailButton(rule.cta,link.href)+emailParagraph(reason)}),
  },unsubscribeUrl)};
}
