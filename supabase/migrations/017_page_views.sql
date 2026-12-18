-- 017: 간단 방문 통계 (페이지뷰)
-- 메뉴 이동·구성원 상세 열람을 1건씩 기록하고, 관리자만 집계해서 봐요.
-- PV = 기록 건수, UV = 서로 다른 사람 수. 날짜는 한국 시간 기준.

create table if not exists public.page_views (
  id         bigserial primary key,
  user_id    uuid references auth.users(id) on delete set null,
  page       text not null,              -- 메뉴 키: dashboard, family, notices … / person(구성원 상세)
  target_id  uuid,                       -- person 일 때 구성원 id
  at         timestamptz not null default now()
);
create index if not exists page_views_at_idx on public.page_views (at);
create index if not exists page_views_page_idx on public.page_views (page, at);

alter table public.page_views enable row level security;
drop policy if exists page_views_select on public.page_views;
create policy page_views_select on public.page_views for select using (public.is_admin());
-- 화면에서 직접 쓰기·고치기·지우기 불가 (기록은 log_view 함수로만)

-- 기록: 승인된 구성원만
create or replace function public.log_view(p_page text, p_target uuid default null)
returns void language sql security definer set search_path = public as $$
  insert into page_views (user_id, page, target_id)
  select auth.uid(), left(coalesce(nullif(p_page, ''), 'dashboard'), 30), p_target
  where public.is_approved();
$$;
revoke all on function public.log_view(text, uuid) from public, anon;
grant execute on function public.log_view(text, uuid) to authenticated;

-- 요약: 기간 내 접속(세션)·UV·PV
create or replace function public.view_stats_summary(p_from timestamptz)
returns table (visits bigint, uv bigint, pv bigint)
language sql security definer set search_path = public stable as $$
  select
    (select count(*) from access_logs where at >= p_from),
    (select count(distinct user_id) from page_views where at >= p_from),
    (select count(*) from page_views where at >= p_from)
  where public.is_admin();
$$;

-- 날짜별
create or replace function public.view_stats_daily(p_from timestamptz)
returns table (day date, visits bigint, uv bigint, pv bigint)
language sql security definer set search_path = public stable as $$
  with v as (
    select (at at time zone 'Asia/Seoul')::date d, user_id from page_views where at >= p_from
  ), a as (
    select (at at time zone 'Asia/Seoul')::date d, count(*) c from access_logs where at >= p_from group by 1
  )
  select v.d, coalesce(max(a.c), 0), count(distinct v.user_id), count(*)
  from v left join a on a.d = v.d
  where public.is_admin()
  group by v.d order by v.d desc;
$$;

-- 메뉴별
create or replace function public.view_stats_pages(p_from timestamptz)
returns table (page text, uv bigint, pv bigint)
language sql security definer set search_path = public stable as $$
  select page, count(distinct user_id), count(*)
  from page_views where at >= p_from and public.is_admin()
  group by page order by count(*) desc;
$$;

-- 구성원 상세 (많이 본 순 30명)
create or replace function public.view_stats_persons(p_from timestamptz)
returns table (person_id uuid, uv bigint, pv bigint)
language sql security definer set search_path = public stable as $$
  select target_id, count(distinct user_id), count(*)
  from page_views where page = 'person' and target_id is not null and at >= p_from and public.is_admin()
  group by target_id order by count(*) desc, count(distinct user_id) desc limit 30;
$$;

do $$ declare f text; begin
  foreach f in array array['view_stats_summary','view_stats_daily','view_stats_pages','view_stats_persons'] loop
    execute format('revoke all on function public.%I(timestamptz) from public, anon', f);
    execute format('grant execute on function public.%I(timestamptz) to authenticated', f);
  end loop;
end $$;
