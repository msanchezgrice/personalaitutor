-- One optional reminder per signed-in account. Store no address, personal
-- narrative, qualification text or employer copy in this queue.
alter table public.job_studio_watches
  add column fresh_ids text[] not null default '{}' check (cardinality(fresh_ids)<=128),
  add column fresh_at timestamptz;

create table public.job_studio_reminders (
 owner text primary key check(owner ~ '^[0-9a-f]{64}$'),
 member text not null check(length(member) between 2 and 128),
 address_hash text not null check(address_hash ~ '^[0-9a-f]{64}$'),
 subscribed_at timestamptz not null default now(),
 accepted_at timestamptz,
 receipt text,
 delivery uuid,
 started_at timestamptz,
 lease uuid,
 retry_at timestamptz
);
alter table public.job_studio_reminders enable row level security;
revoke all on public.job_studio_reminders from public,anon,authenticated;
grant select,insert,update,delete on public.job_studio_reminders to service_role;

create function public.job_studio_reminder_set(who text,member text,recipient text,turn_on boolean)
returns boolean language plpgsql set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(who,1));
 if not turn_on then
   delete from public.job_studio_reminders r where r.owner=who;
   return true;
 end if;
 if not exists (select from public.job_studio_watches w where w.owner=who) then return false; end if;
 insert into public.job_studio_reminders(owner,member,address_hash)
 values(who,member,recipient)
 on conflict(owner) do update set address_hash=excluded.address_hash,
   member=excluded.member,subscribed_at=now(),delivery=null,started_at=null,lease=null,retry_at=null
 where public.job_studio_reminders.address_hash<>excluded.address_hash;
 return true;
end $$;

create function public.job_studio_reminder_cleanup() returns trigger language plpgsql set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(old.owner,1));
 if not exists(select from public.job_studio_watches w where w.owner=old.owner) then
   delete from public.job_studio_reminders where owner=old.owner;
 end if;
 return null;
end $$;
create trigger clear_last_job_reminder after delete on public.job_studio_watches
 for each row execute function public.job_studio_reminder_cleanup();

-- Always check the live watch state. A pause, deletion, revision, dismissal
-- or read between the daily check and the send can remove the last reason to send.
create function public.job_studio_reminder_due(r public.job_studio_reminders)
returns boolean language sql stable set search_path='' as $$
 select (r.accepted_at is null or r.accepted_at<=now()-interval '24 hours')
 and exists (
  select from public.job_studio_watches w
  where w.owner=r.owner and w.state->>'paused'='false'
  and w.fresh_at>greatest(r.subscribed_at,r.accepted_at,now()-interval '24 hours')
  and w.fresh_at<=now() and (w.state->'unread') ?| w.fresh_ids
 )
$$;

-- A retry keeps the provider key but receives a new lease. Retire a key
-- before it can outlive the provider's deduplication window.
create function public.job_studio_reminder_claim() returns setof public.job_studio_reminders
language sql set search_path='' as $$
 with due as (
   select r.owner from public.job_studio_reminders r
   where (r.retry_at is null or r.retry_at<=now()) and public.job_studio_reminder_due(r)
     and (r.started_at is null or r.started_at>now()-interval '23 hours' or r.started_at<=now()-interval '24 hours')
   order by r.accepted_at nulls first, r.subscribed_at limit 8 for update skip locked
 )
 update public.job_studio_reminders r
 set lease=gen_random_uuid(), retry_at=now()+interval '10 minutes',
   delivery=case when r.started_at>now()-interval '23 hours' then r.delivery else gen_random_uuid() end,
   started_at=case when r.started_at>now()-interval '23 hours' then r.started_at else now() end
 from due where r.owner=due.owner returning r.*
$$;
create function public.job_studio_reminder_live(who text,ticket uuid)
returns boolean language sql stable set search_path='' as $$
 select exists(select from public.job_studio_reminders r where r.owner=who and r.lease=ticket
   and r.retry_at>now() and public.job_studio_reminder_due(r))
$$;
create function public.job_studio_reminder_finish(who text,ticket uuid,outcome text,provider_id text)
returns boolean language plpgsql set search_path='' as $$
begin
 if outcome='suppressed' then
   delete from public.job_studio_reminders where owner=who and lease=ticket;
 elsif outcome='accepted' and length(provider_id)>0 then
   update public.job_studio_reminders set accepted_at=now(),receipt=left(provider_id,160),lease=null,delivery=null,started_at=null,retry_at=null
   where owner=who and lease=ticket;
 elsif outcome in ('retry','cancelled') then
   update public.job_studio_reminders set lease=null,retry_at=now()+interval '45 minutes' where owner=who and lease=ticket;
 else return false;
 end if;
 return found;
end $$;

revoke all on function public.job_studio_reminder_set(text,text,text,boolean),
 public.job_studio_reminder_cleanup(), public.job_studio_reminder_due(public.job_studio_reminders),
 public.job_studio_reminder_claim(), public.job_studio_reminder_live(text,uuid),
 public.job_studio_reminder_finish(text,uuid,text,text) from public,anon,authenticated;
grant execute on function public.job_studio_reminder_set(text,text,text,boolean),
 public.job_studio_reminder_due(public.job_studio_reminders), public.job_studio_reminder_claim(),
 public.job_studio_reminder_live(text,uuid), public.job_studio_reminder_finish(text,uuid,text,text) to service_role;
