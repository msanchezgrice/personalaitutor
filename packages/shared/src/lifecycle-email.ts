import { EMAIL_BRAND, emailButton, emailParagraph, tutorEmail } from "./email-layout";
import { getCareerPath } from "./matrix";

export const EMAIL_PRODUCT_NAME = EMAIL_BRAND;

export const LIFECYCLE_EMAIL_KEYS = [
  "welcome",
  "day_1_next_steps",
  "day_2_follow_up",
  "day_3_follow_up",
  "week_1_digest",
] as const;

export type LifecycleEmailKey = (typeof LIFECYCLE_EMAIL_KEYS)[number];

export type LifecycleAssessmentAnswer = {
  questionId: string;
  value: number;
};

export type LifecycleEmailAssessment = {
  score: number;
  answers: LifecycleAssessmentAnswer[];
  recommendedCareerPathIds: string[];
  startedAt?: string | null;
  submittedAt?: string | null;
};

export type LifecycleEmailModuleCta = {
  title: string;
  href: string;
  buttonLabel: string;
  helperText: string;
  stage?: "not_started" | "in_progress" | "ready_for_proof" | "proof_attached";
  projectTitle?: string | null;
  currentStepTitle?: string | null;
  completedStepCount?: number;
  totalStepCount?: number;
  artifactCount?: number;
};

export type LifecycleEmailNewsItem = {
  title: string;
  summary: string;
  url: string;
  source?: string | null;
  whyRelevant?: string | null;
  recommendedAction?: string | null;
};

export type LifecycleEmailSocialDraft = {
  platform: "linkedin" | "x";
  text: string;
};

export type LifecycleEmailProject = {
  title: string;
  url?: string | null;
  state?: string | null;
};

export type LifecycleEmailContext = {
  key: LifecycleEmailKey;
  baseUrl: string;
  learnerName: string;
  learnerHandle: string;
  careerPathName?: string | null;
  goals?: string[];
  dashboardUrl?: string;
  dashboardTrackingUrl?: string;
  assessmentTrackingUrl?: string;
  publicProfileUrl?: string;
  publicProfileTrackingUrl?: string;
  assessment?: LifecycleEmailAssessment | null;
  moduleCta: LifecycleEmailModuleCta;
  freePracticeUrl?: string;
  project?: LifecycleEmailProject | null;
  newsItems?: LifecycleEmailNewsItem[];
  socialDrafts?: LifecycleEmailSocialDraft[];
};

export type LifecycleEmailTemplate = {
  key: LifecycleEmailKey;
  subject: string;
  previewText: string;
  html: string;
  text: string;
};

type LifecycleEmailCard = {
  title: string;
  paragraphs?: string[];
  items?: string[];
  snippets?: Array<{ label: string; text: string }>;
  cta?: { label: string; url: string };
};

type AssessmentState = "completed" | "abandoned" | "not_started";

function clampAnswerValue(input: number) {
  return Math.max(1, Math.min(5, Math.round(Number(input || 0))));
}

function formatScorePercent(score: number) {
  const normalized = Math.max(0, Math.min(1, Number(score || 0)));
  return Math.round(normalized * 100);
}

function formatShortDate(input?: string | null) {
  if (!input) return null;
  const value = new Date(input);
  if (Number.isNaN(value.getTime())) return null;
  return value.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function escapeHtml(input: string) {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeQuestionLabel(questionId: string) {
  switch (questionId) {
    case "career_experience":
      return "Career experience";
    case "ai_comfort":
      return "AI comfort";
    case "daily_work_complexity":
      return "Workflow complexity";
    case "linkedin_context":
      return "LinkedIn profile";
    case "resume_context":
      return "Résumé";
    default:
      if (/^assessment_q_\d+$/i.test(questionId)) {
        return `Assessment question ${questionId.split("_").pop()}`;
      }
      if (/^q_\d+$/i.test(questionId)) {
        return `Quiz question ${questionId.split("_").pop()}`;
      }
      return questionId
        .replace(/[_-]+/g, " ")
        .replace(/\b\w/g, (char) => char.toUpperCase());
  }
}

function answerInsight(questionId: string, value: number) {
  if (questionId === "career_experience") return "Start with a task you know well enough to check the result yourself.";
  if (questionId === "ai_comfort" && value < 3) return "Ask your tutor for a worked example before you try it yourself.";
  if (questionId === "daily_work_complexity") return "Pick one repeated task and measure how long it takes today.";
  if (questionId === "resume_context" || questionId === "linkedin_context") return "Describe one project and what you personally contributed.";
  return value >= 4 ? "Try applying this skill to a sample from your field." : "Use a short practice task and ask for feedback.";
}

function summarizeAssessmentAnswers(answers: LifecycleAssessmentAnswer[]) {
  return answers.slice(0, 5).map((answer) => {
    const label = normalizeQuestionLabel(answer.questionId);
    const score = clampAnswerValue(answer.value);
    return `${label}: ${score}/5. ${answerInsight(answer.questionId, score)}`;
  });
}

function assessmentState(assessment?: LifecycleEmailAssessment | null): AssessmentState {
  if (!assessment) return "not_started";
  if (assessment.submittedAt) return "completed";
  if (assessment.startedAt) return "abandoned";
  return "not_started";
}

function recommendedCareerPathNames(ids: string[]) {
  return ids
    .map((id) => getCareerPath(id)?.name ?? null)
    .filter((value): value is string => Boolean(value));
}

function normalizeBaseUrl(input: string) {
  return input.replace(/\/+$/, "");
}

function composeIntro(input: LifecycleEmailContext, state: AssessmentState) {
  switch (input.key) {
    case "welcome": return "Choose a task you already do at work. A weekly report, handoff note or customer reply makes a good first project.";
    case "day_1_next_steps": return state === "completed"
      ? "Your answers point to a place to start. Pick one skill to practice this week."
      : "Tell your tutor which tasks you handle and how often you use AI. Your assessment helps you choose what to practice first.";
    case "day_2_follow_up": return "Try the same task twice, once on your own and once with your tutor. Compare the two results.";
    case "day_3_follow_up": return "Save one example from your work. Add a short note explaining what you changed and how you checked the result.";
    case "week_1_digest": return "Take a few minutes to review your first week and choose one task to practice next.";
  }
}

function buildCards(input: LifecycleEmailContext, state: AssessmentState): LifecycleEmailCard[] {
  const module = input.moduleCta;
  const total = module.totalStepCount ?? 0;
  const done = module.completedStepCount ?? 0;
  const next = module.currentStepTitle?.split(/\r?\n|\.\s+(?=[A-Z])/)[0]?.trim();
  const progress = total > 0 ? (done === total ? `All ${total} steps are complete.` : `${done} of ${total} steps complete.`) : "";
  const action = module.stage === "ready_for_proof"
    ? "Open your project and attach the first proof link or file. Check that it contains no private information."
    : module.stage === "proof_attached" ? "Review your attached work and add a note about what changed."
    : next && next.length < 128 ? next
    : module.helperText.length <= 150 ? module.helperText : "Open your project to see the next step.";
  const practice = {
    title: module.title,
    paragraphs: [progress, action].filter(Boolean),
    cta: {label: module.buttonLabel, url: module.href},
  };
  if (input.key === "welcome") return [practice];
  if (input.key === "day_1_next_steps") {
    if (state !== "completed") {
      const started = formatShortDate(input.assessment?.startedAt);
      return [{
        title: "Your skills assessment",
        paragraphs: [started ? `You started on ${started}. Finish the questions to see your results.` : "See your strengths, your next skill to practice and a 30-day plan."],
        cta: { label: "Open my assessment", url: input.assessmentTrackingUrl ?? normalizeBaseUrl(input.baseUrl)+"/assessment" },
      }];
    }
    const paths = recommendedCareerPathNames(input.assessment?.recommendedCareerPathIds ?? []);
    return [
      {title: "Your quiz results", paragraphs: [`Readiness score: ${formatScorePercent(input.assessment?.score ?? 0)}/100.`],
        items: summarizeAssessmentAnswers(input.assessment?.answers ?? [])},
      {title: "Recommended paths", paragraphs: [paths.join(", ") || input.careerPathName || "Choose a role you’d like to explore in your dashboard."]},
      practice,
    ];
  }
  if (input.key === "day_2_follow_up") return [
    {title: "Compare your drafts", items: ["Which version is easier to use?", "What did the AI miss or invent?", "What would you keep from your original?"]},
    practice,
  ];
  if (input.key === "day_3_follow_up") return [
    {title: "Write a project note", items: ["What problem did you start with?", "What did you ask the AI to do?", "How did you decide the result was ready?"]},
    practice,
  ];
  const publicLink = input.publicProfileUrl && input.project?.state === "published" && input.project.url
    ? input.project.url : input.publicProfileUrl;
  const topic = input.project?.title || module.title;
  const drafts = input.socialDrafts?.length ? input.socialDrafts.slice(0, 2) : [
    {platform: "linkedin", text: [`I’m exploring ${topic}. What’s the first thing you’d check before using an AI draft for this task?`, publicLink].filter(Boolean).join("\n\n")},
    {platform: "x", text: [`How do you check AI output for ${topic}?`,publicLink].filter(Boolean).join(" ")},
  ];
  const news = input.newsItems?.slice(0, 3).map(entry =>
    [entry.title, entry.whyRelevant || entry.summary, entry.recommendedAction, entry.source, entry.url].filter(Boolean).join(" "));
  return [
    practice,
    {title: "Draft social posts", paragraphs: ["Edit these examples to reflect your experience. Only share work you have permission to publish."],
      snippets: drafts.map(draft => ({label:draft.platform === "linkedin" ? "LinkedIn draft" : "X draft", text:draft.text}))},
    ...(news?.length ? [{ title: "AI news for your field", items: news }] : []),
  ];
}

function stageSubject(input: LifecycleEmailContext, state: AssessmentState) {
  switch (input.key) {
    case "welcome": return `Welcome to ${EMAIL_PRODUCT_NAME}, ${input.learnerName}`;
    case "day_1_next_steps": return state === "completed" ? "Your quiz results and a first project" : "Which AI skill should you practice first?";
    case "day_2_follow_up": return "Try one task with and without AI";
    case "day_3_follow_up": return "Three questions to explain your project";
    case "week_1_digest": return "Week 1 digest: your project and two ideas to share";
  }
}

function renderHtmlTemplate(input: {
  learnerName: string;
  previewText: string;
  intro: string;
  cards: LifecycleEmailCard[];
  footerLinks: Array<{ label: string; url: string }>;
}) {
  const cardsHtml = input.cards
    .map((card) => {
      const paragraphs = (card.paragraphs ?? [])
        .map((paragraph) => `<p style="margin:0 0 12px;color:#475569;line-height:1.7;">${escapeHtml(paragraph)}</p>`)
        .join("");
      const items = (card.items ?? []).length
        ? `<ul style="margin:0;padding-left:18px;color:#334155;line-height:1.7;">${(card.items ?? [])
            .map((item) => `<li style="margin:0 0 8px;">${escapeHtml(item)}</li>`)
            .join("")}</ul>`
        : "";
      const snippets = (card.snippets ?? [])
        .map(
          (snippet) => `
            <div style="margin:0 0 12px;">
              <div style="margin:0 0 6px;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#1932aa;">${escapeHtml(snippet.label)}</div>
              <div style="white-space:pre-wrap;background:#0f172a;color:#e2e8f0;border-radius:12px;padding:14px 16px;font-size:14px;line-height:1.6;">${escapeHtml(snippet.text)}</div>
            </div>
          `,
        )
        .join("");
      const cta = card.cta ? emailButton(card.cta.label, card.cta.url) : "";

      return `
        <div style="padding:20px 0;border-top:1px solid #e0e4ee;">
          <h2 style="margin:0 0 12px;font-size:18px;line-height:1.3;color:#0f172a;">${escapeHtml(card.title)}</h2>
          ${paragraphs}
          ${items}
          ${snippets}
          ${cta}
        </div>
      `;
    })
    .join("");

  const footerLinks = input.footerLinks
    .map((link) => `<a href="${escapeHtml(link.url)}" style="color:#1932aa;text-decoration:none;">${escapeHtml(link.label)}</a>`)
    .join(" &middot; ");

  return tutorEmail({
    category: "Your learning plan",
    title: `${input.learnerName}, here’s what to try next.`,
    preview: input.previewText,
    contentHtml: emailParagraph(input.intro) + cardsHtml + `
      <p style="margin:18px 0 0;color:#515c75;font-size:13px;line-height:1.6;">${footerLinks}<br>
      You are receiving this because you created a ${EMAIL_PRODUCT_NAME} workspace.</p>`,
  });
}

function renderTextTemplate(input: {
  learnerName: string;
  intro: string;
  cards: LifecycleEmailCard[];
  footerLinks: Array<{ label: string; url: string }>;
}) {
  const sections = input.cards
    .map((card) => {
      const paragraphs = (card.paragraphs ?? []).join("\n");
      const items = (card.items ?? []).map((item) => `- ${item}`).join("\n");
      const snippets = (card.snippets ?? [])
        .map((snippet) => `${snippet.label}:\n${snippet.text}`)
        .join("\n\n");
      const cta = card.cta ? `\n${card.cta.label}: ${card.cta.url}` : "";

      return [card.title, paragraphs, items, snippets].filter(Boolean).join("\n") + cta;
    })
    .join("\n\n");

  const footer = input.footerLinks.map((link) => `${link.label}: ${link.url}`).join("\n");

  return [`${input.learnerName}, here’s what to try next.`, input.intro, sections, footer].filter(Boolean).join("\n\n");
}

export function resolveLifecycleEmailKey(input: {
  anchorIso?: string | null;
  nowIso?: string;
  sentKeys: LifecycleEmailKey[];
}) {
  const sent = new Set(input.sentKeys);
  if (!sent.has("welcome")) return "welcome";
  if (!input.anchorIso) return null;

  const anchor = new Date(input.anchorIso);
  if (Number.isNaN(anchor.getTime())) return null;

  const now = input.nowIso ? new Date(input.nowIso) : new Date();
  const ageHours = (now.getTime() - anchor.getTime()) / (1000 * 60 * 60);

  if (ageHours >= 24 * 7 && !sent.has("week_1_digest")) return "week_1_digest";
  if (ageHours >= 72 && ageHours < 24 * 7 && !sent.has("day_3_follow_up")) return "day_3_follow_up";
  if (ageHours >= 48 && ageHours < 96 && !sent.has("day_2_follow_up")) return "day_2_follow_up";
  if (ageHours >= 24 && ageHours < 72 && !sent.has("day_1_next_steps")) return "day_1_next_steps";

  return null;
}

export function buildLifecycleEmail(input: LifecycleEmailContext): LifecycleEmailTemplate {
  const state = assessmentState(input.assessment);
  const starter = input.freePracticeUrl && (
    input.key === "welcome" ? {title:"Your project workspace is ready", text:"Choose a role, take a short lesson and put it to work in a draft. The tutor can help you decide what to change."} :
    input.key === "day_1_next_steps" ? {title:"Start with one decision",text:"Who will use this work, and what do they need to decide? Write one sentence in your draft, then ask the tutor what is missing."} :
    input.key === "day_2_follow_up" ? {title:"Show what you improved",text:"Check one claim against your notes. Save the change in Revision notes and preview how your work will look to a reader."} : null
  );
  const subject = starter ? starter.title : stageSubject(input, state);
  const intro = starter ? starter.text : composeIntro(input, state);
  const previewText = intro;
  const cards = starter && input.freePracticeUrl ? [{
    title:"Your free workspace",paragraphs:["Find your drafts in Projects. Only work you choose to publish goes on your site."],
    cta:{label:"Open my workspace",url:input.freePracticeUrl},
  }] : buildCards(input, state);
  const dashboardUrl = input.dashboardUrl ?? `${normalizeBaseUrl(input.baseUrl)}/dashboard/`;
  const dashboardTrackingUrl = input.dashboardTrackingUrl ?? dashboardUrl;
  const publicProfileUrl = input.publicProfileUrl;
  const publicProfileTrackingUrl = input.publicProfileTrackingUrl ?? publicProfileUrl;
  const footerLinks = [
    { label: "Dashboard", url: dashboardTrackingUrl },
    ...(publicProfileUrl && publicProfileTrackingUrl ? [{ label: "Public profile", url: publicProfileTrackingUrl }] : []),
  ];

  return {
    key: input.key,
    subject,
    previewText,
    html: renderHtmlTemplate({
      learnerName: input.learnerName,
      previewText,
      intro,
      cards,
      footerLinks,
    }),
    text: renderTextTemplate({
      learnerName: input.learnerName,
      intro,
      cards,
      footerLinks,
    }),
  };
}
