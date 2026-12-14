-- 가족묘지 안내도(3) 기준: 23세 1명 + 26세 미등록 10명, 이름·성별(남)·세만 등록
-- 이미 같은 이름이 있으면 건너뜀 (여러 번 실행해도 안전)
-- 나머지 정보(한자, 기일, 부모 연결 등)는 사이트에서 직접 입력

insert into public.persons (name, gender, generation)
select v.name, 'M', v.gen
from (values
  ('송형옥', 23),
  ('송영조', 26),
  ('송영원', 26),
  ('송영후', 26),
  ('송영석', 26),
  ('송영언', 26),
  ('송영표', 26),
  ('송영승', 26),
  ('송영록', 26),
  ('송영집', 26),
  ('송영찬', 26)
) as v(name, gen)
where not exists (select 1 from public.persons p where p.name = v.name);

-- 확인
select name, gender, generation from public.persons
where generation in (23, 26) order by generation, name;
