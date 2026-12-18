-- 025. 게시판 통합: 자유 말머리, 공지 쓰기는 관리자만, 설문을 논의 글에 붙이기, 공감(❤️)
-- 화면은 '게시판' 하나로 합치고 말머리(공지·자유·행사·경사·조사·논의)로 나눔
-- 데이터는 기존 테이블(notices·issues·polls)을 그대로 씀

-- ---------- 1. 자유 말머리 ----------
alter table public.notices drop constraint if exists notices_category_check;
alter table public.notices add constraint notices_category_check
  check (category in ('notice','free','event','happy','sad'));

-- 공지 말머리·상단 고정은 관리자만
create or replace function public.guard_notice() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() or auth.uid() is null then return new; end if;
  if new.category = 'notice' and (tg_op = 'INSERT' or old.category is distinct from 'notice') then
    raise exception '공지는 관리자만 쓸 수 있어요';
  end if;
  if new.pinned and (tg_op = 'INSERT' or not old.pinned) then
    raise exception '상단 고정은 관리자만 할 수 있어요';
  end if;
  return new;
end $$;
drop trigger if exists notices_guard on public.notices;
create trigger notices_guard before insert or update on public.notices
  for each row execute function public.guard_notice();

-- ---------- 2. 설문을 논의 글에 붙이기 ----------
alter table public.polls add column if not exists issue_id uuid references public.issues(id) on delete cascade;
create unique index if not exists polls_issue_uidx on public.polls(issue_id);

-- 안건 작성자(또는 관리자)만 그 안건에 설문을 붙일 수 있음
drop policy if exists polls_insert on public.polls;
create policy polls_insert on public.polls for insert with check (
  public.is_approved() and (
    issue_id is null or public.is_admin()
    or exists (select 1 from issues i where i.id = issue_id and i.author_id = auth.uid())
  )
);

-- 기존 단독 설문 → 같은 제목의 논의 글을 만들어 붙이고, 설문 댓글도 옮김
do $$
declare p record; nid uuid;
begin
  for p in select * from public.polls where issue_id is null order by created_at loop
    insert into public.issues (title, body, status)
    values (p.title, p.description, case when p.closed or (p.closes_at is not null and p.closes_at < now()) then 'closed' else 'open' end)
    returning id into nid;
    update public.issues
       set author_id = p.author_id, author_name = p.author_name, created_at = p.created_at
     where id = nid;
    update public.polls set issue_id = nid where id = p.id;
    update public.comments set target_type = 'issue', target_id = nid
     where target_type = 'poll' and target_id = p.id;
  end loop;
end $$;

-- ---------- 3. 공감(❤️) ----------
create table if not exists public.reactions (
  target_type text not null check (target_type in ('notice','issue')),
  target_id   uuid not null,
  user_id     uuid not null references auth.users(id) on delete cascade default auth.uid(),
  created_at  timestamptz default now(),
  primary key (target_type, target_id, user_id)
);
alter table public.reactions enable row level security;
drop policy if exists reactions_select on public.reactions;
drop policy if exists reactions_insert on public.reactions;
drop policy if exists reactions_delete on public.reactions;
create policy reactions_select on public.reactions for select using (public.is_approved());
create policy reactions_insert on public.reactions for insert with check (public.is_approved() and user_id = auth.uid());
create policy reactions_delete on public.reactions for delete using (user_id = auth.uid());
grant select, insert, delete on public.reactions to authenticated;
revoke all on public.reactions from anon;
grant select on public.reactions to service_role;

-- ---------- 4. 글을 지우면 댓글·공감도 같이 지움 (글 자체는 변경 로그에 남음) ----------
create or replace function public.cleanup_post() returns trigger
language plpgsql security definer set search_path = public as $$
declare t text := case tg_table_name when 'notices' then 'notice' else 'issue' end;
begin
  delete from comments  where target_type = t and target_id = old.id;
  delete from reactions where target_type = t and target_id = old.id;
  return null;
end $$;
drop trigger if exists notices_cleanup on public.notices;
create trigger notices_cleanup after delete on public.notices for each row execute function public.cleanup_post();
drop trigger if exists issues_cleanup on public.issues;
create trigger issues_cleanup after delete on public.issues for each row execute function public.cleanup_post();
