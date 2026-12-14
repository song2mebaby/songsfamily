-- 002: 출생·사망 공개 범위 3단계 (월일까지 공개 / 연도만 공개 / 비공개)
alter table public.persons alter column vis set default
  '{"photo":true,"birth":"full","death":"full","region":true,"phone":false,"email":false,"kakao":false}';

drop function if exists public.list_persons();
create or replace function public.list_persons()
returns table (
  id uuid, name text, name_hanja text, gender text,
  birth_year int, birth_md text, birth_lunar boolean,
  is_deceased boolean, death_year int, death_md text, death_lunar boolean,
  father_id uuid, mother_id uuid, spouse_id uuid, sort_order int, bio text,
  photo_path text, phone text, region text, email text, kakao_id text,
  vis jsonb, can_edit boolean, age int, age_exact boolean, updated_at timestamptz
)
language sql stable security definer set search_path = public as $$
  -- 출생·사망 공개 범위: full(월일까지) / year(연도만) / none(비공개)
  -- 관리자·본인·직계(ce)는 항상 전체를 봄. 나이는 보이는 값으로만 계산
  select
    p.id, p.name, p.name_hanja, p.gender,
    v.by, v.bmd, p.birth_lunar,
    p.is_deceased or p.death_year is not null,
    v.dy, v.dmd, p.death_lunar,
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
      coalesce(p.vis->>'death', case when p.vis->>'death_md' = 'false' then 'year' else 'full' end) as dl
  ) lv
  cross join lateral (
    select
      case when e.ce or lv.bl <> 'none' then p.birth_year end as by,
      case when e.ce or lv.bl = 'full'  then p.birth_md   end as bmd,
      case when e.ce or lv.dl <> 'none' then p.death_year end as dy,
      case when e.ce or lv.dl = 'full'  then p.death_md   end as dmd
  ) v
  where public.is_approved();
$$;

grant execute on function public.list_persons() to authenticated;
