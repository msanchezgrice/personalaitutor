-- Service-only application data. A draft grant is distinct from an order.
create table public.job_studio_items (
  owner text not null check(owner ~ '^[0-9a-f]{64}$'),
  job text not null check(job ~ '^[0-9a-f]{32}$'),
  listing jsonb not null,
  draft jsonb,
  edited jsonb,
  stage text check(stage in ('draft','started','applied')),
  created timestamptz not null default now(),
  checked timestamptz not null default now(),
  written timestamptz,
  lease uuid,
  until_at timestamptz,
  primary key(owner,job)
);
create index job_studio_expiry on public.job_studio_items(checked) where draft is null;
create table public.job_studio_usage (
  bucket text not null,
  epoch bigint not null,
  used int not null default 1,
  primary key(bucket,epoch)
);
alter table public.job_studio_items enable row level security;
alter table public.job_studio_usage enable row level security;
revoke all on public.job_studio_items,public.job_studio_usage from anon,authenticated,public;
grant select,insert,update,delete on public.job_studio_items,public.job_studio_usage to service_role;

-- Bound requests across instances, not just in a single serverless process.
create function public.job_studio_take(k text,cap int) returns boolean language plpgsql set search_path='' as $$
declare h bigint:=floor(extract(epoch from now())/3600); n int;
begin
 insert into public.job_studio_usage(bucket,epoch) values(k,h)
 on conflict (bucket,epoch) do update set used=public.job_studio_usage.used+1 returning used into n;
 if random()<0.02 then
   delete from public.job_studio_usage where epoch<h-24;
   delete from public.job_studio_items where draft is null and checked<now()-interval '2 days';
 end if;
 return n<=cap;
end $$;

create function public.job_studio_claim(who text,post text,ticket uuid) returns text language plpgsql set search_path='' as $$
declare row_item public.job_studio_items;
begin
 perform pg_advisory_xact_lock(hashtextextended(who, 82));
 select * into row_item from public.job_studio_items where owner=who and job=post for update;
 if not found then return 'expired'; end if;
 if row_item.until_at>now() then return 'busy'; end if;
 if row_item.draft is null and not exists(select 1 from public.job_search_orders where sid=who and paid=1 and expires>extract(epoch from now())*1000) then
   if exists(select 1 from public.job_studio_items where owner=who and draft is not null) then return 'pass'; end if;
   if exists(select 1 from public.job_studio_items where owner=who and until_at>now()) then return 'busy'; end if;
 end if;
 update public.job_studio_items set lease=ticket,until_at=now()+interval '160 seconds' where owner=who and job=post;
 return 'ok';
end $$;

create function public.job_studio_link(guest text,member text) returns void language plpgsql set search_path='' as $$
begin
 if guest=member then return; end if;
 perform pg_advisory_xact_lock(hashtextextended(guest,82));
 perform pg_advisory_xact_lock(hashtextextended(member,82));
 if exists(select 1 from public.job_studio_items where owner in (guest,member) and until_at>now()) then
   raise exception 'A draft is being written';
 end if;
 -- Keep the member's existing work. Merge the guest search and the first guest draft.
 insert into public.job_studio_items(owner,job,listing,draft,edited,stage,created,checked,written)
 select member,job,listing,draft,edited,stage,created,checked,written from public.job_studio_items where owner=guest
 on conflict(owner,job) do update set listing=excluded.listing, draft=excluded.draft,edited=excluded.edited,stage=excluded.stage,checked=excluded.checked,written=excluded.written where public.job_studio_items.draft is null;
 delete from public.job_studio_items where owner=guest;
end $$;
revoke execute on function public.job_studio_take(text,int), public.job_studio_claim(text,text,uuid), public.job_studio_link(text,text) from public,anon,authenticated;
grant execute on function public.job_studio_take(text,int), public.job_studio_claim(text,text,uuid), public.job_studio_link(text,text) to service_role;
