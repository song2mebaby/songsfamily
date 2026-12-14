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
