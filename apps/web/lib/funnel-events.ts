export const ADMIN_ANALYTICS_WINDOWS = ["1d", "7d", "30d", "90d", "all"] as const;

export type AdminAnalyticsWindow = (typeof ADMIN_ANALYTICS_WINDOWS)[number];

/**
 * Career Map + Proof Studio funnel (2026-11-25). Names are fixed by the plan;
 * client code sends them with captureAnalyticsEvent and they are persisted
 * like the other steps above.
 */
export const CAREER_MAP_FUNNEL_EVENTS = [
  "career_map_started",
  "career_map_completed",
  "career_map_failed",
  "career_map_viewed",
  "career_map_email_captured",
  "career_map_signup_clicked",
  "proof_site_published",
  "voice_model_tuned",
  "voice_model_published",
  "voice_model_public_run",
  "build_log_published",
  "remapped_route_viewed",
] as const;

/**
 * Model Lab funnel (2026-12-08). `model_lab_viewed`, `model_lab_resume_kit_copied`
 * and `model_lab_sensitive_warning_shown` are sent by the lab page; the run,
 * compare and public-card events are recorded server-side by /api/model-lab/*.
 */
export const MODEL_LAB_FUNNEL_EVENTS = [
  "model_lab_viewed",
  "model_lab_run_started",
  "model_lab_run_completed",
  "model_lab_run_failed",
  "model_lab_compare_run",
  "model_lab_public_card_changed",
  "model_lab_resume_kit_copied",
  "model_lab_sensitive_warning_shown",
] as const;

export type ModelLabFunnelEventKey = (typeof MODEL_LAB_FUNNEL_EVENTS)[number];

export type CareerMapFunnelEventKey = (typeof CAREER_MAP_FUNNEL_EVENTS)[number];

export const PRACTICE_EVENTS = [
  "practice_offered",
  "practice_role_changed",
  "practice_launched",
  "practice_viewed",
  "practice_started",
  "practice_answered",
  "practice_feedback",
  "practice_revised",
  "practice_completed",
  "practice_downloaded",
  "practice_copied",
  "practice_save_clicked",
  "practice_saved",
  "practice_returned",
  "practice_upgrade_clicked",
  "practice_email_landed",
  "practice_email_engaged",
  "practice_deleted",
  "practice_error",
  "practice_account_return",
  "practice_tutor",
  "practice_next",
] as const;

export const WORKSPACE_EVENTS = [
  "workspace_started",
  "workspace_experience_submitted",
  "workspace_question_viewed",
  "workspace_goal",
  "workspace_answered",
  "workspace_skipped",
  "workspace_lesson_recommended",
  "workspace_matched",
  "workspace_role_compared",
  "workspace_role_selected",
  "workspace_opened",
  "workspace_screen",
  "workspace_help_opened",
  "workspace_help_dismissed",
  "workspace_created",
  "workspace_outline",
  "workspace_starter_opened",
  "workspace_starter_edited",
  "workspace_draft_saved",
  "workspace_returned",
  "workspace_tutor_asked",
  "workspace_tutor_reply",
  "workspace_applied",
  "workspace_edit_undone",
  "workspace_added",
  "workspace_note_saved",
  "workspace_sample_added",
  "workspace_lesson_opened",
  "workspace_lesson_completed",
  "workspace_publish_requested",
  "workspace_published",
  "workspace_unpublished",
  "workspace_requested",
  "workspace_gate_viewed",
  "workspace_gate_dismissed",
  "workspace_plans_viewed",
  "workspace_checkout_intent",
  "workspace_email_requested",
  "workspace_email_accepted",
  "workspace_email_return",
  "workspace_error",
] as const;
export const CLIENT_PERSISTED_FUNNEL_EVENTS = new Set([
  ...WORKSPACE_EVENTS,
  "ui_clicked",
  "job_studio_outcome",
  "application_tool_used",
  "ui_field_changed",
  ...PRACTICE_EVENTS,
  "landing_page_viewed",
  "landing_cta_clicked",
  "learn_page_viewed",
  "learn_cta_clicked",
  "auth_sign_up_page_viewed",
  "auth_sign_up_completed",
  "auth_sign_in_completed",
  "onboarding_viewed",
  "onboarding_assessment_funnel_step",
  "onboarding_continue_to_dashboard",
  "assessment_started",
  "assessment_completed",
  "onboarding_completed",
  "anonymous_assessment_started",
  "anonymous_assessment_completed",
  "assessment_email_captured",
  "assessment_report_viewed",
  "billing_hard_gate_viewed",
  "billing_portal_opened",
  "dashboard_signed_in_landed",
  "career_map_started",
  "career_map_completed",
  "career_map_failed",
  "career_map_viewed",
  "career_map_email_captured",
  "career_map_signup_clicked",
  "proof_site_published",
  "voice_model_tuned",
  "voice_model_published",
  "voice_model_public_run",
  "build_log_published",
  "remapped_route_viewed",
  "model_lab_viewed",
  "model_lab_resume_kit_copied",
  "model_lab_sensitive_warning_shown",
] as const);

export type PersistedFunnelEventKey =
  | "landing_page_viewed"
  | "landing_cta_clicked"
  | "learn_page_viewed"
  | "learn_cta_clicked"
  | "auth_sign_up_page_viewed"
  | "auth_sign_up_completed"
  | "auth_sign_in_completed"
  | "onboarding_viewed"
  | "onboarding_assessment_funnel_step"
  | "onboarding_continue_to_dashboard"
  | "assessment_started"
  | "assessment_completed"
  | "onboarding_completed"
  | "anonymous_assessment_started"
  | "anonymous_assessment_completed"
  | "assessment_email_captured"
  | "assessment_report_viewed"
  | "billing_hard_gate_viewed"
  | "dashboard_signed_in_landed"
  | "billing_checkout_started"
  | "billing_checkout_completed"
  | "billing_first_paid_invoice"
  | "billing_pass_purchased"
  | "billing_portal_opened"
  | "project_created"
  | "guest_session_claimed"
  | "career_map_started"
  | "career_map_completed"
  | "career_map_failed"
  | "career_map_viewed"
  | "career_map_email_captured"
  | "career_map_signup_clicked"
  | "proof_site_published"
  | "voice_model_tuned"
  | "voice_model_published"
  | "voice_model_public_run"
  | "build_log_published"
  | "remapped_route_viewed"
  | "ui_clicked"
  | "job_studio_outcome"
  | "application_tool_used"
  | "ui_field_changed"
  | (typeof WORKSPACE_EVENTS)[number]
  | (typeof PRACTICE_EVENTS)[number]
  | ModelLabFunnelEventKey;

export type PersistedFunnelEventRecord = {
  id?: string;
  eventKey: PersistedFunnelEventKey | string;
  eventId?: string | null;
  occurredAt: string;
  visitorId?: string | null;
  authUserId?: string | null;
  learnerProfileId?: string | null;
  onboardingSessionId?: string | null;
  projectId?: string | null;
  funnel?: string | null;
  step?: string | null;
  path?: string | null;
  pageUrl?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  utmContent?: string | null;
  utmTerm?: string | null;
  firstUtmSource?: string | null;
  firstUtmMedium?: string | null;
  firstUtmCampaign?: string | null;
  firstUtmContent?: string | null;
  firstUtmTerm?: string | null;
  landingPath?: string | null;
  firstLandingPath?: string | null;
  referrer?: string | null;
  firstReferrer?: string | null;
  paidSource?: string | null;
  properties?: Record<string, unknown>;
};

export function shouldPersistClientFunnelEvent(event: string): event is PersistedFunnelEventKey {
  return CLIENT_PERSISTED_FUNNEL_EVENTS.has(event as never);
}

export function resolveAdminAnalyticsWindow(value: string | null | undefined): AdminAnalyticsWindow {
  if (!value) return "30d";
  return ADMIN_ANALYTICS_WINDOWS.includes(value as AdminAnalyticsWindow)
    ? (value as AdminAnalyticsWindow)
    : "30d";
}

export function windowStartForAnalytics(
  window: AdminAnalyticsWindow,
  now: string | Date = new Date(),
) {
  if (window === "all") return null;
  const date = typeof now === "string" ? new Date(now) : new Date(now);
  const next = new Date(date);
  const days =
    window === "1d" ? 1 : window === "7d" ? 7 : window === "30d" ? 30 : 90;
  next.setUTCDate(next.getUTCDate() - days);
  return next.toISOString();
}
