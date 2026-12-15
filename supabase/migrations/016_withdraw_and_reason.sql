-- 016. 가입 신청 사유 + 탈퇴(계정 삭제) 준비
-- 1) 가입 신청 사유: 200자, 한글·영문·숫자·띄어쓰기만
alter table public.profiles add column if not exists join_reason text;
alter table public.profiles drop constraint if exists profiles_join_reason_check;
alter table public.profiles add constraint profiles_join_reason_check
  check (join_reason is null or (char_length(join_reason) <= 200 and join_reason ~ '^[가-힣ㄱ-ㅎㅏ-ㅣA-Za-z0-9[:space:]]*$'));

create or replace function public.clean_reason(t text) returns text
language sql immutable as $$
  select nullif(left(btrim(regexp_replace(coalesce(t, ''), '[^가-힣ㄱ-ㅎㅏ-ㅣA-Za-z0-9[:space:]]', '', 'g')), 200), '');
$$;

-- 가입할 때 사유도 함께 저장 (허용하지 않는 글자는 빼고 200자까지)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare first_user boolean;
begin
  select not exists (select 1 from profiles) into first_user;
  insert into profiles (id, email, display_name, provider, role, status, join_reason)
  values (
    new.id, new.email,
    coalesce(new.raw_user_meta_data->>'display_name', new.raw_user_meta_data->>'name',
             new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'nickname',
             split_part(coalesce(new.email, ''), '@', 1)),
    coalesce(new.raw_app_meta_data->>'provider', 'email'),
    case when first_user then 'admin' else 'member' end,
    case when first_user then 'approved' else 'pending' end,
    public.clean_reason(new.raw_user_meta_data->>'join_reason'));
  return new;
end $$;

-- 승인 대기 중인 본인이 사유를 적거나 고침 (카카오 가입자 등)
create or replace function public.set_join_reason(p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update profiles set join_reason = public.clean_reason(p_reason)
  where id = auth.uid() and status <> 'approved';
end $$;
revoke all on function public.set_join_reason(text) from public, anon;
grant execute on function public.set_join_reason(text) to authenticated;

-- 2) 탈퇴로 계정을 지워도 글·인물 기록은 남도록: auth.users 를 가리키는 외래키를 '삭제 시 비움'으로
do $$
declare r record;
begin
  for r in
    select c.conname, n.nspname, t.relname, a.attname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.confrelid = 'auth.users'::regclass
      and n.nspname = 'public' and c.confdeltype = 'a' and array_length(c.conkey, 1) = 1
  loop
    execute format('alter table %I.%I drop constraint %I', r.nspname, r.relname, r.conname);
    execute format('alter table %I.%I add constraint %I foreign key (%I) references auth.users(id) on delete set null',
                   r.nspname, r.relname, r.conname, r.attname);
  end loop;
end $$;
