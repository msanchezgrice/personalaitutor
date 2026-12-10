-- Dashboard read paths filter these tables by learner (or project) and sort by time.
-- Without these indexes every dashboard load scans the whole table:
-- measured 2026-12-10 on production: agent_job_events (2.0M rows) 880 ms,
-- daily_update_emails (405k rows) 600 ms, per request.
--
-- Production was built by hand on 2026-12-10 with `create index concurrently`,
-- one statement at a time. This file exists so a fresh database gets the same
-- indexes: plain `create index if not exists` is safe inside a migration
-- transaction and is a no-op where the index already exists.

create index if not exists agent_job_events_profile_created_idx
  on public.agent_job_events (learner_profile_id, created_at desc);

create index if not exists daily_update_emails_profile_created_idx
  on public.daily_update_emails (learner_profile_id, created_at desc);

create index if not exists agent_jobs_profile_status_created_idx
  on public.agent_jobs (learner_profile_id, status, created_at desc);

create index if not exists build_log_entries_project_created_idx
  on public.build_log_entries (project_id, created_at);

create index if not exists project_artifacts_project_created_idx
  on public.project_artifacts (project_id, created_at);

create index if not exists onboarding_sessions_profile_created_idx
  on public.onboarding_sessions (learner_profile_id, created_at desc);

create index if not exists assessment_attempts_profile_updated_idx
  on public.assessment_attempts (learner_profile_id, updated_at desc);

create index if not exists social_drafts_profile_created_idx
  on public.social_drafts (learner_profile_id, created_at desc);
