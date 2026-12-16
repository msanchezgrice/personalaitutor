-- All operations are server-side. The owner is derived from the authenticated account.
create table public.job_studio_watches (
  owner text not null check (owner ~ '^[a-f0-9]{64}$'),
  id text not null check (id ~ '^[a-f0-9]{32}$'),
  state jsonb not null check (jsonb_typeof(state)='object' and octet_length(state::text)<48000),
  due_at timestamptz,
  revision bigint not null default 1,
  primary key (owner,id)
);
create index job_studio_watch_due on public.job_studio_watches(due_at) where due_at is not null;
create table public.job_studio_boards (
  source text primary key,
  board jsonb not null,
  refreshed timestamptz not null default now()
);
alter table public.job_studio_boards enable row level security;
alter table public.job_studio_watches enable row level security;
revoke all on public.job_studio_boards, public.job_studio_watches from public,anon,authenticated;
grant select,insert,update,delete on public.job_studio_boards, public.job_studio_watches to service_role;

-- Serialize inserts per account so parallel tabs cannot exceed the budget.
create function public.job_studio_watch_limit() returns trigger language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.owner,1));
  if (select count(*) from public.job_studio_watches where owner=new.owner and id<>new.id)>=5 then
    raise exception 'Search limit reached' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger watch_quota before insert on public.job_studio_watches
 for each row execute function public.job_studio_watch_limit();

-- A revision check on completion prevents a stale worker from undoing a pause or removal.
create function public.job_studio_watch_batch() returns setof public.job_studio_watches
language sql set search_path = '' as $$
  with due as (
    select owner,id from public.job_studio_watches
    where due_at<=now() order by due_at limit 8 for update skip locked
  )
  update public.job_studio_watches w set due_at=now()+interval '10 minutes',revision=w.revision+1
  from due where w.owner=due.owner and w.id=due.id returning w.*;
$$;
revoke all on function public.job_studio_watch_limit(), public.job_studio_watch_batch() from public,anon,authenticated;
grant execute on function public.job_studio_watch_batch() to service_role;
