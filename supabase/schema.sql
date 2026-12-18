-- =========================================================
-- 송가네 열둘모임 v2 - Supabase 스키마
-- Supabase 대시보드 > SQL Editor 에 전체 붙여넣고 Run
-- (이전 버전을 실행했다면 맨 아래 [초기화] 부분을 먼저 실행하세요)
-- =========================================================
create extension if not exists "pgcrypto";

-- =========================================================
-- 1. 테이블
-- =========================================================

-- 가족 구성원
create table if not exists public.persons (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  name_hanja  text,
  generation  int check (generation between 1 and 99),   -- 세(世)
  gender      text check (gender in ('M','F')),
  birth_year  int  check (birth_year between 1700 and 2200),
  birth_md    text check (birth_md ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'),
  birth_lunar boolean not null default false,
  is_deceased boolean not null default false,
  death_year  int  check (death_year between 1700 and 2200),
  death_md    text check (death_md ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'),
  death_lunar boolean not null default false,
  death_place text,
  marriage_year int check (marriage_year between 1700 and 2200),
  marriage_md text check (marriage_md ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'),
  father_id   uuid references public.persons(id) on delete set null,
  mother_id   uuid references public.persons(id) on delete set null,
  spouse_id   uuid references public.persons(id) on delete set null,
  sort_order  int  default 0,
  bio         text,
  -- 선택 정보
  photo_path  text,
  phone       text,
  region      text,
  email       text,
  kakao_id    text,
  -- 항목별 공개 여부 (true = 승인된 가족 모두 공개, false = 관리자·본인·직계만)
  vis jsonb not null default
    '{"photo":true,"birth":"full","death":"full","marriage":"full","region":true,"phone":false,"email":false,"kakao":false}',
  created_by  uuid references auth.users(id) default auth.uid(),
  updated_by  uuid references auth.users(id),
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);

-- 로그인 계정
create table if not exists public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  email        text,
  display_name text,
  provider     text,
  role         text not null default 'member'  check (role   in ('admin','member')),
  status       text not null default 'pending' check (status in ('pending','approved','rejected')),
  person_id    uuid references public.persons(id) on delete set null,
  created_at   timestamptz default now()
);

-- 접속 로그
create table if not exists public.access_logs (
  id          bigserial primary key,
  user_id     uuid references auth.users(id) on delete set null,
  user_name   text,
  event       text not null,          -- login / visit
  user_agent  text,
  at          timestamptz default now()
);

-- 정보 변경 로그 (트리거로만 기록, 화면에서 수정·삭제 불가)
create table if not exists public.change_logs (
  id              bigserial primary key,
  table_name      text not null,
  record_id       uuid,
  record_label    text,
  action          text not null,      -- INSERT / UPDATE / DELETE
  changed_fields  text[],
  old_data        jsonb,
  new_data        jsonb,
  changed_by      uuid,
  changed_by_name text,
  changed_at      timestamptz default now()
);
create index if not exists change_logs_record_idx on public.change_logs(record_id);

-- 공지·경조사
create table if not exists public.notices (
  id          uuid primary key default gen_random_uuid(),
  category    text not null default 'notice' check (category in ('notice','event','happy','sad')),
  title       text not null,
  body        text,
  event_date  date,
  event_time  text,
  event_place text,
  pinned      boolean not null default false,
  author_id   uuid references auth.users(id) default auth.uid(),
  author_name text,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);

-- 논의 안건
create table if not exists public.issues (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  body        text,
  status      text not null default 'open' check (status in ('open','closed')),
  conclusion  text,
  author_id   uuid references auth.users(id) default auth.uid(),
  author_name text,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);

-- 설문
create table if not exists public.polls (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  description text,
  multiple    boolean not null default false,
  anonymous   boolean not null default false,
  closes_at   timestamptz,
  closed      boolean not null default false,
  author_id   uuid references auth.users(id) default auth.uid(),
  author_name text,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);
create table if not exists public.poll_options (
  id       uuid primary key default gen_random_uuid(),
  poll_id  uuid not null references public.polls(id) on delete cascade,
  label    text not null,
  sort     int  default 0
);
create table if not exists public.poll_votes (
  poll_id   uuid not null references public.polls(id) on delete cascade,
  option_id uuid not null references public.poll_options(id) on delete cascade,
  user_id   uuid not null references auth.users(id) on delete cascade,
  voted_at  timestamptz default now(),
  primary key (poll_id, option_id, user_id)
);

-- 댓글 (공지·논의·설문 공통)
create table if not exists public.comments (
  id          uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('notice','issue','poll')),
  target_id   uuid not null,
  body        text not null,
  author_id   uuid references auth.users(id) default auth.uid(),
  author_name text,
  created_at  timestamptz default now()
);
create index if not exists comments_target_idx on public.comments(target_type, target_id);

-- =========================================================
-- 2. 권한 헬퍼
-- =========================================================
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin' and status = 'approved');
$$;

create or replace function public.is_approved() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and status = 'approved');
$$;

create or replace function public.my_name() returns text
language sql stable security definer set search_path = public as $$
  select display_name from profiles where id = auth.uid();
$$;

-- 본인 / 배우자 / 자녀 / 부모 / 내가 등록한 사람 → 수정 가능 + 비공개 항목 열람 가능
create or replace function public.can_edit_person(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1
    from persons p
    join profiles me on me.id = auth.uid() and me.status = 'approved'
    where p.id = pid and (
         p.created_by = auth.uid()
      or p.id        = me.person_id
      or p.spouse_id = me.person_id
      or p.father_id = me.person_id
      or p.mother_id = me.person_id
      or p.id in (select father_id from persons where id = me.person_id)
      or p.id in (select mother_id from persons where id = me.person_id)
    )
  );
$$;

create or replace function public.photo_visible(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_approved() and exists (
    select 1 from persons p
    where p.id = pid and (coalesce((p.vis->>'photo')::boolean, true) or public.can_edit_person(p.id))
  );
$$;

-- 만 나이 (생존: 오늘 기준 / 작고: 사망일 기준)
create or replace function public.calc_age(by int, bmd text, deceased boolean, dy int, dmd text)
returns int language sql immutable as $$
  select case
    when by is null then null
    when deceased and dy is null then null
    else (coalesce(dy, extract(year from (now() at time zone 'Asia/Seoul'))::int) - by)
       - case
           when bmd is not null
            and coalesce(dmd, case when not deceased then to_char(now() at time zone 'Asia/Seoul','MM-DD') end) < bmd
           then 1 else 0 end
  end;
$$;

-- =========================================================
-- 3. 구성원 조회 (비공개 항목 가림)
-- =========================================================
drop function if exists public.list_persons();
create or replace function public.list_persons()
returns table (
  id uuid, name text, name_hanja text, generation int, gender text,
  birth_year int, birth_md text, birth_lunar boolean,
  is_deceased boolean, death_year int, death_md text, death_lunar boolean, death_place text,
  marriage_year int, marriage_md text,
  father_id uuid, mother_id uuid, spouse_id uuid, sort_order int, bio text,
  photo_path text, phone text, region text, email text, kakao_id text,
  vis jsonb, can_edit boolean, age int, age_exact boolean, updated_at timestamptz
)
language sql stable security definer set search_path = public as $$
  -- 출생·사망 공개 범위: full(월일까지) / year(연도만) / none(비공개)
  -- 관리자·본인·직계(ce)는 항상 전체를 봄. 나이는 보이는 값으로만 계산
  select
    p.id, p.name, p.name_hanja, p.generation, p.gender,
    v.by, v.bmd, p.birth_lunar,
    p.is_deceased or p.death_year is not null,
    v.dy, v.dmd, p.death_lunar,
    case when e.ce or lv.dl <> 'none' then p.death_place end,
    v.my, v.mmd,
    p.father_id, p.mother_id, p.spouse_id, p.sort_order, p.bio,
    case when e.ce or (p.vis->>'photo')::boolean  then p.photo_path end,
    case when e.ce or (p.vis->>'phone')::boolean  then p.phone end,
    case when e.ce or (p.vis->>'region')::boolean then p.region end,
    case when e.ce or (p.vis->>'email')::boolean  then p.email end,
    case when e.ce or (p.vis->>'kakao')::boolean  then p.kakao_id end,
    case when e.ce then p.vis end,
    e.ce,
    public.calc_age(v.by, v.bmd, p.is_deceased or p.death_year is not null,
                    v.dy, v.dmd),
    (v.bmd is not null and not p.birth_lunar
      and (not (p.is_deceased or p.death_year is not null) or (v.dmd is not null and not p.death_lunar))),
    p.updated_at
  from persons p
  cross join lateral (select public.can_edit_person(p.id) as ce) e
  cross join lateral (
    select
      coalesce(p.vis->>'birth', case when p.vis->>'birth_md' = 'false' then 'year' else 'full' end) as bl,
      coalesce(p.vis->>'death', case when p.vis->>'death_md' = 'false' then 'year' else 'full' end) as dl,
      coalesce(p.vis->>'marriage', 'full') as ml
  ) lv
  cross join lateral (
    select
      case when e.ce or lv.bl <> 'none' then p.birth_year end as by,
      case when e.ce or lv.bl = 'full'  then p.birth_md   end as bmd,
      case when e.ce or lv.dl <> 'none' then p.death_year end as dy,
      case when e.ce or lv.dl = 'full'  then p.death_md   end as dmd,
      case when e.ce or lv.ml <> 'none' then p.marriage_year end as my,
      case when e.ce or lv.ml = 'full'  then p.marriage_md   end as mmd
  ) v
  where public.is_approved();
$$;

-- 승인된 가족 이름 목록 (이메일 등은 숨김)
create or replace function public.member_directory()
returns table (id uuid, display_name text, person_id uuid)
language sql stable security definer set search_path = public as $$
  select id, display_name, person_id from profiles
  where status = 'approved' and public.is_approved();
$$;

-- =========================================================
-- 4. 설문 투표 / 결과
-- =========================================================
create or replace function public.cast_vote(p_poll uuid, p_options uuid[])
returns void language plpgsql security definer set search_path = public as $$
declare pl polls;
begin
  if not public.is_approved() then raise exception '승인된 구성원만 투표할 수 있어요'; end if;
  select * into pl from polls where id = p_poll;
  if pl.id is null then raise exception '설문이 없어요'; end if;
  if pl.closed or (pl.closes_at is not null and pl.closes_at < now()) then raise exception '마감된 설문이에요'; end if;
  if not pl.multiple and coalesce(array_length(p_options,1),0) > 1 then raise exception '하나만 선택할 수 있어요'; end if;
  if exists (select 1 from unnest(p_options) o where o not in (select id from poll_options where poll_id = p_poll)) then
    raise exception '잘못된 선택지예요';
  end if;
  delete from poll_votes where poll_id = p_poll and user_id = auth.uid();
  insert into poll_votes (poll_id, option_id, user_id)
    select p_poll, o, auth.uid() from unnest(p_options) o;
end $$;

create or replace function public.poll_results(p_poll uuid)
returns table (option_id uuid, votes int, voters text[], mine boolean)
language sql stable security definer set search_path = public as $$
  select o.id,
         count(v.user_id)::int,
         case when pl.anonymous then null
              else array_remove(array_agg(pr.display_name order by v.voted_at), null) end,
         bool_or(v.user_id = auth.uid())
  from poll_options o
  join polls pl on pl.id = o.poll_id
  left join poll_votes v on v.option_id = o.id
  left join profiles pr on pr.id = v.user_id
  where o.poll_id = p_poll and public.is_approved()
  group by o.id, pl.anonymous, o.sort
  order by o.sort;
$$;

create or replace function public.poll_voter_count(p_poll uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(distinct user_id)::int from poll_votes where poll_id = p_poll and public.is_approved();
$$;

-- =========================================================
-- 5. 접속 로그 기록
-- =========================================================
create or replace function public.log_access(p_event text, p_ua text)
returns void language sql security definer set search_path = public as $$
  insert into access_logs (user_id, user_name, event, user_agent)
  select auth.uid(), public.my_name(), left(p_event, 20), left(p_ua, 300)
  where auth.uid() is not null;
$$;

-- =========================================================
-- 6. 트리거
-- =========================================================

-- 가입 시 프로필 자동 생성 (첫 가입자 = 관리자)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare first_user boolean;
begin
  select not exists (select 1 from profiles) into first_user;
  insert into profiles (id, email, display_name, provider, role, status)
  values (
    new.id, new.email,
    coalesce(new.raw_user_meta_data->>'display_name', new.raw_user_meta_data->>'name',
             new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'nickname',
             split_part(coalesce(new.email, ''), '@', 1)),
    coalesce(new.raw_app_meta_data->>'provider', 'email'),
    case when first_user then 'admin' else 'member' end,
    case when first_user then 'approved' else 'pending' end);
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- 수정 시각/수정자
create or replace function public.touch_row() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  if tg_table_name = 'persons' then new.updated_by := auth.uid(); end if;
  return new;
end $$;

-- 작성자 이름 자동 기록
create or replace function public.set_author() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.author_id   := auth.uid();
  new.author_name := coalesce(public.my_name(), '알 수 없음');
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['persons','notices','issues','polls'] loop
    execute format('drop trigger if exists %1$s_touch on public.%1$s', t);
    execute format('create trigger %1$s_touch before update on public.%1$s for each row execute function public.touch_row()', t);
  end loop;
  foreach t in array array['notices','issues','polls','comments'] loop
    execute format('drop trigger if exists %1$s_author on public.%1$s', t);
    execute format('create trigger %1$s_author before insert on public.%1$s for each row execute function public.set_author()', t);
  end loop;
end $$;

-- 배우자 양방향 동기화
create or replace function public.sync_spouse() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if pg_trigger_depth() > 1 then return null; end if;
  if tg_op = 'UPDATE' and old.spouse_id is not null and old.spouse_id is distinct from new.spouse_id then
    update persons set spouse_id = null where id = old.spouse_id and spouse_id = new.id;
  end if;
  if new.spouse_id is not null then
    update persons set spouse_id = null where spouse_id = new.spouse_id and id <> new.id;
    update persons set spouse_id = new.id where id = new.spouse_id and spouse_id is distinct from new.id;
  end if;
  return null;
end $$;
drop trigger if exists persons_sync_spouse on public.persons;
create trigger persons_sync_spouse after insert or update of spouse_id on public.persons
  for each row execute function public.sync_spouse();

-- 결혼일·공개 범위를 배우자에게도 똑같이 반영
create or replace function public.sync_marriage() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if pg_trigger_depth() > 1 or new.spouse_id is null then return null; end if;
  update persons
     set marriage_year = new.marriage_year,
         marriage_md   = new.marriage_md,
         vis = jsonb_set(vis, '{marriage}', coalesce(new.vis->'marriage', '"full"'))
   where id = new.spouse_id
     and (marriage_year is distinct from new.marriage_year
       or marriage_md   is distinct from new.marriage_md
       or vis->'marriage' is distinct from new.vis->'marriage');
  return null;
end $$;
drop trigger if exists persons_sync_marriage on public.persons;
create trigger persons_sync_marriage after insert or update of marriage_year, marriage_md, vis, spouse_id on public.persons
  for each row execute function public.sync_marriage();

-- 변경 로그
create or replace function public.log_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  fields text[];
  label text;
begin
  if tg_op = 'UPDATE' then
    select array_agg(k) into fields
    from jsonb_object_keys(n) k
    where k not in ('updated_at','updated_by') and (o->k) is distinct from (n->k);
    if fields is null then return null; end if;
  end if;
  label := coalesce(n->>'name', o->>'name', n->>'display_name', o->>'display_name', n->>'title', o->>'title');
  insert into change_logs (table_name, record_id, record_label, action, changed_fields, old_data, new_data, changed_by, changed_by_name)
  values (tg_table_name, coalesce((n->>'id')::uuid, (o->>'id')::uuid), label, tg_op, fields, o, n,
          auth.uid(), coalesce(public.my_name(), case when auth.uid() is null then '시스템' end));
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['persons','profiles','notices','issues','polls'] loop
    execute format('drop trigger if exists %1$s_log on public.%1$s', t);
    execute format('create trigger %1$s_log after insert or update or delete on public.%1$s for each row execute function public.log_change()', t);
  end loop;
end $$;

-- =========================================================
-- 7. RLS (행 단위 권한)
-- =========================================================
alter table public.persons      enable row level security;
alter table public.profiles     enable row level security;
alter table public.access_logs  enable row level security;
alter table public.change_logs  enable row level security;
alter table public.notices      enable row level security;
alter table public.issues       enable row level security;
alter table public.polls        enable row level security;
alter table public.poll_options enable row level security;
alter table public.poll_votes   enable row level security;
alter table public.comments     enable row level security;

-- 정책 일괄 삭제 후 재생성
do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- profiles
create policy profiles_select on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy profiles_update on public.profiles for update using (public.is_admin()) with check (public.is_admin());

-- persons : 목록 조회는 list_persons() 로. 테이블 직접 조회는 수정 권한 있는 행만
create policy persons_select on public.persons for select using (public.can_edit_person(id));
create policy persons_insert on public.persons for insert with check (public.is_approved());
create policy persons_update on public.persons for update using (public.can_edit_person(id)) with check (public.is_approved());
create policy persons_delete on public.persons for delete using (public.is_admin());

-- logs
create policy access_logs_select on public.access_logs for select using (public.is_admin() or user_id = auth.uid());
create policy change_logs_select on public.change_logs for select
  using (public.is_admin() or (table_name = 'persons' and public.can_edit_person(record_id)));

-- 게시판류 : 승인 구성원 열람·작성, 작성자·관리자 수정·삭제
create policy notices_select on public.notices for select using (public.is_approved());
create policy notices_insert on public.notices for insert with check (public.is_approved());
create policy notices_update on public.notices for update using (author_id = auth.uid() or public.is_admin());
create policy notices_delete on public.notices for delete using (author_id = auth.uid() or public.is_admin());

create policy issues_select on public.issues for select using (public.is_approved());
create policy issues_insert on public.issues for insert with check (public.is_approved());
create policy issues_update on public.issues for update using (author_id = auth.uid() or public.is_admin());
create policy issues_delete on public.issues for delete using (author_id = auth.uid() or public.is_admin());

create policy polls_select on public.polls for select using (public.is_approved());
create policy polls_insert on public.polls for insert with check (public.is_approved());
create policy polls_update on public.polls for update using (author_id = auth.uid() or public.is_admin());
create policy polls_delete on public.polls for delete using (author_id = auth.uid() or public.is_admin());

create policy poll_options_select on public.poll_options for select using (public.is_approved());
create policy poll_options_write on public.poll_options for all
  using (exists (select 1 from polls p where p.id = poll_id and (p.author_id = auth.uid() or public.is_admin())))
  with check (exists (select 1 from polls p where p.id = poll_id and (p.author_id = auth.uid() or public.is_admin())));

create policy poll_votes_select on public.poll_votes for select using (user_id = auth.uid());
-- 투표 입력은 cast_vote() 함수로만

create policy comments_select on public.comments for select using (public.is_approved());
create policy comments_insert on public.comments for insert with check (public.is_approved());
create policy comments_delete on public.comments for delete using (author_id = auth.uid() or public.is_admin());

-- =========================================================
-- 8. 사진 저장소 (비공개 버킷, 경로: <person_id>/<파일명>)
-- =========================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists photos_read   on storage.objects;
drop policy if exists photos_insert on storage.objects;
drop policy if exists photos_update on storage.objects;
drop policy if exists photos_delete on storage.objects;

create policy photos_read on storage.objects for select
  using (bucket_id = 'photos' and public.photo_visible(((storage.foldername(name))[1])::uuid));
create policy photos_insert on storage.objects for insert
  with check (bucket_id = 'photos' and public.can_edit_person(((storage.foldername(name))[1])::uuid));
create policy photos_update on storage.objects for update
  using (bucket_id = 'photos' and public.can_edit_person(((storage.foldername(name))[1])::uuid));
create policy photos_delete on storage.objects for delete
  using (bucket_id = 'photos' and public.can_edit_person(((storage.foldername(name))[1])::uuid));

-- 공지·경조사 본문 이미지 (마이그레이션 012)
-- 비공개 버킷 board, 경로: <올린 사람 uid>/<파일명>.jpg
-- 본문에는 [[사진:경로]] 형태로 들어가고, 화면에서 이미지로 바뀜

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('board', 'board', false, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists board_read   on storage.objects;
drop policy if exists board_insert on storage.objects;
drop policy if exists board_delete on storage.objects;

-- 승인된 가족은 모두 볼 수 있음
create policy board_read on storage.objects for select
  using (bucket_id = 'board' and public.is_approved());
-- 내 폴더에만 올릴 수 있음
create policy board_insert on storage.objects for insert
  with check (bucket_id = 'board' and public.is_approved()
              and (storage.foldername(name))[1] = auth.uid()::text);
-- 올린 사람 또는 관리자만 지울 수 있음
create policy board_delete on storage.objects for delete
  using (bucket_id = 'board' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- (마이그레이션 013) 구성원 추가 사진 (대표 사진 1장 + 추가 최대 4장 = 5장)
-- 파일은 기존 photos 버킷의 <person_id>/ 폴더에 저장 (기존 저장소 권한 그대로 적용)
create table if not exists public.person_photos (
  id          uuid primary key default gen_random_uuid(),
  person_id   uuid not null references public.persons(id) on delete cascade,
  path        text not null,
  sort_order  int  not null default 0,
  created_by  uuid default auth.uid(),
  created_at  timestamptz default now()
);
create index if not exists person_photos_person_idx on public.person_photos(person_id);

alter table public.person_photos enable row level security;
drop policy if exists person_photos_select on public.person_photos;
drop policy if exists person_photos_insert on public.person_photos;
drop policy if exists person_photos_delete on public.person_photos;
create policy person_photos_select on public.person_photos for select using (public.photo_visible(person_id));
create policy person_photos_insert on public.person_photos for insert with check (public.can_edit_person(person_id));
create policy person_photos_delete on public.person_photos for delete using (public.can_edit_person(person_id));
grant select, insert, delete on public.person_photos to authenticated;

-- 추가 사진은 한 사람당 4장까지
create or replace function public.person_photos_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from person_photos where person_id = new.person_id) >= 4 then
    raise exception '추가 사진은 4장까지예요 (대표 사진 포함 5장).';
  end if;
  return new;
end $$;
drop trigger if exists person_photos_limit on public.person_photos;
create trigger person_photos_limit before insert on public.person_photos
  for each row execute function public.person_photos_limit();

-- (마이그레이션 014) 반장 (형제 대표 연락책)
-- 같은 부모(아버지, 없으면 어머니) 아래 한 명만. parent_id가 기본키라 새로 지정하면 이전 반장은 자동으로 바뀜
create table if not exists public.leaders (
  parent_id  uuid primary key references public.persons(id) on delete cascade,
  person_id  uuid not null references public.persons(id) on delete cascade,
  set_by     uuid default auth.uid(),
  set_at     timestamptz default now()
);
alter table public.leaders enable row level security;
drop policy if exists leaders_select on public.leaders;
drop policy if exists leaders_insert on public.leaders;
drop policy if exists leaders_update on public.leaders;
drop policy if exists leaders_delete on public.leaders;
create policy leaders_select on public.leaders for select using (public.is_approved());
-- 반장으로 지정되는 사람을 수정할 수 있는 사람만 지정 (마지막 지정자가 반장을 정함)
create policy leaders_insert on public.leaders for insert with check (public.can_edit_person(person_id));
create policy leaders_update on public.leaders for update using (public.is_approved()) with check (public.can_edit_person(person_id));
create policy leaders_delete on public.leaders for delete using (public.can_edit_person(person_id));
grant select, insert, update, delete on public.leaders to authenticated;

-- parent_id는 반장의 실제 부모(아버지 우선, 없으면 어머니)여야 함
create or replace function public.leaders_check() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from persons p where p.id = new.person_id
                 and coalesce(p.father_id, p.mother_id) = new.parent_id) then
    raise exception '반장은 부모가 등록된 사람만 지정할 수 있어요.';
  end if;
  new.set_by := auth.uid();
  new.set_at := now();
  return new;
end $$;
drop trigger if exists leaders_check on public.leaders;
create trigger leaders_check before insert or update on public.leaders
  for each row execute function public.leaders_check();

-- (마이그레이션 015) 사진 저장소 사용량 (관리자만)
create or replace function public.admin_storage_usage()
returns table (bucket text, files bigint, bytes bigint)
language sql stable security definer set search_path = public, storage as $$
  select o.bucket_id::text, count(*), coalesce(sum((o.metadata->>'size')::bigint), 0)
  from storage.objects o
  where public.is_admin()
  group by o.bucket_id
  order by 1;
$$;
revoke all on function public.admin_storage_usage() from public, anon;
grant execute on function public.admin_storage_usage() to authenticated;

-- =========================================================
-- 9. API 접근 권한 (새 Supabase 프로젝트는 SQL로 만든 테이블에 자동 권한이 없음)
--    실제 데이터 보호는 위 RLS 정책이 담당
-- =========================================================
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
alter default privileges in schema public grant execute on functions to authenticated;

-- =========================================================
-- 10. 연락처 공개 범위 3단계 · 열 단위 권한 (migrations/005 와 동일)
-- =========================================================
-- 005: 연락처(휴대전화·이메일·카카오톡) 공개 범위 3단계
--   all    = 공개 (승인된 가족 모두)
--   family = 직계·관리자만 (기존 "비공개")
--   admin  = 관리자만 (+ 본인)
-- 직계가 테이블을 직접 조회하거나 변경 이력으로 우회하지 못하게 함께 막음

-- 1) 헬퍼
create or replace function public.my_person_id() returns uuid
language sql stable security definer set search_path = public as $$
  select person_id from profiles where id = auth.uid();
$$;

-- 예전 true/false 값 호환: true → all, false → family
create or replace function public.contact_level(v jsonb, k text) returns text
language sql immutable as $$
  select case jsonb_typeof(v->k)
    when 'string'  then v->>k
    when 'boolean' then case when (v->>k)::boolean then 'all' else 'family' end
    else 'family' end;
$$;

create or replace function public.can_see_contact(p persons, k text, ce boolean) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin()
      or public.contact_level(p.vis, k) = 'all'
      or (public.contact_level(p.vis, k) = 'family' and ce)
      or (public.contact_level(p.vis, k) = 'admin' and p.id = public.my_person_id());
$$;

-- 2) 기존 값 변환
update public.persons
   set vis = vis
     || jsonb_build_object('phone', public.contact_level(vis, 'phone'))
     || jsonb_build_object('email', public.contact_level(vis, 'email'))
     || jsonb_build_object('kakao', public.contact_level(vis, 'kakao'));

alter table public.persons alter column vis set default
  '{"photo":true,"birth":"full","death":"full","marriage":"full","region":true,"phone":"family","email":"family","kakao":"family"}';

-- 3) 구성원 조회 함수
drop function if exists public.list_persons();
create or replace function public.list_persons()
returns table (
  id uuid, name text, name_hanja text, generation int, gender text,
  birth_year int, birth_md text, birth_lunar boolean,
  is_deceased boolean, death_year int, death_md text, death_lunar boolean, death_place text,
  marriage_year int, marriage_md text,
  father_id uuid, mother_id uuid, spouse_id uuid, sort_order int, bio text,
  photo_path text, phone text, region text, email text, kakao_id text,
  vis jsonb, can_edit boolean, age int, age_exact boolean, updated_at timestamptz
)
language sql stable security definer set search_path = public as $$
  select
    p.id, p.name, p.name_hanja, p.generation, p.gender,
    v.by, v.bmd, p.birth_lunar,
    p.is_deceased or p.death_year is not null,
    v.dy, v.dmd, p.death_lunar,
    case when e.ce or lv.dl <> 'none' then p.death_place end,
    v.my, v.mmd,
    p.father_id, p.mother_id, p.spouse_id, p.sort_order, p.bio,
    case when e.ce or (p.vis->>'photo')::boolean  then p.photo_path end,
    case when public.can_see_contact(p, 'phone', e.ce) then p.phone end,
    case when e.ce or (p.vis->>'region')::boolean then p.region end,
    case when public.can_see_contact(p, 'email', e.ce) then p.email end,
    case when public.can_see_contact(p, 'kakao', e.ce) then p.kakao_id end,
    case when e.ce then p.vis end,
    e.ce,
    public.calc_age(v.by, v.bmd, p.is_deceased or p.death_year is not null, v.dy, v.dmd),
    (v.bmd is not null and not p.birth_lunar
      and (not (p.is_deceased or p.death_year is not null) or (v.dmd is not null and not p.death_lunar))),
    p.updated_at
  from persons p
  cross join lateral (select public.can_edit_person(p.id) as ce) e
  cross join lateral (
    select
      coalesce(p.vis->>'birth', case when p.vis->>'birth_md' = 'false' then 'year' else 'full' end) as bl,
      coalesce(p.vis->>'death', case when p.vis->>'death_md' = 'false' then 'year' else 'full' end) as dl,
      coalesce(p.vis->>'marriage', 'full') as ml
  ) lv
  cross join lateral (
    select
      case when e.ce or lv.bl <> 'none' then p.birth_year end as by,
      case when e.ce or lv.bl = 'full'  then p.birth_md   end as bmd,
      case when e.ce or lv.dl <> 'none' then p.death_year end as dy,
      case when e.ce or lv.dl = 'full'  then p.death_md   end as dmd,
      case when e.ce or lv.ml <> 'none' then p.marriage_year end as my,
      case when e.ce or lv.ml = 'full'  then p.marriage_md   end as mmd
  ) v
  where public.is_approved();
$$;
grant execute on function public.list_persons() to authenticated;

-- 4) 테이블 직접 조회 시 연락처 칸은 읽을 수 없게 (열 단위 권한)
--    ※ 앞으로 persons 에 칸을 추가하면 아래 grant select 에도 추가할 것
revoke select on public.persons from authenticated, anon;
grant select (
  id, name, name_hanja, generation, gender,
  birth_year, birth_md, birth_lunar, is_deceased, death_year, death_md, death_lunar, death_place,
  marriage_year, marriage_md, father_id, mother_id, spouse_id, sort_order, bio,
  photo_path, region, vis, created_by, updated_by, created_at, updated_at
) on public.persons to authenticated;

-- 관리자 수동 백업용 (전체 칸)
create or replace function public.admin_export_persons() returns setof public.persons
language sql stable security definer set search_path = public as $$
  select * from persons where public.is_admin();
$$;
grant execute on function public.admin_export_persons() to authenticated;

-- 5) 변경 로그에는 연락처 값을 남기지 않음 (바뀐 사실만 기록)
create or replace function public.mask_contacts(j jsonb) returns jsonb
language sql immutable as $$
  select case when j is null then null else j
    || jsonb_build_object('phone',    case when j->>'phone'    is null then null else '(비공개)' end)
    || jsonb_build_object('email',    case when j->>'email'    is null then null else '(비공개)' end)
    || jsonb_build_object('kakao_id', case when j->>'kakao_id' is null then null else '(비공개)' end)
  end;
$$;

create or replace function public.log_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  fields text[];
  label text;
begin
  if tg_op = 'UPDATE' then
    select array_agg(k) into fields
    from jsonb_object_keys(n) k
    where k not in ('updated_at','updated_by') and (o->k) is distinct from (n->k);
    if fields is null then return null; end if;
  end if;
  if tg_table_name = 'persons' then
    o := public.mask_contacts(o);
    n := public.mask_contacts(n);
  end if;
  label := coalesce(n->>'name', o->>'name', n->>'display_name', o->>'display_name', n->>'title', o->>'title');
  insert into change_logs (table_name, record_id, record_label, action, changed_fields, old_data, new_data, changed_by, changed_by_name)
  values (tg_table_name, coalesce((n->>'id')::uuid, (o->>'id')::uuid), label, tg_op, fields, o, n,
          auth.uid(), coalesce(public.my_name(), case when auth.uid() is null then '시스템' end));
  return null;
end $$;

-- 이미 남아 있는 로그의 연락처 값도 가리기
update public.change_logs
   set old_data = public.mask_contacts(old_data),
       new_data = public.mask_contacts(new_data)
 where table_name = 'persons';


-- =========================================================
-- 11. 구성원이 직접 '가계도 속 나' 연결 (migrations/006 와 동일)
-- =========================================================
-- 006: 구성원이 직접 "가계도 속 나"를 연결 (관리자 승인 없이)
-- 규칙: 승인된 구성원 / 아직 연결 안 된 계정 / 다른 계정과 연결 안 된 인물만
-- 연결 기록은 profiles 변경 로그에 자동으로 남고, 관리자가 언제든 바꿀 수 있음
create or replace function public.claim_person(pid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_approved() then
    raise exception '승인된 구성원만 연결할 수 있어요';
  end if;
  if (select person_id from profiles where id = auth.uid()) is not null then
    raise exception '이미 가계도의 본인과 연결돼 있어요. 바꾸려면 관리자에게 요청하세요';
  end if;
  if not exists (select 1 from persons where id = pid) then
    raise exception '가계도에 없는 인물이에요';
  end if;
  if exists (select 1 from profiles where person_id = pid) then
    raise exception '이미 다른 가족 계정과 연결된 인물이에요. 관리자에게 문의하세요';
  end if;
  update profiles set person_id = pid where id = auth.uid();
end $$;
grant execute on function public.claim_person(uuid) to authenticated;


-- =========================================================
-- 12. 가계도 밖 부모 이름 직접 입력 (migrations/007 와 동일)
-- =========================================================
-- 007: 직접입력 (배우자만) — 가계도에 없는 배우자의 친정·처가 부모 이름
alter table public.persons add column if not exists father_name text;
alter table public.persons add column if not exists mother_name text;

-- 열 단위 조회 권한에 새 칸 추가 (005 참고)
grant select (father_name, mother_name) on public.persons to authenticated;

drop function if exists public.list_persons();
create or replace function public.list_persons()
returns table (
  id uuid, name text, name_hanja text, generation int, gender text,
  birth_year int, birth_md text, birth_lunar boolean,
  is_deceased boolean, death_year int, death_md text, death_lunar boolean, death_place text,
  marriage_year int, marriage_md text,
  father_id uuid, mother_id uuid, father_name text, mother_name text,
  spouse_id uuid, sort_order int, bio text,
  photo_path text, phone text, region text, email text, kakao_id text,
  vis jsonb, can_edit boolean, age int, age_exact boolean, updated_at timestamptz
)
language sql stable security definer set search_path = public as $$
  select
    p.id, p.name, p.name_hanja, p.generation, p.gender,
    v.by, v.bmd, p.birth_lunar,
    p.is_deceased or p.death_year is not null,
    v.dy, v.dmd, p.death_lunar,
    case when e.ce or lv.dl <> 'none' then p.death_place end,
    v.my, v.mmd,
    p.father_id, p.mother_id, p.father_name, p.mother_name,
    p.spouse_id, p.sort_order, p.bio,
    case when e.ce or (p.vis->>'photo')::boolean  then p.photo_path end,
    case when public.can_see_contact(p, 'phone', e.ce) then p.phone end,
    case when e.ce or (p.vis->>'region')::boolean then p.region end,
    case when public.can_see_contact(p, 'email', e.ce) then p.email end,
    case when public.can_see_contact(p, 'kakao', e.ce) then p.kakao_id end,
    case when e.ce then p.vis end,
    e.ce,
    public.calc_age(v.by, v.bmd, p.is_deceased or p.death_year is not null, v.dy, v.dmd),
    (v.bmd is not null and not p.birth_lunar
      and (not (p.is_deceased or p.death_year is not null) or (v.dmd is not null and not p.death_lunar))),
    p.updated_at
  from persons p
  cross join lateral (select public.can_edit_person(p.id) as ce) e
  cross join lateral (
    select
      coalesce(p.vis->>'birth', case when p.vis->>'birth_md' = 'false' then 'year' else 'full' end) as bl,
      coalesce(p.vis->>'death', case when p.vis->>'death_md' = 'false' then 'year' else 'full' end) as dl,
      coalesce(p.vis->>'marriage', 'full') as ml
  ) lv
  cross join lateral (
    select
      case when e.ce or lv.bl <> 'none' then p.birth_year end as by,
      case when e.ce or lv.bl = 'full'  then p.birth_md   end as bmd,
      case when e.ce or lv.dl <> 'none' then p.death_year end as dy,
      case when e.ce or lv.dl = 'full'  then p.death_md   end as dmd,
      case when e.ce or lv.ml <> 'none' then p.marriage_year end as my,
      case when e.ce or lv.ml = 'full'  then p.marriage_md   end as mmd
  ) v
  where public.is_approved();
$$;
grant execute on function public.list_persons() to authenticated;


-- =========================================================
-- 13. 생시 (migrations/008 와 동일)
-- =========================================================
-- 008: 생시(태어난 시각) — 쌍둥이 등 같은 날 태어난 형제 서열 판단
-- 공개 범위는 출생과 같음 (월일까지 공개일 때만 보임)
alter table public.persons add column if not exists birth_time text
  check (birth_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
grant select (birth_time) on public.persons to authenticated;

drop function if exists public.list_persons();
create or replace function public.list_persons()
returns table (
  id uuid, name text, name_hanja text, generation int, gender text,
  birth_year int, birth_md text, birth_lunar boolean, birth_time text,
  is_deceased boolean, death_year int, death_md text, death_lunar boolean, death_place text,
  marriage_year int, marriage_md text,
  father_id uuid, mother_id uuid, father_name text, mother_name text,
  spouse_id uuid, sort_order int, bio text,
  photo_path text, phone text, region text, email text, kakao_id text,
  vis jsonb, can_edit boolean, age int, age_exact boolean, updated_at timestamptz
)
language sql stable security definer set search_path = public as $$
  select
    p.id, p.name, p.name_hanja, p.generation, p.gender,
    v.by, v.bmd, p.birth_lunar, case when v.bmd is not null then p.birth_time end,
    p.is_deceased or p.death_year is not null,
    v.dy, v.dmd, p.death_lunar,
    case when e.ce or lv.dl <> 'none' then p.death_place end,
    v.my, v.mmd,
    p.father_id, p.mother_id, p.father_name, p.mother_name,
    p.spouse_id, p.sort_order, p.bio,
    case when e.ce or (p.vis->>'photo')::boolean  then p.photo_path end,
    case when public.can_see_contact(p, 'phone', e.ce) then p.phone end,
    case when e.ce or (p.vis->>'region')::boolean then p.region end,
    case when public.can_see_contact(p, 'email', e.ce) then p.email end,
    case when public.can_see_contact(p, 'kakao', e.ce) then p.kakao_id end,
    case when e.ce then p.vis end,
    e.ce,
    public.calc_age(v.by, v.bmd, p.is_deceased or p.death_year is not null, v.dy, v.dmd),
    (v.bmd is not null and not p.birth_lunar
      and (not (p.is_deceased or p.death_year is not null) or (v.dmd is not null and not p.death_lunar))),
    p.updated_at
  from persons p
  cross join lateral (select public.can_edit_person(p.id) as ce) e
  cross join lateral (
    select
      coalesce(p.vis->>'birth', case when p.vis->>'birth_md' = 'false' then 'year' else 'full' end) as bl,
      coalesce(p.vis->>'death', case when p.vis->>'death_md' = 'false' then 'year' else 'full' end) as dl,
      coalesce(p.vis->>'marriage', 'full') as ml
  ) lv
  cross join lateral (
    select
      case when e.ce or lv.bl <> 'none' then p.birth_year end as by,
      case when e.ce or lv.bl = 'full'  then p.birth_md   end as bmd,
      case when e.ce or lv.dl <> 'none' then p.death_year end as dy,
      case when e.ce or lv.dl = 'full'  then p.death_md   end as dmd,
      case when e.ce or lv.ml <> 'none' then p.marriage_year end as my,
      case when e.ce or lv.ml = 'full'  then p.marriage_md   end as mmd
  ) v
  where public.is_approved();
$$;
grant execute on function public.list_persons() to authenticated;


-- =========================================================
-- 14. 결혼 정보 동기화 수정 (migrations/009 와 동일, 복구 부분 제외)
-- =========================================================
-- 009: 결혼 정보 동기화 버그 수정
-- 문제: 결혼 정보가 비어 있는 배우자를 새로 등록·연결하면, 빈 값이 상대에게 덮어써져 기존 결혼 정보가 지워짐
-- 수정: 배우자를 새로 연결할 때 내 결혼 정보가 비어 있으면 상대 값을 "가져오고", 덮어쓰지 않음
create or replace function public.sync_marriage() returns trigger
language plpgsql security definer set search_path = public as $$
declare s persons;
begin
  if pg_trigger_depth() > 1 or new.spouse_id is null then return null; end if;
  select * into s from persons where id = new.spouse_id;
  if s.id is null then return null; end if;

  -- 배우자를 새로 연결한 경우(등록 또는 배우자 변경)
  if tg_op = 'INSERT' or old.spouse_id is distinct from new.spouse_id then
    if new.marriage_year is null and new.marriage_md is null then
      -- 내 쪽이 비어 있으면 상대 값을 가져옴 (상대 값은 그대로 둠)
      if s.marriage_year is not null or s.marriage_md is not null then
        update persons
           set marriage_year = s.marriage_year,
               marriage_md   = s.marriage_md,
               vis = jsonb_set(vis, '{marriage}', coalesce(s.vis->'marriage', '"full"'))
         where id = new.id;
      end if;
      return null;
    end if;
  end if;

  -- 내 결혼 정보를 바꾼 경우: 상대에게 똑같이 반영
  update persons
     set marriage_year = new.marriage_year,
         marriage_md   = new.marriage_md,
         vis = jsonb_set(vis, '{marriage}', coalesce(new.vis->'marriage', '"full"'))
   where id = new.spouse_id
     and (marriage_year is distinct from new.marriage_year
       or marriage_md   is distinct from new.marriage_md
       or vis->'marriage' is distinct from new.vis->'marriage');
  return null;
end $$;


-- =========================================================
-- 15. 30일 임시 편집 권한 (migrations/010 와 동일)
-- =========================================================
-- 010: 30일 임시 편집 권한
-- 관리자가 구성원에게 기간을 정해 "기준 인물의 형제자매 + 그 아래 자손(배우자 포함)" 수정 권한을 줌
create table if not exists public.edit_grants (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  person_id       uuid not null references public.persons(id) on delete cascade,  -- 기준 인물 (보통 받는 사람 본인)
  expires_at      timestamptz not null,
  granted_by      uuid default auth.uid(),
  granted_by_name text,
  revoked_at      timestamptz,
  created_at      timestamptz default now()
);
alter table public.edit_grants enable row level security;
drop policy if exists edit_grants_select on public.edit_grants;
drop policy if exists edit_grants_insert on public.edit_grants;
drop policy if exists edit_grants_update on public.edit_grants;
create policy edit_grants_select on public.edit_grants for select using (public.is_admin() or user_id = auth.uid());
create policy edit_grants_insert on public.edit_grants for insert with check (public.is_admin());
create policy edit_grants_update on public.edit_grants for update using (public.is_admin()) with check (public.is_admin());
grant select, insert, update on public.edit_grants to authenticated;

-- 범위: 기준 인물과 형제자매(같은 아버지 또는 어머니), 그 아래 모든 자손, 그리고 이들의 배우자
create or replace function public.grant_scope(pid uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  with recursive
  base as (select father_id, mother_id from persons where id = pid),
  sibs as (
    select pid as id
    union
    select p.id from persons p, base b
     where (b.father_id is not null and p.father_id = b.father_id)
        or (b.mother_id is not null and p.mother_id = b.mother_id)
  ),
  tree(id) as (
    select id from sibs
    union
    select c.id from persons c join tree t on c.father_id = t.id or c.mother_id = t.id
  )
  select id from tree
  union
  select s.id from persons s join tree t on s.spouse_id = t.id;
$$;

-- 지금 유효한 임시 권한으로 이 인물을 고칠 수 있는가
create or replace function public.has_temp_grant(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from edit_grants g
     where g.user_id = auth.uid() and g.revoked_at is null and g.expires_at > now()
       and pid in (select public.grant_scope(g.person_id))
  );
$$;

-- 수정 권한에 임시 권한 추가
create or replace function public.can_edit_person(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1
    from persons p
    join profiles me on me.id = auth.uid() and me.status = 'approved'
    where p.id = pid and (
         p.created_by = auth.uid()
      or p.id        = me.person_id
      or p.spouse_id = me.person_id
      or p.father_id = me.person_id
      or p.mother_id = me.person_id
      or p.id in (select father_id from persons where id = me.person_id)
      or p.id in (select mother_id from persons where id = me.person_id)
    )
  ) or (public.is_approved() and public.has_temp_grant(pid));
$$;

-- 권한 부여·해제도 변경 로그에 남김
drop trigger if exists edit_grants_log on public.edit_grants;
create trigger edit_grants_log after insert or update or delete on public.edit_grants
  for each row execute function public.log_change();


-- =========================================================
-- 16. buly 짧은 링크 기록 (migrations/011 와 동일)
-- =========================================================
-- 011: buly.kr 짧은 링크 기록 (관리자 전용)
create table if not exists public.short_links (
  id          uuid primary key default gen_random_uuid(),
  org_url     text not null,
  short_url   text not null,
  title       text,
  created_by  uuid default auth.uid(),
  created_at  timestamptz default now()
);
alter table public.short_links enable row level security;
drop policy if exists short_links_admin on public.short_links;
create policy short_links_admin on public.short_links for all using (public.is_admin()) with check (public.is_admin());
grant select, insert, delete on public.short_links to authenticated;


-- =========================================================
-- [초기화] 이전 버전을 실행한 적이 있을 때만, 위 내용보다 먼저 실행
-- (데이터가 모두 지워집니다)
-- ---------------------------------------------------------
-- drop table if exists public.comments, public.poll_votes, public.poll_options, public.polls,
--   public.issues, public.notices, public.change_logs, public.access_logs,
--   public.profiles, public.persons cascade;
-- =========================================================

-- (마이그레이션 016) 가입 신청 사유 + 탈퇴(계정 삭제) 준비
-- 1) 가입 신청 사유: 200자, 한글·영문·숫자·띄어쓰기만
alter table public.profiles add column if not exists join_reason text;
alter table public.profiles drop constraint if exists profiles_join_reason_check;
alter table public.profiles add constraint profiles_join_reason_check
  check (join_reason is null or (char_length(join_reason) <= 200 and join_reason ~ '^[가-힣ㄱ-ㅎㅏ-ㅣA-Za-z0-9[:space:]]*$'));

create or replace function public.clean_reason(t text) returns text
language sql immutable as $$
  select nullif(left(btrim(regexp_replace(coalesce(t, ''), '[^가-힣ㄱ-ㅎㅏ-ㅣA-Za-z0-9[:space:]]', '', 'g')), 200), '');
$$;

-- 가입할 때 사유도 함께 저장 (허용하지 않는 글자는 빼고 200자까지)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare first_user boolean;
begin
  select not exists (select 1 from profiles) into first_user;
  insert into profiles (id, email, display_name, provider, role, status, join_reason)
  values (
    new.id, new.email,
    coalesce(new.raw_user_meta_data->>'display_name', new.raw_user_meta_data->>'name',
             new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'nickname',
             split_part(coalesce(new.email, ''), '@', 1)),
    coalesce(new.raw_app_meta_data->>'provider', 'email'),
    case when first_user then 'admin' else 'member' end,
    case when first_user then 'approved' else 'pending' end,
    public.clean_reason(new.raw_user_meta_data->>'join_reason'));
  return new;
end $$;

-- 승인 대기 중인 본인이 사유를 적거나 고침 (카카오 가입자 등)
create or replace function public.set_join_reason(p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update profiles set join_reason = public.clean_reason(p_reason)
  where id = auth.uid() and status <> 'approved';
end $$;
revoke all on function public.set_join_reason(text) from public, anon;
grant execute on function public.set_join_reason(text) to authenticated;

-- 2) 탈퇴로 계정을 지워도 글·인물 기록은 남도록: auth.users 를 가리키는 외래키를 '삭제 시 비움'으로
do $$
declare r record;
begin
  for r in
    select c.conname, n.nspname, t.relname, a.attname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.confrelid = 'auth.users'::regclass
      and n.nspname = 'public' and c.confdeltype = 'a' and array_length(c.conkey, 1) = 1
  loop
    execute format('alter table %I.%I drop constraint %I', r.nspname, r.relname, r.conname);
    execute format('alter table %I.%I add constraint %I foreign key (%I) references auth.users(id) on delete set null',
                   r.nspname, r.relname, r.conname, r.attname);
  end loop;
end $$;


-- =========================================================
-- 방문 통계 (017)
-- =========================================================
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


-- =========================================================
-- 방문 통계 세션·체류 시간 (018)
-- =========================================================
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

-- 019: 자동 백업용 service_role 읽기 권한
grant usage on schema public to service_role;
grant select on all tables in schema public to service_role;
alter default privileges in schema public grant select on tables to service_role;

-- 020. 슈퍼관리자 + 구성원 명단 엑셀 내려받기 기록
-- - 권한: member < admin < superadmin (슈퍼관리자는 관리자 권한을 모두 가짐)
-- - 탈퇴 처리는 슈퍼관리자만 (Edge Function delete-user 에서 확인)
-- - 슈퍼관리자 지정·해제, 슈퍼관리자 계정 변경은 슈퍼관리자만 할 수 있음
-- - 엑셀 내려받기는 Edge Function export-persons 가 기록(export_logs)을 남김

-- 1) 역할 값에 superadmin 추가
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('superadmin', 'admin', 'member'));

-- 2) 권한 헬퍼: 관리자 = admin 또는 superadmin
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role in ('admin', 'superadmin') and status = 'approved');
$$;
create or replace function public.is_superadmin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'superadmin' and status = 'approved');
$$;
revoke all on function public.is_superadmin() from public, anon;
grant execute on function public.is_superadmin() to authenticated;

-- 3) 슈퍼관리자 보호: 로그인한 사용자가 바꿀 때만 검사 (SQL 편집기·서비스 키는 통과)
create or replace function public.guard_superadmin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if (old.role = 'superadmin' or new.role = 'superadmin')
     and (new.role is distinct from old.role or new.status is distinct from old.status or old.id <> auth.uid())
     and not public.is_superadmin() then
    raise exception '슈퍼관리자 계정과 권한은 슈퍼관리자만 바꿀 수 있어요';
  end if;
  if old.role = 'superadmin' and new.role <> 'superadmin'
     and (select count(*) from profiles where role = 'superadmin' and status = 'approved') <= 1 then
    raise exception '마지막 슈퍼관리자는 권한을 내릴 수 없어요';
  end if;
  return new;
end $$;
drop trigger if exists profiles_guard_superadmin on public.profiles;
create trigger profiles_guard_superadmin before update on public.profiles
  for each row execute function public.guard_superadmin();

-- 4) 엑셀 내려받기 기록 (Edge Function 이 서비스 키로만 씀, 관리자는 읽기만)
create table if not exists public.export_logs (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  user_id     uuid references auth.users(id) on delete set null,
  user_name   text,
  user_email  text,
  kind        text not null default 'persons_xlsx',
  row_count   int,
  mailed_to   text[],
  mail_ok     boolean,
  note        text
);
alter table public.export_logs enable row level security;
drop policy if exists export_logs_select on public.export_logs;
create policy export_logs_select on public.export_logs for select using (public.is_admin());
grant select on public.export_logs to authenticated;
grant select on public.export_logs to service_role;
grant insert on public.export_logs to service_role;

-- 5) 슈퍼관리자 지정: song2mebaby@gmail.com
update public.profiles set role = 'superadmin'
 where lower(email) = 'song2mebaby@gmail.com' and status = 'approved';

-- 확인용

-- 021: 연락처 포함 전체 조회 함수는 Edge Function 으로만
revoke execute on function public.admin_export_persons() from public, anon, authenticated;
-- 022. 이용약관 · 개인정보 수집·이용 동의 기록
-- - 가입할 때 필수 동의 (이메일 가입: 가입 정보에 동의 버전을 함께 보냄 / 카카오: 승인 대기 화면에서 동의)
-- - 이미 가입한 사람과 약관이 바뀐 경우: 다음 로그인 때 동의 화면을 거쳐야 이용
-- - 관리 › 가입자에서 동의 여부·시각·버전을 확인 (변경 로그에도 남음)

alter table public.profiles add column if not exists consent_version   text;
alter table public.profiles add column if not exists terms_agreed_at   timestamptz;
alter table public.profiles add column if not exists privacy_agreed_at timestamptz;
alter table public.profiles add column if not exists age14_confirmed   boolean;

-- 본인이 동의 (버전은 사이트가 보여 준 약관 버전)
create or replace function public.agree_terms(p_version text) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare t timestamptz := now();
begin
  if auth.uid() is null then raise exception '로그인이 필요해요'; end if;
  if coalesce(p_version, '') !~ '^[0-9A-Za-z.\-]{1,20}$' then raise exception '약관 버전이 올바르지 않아요'; end if;
  update profiles
     set consent_version = p_version, terms_agreed_at = t, privacy_agreed_at = t, age14_confirmed = true
   where id = auth.uid();
  return t;
end $$;
revoke all on function public.agree_terms(text) from public, anon;
grant execute on function public.agree_terms(text) to authenticated;

-- 이메일 가입: 가입 정보(consent_version)가 있으면 가입과 동시에 동의 기록
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare first_user boolean; v text := new.raw_user_meta_data->>'consent_version';
begin
  select not exists (select 1 from profiles) into first_user;
  if v is not null and v !~ '^[0-9A-Za-z.\-]{1,20}$' then v := null; end if;
  insert into profiles (id, email, display_name, provider, role, status, join_reason,
                        consent_version, terms_agreed_at, privacy_agreed_at, age14_confirmed)
  values (
    new.id, new.email,
    coalesce(new.raw_user_meta_data->>'display_name', new.raw_user_meta_data->>'name',
             new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'nickname',
             split_part(coalesce(new.email, ''), '@', 1)),
    coalesce(new.raw_app_meta_data->>'provider', 'email'),
    case when first_user then 'admin' else 'member' end,
    case when first_user then 'approved' else 'pending' end,
    public.clean_reason(new.raw_user_meta_data->>'join_reason'),
    v,
    case when v is not null then now() end,
    case when v is not null then now() end,
    case when v is not null then true end);
  return new;
end $$;

-- 확인용
-- 023. 로그인 비밀번호 5회 실패 → 60분 동안 그 계정(이메일)과 IP 로그인 차단
-- 구조
--  - 사이트 로그인은 Edge Function `login` 을 거침: 실패 횟수 확인·기록, 차단, 성공하면 세션을 돌려줌
--  - 다른 길(Supabase 로그인 주소를 직접 호출)로 비밀번호를 대입하지 못하게,
--    Custom Access Token 훅이 '비밀번호 로그인'은 `login` 함수가 방금 발급한 1회용 표(login_tickets)가 있을 때만 토큰을 내줌
--  - 토큰 갱신·카카오 로그인·비밀번호 재설정 메일 링크는 그대로 통과
--  - IP 는 원문 대신 해시값만, 실패 기록은 24시간 뒤 지움

create table if not exists public.login_attempts (
  id       bigint generated always as identity primary key,
  email    text not null,
  ip_hash  text,
  ok       boolean not null default false,
  at       timestamptz not null default now()
);
create index if not exists login_attempts_email_at on public.login_attempts (email, at);
create index if not exists login_attempts_ip_at on public.login_attempts (ip_hash, at);
alter table public.login_attempts enable row level security;   -- 정책 없음: 서비스 키(함수)만 사용
grant select, insert, delete on public.login_attempts to service_role;

create table if not exists public.login_tickets (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  expires_at timestamptz not null
);
alter table public.login_tickets enable row level security;
grant select, insert, update, delete on public.login_tickets to service_role;

-- 관리자용 현황 (차단 중인 계정 수 등): 이메일·IP 해시는 관리자만
create policy login_attempts_admin on public.login_attempts for select using (public.is_admin());
grant select on public.login_attempts to authenticated;

-- 토큰 발급 훅
create or replace function public.custom_access_token_hook(event jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := (event->>'user_id')::uuid;
  method text := coalesce(event->>'authentication_method', '');
  ok boolean;
begin
  if method <> 'password' then
    return event;                         -- 토큰 갱신, 카카오, 재설정 링크 등
  end if;
  -- 방금 가입한 계정의 첫 로그인은 통과
  if exists (select 1 from auth.users where id = uid and created_at > now() - interval '2 minutes') then
    return event;
  end if;
  delete from login_tickets where user_id = uid and expires_at > now() returning true into ok;
  if coalesce(ok, false) then
    return event;
  end if;
  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 403,
    'message', '보안을 위해 송가네 열둘모임 로그인 화면에서 로그인해 주세요.'));
end $$;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;
revoke execute on function public.custom_access_token_hook(jsonb) from authenticated, anon, public;
grant select, delete on public.login_tickets to supabase_auth_admin;
create policy login_tickets_auth_admin on public.login_tickets as permissive for all to supabase_auth_admin using (true);

-- 024. 열둘모임 기록: 시제·벌초·모임 기록 (승인된 가족 모두 읽기, 관리자만 쓰기)
create table if not exists public.records (
  id          uuid primary key default gen_random_uuid(),
  held_on     date not null,
  title       text not null check (char_length(title) between 1 and 100),
  body        text check (char_length(body) <= 5000),
  author_id   uuid references auth.users(id) default auth.uid(),
  author_name text,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);
alter table public.records enable row level security;
drop policy if exists records_select on public.records;
drop policy if exists records_write on public.records;
create policy records_select on public.records for select using (public.is_approved());
create policy records_write on public.records for all using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.records to authenticated;
revoke all on public.records from anon;
grant select on public.records to service_role;

drop trigger if exists records_touch on public.records;
create trigger records_touch before update on public.records for each row execute function public.touch_row();
drop trigger if exists records_author on public.records;
create trigger records_author before insert on public.records for each row execute function public.set_author();
drop trigger if exists records_log on public.records;
create trigger records_log after insert or update or delete on public.records for each row execute function public.log_change();

-- 025. 게시판 통합: 자유 말머리, 공지 쓰기는 관리자만, 설문을 논의 글에 붙이기, 공감(❤️)
-- 화면은 '게시판' 하나로 합치고 말머리(공지·자유·행사·경사·조사·논의)로 나눔
-- 데이터는 기존 테이블(notices·issues·polls)을 그대로 씀

-- ---------- 1. 자유 말머리 ----------
alter table public.notices drop constraint if exists notices_category_check;
alter table public.notices add constraint notices_category_check
  check (category in ('notice','free','event','happy','sad'));

-- 공지 말머리·상단 고정은 관리자만
create or replace function public.guard_notice() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() or auth.uid() is null then return new; end if;
  if new.category = 'notice' and (tg_op = 'INSERT' or old.category is distinct from 'notice') then
    raise exception '공지는 관리자만 쓸 수 있어요';
  end if;
  if new.pinned and (tg_op = 'INSERT' or not old.pinned) then
    raise exception '상단 고정은 관리자만 할 수 있어요';
  end if;
  return new;
end $$;
drop trigger if exists notices_guard on public.notices;
create trigger notices_guard before insert or update on public.notices
  for each row execute function public.guard_notice();

-- ---------- 2. 설문을 논의 글에 붙이기 ----------
alter table public.polls add column if not exists issue_id uuid references public.issues(id) on delete cascade;
create unique index if not exists polls_issue_uidx on public.polls(issue_id);

-- 안건 작성자(또는 관리자)만 그 안건에 설문을 붙일 수 있음
drop policy if exists polls_insert on public.polls;
create policy polls_insert on public.polls for insert with check (
  public.is_approved() and (
    issue_id is null or public.is_admin()
    or exists (select 1 from issues i where i.id = issue_id and i.author_id = auth.uid())
  )
);

-- ---------- 3. 공감(❤️) ----------
create table if not exists public.reactions (
  target_type text not null check (target_type in ('notice','issue')),
  target_id   uuid not null,
  user_id     uuid not null references auth.users(id) on delete cascade default auth.uid(),
  created_at  timestamptz default now(),
  primary key (target_type, target_id, user_id)
);
alter table public.reactions enable row level security;
drop policy if exists reactions_select on public.reactions;
drop policy if exists reactions_insert on public.reactions;
drop policy if exists reactions_delete on public.reactions;
create policy reactions_select on public.reactions for select using (public.is_approved());
create policy reactions_insert on public.reactions for insert with check (public.is_approved() and user_id = auth.uid());
create policy reactions_delete on public.reactions for delete using (user_id = auth.uid());
grant select, insert, delete on public.reactions to authenticated;
revoke all on public.reactions from anon;
grant select on public.reactions to service_role;

-- ---------- 4. 글을 지우면 댓글·공감도 같이 지움 (글 자체는 변경 로그에 남음) ----------
create or replace function public.cleanup_post() returns trigger
language plpgsql security definer set search_path = public as $$
declare t text := case tg_table_name when 'notices' then 'notice' else 'issue' end;
begin
  delete from comments  where target_type = t and target_id = old.id;
  delete from reactions where target_type = t and target_id = old.id;
  return null;
end $$;
drop trigger if exists notices_cleanup on public.notices;
create trigger notices_cleanup after delete on public.notices for each row execute function public.cleanup_post();
drop trigger if exists issues_cleanup on public.issues;
create trigger issues_cleanup after delete on public.issues for each row execute function public.cleanup_post();
-- 026. 계배(두 번째 부인) — 23세만 예외로 허용
-- persons.spouse_id(1:1, 자동 동기화)는 그대로 두고, 별도 표로 '계배'만 연결함
-- 다른 구성원에게는 아무 영향 없음

create table if not exists public.second_spouses (
  person_id  uuid primary key references public.persons(id) on delete cascade,  -- 계배 본인
  husband_id uuid not null references public.persons(id) on delete cascade,     -- 23세 남편
  created_at timestamptz default now(),
  check (person_id <> husband_id)
);

-- 남편은 23세 남성만
create or replace function public.guard_second_spouse() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from persons where id = new.husband_id and generation = 23 and gender = 'M') then
    raise exception '계배는 23세 남성 구성원에게만 연결할 수 있어요';
  end if;
  if exists (select 1 from persons where id = new.person_id and spouse_id is not null) then
    raise exception '이미 배우자가 연결된 분은 계배로 연결할 수 없어요';
  end if;
  return new;
end $$;
drop trigger if exists second_spouses_guard on public.second_spouses;
create trigger second_spouses_guard before insert or update on public.second_spouses
  for each row execute function public.guard_second_spouse();

alter table public.second_spouses enable row level security;
drop policy if exists second_spouses_select on public.second_spouses;
drop policy if exists second_spouses_write on public.second_spouses;
create policy second_spouses_select on public.second_spouses for select using (public.is_approved());
create policy second_spouses_write on public.second_spouses for all using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.second_spouses to authenticated;
revoke all on public.second_spouses from anon;
grant select on public.second_spouses to service_role;
