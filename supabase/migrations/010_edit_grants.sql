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
