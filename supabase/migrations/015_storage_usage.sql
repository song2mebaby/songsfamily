-- 015. 사진 저장소 사용량 (관리자만)
create or replace function public.admin_storage_usage()
returns table (bucket text, files bigint, bytes bigint)
language sql stable security definer set search_path = public, storage as $$
  select o.bucket_id::text, count(*), coalesce(sum((o.metadata->>'size')::bigint), 0)
  from storage.objects o
  where public.is_admin()
  group by o.bucket_id
  order by 1;
$$;
revoke all on function public.admin_storage_usage() from public, anon;
grant execute on function public.admin_storage_usage() to authenticated;
