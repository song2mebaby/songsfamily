-- 013. 구성원 추가 사진 (대표 사진 1장 + 추가 최대 4장 = 5장)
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
