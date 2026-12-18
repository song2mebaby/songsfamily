-- 019: 자동 백업(GitHub Actions)이 service_role 키로 표를 읽을 수 있게 읽기 권한만 부여
grant usage on schema public to service_role;
grant select on all tables in schema public to service_role;
alter default privileges in schema public grant select on tables to service_role;
