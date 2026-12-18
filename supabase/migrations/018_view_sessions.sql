-- 018: 방문 통계에 세션·체류 시간 추가
-- 세션: 브라우저가 만든 id. 30분 동안 아무 화면도 열지 않으면 새 세션.
-- 체류 시간: 화면이 실제로 보이는 동안만 센 초 (최대 30분). 다른 화면으로 가거나 창을 숨길 때 기록.

alter table public.page_views add column if not exists session_id uuid;
alter table public.page_views add column if not exists duration_s int;
create index if not exists page_views_session_idx on public.page_views (session_id);

-- 기록 함수: 세션 id 를 받고, 새 기록의 id 를 돌려줌 (체류 시간 기록용)
drop function if exists public.log_view(text, uuid);
create or replace function public.log_view(p_page text, p_target uuid default null, p_session uuid default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint;
begin
  if not public.is_approved() then return null; end if;
  insert into page_views (user_id, page, target_id, session_id)
  values (auth.uid(), left(coalesce(nullif(p_page, ''), 'dashboard'), 30), p_target, p_session)
  returning id into v;
  return v;
end $$;
revoke all on function public.log_view(text, uuid, uuid) from public, anon;
grant execute on function public.log_view(text, uuid, uuid) to authenticated;

-- 체류 시간: 본인 기록만, 하루 안에, 0~1800초
create or replace function public.set_view_duration(p_id bigint, p_secs int)
returns void language sql security definer set search_path = public as $$
  update page_views set duration_s = greatest(0, least(coalesce(p_secs, 0), 1800))
  where id = p_id and user_id = auth.uid() and at > now() - interval '1 day';
$$;
revoke all on function public.set_view_duration(bigint, int) from public, anon;
grant execute on function public.set_view_duration(bigint, int) to authenticated;

-- 집계 함수 다시 만들기 (돌려주는 칸이 바뀜)
drop function if exists public.view_stats_summary(timestamptz);
drop function if exists public.view_stats_daily(timestamptz);
drop function if exists public.view_stats_pages(timestamptz);
drop function if exists public.view_stats_persons(timestamptz);

-- 요약: 세션, UV, PV, 평균 세션 시간, 세션당 PV, 평균 체류 시간
create or replace function public.view_stats_summary(p_from timestamptz)
returns table (sessions bigint, uv bigint, pv bigint, avg_session_s numeric, pv_per_session numeric, avg_view_s numeric)
language sql security definer set search_path = public stable as $$
  with v as (select * from page_views where at >= p_from),
  s as (select session_id, count(*) n, sum(duration_s) d from v where session_id is not null group by session_id)
  select
    (select count(*) from s),
    (select count(distinct user_id) from v),
    (select count(*) from v),
    (select round(avg(d)) from s where d is not null),
    (select round(avg(n), 1) from s),
    (select round(avg(duration_s)) from v where duration_s is not null)
  where public.is_admin();
$$;

-- 날짜별: 세션, UV, PV, 평균 세션 시간
create or replace function public.view_stats_daily(p_from timestamptz)
returns table (day date, sessions bigint, uv bigint, pv bigint, avg_session_s numeric)
language sql security definer set search_path = public stable as $$
  with v as (
    select (at at time zone 'Asia/Seoul')::date d, user_id, session_id, duration_s from page_views where at >= p_from
  ), s as (
    select d, session_id, sum(duration_s) t from v where session_id is not null group by d, session_id
  )
  select v.d, count(distinct v.session_id), count(distinct v.user_id), count(*),
         (select round(avg(t)) from s where s.d = v.d and t is not null)
  from v where public.is_admin()
  group by v.d order by v.d desc;
$$;

-- 메뉴별: UV, PV, 평균 체류 시간
create or replace function public.view_stats_pages(p_from timestamptz)
returns table (page text, uv bigint, pv bigint, avg_s numeric)
language sql security definer set search_path = public stable as $$
  select page, count(distinct user_id), count(*), round(avg(duration_s))
  from page_views where at >= p_from and public.is_admin()
  group by page order by count(*) desc;
$$;

-- 구성원 상세 (많이 본 순 30명): UV, PV, 평균 체류 시간
create or replace function public.view_stats_persons(p_from timestamptz)
returns table (person_id uuid, uv bigint, pv bigint, avg_s numeric)
language sql security definer set search_path = public stable as $$
  select target_id, count(distinct user_id), count(*), round(avg(duration_s))
  from page_views where page = 'person' and target_id is not null and at >= p_from and public.is_admin()
  group by target_id order by count(*) desc, count(distinct user_id) desc limit 30;
$$;

do $$ declare f text; begin
  foreach f in array array['view_stats_summary','view_stats_daily','view_stats_pages','view_stats_persons'] loop
    execute format('revoke all on function public.%I(timestamptz) from public, anon', f);
    execute format('grant execute on function public.%I(timestamptz) to authenticated', f);
  end loop;
end $$;
