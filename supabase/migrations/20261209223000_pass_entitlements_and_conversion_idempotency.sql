-- Pass/subscription separation, in-flight checkout deduplication, and idempotent conversion relay (2026-12-09)

create table if not exists public.billing_passes (
  id uuid primary key default gen_random_uuid(),
  learner_profile_id uuid not null references public.learner_profiles(id) on delete cascade,
  plan_type text not null default 'career_switch_90d' check (plan_type in ('career_switch_90d')),
  stripe_checkout_session_id text not null unique,
  stripe_payment_intent_id text,
  stripe_customer_id text,
  stripe_price_id text not null,
  status text not null default 'active' check (status in ('active', 'revoked')),
  purchased_at timestamptz not null default now(),
  pass_expires_at timestamptz not null,
  revoked_at timestamptz,
  revocation_reason text,
  last_webhook_event_id text,
  last_webhook_received_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists billing_passes_payment_intent_uidx
  on public.billing_passes (stripe_payment_intent_id)
  where stripe_payment_intent_id is not null;

create index if not exists billing_passes_learner_expires_idx
  on public.billing_passes (learner_profile_id, pass_expires_at desc);

alter table public.billing_passes enable row level security;

drop policy if exists billing_passes_owner_select on public.billing_passes;
create policy billing_passes_owner_select
  on public.billing_passes
  for select
  using (
    exists (
      select 1
      from public.learner_profiles lp
      where lp.id = billing_passes.learner_profile_id
        and lp.auth_user_id = auth.uid()::text
    )
  );

revoke insert, update, delete, truncate on table public.billing_passes from anon, authenticated;

create table if not exists public.billing_checkout_sessions (
  learner_profile_id uuid primary key references public.learner_profiles(id) on delete cascade,
  plan text not null,
  stripe_checkout_session_id text,
  stripe_checkout_url text,
  idempotency_key text not null,
  attempt_seq integer not null default 1,
  status text not null check (status in ('creating', 'open', 'completed', 'expired')),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.billing_checkout_sessions enable row level security;
revoke all on table public.billing_checkout_sessions from anon, authenticated;

create unique index if not exists learner_funnel_events_event_key_event_id_uidx
  on public.learner_funnel_events (event_key, event_id)
  where event_id is not null;

create table if not exists public.billing_conversion_deliveries (
  event_id text not null,
  provider text not null check (provider in ('meta', 'ga4', 'google', 'posthog')),
  status text not null check (status in ('sending', 'sent', 'failed')),
  attempts integer not null default 1,
  last_http_status integer,
  last_response text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (event_id, provider)
);

alter table public.billing_conversion_deliveries enable row level security;
revoke all on table public.billing_conversion_deliveries from anon, authenticated;
