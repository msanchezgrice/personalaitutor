export type SkillStatus = "not_started" | "in_progress" | "built" | "verified";
export type ThemeMode = "dark" | "light";

export type SituationStatus =
  | "employed"
  | "unemployed"
  | "student"
  | "founder"
  | "freelancer"
  | "career_switcher";

export type GoalType =
  | "build_business"
  | "upskill_current_job"
  | "find_new_role"
  | "showcase_for_job"
  | "learn_foundations"
  | "ship_ai_projects";

export type AcquisitionAttributionPoint = {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  utmTerm?: string;
  /** Ad platform campaign id (Meta `{{campaign.id}}`). */
  utmId?: string;
  /** Ad platform ad id (Meta `{{ad.id}}`). */
  adId?: string;
  fbclid?: string;
  twclid?: string;
  liFatId?: string;
  gclid?: string;
  msclkid?: string;
  referrer?: string;
  landingPath?: string;
  capturedAt?: string;
};

export type AcquisitionAttribution = {
  first?: AcquisitionAttributionPoint;
  last?: AcquisitionAttributionPoint;
};

export type CareerPath = {
  id: string;
  name: string;
  coreSkillDomain: string;
  modules: string[];
  tools: string[];
  roles: string[];
};

export type ModuleTrack = {
  id: string;
  careerPathId: string;
  title: string;
  summary: string;
};

export type VerificationPolicy = {
  moduleMinScore: number;
  projectMinScore: number;
  builtMinArtifacts: number;
};

export type UserSkill = {
  skill: string;
  status: SkillStatus;
  score: number;
  evidenceCount: number;
};

export type UserProfile = {
  id: string;
  handle: string;
  name: string;
  avatarUrl?: string | null;
  contactEmail?: string | null;
  stripeCustomerId?: string | null;
  headline: string;
  bio: string;
  careerPathId: string;
  skills: UserSkill[];
  tools: string[];
  socialLinks: {
    linkedin?: string;
    x?: string;
    website?: string;
    github?: string;
  };
  published: boolean;
  tokensUsed: number;
  goals: GoalType[];
  acquisition?: AcquisitionAttribution;
  createdAt: string;
  updatedAt: string;
};

export type ArtifactKind =
  | "website"
  | "pptx"
  | "pdf"
  | "resume_docx"
  | "resume_pdf"
  | "proof_link"
  | "proof_upload";

export type ProjectArtifact = {
  kind: ArtifactKind | string;
  url: string;
  createdAt: string;
  metadata?: Record<string, unknown>;
};

export type ProjectModuleStepStatus = "not_started" | "in_progress" | "completed";

export type ProjectModuleStep = {
  id: string;
  projectId: string;
  userId: string;
  stepKey: string;
  title: string;
  orderIndex: number;
  status: ProjectModuleStepStatus;
  completedAt: string | null;
  updatedAt: string;
};

export type BuildLogEntry = {
  id: string;
  projectId: string;
  userId: string;
  message: string;
  level: "info" | "success" | "warn" | "error";
  createdAt: string;
  metadata?: Record<string, unknown>;
};

export type Project = {
  id: string;
  userId: string;
  slug: string;
  title: string;
  description: string;
  state: "idea" | "planned" | "building" | "built" | "showcased" | "archived";
  artifacts: ProjectArtifact[];
  moduleSteps: ProjectModuleStep[];
  buildLog: BuildLogEntry[];
  createdAt: string;
  updatedAt: string;
};

export type AgentJobStatus =
  | "queued"
  | "claimed"
  | "running"
  | "waiting_on_user"
  | "completed"
  | "failed"
  | "cancelled";

export type AgentJob = {
  id: string;
  projectId: string | null;
  userId: string | null;
  type: string;
  payload: Record<string, unknown>;
  status: AgentJobStatus;
  attempts: number;
  maxAttempts: number;
  createdAt: string;
  updatedAt: string;
  leaseUntil: string | null;
  lastErrorCode: string | null;
};

export type AgentJobEvent = {
  id: string;
  jobId: string;
  userId: string | null;
  projectId: string | null;
  type: string;
  message: string;
  createdAt: string;
  payload?: Record<string, unknown>;
};

export type OnboardingSession = {
  id: string;
  userId: string;
  situation: SituationStatus | null;
  careerPathId: string | null;
  linkedinUrl: string | null;
  resumeFilename: string | null;
  aiKnowledgeScore: number | null;
  goals: GoalType[];
  intakeProfile?: Record<string, unknown>;
  acquisition?: AcquisitionAttribution;
  status: "started" | "collecting" | "assessment_pending" | "ready_for_dashboard";
  createdAt: string;
  updatedAt: string;
};

export type AssessmentAttempt = {
  id: string;
  userId: string;
  score: number;
  startedAt: string;
  submittedAt: string | null;
  answers: Array<{ questionId: string; value: number }>;
  recommendedCareerPathIds: string[];
};

export type VerificationEvent = {
  id: string;
  userId: string;
  projectId: string | null;
  skill: string;
  eventType:
    | "module_started"
    | "module_completed"
    | "artifact_generated"
    | "verification_passed"
    | "verification_revoked";
  details: Record<string, unknown>;
  createdAt: string;
};

export type SocialPlatform = "linkedin" | "x";
export type PublishMode = "api" | "composer";

export type SocialDraft = {
  id: string;
  userId: string;
  projectId: string | null;
  platform: SocialPlatform;
  text: string;
  ogUrl: string;
  shareUrl: string;
  status: "draft" | "published" | "failed";
  createdAt: string;
  updatedAt: string;
};

export type OAuthConnection = {
  userId: string;
  platform: SocialPlatform | "linkedin_profile";
  connected: boolean;
  accountLabel: string | null;
  connectedAt: string | null;
  lastErrorCode: string | null;
};

export type BillingSubscriptionStatus =
  | "none"
  | "trialing"
  | "active"
  | "expired"
  | "past_due"
  | "canceled"
  | "unpaid"
  | "incomplete"
  | "incomplete_expired"
  | "paused";

export type BillingPlanType = "subscription" | "career_switch_90d";

export type BillingPassStatus = "active" | "revoked";

export type BillingPass = {
  id?: string;
  userId: string;
  planType: "career_switch_90d";
  stripeCheckoutSessionId: string;
  stripePaymentIntentId: string | null;
  stripeCustomerId: string | null;
  stripePriceId: string;
  status: BillingPassStatus;
  purchasedAt: string;
  passExpiresAt: string;
  revokedAt?: string | null;
  revocationReason?: string | null;
  lastWebhookEventId?: string | null;
  lastWebhookReceivedAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type BillingCheckoutSessionStatus = "creating" | "open" | "completed" | "expired";

export type BillingCheckoutSessionRecord = {
  userId: string;
  plan: string;
  stripeCheckoutSessionId: string | null;
  stripeCheckoutUrl: string | null;
  idempotencyKey: string;
  attemptSeq: number;
  status: BillingCheckoutSessionStatus;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type BillingConversionDeliveryProvider = "meta" | "ga4" | "google" | "posthog";
export type BillingConversionDeliveryStatus = "sending" | "sent" | "failed";

export type BillingConversionDeliveryRecord = {
  eventId: string;
  provider: BillingConversionDeliveryProvider;
  status: BillingConversionDeliveryStatus;
  attempts: number;
  lastHttpStatus: number | null;
  lastResponse: string | null;
  sentAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type BillingSubscription = {
  userId: string;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string;
  stripePriceId: string;
  status: BillingSubscriptionStatus;
  planType?: BillingPlanType;
  stripeCheckoutSessionId?: string | null;
  stripePaymentIntentId?: string | null;
  trialEndsAt: string | null;
  currentPeriodEndsAt: string | null;
  passExpiresAt?: string | null;
  cancelAtPeriodEnd: boolean;
  lastWebhookEventId?: string | null;
  lastWebhookReceivedAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type TalentCard = {
  handle: string;
  name: string;
  avatarUrl?: string | null;
  careerType: string;
  role: string;
  status: SkillStatus;
  topSkills: string[];
  topTools: string[];
  evidenceScore: number;
};

export type EmployerLead = {
  id: string;
  employerName: string;
  employerEmail: string;
  handle: string;
  note: string;
  createdAt: string;
};

export type NewsInsight = {
  id: string;
  title: string;
  url: string;
  summary: string;
  careerPathIds: string[];
  publishedAt: string;
  learnerProfileId?: string | null;
  source?: string | null;
  category?: "capabilities" | "tools" | "job_displacement" | "policy" | "workflow";
  /** Legacy (memory/test fixtures only). The live news feed no longer sets a relevance percentage. */
  relevanceScore?: number;
  rankingScore?: number;
  /** The briefing phrases the story matched ("prior authorization"); the only relevance signal shown. */
  matchedPhrases?: string[];
  impact?: "high" | "medium" | "low";
  whyRelevant?: string;
  recommendedAction?: string;
  contextSignals?: string[];
};

export type DailyUpdate = {
  id: string;
  userId: string;
  status: "sent" | "failed";
  summary: string;
  upcomingTasks: string[];
  newsIds: string[];
  createdAt: string;
  failureCode: string | null;
};

export type DashboardAchievement = {
  key: string;
  title: string;
  description: string;
  xp: number;
  unlocked: boolean;
  unlockedAt: string | null;
};

export type DashboardBadge = {
  key: string;
  title: string;
  description: string;
  unlocked: boolean;
  unlockedAt: string | null;
};

export type DashboardGamification = {
  xpTotal: number;
  /** Visible reconciliation of xpTotal: achievements + activity == xpTotal. */
  xpBreakdown: { achievements: number; activity: number };
  level: number;
  levelLabel: string;
  levelSubtitle: string;
  levelProgressPct: number;
  levelProgressText: string;
  nextLevel: number | null;
  xpToNextLevel: number | null;
  primaryTrackId: string;
  primaryTrackName: string;
  achievements: DashboardAchievement[];
  badges: DashboardBadge[];
};

export type DashboardSummary = {
  user: UserProfile;
  projects: Project[];
  pendingJobs: AgentJob[];
  latestEvents: AgentJobEvent[];
  moduleRecommendations: ModuleTrack[];
  dailyUpdate: DailyUpdate | null;
  gamification: DashboardGamification;
};
