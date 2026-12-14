-- 006: 구성원이 직접 "가계도 속 나"를 연결 (관리자 승인 없이)
-- 규칙: 승인된 구성원 / 아직 연결 안 된 계정 / 다른 계정과 연결 안 된 인물만
-- 연결 기록은 profiles 변경 로그에 자동으로 남고, 관리자가 언제든 바꿀 수 있음
create or replace function public.claim_person(pid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_approved() then
    raise exception '승인된 구성원만 연결할 수 있어요';
  end if;
  if (select person_id from profiles where id = auth.uid()) is not null then
    raise exception '이미 가계도의 본인과 연결돼 있어요. 바꾸려면 관리자에게 요청하세요';
  end if;
  if not exists (select 1 from persons where id = pid) then
    raise exception '가계도에 없는 인물이에요';
  end if;
  if exists (select 1 from profiles where person_id = pid) then
    raise exception '이미 다른 가족 계정과 연결된 인물이에요. 관리자에게 문의하세요';
  end if;
  update profiles set person_id = pid where id = auth.uid();
end $$;
grant execute on function public.claim_person(uuid) to authenticated;
