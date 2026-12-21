-- 023. 로그인 비밀번호 5회 실패 → 60분 동안 그 계정(이메일)과 IP 로그인 차단
-- 구조
--  - 사이트 로그인은 Edge Function `login` 을 거침: 실패 횟수 확인·기록, 차단, 성공하면 세션을 돌려줌
--  - 다른 길(Supabase 로그인 주소를 직접 호출)로 비밀번호를 대입하지 못하게,
--    Custom Access Token 훅이 '비밀번호 로그인'은 `login` 함수가 방금 발급한 1회용 표(login_tickets)가 있을 때만 토큰을 내줌
--  - 토큰 갱신·카카오 로그인·비밀번호 재설정 메일 링크는 그대로 통과
--  - IP 는 원문 대신 해시값만, 실패 기록은 24시간 뒤 지움

create table if not exists public.login_attempts (
  id       bigint generated always as identity primary key,
  email    text not null,
  ip_hash  text,
  ok       boolean not null default false,
  at       timestamptz not null default now()
);
create index if not exists login_attempts_email_at on public.login_attempts (email, at);
create index if not exists login_attempts_ip_at on public.login_attempts (ip_hash, at);
alter table public.login_attempts enable row level security;   -- 정책 없음: 서비스 키(함수)만 사용
grant select, insert, delete on public.login_attempts to service_role;

create table if not exists public.login_tickets (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  expires_at timestamptz not null
);
alter table public.login_tickets enable row level security;
grant select, insert, update, delete on public.login_tickets to service_role;

-- 관리자용 현황 (차단 중인 계정 수 등): 이메일·IP 해시는 관리자만
create policy login_attempts_admin on public.login_attempts for select using (public.is_admin());
grant select on public.login_attempts to authenticated;

-- 토큰 발급 훅
create or replace function public.custom_access_token_hook(event jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := (event->>'user_id')::uuid;
  method text := coalesce(event->>'authentication_method', '');
  ok boolean;
begin
  if method <> 'password' then
    return event;                         -- 토큰 갱신, 카카오, 재설정 링크 등
  end if;
  -- 방금 가입한 계정의 첫 로그인은 통과
  if exists (select 1 from auth.users where id = uid and created_at > now() - interval '2 minutes') then
    return event;
  end if;
  delete from login_tickets where user_id = uid and expires_at > now() returning true into ok;
  if coalesce(ok, false) then
    return event;
  end if;
  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 403,
    'message', '보안을 위해 송가네 열두 모임 로그인 화면에서 로그인해 주세요.'));
end $$;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;
revoke execute on function public.custom_access_token_hook(jsonb) from authenticated, anon, public;
grant select, delete on public.login_tickets to supabase_auth_admin;
create policy login_tickets_auth_admin on public.login_tickets as permissive for all to supabase_auth_admin using (true);
