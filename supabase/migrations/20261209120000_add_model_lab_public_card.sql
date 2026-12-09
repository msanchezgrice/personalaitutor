-- Model lab public card (Proof Studio).
--
-- A learner can choose to show one finished training run on their public
-- proof page (/u/{handle}), and pin up to two of that run's side-by-side
-- compares to it. Everything is opt-in and off by default:
--   model_lab_runs.public_at          null = not shown (the default); set = shown since then
--   model_lab_runs.public_show_eval   the held-out test answers are shown too (never the real held-out text)
--   model_lab_compares.pinned_at      null = not pinned (the default); set = pinned to the public card
--
-- Additive only. The app reads these columns with a fallback: until this
-- migration is applied every run reads as not shown and nothing is pinned.
-- RLS and the revoked anon/authenticated privileges from
-- 20261208150000_add_model_lab.sql still apply; only the service role reads.

alter table public.model_lab_runs add column if not exists public_at timestamptz;
alter table public.model_lab_runs add column if not exists public_show_eval boolean not null default false;
alter table public.model_lab_compares add column if not exists pinned_at timestamptz;

create index if not exists model_lab_runs_public_idx
  on public.model_lab_runs (learner_profile_id, public_at desc)
  where public_at is not null;

create index if not exists model_lab_compares_pinned_idx
  on public.model_lab_compares (run_id)
  where pinned_at is not null;
