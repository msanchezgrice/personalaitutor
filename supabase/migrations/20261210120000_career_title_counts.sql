-- Career catalog posting counts (build spec §5, 2026-12-10).
--
-- career_title_counts      one row per (catalog title, day it was counted): US
--                          job postings in the last 30 days whose title contains
--                          every word of `title`, from one job index (Hirebase via
--                          treg). Written daily by /api/scheduler/career-title-counts
--                          (about 100 titles per run, so the ~700 titles turn over
--                          about weekly). Re-running on the same day overwrites the
--                          same rows.
-- career_title_candidates  posted titles seen by the monthly discovery script
--                          (scripts/career-catalog/discover-titles.mjs) that are not
--                          in the catalog yet. Nothing here is ever auto-published.
-- career_title_counts_recent  the newest and the previous row per title (rank 1
--                          and 2), read by the web app for the count overlay and
--                          the "change since the previous count" line.
--
-- RLS on, no policies, and every privilege revoked from anon/authenticated:
-- only the service role reads or writes.

create table if not exists public.career_title_counts (
  title text not null,
  counted_on date not null,
  postings_30d integer not null check (postings_30d >= 0),
  source text not null,
  primary key (title, counted_on)
);

-- "Latest row per title" (distinct on / row_number over title order by
-- counted_on desc) reads this index in order.
create index if not exists career_title_counts_title_latest_idx
  on public.career_title_counts (title, counted_on desc);

create table if not exists public.career_title_candidates (
  title text primary key,
  first_seen date not null,
  last_seen date not null,
  times_seen integer not null default 1 check (times_seen >= 0),
  companies integer not null default 0 check (companies >= 0),
  source text not null,
  status text not null default 'new'
);

create index if not exists career_title_candidates_status_idx
  on public.career_title_candidates (status, last_seen desc);

alter table public.career_title_counts enable row level security;
alter table public.career_title_candidates enable row level security;

revoke all on table public.career_title_counts from anon, authenticated;
revoke all on table public.career_title_candidates from anon, authenticated;

create or replace view public.career_title_counts_recent
  with (security_invoker = true) as
select title, counted_on, postings_30d, source, rank
from (
  select
    title,
    counted_on,
    postings_30d,
    source,
    row_number() over (partition by title order by counted_on desc) as rank
  from public.career_title_counts
) ranked
where rank <= 2;

revoke all on table public.career_title_counts_recent from anon, authenticated;
