-- 001: 한자 이름 추가 + 사진 용량 10MB (schema.sql 을 이미 실행한 경우 이것만 실행)
alter table public.persons add column if not exists name_hanja text;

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
  select
    p.id, p.name, p.name_hanja, p.gender,
    p.birth_year,
    case when e.ce or (p.vis->>'birth_md')::boolean then p.birth_md end,
    p.birth_lunar,
    p.is_deceased or p.death_year is not null,
    p.death_year,
    case when e.ce or (p.vis->>'death_md')::boolean then p.death_md end,
    p.death_lunar,
    p.father_id, p.mother_id, p.spouse_id, p.sort_order, p.bio,
    case when e.ce or (p.vis->>'photo')::boolean  then p.photo_path end,
    case when e.ce or (p.vis->>'phone')::boolean  then p.phone end,
    case when e.ce or (p.vis->>'region')::boolean then p.region end,
    case when e.ce or (p.vis->>'email')::boolean  then p.email end,
    case when e.ce or (p.vis->>'kakao')::boolean  then p.kakao_id end,
    case when e.ce then p.vis end,
    e.ce,
    public.calc_age(p.birth_year, p.birth_md, p.is_deceased or p.death_year is not null, p.death_year, p.death_md),
    (p.birth_md is not null and not p.birth_lunar
      and (not (p.is_deceased or p.death_year is not null) or (p.death_md is not null and not p.death_lunar))),
    p.updated_at
  from persons p
  cross join lateral (select public.can_edit_person(p.id) as ce) e
  where public.is_approved();
$$;

grant execute on function public.list_persons() to authenticated;

-- 사진 저장소: 최대 10MB, GIF 불가 (업로드 전 브라우저에서 JPG로 줄여서 저장)
update storage.buckets
   set file_size_limit = 10485760,
       allowed_mime_types = array['image/jpeg','image/png','image/webp']
 where id = 'photos';
