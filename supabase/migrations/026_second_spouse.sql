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
