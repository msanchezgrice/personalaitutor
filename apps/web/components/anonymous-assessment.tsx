"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ASSESSMENT_QUIZ_QUESTIONS } from "@/lib/assessment-quiz";
import { captureAnalyticsEvent, getOrCreateFunnelVisitorId } from "@/lib/analytics";
import styles from "./assessment.module.css";

/**
 * Anonymous assessment flow — no account required. Role + goals + quiz run
 * before any gate; email is captured at the end to deliver the report.
 * Persisted server-side via /api/assessment/anonymous/* keyed by an
 * unguessable session token.
 */

type Step = "role" | "goals" | "quiz" | "generating" | "email";

const ASSESSMENT_FUNNEL = "anonymous_assessment";

const careerCategoryOptions = [
  { value: "product-manager", label: "Product Manager", path: "product-management" },
  { value: "sales", label: "Sales", path: "sales-revops" },
  { value: "customer-service", label: "Customer Service", path: "customer-support" },
  { value: "operations", label: "Operations", path: "operations" },
  { value: "hr", label: "Human Resources", path: "human-resources" },
  { value: "designer", label: "Designer", path: "branding-design" },
  { value: "marketing", label: "Marketing", path: "marketing-seo" },
  { value: "accounting", label: "Accounting", path: "operations" },
  { value: "legal", label: "Legal", path: "operations" },
  { value: "software-engineering", label: "Software Engineering", path: "software-engineering" },
  { value: "qa", label: "Quality Assurance", path: "quality-assurance" },
  { value: "other", label: "Other", path: "operations" },
] as const;

const yearsExperienceOptions = [
  { value: "0-1", label: "Less than 1 year" },
  { value: "1-3", label: "1-3 years" },
  { value: "3-5", label: "3-5 years" },
  { value: "5-10", label: "5-10 years" },
  { value: "10+", label: "10+ years" },
] as const;

const companySizeOptions = [
  { value: "", label: "Company size (optional)" },
  { value: "startup", label: "Startup (1-50)" },
  { value: "small", label: "Small (51-200)" },
  { value: "medium", label: "Medium (201-1000)" },
  { value: "large", label: "Large (1000+)" },
] as const;

const situationOptions = [
  { value: "employed", label: "Employed" },
  { value: "unemployed", label: "Unemployed" },
  { value: "student", label: "Student" },
  { value: "founder", label: "Founder" },
  { value: "freelancer", label: "Freelancer" },
  { value: "career_switcher", label: "Career Switcher" },
] as const;

const goalOptions = [
  { value: "upskill_current_job", label: "Upskill for current job" },
  { value: "find_new_role", label: "Find a new role" },
  { value: "showcase_for_job", label: "Showcase skills for a new role" },
  { value: "ship_ai_projects", label: "Ship AI projects" },
  { value: "build_business", label: "Build a business" },
  { value: "learn_foundations", label: "Learn foundations" },
] as const;

const generatingSteps = [
  "Reading your role and goals",
  "Scoring your answers against your role's market",
  "Ranking your skill gaps by market impact",
  "Drafting your 30-day plan",
  "Finalizing your AI-readiness score",
];

type StartPayload = {
  ok: boolean;
  sessionToken?: string;
  assessment?: { id: string };
  error?: { message?: string };
};

type SubmitPayload = {
  ok: boolean;
  score?: number;
  reportPath?: string;
  assessment?: { id: string };
  error?: { message?: string };
};

type EmailPayload = {
  ok: boolean;
  emailed?: boolean;
  reportPath?: string;
  error?: { message?: string };
};

async function postJson<T>(url: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", "cache-control": "no-store" },
    credentials: "same-origin",
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { ok?: boolean; error?: { message?: string } };
  if (!res.ok || !data || (typeof data === "object" && "ok" in data && !data.ok)) {
    const message =
      data && typeof data === "object" && "error" in data && data.error?.message
        ? data.error.message
        : "Request failed";
    throw new Error(message);
  }
  return data;
}

export type AssessmentViewer = {
  name: string | null;
  email: string | null;
};

export function AnonymousAssessment({ viewer = null }: { viewer?: AssessmentViewer | null }) {
  const [step, setStep] = useState<Step>("role");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generatingIndex, setGeneratingIndex] = useState(0);

  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [assessmentId, setAssessmentId] = useState<string | null>(null);

  const [careerCategory, setCareerCategory] = useState<(typeof careerCategoryOptions)[number]["value"]>("product-manager");
  const [jobTitle, setJobTitle] = useState("");
  const [yearsExperience, setYearsExperience] = useState<(typeof yearsExperienceOptions)[number]["value"]>("3-5");
  const [companySize, setCompanySize] = useState("");
  const [situation, setSituation] = useState<(typeof situationOptions)[number]["value"]>("employed");
  const [goals, setGoals] = useState<string[]>(["upskill_current_job"]);
  const [aiComfort, setAiComfort] = useState(3);
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [resumeText, setResumeText] = useState("");
  const [answers, setAnswers] = useState<Record<string, number>>({});

  const [score, setScore] = useState<number | null>(null);
  const [reportPath, setReportPath] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);

  const startedFired = useRef(false);
  const startRequested = useRef(false);

  const selectedCareer = useMemo(
    () => careerCategoryOptions.find((entry) => entry.value === careerCategory) ?? careerCategoryOptions[0],
    [careerCategory],
  );

  const analyticsContext = useMemo(
    () => ({
      funnel: ASSESSMENT_FUNNEL,
      anonymous_assessment_id: assessmentId,
      career_category: careerCategory,
      career_path_id: selectedCareer.path,
      years_experience: yearsExperience,
      situation,
      goals_count: goals.length,
      ai_comfort: aiComfort,
    }),
    [aiComfort, assessmentId, careerCategory, goals.length, selectedCareer.path, situation, yearsExperience],
  );

  const ensureSession = async (): Promise<string> => {
    if (sessionToken) return sessionToken;
    const payload = await postJson<StartPayload>("/api/assessment/anonymous/start", {
      careerPathId: selectedCareer.path,
      visitorId: getOrCreateFunnelVisitorId(),
    });
    if (!payload.sessionToken) {
      throw new Error("Unable to start the assessment");
    }
    setSessionToken(payload.sessionToken);
    if (payload.assessment?.id) setAssessmentId(payload.assessment.id);
    return payload.sessionToken;
  };

  useEffect(() => {
    if (startedFired.current) return;
    startedFired.current = true;
    captureAnalyticsEvent("anonymous_assessment_started", {
      funnel: ASSESSMENT_FUNNEL,
      step: "role",
    });
  }, []);

  useEffect(() => {
    if (startRequested.current || sessionToken) return;
    startRequested.current = true;
    void ensureSession().catch(() => {
      startRequested.current = false;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (step !== "generating") return;
    const timer = window.setInterval(() => {
      setGeneratingIndex((prev) => (prev + 1) % generatingSteps.length);
    }, 2200);
    return () => window.clearInterval(timer);
  }, [step]);

  const toggleGoal = (goal: string) => {
    setGoals((prev) => (prev.includes(goal) ? prev.filter((entry) => entry !== goal) : [...prev, goal]));
  };

  const setAnswer = (questionId: string, value: number) => {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
  };

  const answeredCount = ASSESSMENT_QUIZ_QUESTIONS.filter((question) => answers[question.id] !== undefined).length;

  const validateGoalsStep = () => {
    if (!goals.length) return "Select at least one goal.";
    if (linkedinUrl.trim()) {
      try {
        const parsed = new URL(linkedinUrl.trim());
        if (!parsed.hostname.includes("linkedin.com")) return "LinkedIn URL must be on linkedin.com.";
      } catch {
        return "LinkedIn URL format is invalid.";
      }
    }
    return null;
  };

  const runAnalysis = async () => {
    setError(null);
    if (answeredCount < ASSESSMENT_QUIZ_QUESTIONS.length) {
      setError("Answer all five questions to get an accurate score.");
      return;
    }
    setStep("generating");
    setBusy(true);
    try {
      const token = await ensureSession();
      const payload = await postJson<SubmitPayload>("/api/assessment/anonymous/submit", {
        sessionToken: token,
        careerPathId: selectedCareer.path,
        careerCategoryLabel: selectedCareer.label,
        jobTitle: jobTitle.trim() || undefined,
        yearsExperience,
        companySize: companySize || null,
        situation,
        goals,
        aiComfort,
        linkedinUrl: linkedinUrl.trim() || null,
        resumeText: resumeText.trim() || null,
        answers: ASSESSMENT_QUIZ_QUESTIONS.map((question) => ({
          questionId: question.id,
          value: answers[question.id] ?? 0,
        })),
      });

      const nextScore = typeof payload.score === "number" ? payload.score : null;
      setScore(nextScore);
      setReportPath(payload.reportPath ?? null);
      captureAnalyticsEvent("anonymous_assessment_completed", {
        ...analyticsContext,
        score: nextScore,
      });
      setStep("email");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to generate your report");
      setStep("quiz");
    } finally {
      setBusy(false);
    }
  };

  const submitEmail = async () => {
    setError(null);
    if (!sessionToken) {
      setError("Your session expired. Restart the assessment.");
      return;
    }
    setEmailBusy(true);
    try {
      const payload = await postJson<EmailPayload>("/api/assessment/anonymous/email", {
        sessionToken,
        email: email.trim(),
      });
      captureAnalyticsEvent("assessment_email_captured", {
        ...analyticsContext,
        emailed: Boolean(payload.emailed),
        score,
      });
      window.location.href = payload.reportPath ?? reportPath ?? "/assessment";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save your email");
      setEmailBusy(false);
    }
  };

  const stepIndex = step === "role" ? 1 : step === "goals" ? 2 : step === "quiz" ? 3 : step === "generating" ? 4 : 5;
  const progressPercent = stepIndex * 20;

  const choiceClass = (on: boolean) => (on ? `${styles.choice} ${styles.choiceOn}` : styles.choice);

  return (
    <div className={styles.narrow}>
      <p className={`rm-small ${styles.intro}`}>
        {viewer
          ? `Signed in as ${viewer.email ?? viewer.name ?? "your account"} · Retakes update your saved score · ~2 minutes`
          : "Free AI-readiness assessment · No account required · ~2 minutes"}
      </p>

      <div className={`rm-card rm-card--raised ${styles.card}`}>
        <div className={styles.head}>
          <h1 className="rm-h3">
            {step === "role" && "Your role"}
            {step === "goals" && "Goals and context"}
            {step === "quiz" && "Your AI habits"}
            {step === "generating" && "Building your report"}
            {step === "email" && "Your score is ready"}
          </h1>
          <span className={styles.stepCount}>Step {stepIndex} of 5</span>
        </div>

        <div className={styles.progress} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progressPercent} aria-label="Assessment progress">
          <span style={{ width: `${progressPercent}%` }} />
        </div>

        {error ? (
          <div className="rm-alert rm-alert--error" role="alert">
            {error}
          </div>
        ) : null}

        {step === "role" ? (
          <div className={styles.fields}>
            <div>
              <label className="rm-label" htmlFor="assessment-career">Career category</label>
              <select
                id="assessment-career"
                value={careerCategory}
                onChange={(event) => setCareerCategory(event.target.value as (typeof careerCategoryOptions)[number]["value"])}
                className="rm-select"
              >
                {careerCategoryOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="rm-label" htmlFor="assessment-title">Job title (optional)</label>
              <input
                id="assessment-title"
                type="text"
                value={jobTitle}
                onChange={(event) => setJobTitle(event.target.value)}
                placeholder="e.g., Senior Product Manager"
                className="rm-input"
              />
            </div>
            <div className={styles.two}>
              <div>
                <label className="rm-label" htmlFor="assessment-years">Years of experience</label>
                <select
                  id="assessment-years"
                  value={yearsExperience}
                  onChange={(event) => setYearsExperience(event.target.value as (typeof yearsExperienceOptions)[number]["value"])}
                  className="rm-select"
                >
                  {yearsExperienceOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="rm-label" htmlFor="assessment-company">Company size</label>
                <select id="assessment-company" value={companySize} onChange={(event) => setCompanySize(event.target.value)} className="rm-select">
                  {companySizeOptions.map((option) => (
                    <option key={option.value || "none"} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="rm-label" htmlFor="assessment-situation">Current situation</label>
              <select
                id="assessment-situation"
                value={situation}
                onChange={(event) => setSituation(event.target.value as (typeof situationOptions)[number]["value"])}
                className="rm-select"
              >
                {situationOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : null}

        {step === "goals" ? (
          <div className={styles.fields}>
            <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
              <legend className="rm-label">What are you here to do?</legend>
              <div className={styles.choices}>
                {goalOptions.map((goal) => {
                  const checked = goals.includes(goal.value);
                  return (
                    <label key={goal.value} className={choiceClass(checked)}>
                      <input type="checkbox" checked={checked} onChange={() => toggleGoal(goal.value)} />
                      {goal.label}
                    </label>
                  );
                })}
              </div>
            </fieldset>
            <div>
              <p className="rm-label" id="assessment-comfort">How comfortable are you with AI tools today?</p>
              <div className={styles.choices3} role="group" aria-labelledby="assessment-comfort">
                {[
                  { value: 2, label: "Beginner" },
                  { value: 3, label: "Intermediate" },
                  { value: 5, label: "Advanced" },
                ].map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setAiComfort(option.value)}
                    className={choiceClass(aiComfort === option.value)}
                    aria-pressed={aiComfort === option.value}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="rm-label" htmlFor="assessment-linkedin">LinkedIn profile (optional)</label>
              <input
                id="assessment-linkedin"
                type="url"
                value={linkedinUrl}
                onChange={(event) => setLinkedinUrl(event.target.value)}
                placeholder="https://linkedin.com/in/your-profile"
                className="rm-input"
              />
            </div>
            <div>
              <label className="rm-label" htmlFor="assessment-resume">Paste your resume or LinkedIn summary (optional — sharpens your report)</label>
              <textarea
                id="assessment-resume"
                value={resumeText}
                onChange={(event) => setResumeText(event.target.value)}
                rows={4}
                placeholder="A few lines about what you do, what you've shipped, and the tools you use..."
                className="rm-textarea"
              />
            </div>
          </div>
        ) : null}

        {step === "quiz" ? (
          <div className={styles.fields}>
            {ASSESSMENT_QUIZ_QUESTIONS.map((question, index) => (
              <div key={question.id} role="group" aria-labelledby={`assessment-q-${question.id}`}>
                <p className={styles.question} id={`assessment-q-${question.id}`}>
                  <span className={styles.questionNo}>{index + 1}.</span>
                  {question.question}
                </p>
                <div className={styles.scale}>
                  {[1, 2, 3, 4, 5].map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setAnswer(question.id, value)}
                      className={choiceClass(answers[question.id] === value)}
                      aria-pressed={answers[question.id] === value}
                    >
                      {value}
                    </button>
                  ))}
                </div>
                <div className={styles.scaleLabels}>
                  <span>{question.lowLabel}</span>
                  <span>{question.highLabel}</span>
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {step === "generating" ? (
          <div className={styles.center} style={{ paddingBlock: 32 }}>
            <div className={styles.spinner} aria-hidden />
            <h2 className="rm-h4">Analyzing your answers…</h2>
            <div className={`rm-alert rm-alert--success ${styles.status}`} role="status">
              {generatingSteps[generatingIndex]}
            </div>
            <p className="rm-small">This usually takes 15-30 seconds.</p>
          </div>
        ) : null}

        {step === "email" ? (
          <div className={styles.center}>
            <div
              className={styles.ring}
              style={{ background: `conic-gradient(var(--rm-green) ${(score ?? 0) * 3.6}deg, var(--rm-hairline) 0deg)` }}
            >
              <div className={styles.ringInner}>
                <span className={styles.ringScore} style={{ color: "var(--rm-green-deep)" }}>{score ?? "–"}</span>
                <span className={styles.ringLabel}>AI-readiness</span>
              </div>
            </div>
            <h2 className="rm-h3">Your AI-readiness score is {score ?? "ready"}.</h2>
            <p className="rm-p" style={{ maxWidth: "30em" }}>
              {viewer
                ? "Your full report — strengths, skill gaps ranked by market impact, and a 30-day plan — is saved to your account."
                : "Your full report — strengths, skill gaps ranked by market impact, and a 30-day plan — is ready. Enter your email and we'll send you the link so you can come back to it any time."}
            </p>
            {viewer ? (
              <>
                <div className={styles.buttons}>
                  <a href={reportPath ?? "/dashboard/"} className="rm-btn rm-btn--primary">
                    View full report
                  </a>
                  <a href="/dashboard/" className="rm-btn rm-btn--secondary">
                    Back to dashboard
                  </a>
                </div>
                <p className="rm-small">Retakes append to your score history and re-anchor your 30-day plan to this week.</p>
              </>
            ) : (
              <>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    void submitEmail();
                  }}
                  className={styles.emailForm}
                >
                  <label htmlFor="assessment-email" className="rm-sr-only">Email</label>
                  <input
                    id="assessment-email"
                    type="email"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@work-email.com"
                    className="rm-input"
                  />
                  <button type="submit" disabled={emailBusy} className="rm-btn rm-btn--primary">
                    {emailBusy ? "Opening…" : "See your full report"}
                  </button>
                </form>
                <p className="rm-small">No spam — one email with your report link. Creating an account is optional.</p>
              </>
            )}
          </div>
        ) : null}

        {step === "role" || step === "goals" || step === "quiz" ? (
          <div className={styles.nav}>
            <button
              type="button"
              className="rm-btn rm-btn--secondary"
              onClick={() => {
                setError(null);
                setStep((prev) => (prev === "quiz" ? "goals" : "role"));
              }}
              disabled={busy || step === "role"}
            >
              Back
            </button>
            {step !== "quiz" ? (
              <button
                type="button"
                className="rm-btn rm-btn--primary"
                onClick={() => {
                  setError(null);
                  if (step === "goals") {
                    const validation = validateGoalsStep();
                    if (validation) {
                      setError(validation);
                      return;
                    }
                  }
                  setStep((prev) => (prev === "role" ? "goals" : "quiz"));
                }}
                disabled={busy}
              >
                Continue
              </button>
            ) : (
              <button
                type="button"
                className="rm-btn rm-btn--primary"
                onClick={() => void runAnalysis()}
                disabled={busy || answeredCount < ASSESSMENT_QUIZ_QUESTIONS.length}
              >
                {busy ? "Analyzing…" : "Get my score"}
              </button>
            )}
          </div>
        ) : null}
      </div>

      {viewer ? null : (
        <p className={styles.footnote}>
          Already have an account? <a href="/sign-in?redirect_url=/dashboard/">Sign in</a>
        </p>
      )}
      <p data-assessment-legal-links="1" className={styles.legal}>
        <a href="/privacy#assessment">How we use your answers</a>
        <a href="/terms">Terms</a>
      </p>
    </div>
  );
}
