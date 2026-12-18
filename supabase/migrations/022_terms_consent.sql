-- 022. 이용약관 · 개인정보 수집·이용 동의 기록
-- - 가입할 때 필수 동의 (이메일 가입: 가입 정보에 동의 버전을 함께 보냄 / 카카오: 승인 대기 화면에서 동의)
-- - 이미 가입한 사람과 약관이 바뀐 경우: 다음 로그인 때 동의 화면을 거쳐야 이용
-- - 관리 › 가입자에서 동의 여부·시각·버전을 확인 (변경 로그에도 남음)

alter table public.profiles add column if not exists consent_version   text;
alter table public.profiles add column if not exists terms_agreed_at   timestamptz;
alter table public.profiles add column if not exists privacy_agreed_at timestamptz;
alter table public.profiles add column if not exists age14_confirmed   boolean;

-- 본인이 동의 (버전은 사이트가 보여 준 약관 버전)
create or replace function public.agree_terms(p_version text) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare t timestamptz := now();
begin
  if auth.uid() is null then raise exception '로그인이 필요해요'; end if;
  if coalesce(p_version, '') !~ '^[0-9A-Za-z.\-]{1,20}$' then raise exception '약관 버전이 올바르지 않아요'; end if;
  update profiles
     set consent_version = p_version, terms_agreed_at = t, privacy_agreed_at = t, age14_confirmed = true
   where id = auth.uid();
  return t;
end $$;
revoke all on function public.agree_terms(text) from public, anon;
grant execute on function public.agree_terms(text) to authenticated;

-- 이메일 가입: 가입 정보(consent_version)가 있으면 가입과 동시에 동의 기록
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare first_user boolean; v text := new.raw_user_meta_data->>'consent_version';
begin
  select not exists (select 1 from profiles) into first_user;
  if v is not null and v !~ '^[0-9A-Za-z.\-]{1,20}$' then v := null; end if;
  insert into profiles (id, email, display_name, provider, role, status, join_reason,
                        consent_version, terms_agreed_at, privacy_agreed_at, age14_confirmed)
  values (
    new.id, new.email,
    coalesce(new.raw_user_meta_data->>'display_name', new.raw_user_meta_data->>'name',
             new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'nickname',
             split_part(coalesce(new.email, ''), '@', 1)),
    coalesce(new.raw_app_meta_data->>'provider', 'email'),
    case when first_user then 'admin' else 'member' end,
    case when first_user then 'approved' else 'pending' end,
    public.clean_reason(new.raw_user_meta_data->>'join_reason'),
    v,
    case when v is not null then now() end,
    case when v is not null then now() end,
    case when v is not null then true end);
  return new;
end $$;

-- 확인용
select count(*) filter (where terms_agreed_at is not null) as agreed, count(*) as total from public.profiles;
