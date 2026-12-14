
-- One private, revisioned workspace and one separately published snapshot per learner.
create table public.learner_workspaces (
 learner_profile_id uuid primary key references public.learner_profiles(id) on delete cascade,
 work jsonb not null check(jsonb_typeof(work)='object' and octet_length(work::text)<=750000),
 revision integer not null default 1,
 updated_at timestamptz not null default now(),
 published_handle text unique,
 public_work jsonb,
 published_at timestamptz,
 reminders_from timestamptz,
 reminder_address_hash text,
 first_reminder timestamptz,
 second_reminder timestamptz,
 link_requested_at timestamptz,
 constraint valid_publication check ((public_work is null)=(published_handle is null))
);
create index workspace_reminder_queue on public.learner_workspaces(reminders_from) where reminders_from is not null and second_reminder is null;
create table public.workspace_requests (
 learner_profile_id uuid references public.learner_profiles(id) on delete cascade,
 feature text check(feature in ('domain','verification')),
 created_at timestamptz default now(),
 status text not null default 'requested',
 primary key (learner_profile_id,feature)
);
create table public.workspace_usage (
 day date, scope text, units int not null default 0,
 primary key(day,scope)
);
alter table public.learner_workspaces enable row level security;
alter table public.workspace_usage enable row level security;
alter table public.workspace_requests enable row level security;
revoke all on public.learner_workspaces,public.workspace_usage,public.workspace_requests from public,anon,authenticated;
grant select,insert,update,delete on public.learner_workspaces,public.workspace_usage,public.workspace_requests to service_role;
-- Atomically reserve a daily reply and a global anonymous cost slot. Release failed generations.
create function public.workspace_reply(p_scope text,p_day date,p_paid boolean,p_release boolean default false)
returns int language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
 perform pg_advisory_xact_lock(91214112);
 if p_release then
  update public.workspace_usage set units=greatest(units-1,0) where day=p_day and scope in(p_scope,case when p_paid then null else 'free' end);
  return 0;
 end if;
 if p_day<>(now() at time zone 'UTC')::date then return -2; end if;
 delete from public.workspace_usage where day < p_day-1;
 if not p_paid and coalesce((select units from public.workspace_usage where day=p_day and scope='free'),0)>=1200 then return -2; end if;
 insert into public.workspace_usage as u(day,scope,units) values(p_day,p_scope,1)
 on conflict(day,scope) do update set units=u.units+1 where u.units<case when p_paid then 120 else 5 end returning units into n;
 if n is null then return -1; end if;
 if not p_paid then
  insert into public.workspace_usage as u(day,scope,units) values(p_day,'free',1)
  on conflict(day,scope) do update set units=u.units+1;
 end if;
 return n;
end;
$$;
revoke all on function public.workspace_reply(text,date,boolean,boolean) from public,anon,authenticated;
grant execute on function public.workspace_reply(text,date,boolean,boolean) to service_role;


-- Keep every existing campaign and admit only the three dated workspace sends.
do $$
declare target text; key_name text; old_rule text;
begin
 foreach target in array array['learner_email_deliveries','learner_email_events'] loop
  key_name:=target||'_campaign_key_check';
  select pg_get_expr(conbin,conrelid) into strict old_rule from pg_constraint
    where conname=key_name and conrelid=format('public.%I',target)::regclass;
  execute format('alter table public.%I drop constraint %I, add constraint %I check ((%s) or campaign_key ~ %L)',
    target,key_name,key_name,old_rule,'^workspace_(return|day1|day2)_[0-9]{13}$');
 end loop;
end $$;
