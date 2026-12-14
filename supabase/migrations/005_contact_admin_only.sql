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
