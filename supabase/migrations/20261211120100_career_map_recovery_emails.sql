-- Career Map follow-up emails (2026-12-11): one row per (map, touch) claimed
-- before a follow-up is sent, then marked sent or failed with a reason.
--
-- The live database already has this table (created by unfinished work, 0 rows,
-- no migration record) with exactly the definition below and a partial unique
-- index on (email, touch_number) for rows that are sending or sent; both stay.
-- This migration adds the per-map claim: (career_map_id, touch_number) is
-- unique whatever the status, so a map never gets the same touch twice, even
-- after a failed attempt. Every statement is safe to re-run.
--
-- RLS on, no policies, every privilege revoked from anon/authenticated.

create table if not exists public.career_map_recovery_emails (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(btrim(email))),
  touch_number integer not null check (touch_number in (1, 2)),
  campaign_key text not null,
  career_map_id uuid references public.career_maps(id) on delete set null,
  career_map_token text,
  primary_title text,
  email_captured_at timestamptz,
  status text not null default 'sending' check (status in ('sending', 'sent', 'failed')),
  subject text not null,
  provider text not null default 'resend',
  provider_message_id text,
  error_code text,
  error_message text,
  metadata jsonb not null default '{}'::jsonb,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Each address gets each touch at most once (across all of its maps).
create unique index if not exists career_map_recovery_emails_email_touch_uidx
  on public.career_map_recovery_emails (email, touch_number)
  where status in ('sending', 'sent');

-- Each map gets each touch at most once, failed attempts included (no retries).
create unique index if not exists career_map_recovery_emails_map_touch_uidx
  on public.career_map_recovery_emails (career_map_id, touch_number)
  where career_map_id is not null;

create index if not exists career_map_recovery_emails_provider_msg_idx
  on public.career_map_recovery_emails (provider_message_id)
  where provider_message_id is not null;

create index if not exists career_map_recovery_emails_email_created_idx
  on public.career_map_recovery_emails (email, created_at desc);

alter table public.career_map_recovery_emails enable row level security;
revoke all on public.career_map_recovery_emails from anon, authenticated;
