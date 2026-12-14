alter table public.career_maps add column if not exists practice_reminder boolean not null default false;

create table if not exists public.practice_work (
  learner_profile_id uuid not null references public.learner_profiles(id) on delete cascade,
  role text not null check (role ~ '^[a-z0-9][a-z0-9-]{0,89}$'),
  task smallint not null check (task between 1 and 3),
  body text not null check (char_length(body) between 1 and 900),
  updated_at timestamptz not null default now(),
  primary key (learner_profile_id,role,task)
);
alter table public.practice_work enable row level security;
revoke all on public.practice_work from anon, authenticated, public;
grant select,insert,update,delete on public.practice_work to service_role;

-- Reserve a bounded daily AI slot atomically. No IPs, drafts or map tokens here.
create table if not exists public.practice_limits (
  day date not null, client_hash text not null, calls int not null default 1,
  primary key (day, client_hash)
);
alter table public.practice_limits enable row level security;
revoke all on public.practice_limits from anon, authenticated, public;
grant select,insert,update,delete on public.practice_limits to service_role;
create or replace function public.reserve_practice_feedback(client_key text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare today date := (now() at time zone 'UTC')::date;
begin
  perform pg_advisory_xact_lock(51214121);
  delete from public.practice_limits where day < today;
  if (select coalesce(sum(calls),0) from public.practice_limits where day=today) >= 500 then return false; end if;
  insert into public.practice_limits as l(day,client_hash) values(today,client_key)
    on conflict(day,client_hash) do update set calls=l.calls+1 where l.calls<3;
  return found;
end;
$$;
revoke all on function public.reserve_practice_feedback(text) from public, anon, authenticated;
grant execute on function public.reserve_practice_feedback(text) to service_role;
