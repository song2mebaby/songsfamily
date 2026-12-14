-- 014. 반장 (형제 대표 연락책)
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
