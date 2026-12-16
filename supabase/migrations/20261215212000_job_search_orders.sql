-- The application pass is independent of the 90-day training plan.
create table public.job_search_orders (
  id text primary key check (id ~ '^cs_live_[A-Za-z0-9_]+$'),
  sid text not null check (sid ~ '^[0-9a-f]{64}$'),
  job text not null check (job ~ '^[0-9a-f]{32}$'),
  nonce uuid not null unique,
  created_at timestamptz not null default now(),
  intent text unique check (intent ~ '^pi_[A-Za-z0-9_]+$'),
  paid smallint not null default 0 check (paid in (-1,0,1)),
  expires bigint not null default 0,
  check ((paid=0 and intent is null and expires=0)
      or (paid=1 and intent is not null and expires>0)
      or (paid=-1 and intent is not null and expires=0))
);
alter table public.job_search_orders enable row level security;
revoke all on public.job_search_orders from public, anon, authenticated;
grant select, insert, update on public.job_search_orders to service_role;
create index job_search_active on public.job_search_orders(sid,expires desc) where paid=1;
create index job_search_pending on public.job_search_orders(sid,job,created_at desc) where paid=0;
