-- Additive migration for 90-Day Career Switch one-time pass ($99)
-- Preserves all existing subscription rows and RLS policies.

alter table if exists public.billing_subscriptions
  add column if not exists plan_type text not null default 'subscription',
  add column if not exists stripe_checkout_session_id text,
  add column if not exists stripe_payment_intent_id text,
  add column if not exists pass_expires_at timestamptz;

create unique index if not exists billing_subscriptions_checkout_session_uidx
  on public.billing_subscriptions (stripe_checkout_session_id)
  where stripe_checkout_session_id is not null;

create index if not exists billing_subscriptions_pass_expires_idx
  on public.billing_subscriptions (plan_type, pass_expires_at desc)
  where plan_type = 'career_switch_90d';
