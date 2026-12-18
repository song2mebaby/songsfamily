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
select id, email, display_name, role, status from public.profiles where role in ('superadmin', 'admin') order by role desc;
