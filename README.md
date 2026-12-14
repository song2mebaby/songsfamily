# 송가네 가계도

가족만 로그인해서 함께 보고 관리하는 가계도 사이트예요.

- 사이트: https://song2mebaby.github.io/songsfamily/
- 자동 백업 저장소 (비공개): https://github.com/song2mebaby/songsfamily-backup
- 가족 밴드: https://www.band.us/band/50306494/post (사이트 상단·대시보드·푸터에 바로가기)
- 운영 정책: [docs/POLICY.md](docs/POLICY.md)
- 나중에 할 일: [docs/TODO.md](docs/TODO.md)
- 이용 매뉴얼: https://song2mebaby.github.io/songsfamily/help.html (사이트 상단 **도움말** 버튼, 로그인 전에도 볼 수 있음)

---

## 1. 기능

| 메뉴 | 내용 |
|---|---|
| 내 정보 | 가계도 속 나 직접 연결(또는 새로 등록), 입력 진행률, 빠진 항목 안내, 부모·배우자·자녀 바로 등록 |
| 대시보드 | 인사말, 다가오는 기념일 배너, 현황 카드(전체·생존·작고·이번 달 생일·이번 달 기일·미참여 설문), 다가오는 생일·결혼기념일, 기일·추모, 세대별 구성원, 최근 공지, 진행 중 설문·논의 |
| 가계도 | 트리 보기(부부 묶음), 이름 검색, 확대·축소, **호칭 기준 선택**, 호칭표, 인물 상세, 디데이 보기, 변경 이력 |
| 공지·경조사 | 공지·행사·경사·조사 분류, 일시·장소, 상단 고정(관리자), 댓글 |
| 논의 | 안건 등록 → 댓글 토론 → 결론 작성 후 종료 |
| 설문 | 단일·복수 선택, 익명·실명, 마감 일시, 다시 투표, 댓글 |
| 관리 (관리자) | 가입 승인·거절, 권한 지정, 계정↔인물 연결, 30일 임시 편집 권한, 접속 로그, 변경 로그, 백업 내려받기 |

### 인물 정보
| 구분 | 항목 |
|---|---|
| 기본 | 이름(필수), 한자 이름, 세(世), 성별 — 세를 넣으면 지신공파 항렬자와 한자 이름을 비교해 보여줘요 |
| 출생 | 출생연도, 출생월일, 음력 여부, 생시(쌍둥이 서열), 공개 범위 |
| 사망 | 작고 여부, 사망연도, 기일(월일), 음력 여부, 별세 장소, 공개 범위 |
| 가족 관계 | 아버지, 어머니(배우자만 가계도 밖 부모 이름 직접입력), 배우자, 결혼연도, 결혼기념일, 공개 범위 (자녀는 자녀 쪽의 부모 지정으로 자동 연결) |
| 선택 정보 | 사진, 휴대전화, 거주지역, 이메일, 카카오톡 ID, 소개 — 사진·거주지역은 공개/비공개, 연락처는 공개/직계·관리자만/관리자만 |

### 주요 계산
- **만 나이**: 생존자는 오늘 기준, 작고자는 `향년 만 N세`. 월일을 모르면 연도 차이로 계산해요.
- **음력**: 브라우저 내장 한국 음력 달력으로 해마다 양력 날짜를 구해요.
- **디데이**: 태어난 / 결혼한 / 돌아가신 지 N일째(시작일 = 1일째)와 다음 1,000일 단위 날짜.
- **한국식 호칭**: 기준 인물(기본값 = 나)에 따라 모든 구성원의 호칭·부를 때 말·촌수·친가/외가/시가/처가를 계산해요.
  호칭 데이터는 `js/kinship-data.js`에서 고칠 수 있어요.

---

## 2. 기술 구성

| 구분 | 사용 |
|---|---|
| 호스팅 | GitHub Pages (`main` 브랜치 루트) |
| 로그인·DB·사진 | Supabase (Auth, PostgreSQL + RLS, Storage `photos` 비공개 버킷) |
| 화면 | HTML·CSS·JavaScript 모듈, 빌드 없음 |
| 라이브러리 | `@supabase/supabase-js@2` (jsDelivr CDN), Noto Sans KR (Google Fonts) |
| 백업 | GitHub Actions (비공개 저장소에서 매일 실행) |

디자인은 업무관리(md-biz) 디자인 토큰을 따르고, 키 컬러는 `#de2682`예요.

---

## 3. 설치 (처음부터 다시 만들 때)

### 3-1. Supabase
1. **New project** 생성 (Region: Northeast Asia (Seoul)).
2. **SQL Editor**에서 `supabase/schema.sql` 전체를 실행해요.
   테이블, 권한, 트리거, 사진 저장소가 한 번에 만들어지고, `migrations/` 내용도 모두 포함돼 있어요.
3. **Project Settings → API Keys**에서 Project URL과 anon(Publishable) 키를 `config.js`에 넣어요.
4. **Authentication → URL Configuration**
   - Site URL과 Redirect URLs에 `https://song2mebaby.github.io/songsfamily/` 입력
5. **Authentication → Sign In / Providers → Email**
   - Enable Email provider: 켜기
   - Confirm email: 끄기 (관리자 승인으로 대신해요)

### 3-2. GitHub Pages
저장소 **Settings → Pages** → Source `Deploy from a branch` → Branch `main` / `/(root)`.

### 3-3. 카카오 로그인 (선택)
1. https://developers.kakao.com 에서 앱을 만들고 카카오 로그인을 켜요.
2. Redirect URI: `https://pccvqqzphbucddxxxcbx.supabase.co/auth/v1/callback`
3. 동의항목: 닉네임(필수), 프로필 사진. 보안 탭에서 Client Secret을 생성해요.
4. Supabase **Sign In / Providers → Kakao**: Client ID = REST API 키, Client Secret 입력.
   이메일 동의를 받지 않으면 `Allow users without an email`을 켜요.

### 3-4. 첫 관리자
가장 먼저 가입한 계정이 자동으로 관리자가 돼요. 이후 가입자는 관리 메뉴에서 승인해요.

---

## 4. DB 변경 이력

`schema.sql`을 이미 실행한 DB에는 아래 파일을 순서대로 실행해요. 새로 설치할 때는 `schema.sql`만 실행하면 돼요.

| 파일 | 내용 |
|---|---|
| `migrations/001_hanja_photo.sql` | 한자 이름, 사진 저장소 10MB 제한 |
| `migrations/002_birth_death_visibility.sql` | 출생·사망 공개 범위 3단계 |
| `migrations/003_marriage.sql` | 결혼연도·결혼기념일, 공개 범위, 배우자 자동 동기화 |
| `migrations/004_generation_death_place.sql` | 세(世), 별세 장소 |
| `migrations/011_short_links.sql` | buly.kr 짧은 링크 기록 |
| `migrations/012_board_images.sql` | 공지 본문 사진 (board 버킷) |
| `migrations/013_person_photos.sql` | 구성원 추가 사진 (최대 4장, 대표 포함 5장) |
| `migrations/010_edit_grants.sql` | 30일 임시 편집 권한 (형제·하위 자손) |
| `migrations/009_fix_marriage_sync.sql` | 배우자 새로 연결 시 결혼 정보가 지워지던 버그 수정 + 복구 |
| `migrations/008_birth_time.sql` | 생시 (쌍둥이 서열) |
| `migrations/007_parent_names.sql` | 가계도 밖 부모 이름 직접 입력 |
| `migrations/006_claim_person.sql` | 구성원이 직접 가계도 속 본인 연결 |
| `migrations/005_contact_admin_only.sql` | 연락처 '관리자만' 공개, 연락처 열 직접 조회 차단, 변경 로그 연락처 가림 |

모든 마이그레이션 파일은 여러 번 실행해도 안전해요.

---

## 5. 짧은 링크 (buly.kr)

`supabase/functions/buly` Edge Function이 buly.kr API로 단축 URL을 만들어요 (관리자만).
- 관리 → **짧은 링크**: 사이트 메인·도움말 등 바로 만들기, 직접 입력, 목록·복사
- 공지 상세의 **짧은 링크 만들기** (관리자)
- 클릭 통계는 buly.kr에 로그인해서 확인해요 (buly 공개 API는 단축만 제공)

설정: Supabase **Edge Functions → Secrets**에 `BULY_PARTNER_API_ID`(buly API 코드)를 넣어요. API 코드는 코드·저장소에 넣지 않아요.

## 5-1. 백업·복원

| 방식 | 주기 | 내용 | 위치 |
|---|---|---|---|
| 자동 백업 | 매일 03시경 (KST) | 전체 데이터 + 사진 원본 | `songsfamily-backup` 저장소 |
| 수동 백업 | 필요할 때 | 전체 데이터 JSON (사진 경로만, 투표 기록 제외) | 관리 → 백업 → 백업 파일 받기 |

자동 백업은 백업 저장소 **Settings → Secrets and variables → Actions**에 아래 두 값을 넣어야 동작해요.
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (service_role / secret 키 — 이 저장소 Secret에만 보관)

복원 방법은 백업 저장소의 README를 참고하세요.

---

## 6. 파일 구성

```
index.html, help.html(이용 매뉴얼), style.css, config.js, .nojekyll
js/
  app.js            로그인·메뉴·화면 전환
  core.js           Supabase 연결, 공통 기능
  dates.js          날짜·음력·만 나이·디데이
  tree.js           가계도 트리 구성
  kinship.js        호칭 계산 엔진
  kinship-data.js   호칭 데이터 (수정 가능)
  dashboard.js      대시보드
  family.js         가계도·인물 상세·편집·사진·변경 이력
  board.js          공지·경조사, 논의, 댓글
  polls.js          설문
  admin.js          관리 (가입자, 로그, 백업)
supabase/
  schema.sql        전체 스키마 (새로 설치용)
  migrations/       기존 DB 변경용
docs/
  POLICY.md         운영 정책서
  TODO.md           나중에 할 일
```

---

## 7. 운영 메모
- 코드를 올린 뒤 화면이 안 바뀌면 `Ctrl + Shift + R`로 새로고침해요 (브라우저 캐시).
- Supabase 무료 플랜은 7일간 접속이 없으면 일시 정지돼요. 자동 백업이 매일 접속해서 정지를 막아줘요.
- `config.js`의 anon 키는 공개돼도 괜찮아요. service_role / secret 키는 절대 코드에 넣지 않아요.

---

가족회장 송주현 · 개인정보보호책임자 송승현 (song2mebaby@gmail.com)
Copyright © SongsFamily All rights reserved.
