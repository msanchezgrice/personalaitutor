-- One unsubscribe mechanism for every non-transactional email (2026-12-11).
--
-- email_unsubscribes   one row per lower-cased address: a random token
--                      (32 bytes from a CSPRNG, base64url) used in
--                      /unsubscribe?t=<token> links and List-Unsubscribe
--                      headers, and unsubscribed_at (null = still subscribed).
--                      The row and token are created when an email is about to
--                      be sent (insert ... on conflict (email) do nothing).
--                      No secret is involved: the token is looked up, not signed.
--
-- The live database already has this table (created by unfinished work, 0 rows,
-- no migration record) with unsubscribed_at NOT NULL DEFAULT now(), where a row
-- meant "unsubscribed". This migration keeps the table and makes a row with a
-- null unsubscribed_at mean "subscribed, holds a token". Every statement is
-- safe to re-run and safe on the live table as it is.
--
-- RLS on, no policies, every privilege revoked from anon/authenticated: only
-- the service role (web app, worker) reads or writes.

create table if not exists public.email_unsubscribes (
  email text primary key check (email = lower(btrim(email))),
  scope text not null default 'all',
  source text not null default 'issued',
  reason text,
  unsubscribed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.email_unsubscribes add column if not exists token text;

-- A new row must not read as unsubscribed.
alter table public.email_unsubscribes alter column unsubscribed_at drop not null;
alter table public.email_unsubscribes alter column unsubscribed_at drop default;
alter table public.email_unsubscribes alter column scope set default 'all';
alter table public.email_unsubscribes alter column source set default 'issued';

create unique index if not exists email_unsubscribes_token_uidx
  on public.email_unsubscribes (token)
  where token is not null;

alter table public.email_unsubscribes enable row level security;
revoke all on public.email_unsubscribes from anon, authenticated;
