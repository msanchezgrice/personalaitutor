-- Pass 2 dashboard and API read indexes (2026-12-10).
-- Complements 20261210190000_dashboard_read_indexes.sql without modifying it.
--
-- Production was built by hand on 2026-12-10 with `create index concurrently`,
-- one statement at a time. This file exists so a fresh database gets the same
-- indexes: plain `create index if not exists` is safe inside a migration
-- transaction and is a no-op where the index already exists.

-- Covers proof/sandbox/publish lookups and worker active-job checks that filter
-- agent_jobs by (learner_profile_id, type, status) ordered by created_at desc.
-- Without `type` in the index, learners with thousands of completed memory.refresh
-- rows still scan all of them to find 0-1 proof_sandbox/proof_site rows.
create index if not exists agent_jobs_profile_type_status_created_idx
  on public.agent_jobs (learner_profile_id, type, status, created_at desc);

-- Covers GET /api/projects/[id]/events -> runtimeListProjectEvents(projectId),
-- which polls agent_job_events by project_id every 1s. Partial index stays tiny
-- because scheduled memory.refresh events have project_id is null.
create index if not exists agent_job_events_project_created_idx
  on public.agent_job_events (project_id, created_at asc)
  where project_id is not null;

-- Covers the ON DELETE CASCADE foreign key (agent_job_events.job_id -> agent_jobs.id).
-- Without this index, deleting old rows from agent_jobs triggers a sequential
-- scan of agent_job_events for FK verification.
create index if not exists agent_job_events_job_id_idx
  on public.agent_job_events (job_id);
