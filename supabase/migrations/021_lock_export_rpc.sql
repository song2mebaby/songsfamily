-- 021. 연락처가 든 구성원 전체 조회 함수를 브라우저에서 직접 부르지 못하게 막음
-- 이제 명단 엑셀·전체 백업은 Edge Function export-persons(비밀번호 재확인 + 관리자 알림 메일 + 기록)로만 받음
revoke execute on function public.admin_export_persons() from public, anon, authenticated;
