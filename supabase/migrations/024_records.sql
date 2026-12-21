-- 024. 열두 모임 기록: 시제·벌초·모임 기록 (승인된 가족 모두 읽기, 관리자만 쓰기)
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
