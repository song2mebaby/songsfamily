-- 009: 결혼 정보 동기화 버그 수정
-- 문제: 결혼 정보가 비어 있는 배우자를 새로 등록·연결하면, 빈 값이 상대에게 덮어써져 기존 결혼 정보가 지워짐
-- 수정: 배우자를 새로 연결할 때 내 결혼 정보가 비어 있으면 상대 값을 "가져오고", 덮어쓰지 않음
create or replace function public.sync_marriage() returns trigger
language plpgsql security definer set search_path = public as $$
declare s persons;
begin
  if pg_trigger_depth() > 1 or new.spouse_id is null then return null; end if;
  select * into s from persons where id = new.spouse_id;
  if s.id is null then return null; end if;

  -- 배우자를 새로 연결한 경우(등록 또는 배우자 변경)
  if tg_op = 'INSERT' or old.spouse_id is distinct from new.spouse_id then
    if new.marriage_year is null and new.marriage_md is null then
      -- 내 쪽이 비어 있으면 상대 값을 가져옴 (상대 값은 그대로 둠)
      if s.marriage_year is not null or s.marriage_md is not null then
        update persons
           set marriage_year = s.marriage_year,
               marriage_md   = s.marriage_md,
               vis = jsonb_set(vis, '{marriage}', coalesce(s.vis->'marriage', '"full"'))
         where id = new.id;
      end if;
      return null;
    end if;
  end if;

  -- 내 결혼 정보를 바꾼 경우: 상대에게 똑같이 반영
  update persons
     set marriage_year = new.marriage_year,
         marriage_md   = new.marriage_md,
         vis = jsonb_set(vis, '{marriage}', coalesce(new.vis->'marriage', '"full"'))
   where id = new.spouse_id
     and (marriage_year is distinct from new.marriage_year
       or marriage_md   is distinct from new.marriage_md
       or vis->'marriage' is distinct from new.vis->'marriage');
  return null;
end $$;

-- 지워진 값 복구: 변경 로그에서 "배우자 연결과 같은 순간 결혼 정보가 빈 값으로 바뀐" 기록을 찾아 되돌림
with lost as (
  select distinct on (c.record_id) c.record_id,
         (c.old_data->>'marriage_year')::int as my, c.old_data->>'marriage_md' as mmd
    from change_logs c
   where c.table_name = 'persons' and c.action = 'UPDATE'
     and c.changed_fields @> array['marriage_year']
     and c.new_data->>'marriage_year' is null and c.old_data->>'marriage_year' is not null
     and exists (select 1 from change_logs c2
                  where c2.record_id = c.record_id and c2.changed_fields = array['spouse_id']
                    and abs(extract(epoch from c2.changed_at - c.changed_at)) < 2)
   order by c.record_id, c.changed_at desc
)
update persons p
   set marriage_year = lost.my, marriage_md = lost.mmd
  from lost
 where p.id = lost.record_id and p.marriage_year is null and p.marriage_md is null;
