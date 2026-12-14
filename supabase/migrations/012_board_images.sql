-- 012. 공지·경조사 본문 이미지
-- 비공개 버킷 board, 경로: <올린 사람 uid>/<파일명>.jpg
-- 본문에는 [[사진:경로]] 형태로 들어가고, 화면에서 이미지로 바뀜

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('board', 'board', false, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists board_read   on storage.objects;
drop policy if exists board_insert on storage.objects;
drop policy if exists board_delete on storage.objects;

-- 승인된 가족은 모두 볼 수 있음
create policy board_read on storage.objects for select
  using (bucket_id = 'board' and public.is_approved());
-- 내 폴더에만 올릴 수 있음
create policy board_insert on storage.objects for insert
  with check (bucket_id = 'board' and public.is_approved()
              and (storage.foldername(name))[1] = auth.uid()::text);
-- 올린 사람 또는 관리자만 지울 수 있음
create policy board_delete on storage.objects for delete
  using (bucket_id = 'board' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
