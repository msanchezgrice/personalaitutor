-- Model lab (Proof Studio): real LoRA fine-tuning on River (river.ai).
--
-- A learner trains a small open model on the writing samples of one of their
-- voice models, then compares it with the untuned base model. The web app
-- reads and writes these tables with the service role only; RLS is on and
-- every privilege is revoked from anon/authenticated, like the other Proof
-- Studio tables. Additive only: no existing table changes.

create table if not exists public.model_lab_runs (
  id uuid primary key default gen_random_uuid(),
  learner_profile_id uuid not null references public.learner_profiles(id) on delete cascade,
  voice_model_id uuid not null references public.voice_models(id) on delete cascade,
  status text not null default 'preparing' check (status in ('preparing', 'training', 'ready', 'failed')),
  base_model text not null,
  lora_rank integer not null,
  learning_rate double precision not null,
  max_steps integer not null,
  steps integer not null default 0,
  example_count integer not null default 0,
  system_prompt text,
  -- [{ task, text }]: the chat examples the model was trained on.
  training_pairs jsonb not null default '[]'::jsonb,
  -- { task, text } held back from training, used for the held-out test; null under 6 samples.
  holdout jsonb,
  losses jsonb not null default '[]'::jsonb,
  tokens_trained integer not null default 0,
  est_cost_usd numeric(10, 4),
  -- river:// path of the saved adapter. Server-side only, never sent to the browser.
  checkpoint_path text,
  -- { task, real, base, tuned } once the held-out test has run.
  eval jsonb,
  error_code text,
  error_message text,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists model_lab_runs_profile_idx on public.model_lab_runs (learner_profile_id, created_at desc);
create index if not exists model_lab_runs_model_idx on public.model_lab_runs (voice_model_id, created_at desc);
create index if not exists model_lab_runs_created_idx on public.model_lab_runs (created_at desc);

create table if not exists public.model_lab_compares (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.model_lab_runs(id) on delete cascade,
  learner_profile_id uuid not null references public.learner_profiles(id) on delete cascade,
  prompt text not null,
  base_output text,
  tuned_output text,
  created_at timestamptz not null default now()
);

create index if not exists model_lab_compares_profile_idx on public.model_lab_compares (learner_profile_id, created_at desc);
create index if not exists model_lab_compares_run_idx on public.model_lab_compares (run_id, created_at desc);

alter table public.model_lab_runs enable row level security;
alter table public.model_lab_compares enable row level security;

revoke all on table public.model_lab_runs from anon, authenticated;
revoke all on table public.model_lab_compares from anon, authenticated;
