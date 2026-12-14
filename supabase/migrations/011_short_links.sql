-- 011: buly.kr 짧은 링크 기록 (관리자 전용)
create table if not exists public.short_links (
  id          uuid primary key default gen_random_uuid(),
  org_url     text not null,
  short_url   text not null,
  title       text,
  created_by  uuid default auth.uid(),
  created_at  timestamptz default now()
);
alter table public.short_links enable row level security;
drop policy if exists short_links_admin on public.short_links;
create policy short_links_admin on public.short_links for all using (public.is_admin()) with check (public.is_admin());
grant select, insert, delete on public.short_links to authenticated;
