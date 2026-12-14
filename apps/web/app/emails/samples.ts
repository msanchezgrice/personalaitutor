import "server-only";
import {
  BILLING_CHECKOUT_REMINDER_KEYS,
  EXAMPLE_CAREER_MAP,
  LIFECYCLE_EMAIL_KEYS,
  WINBACK_KEYS,
  appendUnsubscribeFooter,
  buildAssessmentMessage,
  buildBillingCheckoutReminderEmail,
  buildCareerMapRecoveryEmail,
  buildLifecycleEmail,
  buildTrialNotice,
  buildWeeklyReportEmail,
  buildWinbackEmail,
  buildWorkspaceWelcome,
} from "@aitutor/shared";
import { buildCareerMapEmail, buildMapRetryMessage } from "@/lib/career-map/email";

// These are the same renderers used for delivery. No senders, subscriber lookups,
// opt-out tokens or current-account fields belong in a preview.
const baseUrl = "https://www.myaiskilltutor.com";
const dashboardUrl = baseUrl + "/dashboard";
const unsubscribe = baseUrl + "/unsubscribe?t=sample";
const learner = { learnerName: "Maya", learnerHandle: "maya-sample", careerPathName: "Product marketing", baseUrl };
const map = EXAMPLE_CAREER_MAP;
const moduleCta = {
  title: "Compare two product briefs",
  href: dashboardUrl + "/course",
  buttonLabel: "Resume your course",
  helperText: "Check a claim in the sample brief against the release notes.",
};
type Message = { subject: string; html: string; text: string };

function sample(slug: string, name: string, message: Message, includeFooter = false) {
  const { html, text } = includeFooter ? appendUnsubscribeFooter(message, unsubscribe) : message;
  return { slug, name, subject: message.subject, text,
    html: html.replace(/<a\b[^>]*>/gi, tag => tag.replace(/\shref="[^"]*"/i, ' aria-disabled="true"')),
  };
}

export function studioMailPreviews() {
  return [
    sample("welcome", "New workspace", buildWorkspaceWelcome({name: learner.learnerName, dashboardUrl})),
    sample("report", "Assessment results", buildAssessmentMessage({
      name: learner.learnerName, headline: "You write clear briefs. Checking sources is your next skill to practice.",
      score: 68, reportUrl: baseUrl + "/assessment",
    })),
    sample("map", "Career Map", buildCareerMapEmail({map, mapUrl:baseUrl + "/map/example"}), true),
    sample("retry", "Map retry", buildMapRetryMessage(baseUrl + "/map")),
    ...([1,2] as const).map(touch => sample("map-"+touch, touch===1?"Requested practice reminder":"Archived · former sales reminder", buildCareerMapRecoveryEmail({
      map, touch, baseUrl, mapToken:"example", unsubscribeUrl:unsubscribe,
    }))),
    ...(["welcome","day_1_next_steps","day_2_follow_up"] as const).map((key,i)=>sample("free-"+key,["Free welcome","Free day one","Free day two"][i],
      buildLifecycleEmail({...learner,key,moduleCta,freePracticeUrl:baseUrl+"/practice?task="+(i+1)}),true)),
    ...LIFECYCLE_EMAIL_KEYS.map((key, index) => sample("plan-"+key, ["Learning plan","Day one","Day two","Day three","First week"][index],
      buildLifecycleEmail({...learner, key, moduleCta}), true)),
    sample("weekly", "Weekly report", buildWeeklyReportEmail({
      ...learner, scoreTrend:{current:72, weekAgo:68, delta:4},
      gapsClosed:["Check a product claim against source notes"],
      artifactsGenerated:[{title:"Launch email with a fact check"}],
      streak:{current:3,longest:4}, landscapeChange:null, nextStep:"Compare two versions of your launch brief.",
    }), true),
    ...WINBACK_KEYS.map(key => sample(key, "After "+key.split("_")[1]+" days", buildWinbackEmail({
      ...learner, key, readinessScore:68, unfinishedGapCount:1, topGapTitle:moduleCta.title,
    }), true)),
    sample("trial", "Trial ending", buildTrialNotice({
      greeting:"Hi Maya,", trialDays:7, trialEndLabel:"Jan 14, 2027", priceLabel:"$49.99/month", dashboardUrl,
    })),
    ...BILLING_CHECKOUT_REMINDER_KEYS.flatMap(campaignKey => (["career_switch_90d","month",null] as const).map(plan =>
      sample(campaignKey+"-"+(plan ?? "other"), (plan==="month"?"Monthly":plan?"90 days":"Checkout")+" · "+campaignKey.split("_").pop(),
        buildBillingCheckoutReminderEmail({...learner, campaignKey, plan, trialDays:7, resumeUrl:baseUrl+"/pricing"}), true))),
  ];
}
