-- Contact enrichment (2026-12-08).
-- Additive only: two new tables, no changes to existing ones.
-- Do not apply automatically; run via `supabase db push`.
--
-- An email given to us (a career map saved by email, or a new account) is
-- looked up once with EnformionGO Person Search. Everything the provider
-- returns is stored here (`raw`) along with a normalised `summary`.
--
-- Access model: RLS enabled with NO policies and all grants revoked from
-- anon/authenticated. Only the service-role client (apps/web/lib/supabase-admin.ts)
-- reads or writes these tables, and only admin surfaces show them.

-- ---------------------------------------------------------------------------
-- One row per email (lower-case). status:
--   pending      provider call in flight
--   found        provider matched at least one person
--   not_found    provider matched no one
--   error        provider call failed (retried after 24 hours)
--   skipped_gpc  the browser sent Global Privacy Control; never looked up
--   opted_out    reserved; opted-out emails are not written today
-- ---------------------------------------------------------------------------
create table if not exists public.contact_enrichments (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  source text not null check (source in ('career_map', 'signup')),
  career_map_id uuid references public.career_maps(id) on delete set null,
  learner_profile_id uuid references public.learner_profiles(id) on delete set null,
  provider text not null default 'enformiongo',
  status text not null default 'pending'
    check (status in ('pending', 'found', 'not_found', 'error', 'skipped_gpc', 'opted_out')),
  match_count integer,
  summary jsonb,
  raw jsonb,
  error text,
  requested_at timestamptz not null default now(),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists contact_enrichments_status_idx on public.contact_enrichments (status);
create index if not exists contact_enrichments_created_idx on public.contact_enrichments (created_at desc);
create index if not exists contact_enrichments_requested_idx on public.contact_enrichments (requested_at desc);
create index if not exists contact_enrichments_profile_idx
  on public.contact_enrichments (learner_profile_id)
  where learner_profile_id is not null;

-- ---------------------------------------------------------------------------
-- Opt-outs: a salted sha256 of the lower-cased email, never the email itself.
-- ---------------------------------------------------------------------------
create table if not exists public.contact_enrichment_optouts (
  email_hash text primary key,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists contact_enrichment_optouts_created_idx on public.contact_enrichment_optouts (created_at desc);

alter table public.contact_enrichments enable row level security;
alter table public.contact_enrichment_optouts enable row level security;

revoke all on table public.contact_enrichments from anon, authenticated;
revoke all on table public.contact_enrichment_optouts from anon, authenticated;
