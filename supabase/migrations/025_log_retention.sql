-- 025. 접속·변경·방문·내려받기 기록 보관 기간 2년 (매일 새벽 자동 정리)
create extension if not exists pg_cron;

create or replace function public.purge_old_logs() returns void
language sql security definer set search_path = public as $$
  delete from public.access_logs where at < now() - interval '2 years';
  delete from public.change_logs where changed_at < now() - interval '2 years';
  delete from public.page_views  where at < now() - interval '2 years';
  delete from public.export_logs where at < now() - interval '2 years';
$$;
revoke execute on function public.purge_old_logs() from public, anon, authenticated;

-- 매일 한국 시간 04:17 (UTC 19:17)
select cron.unschedule(jobid) from cron.job where jobname = 'purge-old-logs';
select cron.schedule('purge-old-logs', '17 19 * * *', 'select public.purge_old_logs()');
