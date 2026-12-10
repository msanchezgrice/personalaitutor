-- =============================================================================
-- Retention Proposal (NOT a migration — DO NOT run automatically)
-- Date: 2026-12-10
-- Purpose: Reclaim historical bloat from worker scheduler loops measured on
-- production:
--   - agent_job_events:    ~2.05M rows (396 MB)
--   - agent_jobs:          ~946k rows  (309 MB)
--   - daily_update_emails: ~405k rows  (149 MB)
--   Total:                 ~3.40M rows (~854 MB) for ~180 learner profiles.
--
-- PREREQUISITES (verify BEFORE running any DELETE):
--   1. Worker fixes are deployed in production:
--        - createDailyUpdateForDefaultUser writes at most 1 row / 20h
--        - queueMemoryRefreshJobs checks change timestamps + 6h min interval
--        - processClaimedJob skips job.running/job.completed events for
--          scheduler_refresh_slot memory.refresh jobs
--   2. Pass 1 + Pass 2 indexes exist (especially agent_job_events_job_id_idx
--      so FK checks during DELETE FROM agent_jobs do not seq-scan).
--   3. Run Step 0 (dry-run count queries) first to confirm exact row estimates.
--
-- EXECUTION ORDER (run each block on its own, outside a single huge txn):
--   Step 0: Dry-run counts (read-only)
--   Step 1: Prune duplicate daily_update_emails for default profile (keep 1/day)
--   Step 2: Prune old memory.refresh agent_job_events (MUST run before Step 3)
--   Step 3: Prune old completed memory.refresh agent_jobs
--   Step 4: VACUUM (VERBOSE, ANALYZE) on all three tables
--   Step 5: Optional bloat/disk reclamation (REINDEX CONCURRENTLY / pg_repack)
-- =============================================================================


-- -----------------------------------------------------------------------------
-- STEP 0: Dry-run estimates (read-only)
-- Expected estimates based on 2026-12-10 production counts:
--   - daily_update_emails excess rows for default profile: ~404k of 405k (>99%)
--   - agent_job_events for memory.refresh > 7d old:        ~1.9M-2.0M of 2.05M (~95%)
--   - completed memory.refresh agent_jobs > 7d old:        ~900k-940k of 946k (~95%)
-- -----------------------------------------------------------------------------

-- 0a. Identify the default profile id (adjust external_user_id if DEFAULT_USER_ID differs)
select id, handle, external_user_id
from public.learner_profiles
where external_user_id = 'user_test_0001'
   or id::text = 'user_test_0001';

-- 0b. Count duplicate daily_update_emails rows for that profile (beyond latest 1 per UTC day)
with ranked as (
  select
    id,
    row_number() over (
      partition by learner_profile_id, date_trunc('day', created_at at time zone 'UTC')
      order by created_at desc, id desc
    ) as rn
  from public.daily_update_emails
  where learner_profile_id = (
    select id from public.learner_profiles
    where external_user_id = 'user_test_0001'
    limit 1
  )
)
select count(*) as daily_update_rows_to_delete
from ranked
where rn > 1;

-- 0c. Count memory.refresh agent_jobs older than 7 days (change interval as desired)
select
  type,
  status,
  count(*) as row_count
from public.agent_jobs
where type = 'memory.refresh'
  and status = 'completed'
  and created_at < now() - interval '7 days'
group by type, status;

-- 0d. Count agent_job_events belonging to completed memory.refresh jobs older than 7 days
--     (or matching memory.refresh noise older than 7 days)
select count(*) as memory_refresh_events_to_delete
from public.agent_job_events e
join public.agent_jobs j on j.id = e.job_id
where j.type = 'memory.refresh'
  and j.status = 'completed'
  and j.created_at < now() - interval '7 days';


-- -----------------------------------------------------------------------------
-- STEP 1: Batched delete of duplicate daily_update_emails for default profile
-- Keeps the single newest row per UTC calendar day for the default profile.
-- Estimated rows deleted: ~404,000 (~148 MB freed after vacuum).
-- Batch size: 10,000 rows (~40 iterations). Repeat until 0 rows deleted.
-- -----------------------------------------------------------------------------

-- Single batch statement (run repeatedly in psql or wrap in a client loop with
-- a short pause between batches to avoid WAL spikes and replication lag):
with target_profile as (
  select id
  from public.learner_profiles
  where external_user_id = 'user_test_0001'
  limit 1
),
ranked as (
  select
    d.id,
    row_number() over (
      partition by d.learner_profile_id, date_trunc('day', d.created_at at time zone 'UTC')
      order by d.created_at desc, d.id desc
    ) as rn
  from public.daily_update_emails d
  join target_profile p on p.id = d.learner_profile_id
),
batch as (
  select id
  from ranked
  where rn > 1
  limit 10000
)
delete from public.daily_update_emails
where id in (select id from batch);


-- -----------------------------------------------------------------------------
-- STEP 2: Batched delete of agent_job_events for old completed memory.refresh jobs
-- MUST run BEFORE Step 3 so deleting agent_jobs does not trigger massive
-- ON DELETE CASCADE fan-out.
-- Retention window: N = 7 days (adjust `interval '7 days'` if desired).
-- Estimated rows deleted: ~1,900,000 - 2,000,000 (~375 MB freed after vacuum).
-- Batch size: 20,000 rows (~100 iterations). Repeat until 0 rows deleted.
-- -----------------------------------------------------------------------------

with batch as (
  select e.id
  from public.agent_job_events e
  join public.agent_jobs j on j.id = e.job_id
  where j.type = 'memory.refresh'
    and j.status = 'completed'
    and j.created_at < now() - interval '7 days'
  limit 20000
)
delete from public.agent_job_events
where id in (select id from batch);


-- -----------------------------------------------------------------------------
-- STEP 3: Batched delete of completed memory.refresh rows in agent_jobs
-- Safe because agent_memory.refresh_slot holds the actual materialized snapshot;
-- completed memory.refresh job rows are never read by the app or worker.
-- Preserves all non-memory.refresh jobs (proof_sandbox.*, proof_site.*,
-- profile.publish, project.chat, project.generate_*, etc.) and any jobs < 7 days old.
-- Estimated rows deleted: ~900,000 - 940,000 (~295 MB freed after vacuum).
-- Batch size: 20,000 rows (~47 iterations). Repeat until 0 rows deleted.
-- -----------------------------------------------------------------------------

with batch as (
  select id
  from public.agent_jobs
  where type = 'memory.refresh'
    and status = 'completed'
    and created_at < now() - interval '7 days'
  limit 20000
)
delete from public.agent_jobs
where id in (select id from batch);


-- -----------------------------------------------------------------------------
-- STEP 4: Reclaim dead tuples and refresh planner statistics (non-blocking)
-- Run each statement individually (VACUUM cannot run inside a transaction block).
-- Marks freed pages reusable in the free-space map and updates pg_statistic so
-- the planner immediately uses accurate row estimates.
-- -----------------------------------------------------------------------------

vacuum (verbose, analyze) public.daily_update_emails;
vacuum (verbose, analyze) public.agent_job_events;
vacuum (verbose, analyze) public.agent_jobs;


-- -----------------------------------------------------------------------------
-- STEP 5 (Optional): Reclaim physical OS disk space & shrink bloated indexes
--
-- Plain VACUUM makes deleted pages reusable by Postgres but usually does not
-- return ~800 MB of empty heap/index pages to the OS.
--
-- Option A (zero write downtime, recommended for indexes):
--   reindex index concurrently public.daily_update_emails_profile_created_idx;
--   reindex index concurrently public.agent_job_events_profile_created_idx;
--   reindex index concurrently public.agent_jobs_profile_status_created_idx;
--   reindex index concurrently public.agent_jobs_profile_type_status_created_idx;
--
-- Option B (reclaims heap disk space too — acquires ACCESS EXCLUSIVE lock,
--   so ONLY run during a brief maintenance window when traffic is quiet;
--   after Steps 1-3 each table will only have a few thousand live rows, so
--   VACUUM FULL should finish in < 2 seconds per table):
--   vacuum (full, analyze) public.daily_update_emails;
--   vacuum (full, analyze) public.agent_job_events;
--   vacuum (full, analyze) public.agent_jobs;
--
-- Verify final sizes after vacuum:
--   select
--     relname,
--     pg_size_pretty(pg_total_relation_size(relid)) as total_size,
--     n_live_tup,
--     n_dead_tup
--   from pg_stat_user_tables
--   where relname in ('agent_job_events', 'agent_jobs', 'daily_update_emails')
--   order by pg_total_relation_size(relid) desc;
-- -----------------------------------------------------------------------------
