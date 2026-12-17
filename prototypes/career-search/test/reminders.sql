-- Run in an isolated database after the search and reminder migrations.
begin;
do $$ begin
 if has_table_privilege('anon','public.job_studio_reminders','select')
    or has_table_privilege('authenticated','public.job_studio_reminders','insert')
    or has_function_privilege('authenticated','public.job_studio_reminder_claim()','execute')
    or has_function_privilege('anon','public.job_studio_reminder_set(text,text,text,boolean)','execute') then
   raise exception 'Reminder data must be server-only';
 end if;
end $$;
set local role service_role;
do $$
declare
 who text := repeat('1',64);
 first_id text := repeat('2',32);
 second_id text := repeat('3',32);
 first_job text := repeat('4',32);
 second_job text := repeat('5',32);
 state1 jsonb := jsonb_build_object('paused',false,'unread',jsonb_build_array(first_job));
 state2 jsonb := jsonb_build_object('paused',false,'unread',jsonb_build_array(second_job));
 item record;
 rerun record;
begin
 if public.job_studio_reminder_set(who,'user_test',repeat('7',64),true) then raise exception 'enrolled without watches'; end if;
 insert into public.job_studio_watches(owner,id,state) values(who,first_id,state1),(who,second_id,state2);
 if exists (select 1 from public.job_studio_reminder_claim()) then raise exception 'unexpected default'; end if;
 if not public.job_studio_reminder_set(who,'user_test',repeat('7',64),true) then raise exception 'enrollment failed'; end if;
 update public.job_studio_watches set fresh_at=now()-interval '3 hours',fresh_ids=array[first_job] where owner=who and id=first_id;
 if exists (select 1 from public.job_studio_reminder_claim()) then raise exception 'sent for a job from before enrollment'; end if;
 update public.job_studio_reminders set subscribed_at=now()-interval '30 hours' where owner=who;
 update public.job_studio_watches set state=jsonb_set(state,'{paused}','true') where owner=who;
 if exists (select 1 from public.job_studio_reminder_claim()) then raise exception 'sent while paused'; end if;
 update public.job_studio_watches set state='{"paused":false,"unread":[]}' where owner=who;
 if exists (select 1 from public.job_studio_reminder_claim()) then raise exception 'sent for read jobs'; end if;
 update public.job_studio_watches set state=state1 where id=first_id;
 update public.job_studio_watches set state=state2,fresh_at=now()-interval '2 hours',fresh_ids=array[second_job] where id=second_id;
 select * into strict item from public.job_studio_reminder_claim();
 if item.owner<>who or item.member<>'user_test' or item.delivery is null or item.lease is null then raise exception 'incorrect claim'; end if;
 if exists (select 1 from public.job_studio_reminder_claim()) then raise exception 'concurrent duplicate'; end if;
 if not public.job_studio_reminder_live(who,item.lease) then raise exception 'lost active claim'; end if;
 if not public.job_studio_reminder_finish(who,item.lease,'retry',null) then raise exception 'failed to queue retry'; end if;
 if exists (select 1 from public.job_studio_reminder_claim()) then raise exception 'missing backoff'; end if;
 update public.job_studio_reminders set retry_at=now()-interval '1 minute' where owner=who;
 select * into strict rerun from public.job_studio_reminder_claim();
 if item.delivery<>rerun.delivery or item.lease=rerun.lease then raise exception 'bad retry key'; end if;
 if public.job_studio_reminder_finish(who,item.lease,'accepted','stale') then raise exception 'stale worker won'; end if;
 if not public.job_studio_reminder_finish(who,rerun.lease,'accepted','receipt') then raise exception 'delivery not acknowledged'; end if;
 if not exists (select 1 from public.job_studio_reminders where owner=who and receipt='receipt' and accepted_at is not null) then raise exception 'receipt missing'; end if;
 update public.job_studio_watches set fresh_at=now() where owner=who;
 if exists (select 1 from public.job_studio_reminder_claim()) then raise exception 'exceeded one per day'; end if;
 update public.job_studio_reminders set accepted_at=now()-interval '25 hours' where owner=who;
 update public.job_studio_watches set fresh_at=now()-interval '26 hours' where owner=who;
 if exists (select 1 from public.job_studio_reminder_claim()) then raise exception 'sent obsolete notification'; end if;
 update public.job_studio_watches set fresh_at=now()-interval '1 hour' where owner=who;
 update public.job_studio_reminders set started_at=now()-interval '23 hours 15 minutes',delivery=gen_random_uuid() where owner=who;
 if exists(select 1 from public.job_studio_reminder_claim()) then raise exception 'rotated a potentially accepted retry key early'; end if;
 update public.job_studio_reminders set started_at=now()-interval '25 hours' where owner=who;
 select * into strict item from public.job_studio_reminder_claim();
 perform public.job_studio_reminder_set(who,'user_test',null,false);
 if public.job_studio_reminder_live(who,item.lease) then raise exception 'unsubscribe race'; end if;
 perform public.job_studio_reminder_set(who,'user_test',repeat('7',64),true);
 delete from public.job_studio_watches where owner=who and id=first_id;
 if not exists(select 1 from public.job_studio_reminders where owner=who) then raise exception 'disabled other watch'; end if;
 delete from public.job_studio_watches where owner=who;
 if exists(select 1 from public.job_studio_reminders where owner=who) then raise exception 'orphaned subscription'; end if;
end $$;
rollback;
