import { describe, expect, test } from "vitest";
import {
  EXAMPLE_CAREER_MAP,
  LIFECYCLE_EMAIL_KEYS,
  WINBACK_KEYS,
  appendUnsubscribeFooter,
  buildAssessmentMessage,
  buildWorkspaceWelcome,
  buildTrialNotice,
  buildBillingCheckoutReminderEmail,
  buildCareerMapRecoveryEmail,
  buildLifecycleEmail,
  buildWeeklyReportEmail,
  buildWinbackEmail,
  deriveScoreTrend,
} from "@aitutor/shared";
import { studioMailPreviews } from "@/app/emails/samples";
import { buildMapRetryMessage, buildCareerMapEmail } from "@/lib/career-map/email";

const baseUrl = "https://www.myaiskilltutor.com";
const person = { baseUrl, learnerName: "Ari & Riley <example>", learnerHandle: "ari" };
const moduleCta = {
  title: "Compare two product briefs", href: baseUrl + "/dashboard/course",
  buttonLabel:"Resume your course",helperText:"Check a single claim in a sample brief.",
};
const map = EXAMPLE_CAREER_MAP;
const unsubscribeUrl = baseUrl + "/unsubscribe?token=example";
const samples = [
  buildWorkspaceWelcome({ name:person.learnerName, dashboardUrl:baseUrl+"/dashboard" }),
  buildAssessmentMessage({name:person.learnerName, score:63, headline:"Practice a <example> task.",reportUrl:baseUrl+"/assessment"}),
  buildTrialNotice({greeting:person.learnerName,trialDays:7,trialEndLabel:"Jan 14, 2027",priceLabel:"$49.99/month",dashboardUrl:baseUrl+"/dashboard"}),
  buildMapRetryMessage(baseUrl+"/map"),
  buildCareerMapEmail({map,mapUrl:baseUrl+"/map/example"}),
  ...([1,2] as const).map(touch=>buildCareerMapRecoveryEmail({ map, touch, baseUrl, mapToken:"example", unsubscribeUrl })),
  ...LIFECYCLE_EMAIL_KEYS.map(key=>buildLifecycleEmail({...person,key,moduleCta})),
  ...(["career_switch_90d","month",null] as const).map(plan=>buildBillingCheckoutReminderEmail({ campaignKey:"billing_checkout_reminder_1h", resumeUrl:baseUrl+"/pricing", plan, trialDays:7 })),
  buildWeeklyReportEmail({ ...person,careerPathName:"Marketing",scoreTrend:deriveScoreTrend([],new Date()),gapsClosed:[],artifactsGenerated:[],streak:{current:1,longest:2},landscapeChange:null,nextStep:"Compare two results." }),
  ...WINBACK_KEYS.map(key=>buildWinbackEmail({ ...person,key,careerPathName:"Marketing",readinessScore:64,unfinishedGapCount:1,topGapTitle:moduleCta.title })),
];

describe("emails sent by the web app and worker",()=>{
  test.each(samples.map(({subject,html,text})=>({subject,html,text})))("$subject is readable on narrow screens with images disabled",({subject,html,text})=>{
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html.includes('name="viewport"')).toBe(true);
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html).toContain("My AI Skill Tutor");
    expect(html).toContain(baseUrl+"/assets/branding/icon-192.png");
    expect(html).toContain('role="presentation"');
    expect(html).not.toMatch(/display:\s*(?:inline-)?flex|<example>|javascript:|<script|undefined|#16a34a/i);
    expect(text.length).toBeGreaterThan(40);
    expect(subject).not.toContain("Welcome to AI Tutor");
  });

  test("a marketing footer stays in the document and appears only once",()=>{
    const initial = samples[7]!;
    const result = appendUnsubscribeFooter(initial,unsubscribeUrl);
    expect(result.html.indexOf(unsubscribeUrl)).toBeGreaterThan(0);
    expect(result.html.indexOf(unsubscribeUrl)).toBeLessThan(result.html.indexOf("</body>"));
    expect(result.html.match(/href="[^"]+\/unsubscribe\?/g)).toHaveLength(1);
    expect(result.text).toContain(unsubscribeUrl);
  });
});

test("email previews use the actual messages, with inactive sample links", () => {
  const previews = studioMailPreviews();
  expect(new Set(previews.map(p => p.slug)).size).toBe(previews.length);
  expect(previews.length).toBeGreaterThanOrEqual(samples.length);
  for(const preview of previews){
    expect(preview.subject).toBeTruthy();
    expect(preview.html).toContain("My AI Skill Tutor");
    expect(preview.html).not.toMatch(/<a[^>]+href="(?!#)|<form|<script/);
    expect(preview.text.length).toBeGreaterThan(30);
  }
});

test("first-week messages avoid internal instructions and unpublished portfolio links",()=>{
  for (const key of LIFECYCLE_EMAIL_KEYS) {
    const mail=buildLifecycleEmail({...person, key, moduleCta, project: {
      title: "Launch brief", url: baseUrl+"/u/ari/projects/not-public", state:"planned",
    }});
    expect(mail.text).not.toMatch(/\bCTA\b|cadence|nudge|signal|\/u\/ari|public proof|at send time|keep pushing/i);
    expect(mail.html).not.toMatch(/\/u\/ari|javascript:/);
    if(key==="day_1_next_steps") expect(mail.html).toContain(baseUrl+"/assessment");
  }
});

test("only a published project belongs in an example social draft",()=>{
  const mail = buildLifecycleEmail({...person,key:"week_1_digest",moduleCta,
    publicProfileUrl:baseUrl+"/u/ari",project:{title:"Launch",state:"planned",url:baseUrl+"/u/ari/projects/draft"}});
  expect(mail.text).toContain(baseUrl+"/u/ari");
  expect(mail.text).not.toContain("/projects/draft");
  expect(mail.text).not.toContain("I spent this week");
});
