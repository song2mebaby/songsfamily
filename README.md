# 송가네 열두 모임

가족만 로그인해서 함께 보고 관리하는 가계도 사이트예요.

- 사이트: https://song2mebaby.github.io/songsfamily/
- 자동 백업 저장소 (비공개): https://github.com/song2mebaby/songsfamily-backup
- 가족 밴드: https://www.band.us/band/50306494/post (사이트 상단·대시보드·푸터에 바로가기)
- 운영 정책: [docs/POLICY.md](docs/POLICY.md)
- 나중에 할 일: [docs/TODO.md](docs/TODO.md)
- 디자인 시스템: [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) · 관리 › 디자인 시스템
- 이용 매뉴얼: https://song2mebaby.github.io/songsfamily/help.html (사이트 상단 **도움말** 버튼, 로그인 전에도 볼 수 있음)

---

## 1. 기능

| 메뉴 | 내용 |
|---|---|
| 내 정보 | 가계도 속 나 직접 연결(또는 새로 등록), 입력 진행률, 빠진 항목 안내, 부모·배우자·자녀 바로 등록 |
| 대시보드 | 인사말, 다가오는 기념일 배너, 현황 카드(전체·생존·작고·이번 달 생일·이번 달 기일·미참여 설문), 다가오는 생일·결혼기념일, 기일·추모, 세대별 구성원, 게시판 최근 글, 진행 중 논의·설문 |
| 가계도 | 트리 보기(부부 묶음), 세(世) 뱃지, 이름 검색, 확대·축소, **호칭 기준 선택**, 호칭표, 인물 상세(사진 슬라이드), 디데이 보기, 변경 이력 |
| 게시판 | 말머리(공지·자유·행사·경사·조사·논의) 통합 목록, N 표시(3일), 경조사 일시·장소, **본문 사진**(원하는 자리에 넣기·붙여넣기), 공지 작성·상단 고정(관리자), 짧은 링크(관리자), 공감 ❤️, 댓글 |
| 한자식 호칭 | 기준 인물별 우리 가족 한자 명칭표, 촌수와 한자 명칭 참고표(친가·외가·자손·사돈·처가·시가) |
| 논의·설문 | 논의 글에 설문 붙이기(단일·복수, 익명·실명, 마감 일시, 다시 투표) → 댓글 → 결론 작성 후 종료(설문도 마감) |
| 관리 (관리자) | 가입 승인·거절, 권한 지정, 계정↔인물 연결(이름 검색), 30일 임시 편집 권한, **통계**(세션·UV·PV·평균 세션 시간·세션당 PV·평균 체류 시간, 메뉴별, 많이 본 구성원, 날짜별), 접속 로그, 변경 로그, 짧은 링크(buly.kr), 백업 내려받기 |

### 인물 정보
| 구분 | 항목 |
|---|---|
| 기본 | 이름(필수), 성별(필수), 한자 이름, 세(世) |
| 출생 | 출생연도, 출생월일, 음력 여부, 생시(쌍둥이 서열), 공개 범위 |
| 사망 | 작고 여부, 사망연도, 기일(월일), 음력 여부, 별세 장소, 공개 범위 |
| 가족 관계 | 아버지, 어머니, 배우자, 결혼연도, 결혼기념일, 공개 범위 (자녀는 자녀 쪽의 부모 지정으로 자동 연결) |
| 선택 정보 | 사진(대표 1 + 추가 4 = 최대 5장), 휴대전화, 거주지역, 이메일, 카카오톡 ID, 소개 — 사진·거주지역은 공개/비공개, 연락처는 공개/직계·관리자만/관리자만 |

### 구성원 추가·관계 선택 규칙
- **2단계 입력**: ① 기본 정보 입력 후 **1단계 저장** → ② 같은 화면이 다시 열리면 아버지·어머니·배우자 선택. (상세의 자녀·배우자 추가는 관계가 미리 채워져 바로 저장)
- **부모 후보**: 저장된 세(世)의 **바로 윗대(세 −1)** 만 보여요. 세가 없는 사람은 배우자의 세로 판단해요.
- **부부 자동 채움**: 아버지나 어머니 중 한 분을 고르면 비어 있는 다른 칸을 그분의 배우자로 채워요.
- **미입력·지우기·직접입력**: 각 칸은 비워 둘 수 있어요. 가계도 밖 부모(며느리·사위의 친정·처가)는 **직접입력 (배우자만)** 으로 이름만 적어요.
- **반장**: 같은 부모(아버지 우선) 아래 형제 중 대표 연락책 1명. 다른 형제를 지정하면 마지막 지정자로 바뀌어요. 카드 세 뱃지 아래 금색 메달.
- **저장 실패 안내**: 폼 아래 빨간 안내 + 알림 + 문제 칸으로 이동. 원인(네트워크·로그인 만료·권한·형식)을 쉬운 말로 보여줘요.

### 주요 계산
- **만 나이**: 생존자는 오늘 기준, 작고자는 `향년 만 N세`. 월일을 모르면 연도 차이로 계산해요.
- **음력**: 브라우저 내장 한국 음력 달력으로 해마다 양력 날짜를 구해요.
- **디데이**: 태어난 / 결혼한 / 돌아가신 지 N일째(시작일 = 1일째)와 다음 1,000일 단위 날짜.
- **한국식 호칭**: 기준 인물(기본값 = 나)에 따라 모든 구성원을 **호칭 · 촌수 · 부를 때 · 한자 명칭 · 관계** 순서로 보여줘요(상세·호칭표·한자식 호칭 같은 순서).
  - 데이터: `js/kinship-data.js` — `KIN_TERMS`(호칭, `['가리킬 때','부를 때']`), `KIN_ALT`(한자 명칭, 형식 `명칭(漢字) · 다른 명칭(漢字)`)
  - 시가·처가 한자 명칭은 배우자 기준 명칭 앞에 시(媤)·처(妻)를 자동으로 붙여요. 형제 배우자(시누이 남편 등)는 붙이지 않아요.
  - 성별이 비어 있으면 부모·배우자 관계로 짐작해요. 출생 순서(첫째~열두째)가 있으면 손위·손아래 판단에 먼저 써요.
  - 집안 기준: 당숙 부를 때 `당숙 / 삼촌 (친근할 때)`, 시당숙 `○ 당숙 / 당숙 어른`, 며느리 `이름 / 며느님 / 새아가`, 사위 `이름 / ○ 서방`
  - 기준 자료: 국립국어원 「표준 언어 예절」(2011)·「우리, 뭐라고 부를까요?」(2020), 교육부 「1촌부터 8촌까지」 촌수표
  - 한자 명칭 미확인: 시누이 남편, 외외종조할아버지(외할머니의 남자 형제) → "—"
- **큰 생신·결혼기념일**: 만 나이 기준 환갑(60)·칠순·팔순·구순·백수(99), 결혼 은혼식(25)·진주혼식(30)·금혼식(50)·회혼례(60).

---

## 2. 기술 구성

| 구분 | 사용 |
|---|---|
| 호스팅 | GitHub Pages (`main` 브랜치 루트) |
| 로그인·DB·사진 | Supabase (Auth, PostgreSQL + RLS, Storage 비공개 버킷 `photos`(구성원)·`board`(공지), Edge Function `buly`·`delete-user`·`temp-password`·`export-persons`) |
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
Supabase는 카카오에 이메일(`account_email`)을 항상 함께 요청해요. 이메일 동의 항목이 없으면 **KOE205** 오류가 나므로 비즈 앱 전환이 먼저 필요해요.

1. https://developers.kakao.com → 앱 만들기 (송가네 열두 모임)
2. **앱 설정 → 비즈니스**: 개인 개발자 비즈 앱 전환 (본인인증, 사업자등록 불필요)
3. **플랫폼 → Web**: `https://song2mebaby.github.io`
4. **카카오 로그인**: 활성화 ON, Redirect URI `https://pccvqqzphbucddxxxcbx.supabase.co/auth/v1/callback`
5. **동의항목**: 닉네임(필수), 프로필 사진(선택), 카카오계정 이메일(필수 또는 선택)
6. **보안**: Client Secret 생성 → 사용함
7. Supabase **Authentication → Sign In / Providers → Kakao**: Client ID = REST API 키, Client Secret 입력 → Save
8. 확인: 사이트에서 **카카오로 시작하기** → "승인 대기" 화면 → 관리 → 가입자에서 승인

### 3-3-1. 메일 발송 (비밀번호 재설정)
- 로그인 화면 **비밀번호를 잊으셨나요?** → `resetPasswordForEmail` → 메일 링크로 돌아오면 **새 비밀번호 정하기** 창 (`js/password.js`)
- Supabase 기본 메일은 **프로젝트 팀원 주소로만, 시간당 2통**만 보내요. 가족에게 보내려면 **Authentication → Emails → SMTP Settings**에 사용자 SMTP를 등록해요 (예: Gmail `smtp.gmail.com` 465 + 앱 비밀번호).
- 메일 문구는 **Authentication → Emails → Reset Password** 템플릿에서 한국어로 바꿀 수 있어요.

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
| `migrations/005_contact_admin_only.sql` | 연락처 '관리자만' 공개, 연락처 열 직접 조회 차단, 변경 로그 연락처 가림 |
| `migrations/006_claim_person.sql` | 구성원이 직접 가계도 속 본인 연결 |
| `migrations/007_parent_names.sql` | 가계도 밖 부모 이름 직접 입력 |
| `migrations/008_birth_time.sql` | 생시 (쌍둥이 서열) |
| `migrations/009_fix_marriage_sync.sql` | 배우자 새로 연결 시 결혼 정보가 지워지던 버그 수정 + 복구 |
| `migrations/010_edit_grants.sql` | 30일 임시 편집 권한 (형제·하위 자손) |
| `migrations/011_short_links.sql` | buly.kr 짧은 링크 기록 |
| `migrations/012_board_images.sql` | 공지 본문 사진 (board 버킷) |
| `migrations/013_person_photos.sql` | 구성원 추가 사진 (최대 4장, 대표 포함 5장) |
| `migrations/014_leaders.sql` | 반장 (부모 아래 형제 대표 1명, 마지막 지정자 우선) |
| `migrations/015_storage_usage.sql` | 관리 → 백업의 사진 저장소 사용량 |
| `migrations/016_withdraw_and_reason.sql` | 가입 신청 사유(200자, 한글·영문·숫자), 탈퇴 시 글·인물 기록 유지 |
| `migrations/017_page_views.sql` | 방문 통계: 메뉴·구성원 상세 페이지뷰 기록, 관리 → 통계 (접속·UV·PV) |
| `migrations/018_view_sessions.sql` | 통계에 세션(30분 쉬면 새 세션)·체류 시간(보이는 동안만, 최대 30분) 추가 |

모든 마이그레이션 파일은 여러 번 실행해도 안전해요. **운영 DB에는 001~016 모두 적용 완료 (2026-12-15).**

---

## 5. 짧은 링크 (buly.kr)

상태: 함수 배포 완료 · **시크릿 `BULY_PARTNER_API_ID` 등록 대기**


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
  gallery.js        구성원 추가 사진·상세 슬라이드
  board.js          게시판(공지·자유·경조사·논의, 본문 사진, 공감, 댓글)
  me.js             내 정보 (나 연결, 진행률, 가족 등록)
  origin.js         지신공파 유래·항렬표
  hanja.js          한자식 호칭 (가족 한자 명칭표, 촌수 참고표)
  polls.js          논의 글에 붙는 설문
  password.js       비밀번호 찾기·변경
  admin.js          관리 (가입자, 임시 권한, 로그, 짧은 링크, 백업)
supabase/
  schema.sql        전체 스키마 (새로 설치용)
  migrations/       기존 DB 변경용 (001~016)
  functions/buly/   buly.kr 짧은 링크 Edge Function
  functions/temp-password/  관리자 임시 비밀번호 발급
  functions/delete-user/    관리자 탈퇴 처리(계정 즉시 삭제)
docs/
  POLICY.md         운영 정책서
  TODO.md           나중에 할 일
```

---

## 7. 운영 메모
- 코드를 올린 뒤 화면이 안 바뀌면 `Ctrl + Shift + R`로 새로고침해요 (브라우저 캐시).
- 사진 저장소는 무료 플랜 1GB. 관리 → 백업에서 사용량을 보고 80%가 넘으면 정리하거나 Pro 플랜을 검토해요.
- Supabase 무료 플랜은 7일간 접속이 없으면 일시 정지돼요. 자동 백업이 매일 접속해서 정지를 막아줘요.
- `config.js`의 anon 키는 공개돼도 괜찮아요. service_role / secret 키와 buly API 코드는 절대 코드에 넣지 않아요.
- `persons`에 새 칸을 추가하면 열 단위 `grant select`도 같이 추가해야 해요 (005 참고).

---

가족회장 송주현 · 개인정보보호책임자 송승현 (song2mebaby@gmail.com)
Copyright © SongsFamily All rights reserved.


## 슈퍼관리자 · 구성원 명단 엑셀 (2026-12-18)
- 권한: 구성원 < 관리자 < **슈퍼관리자**(song2mebaby@gmail.com). 슈퍼관리자는 관리자 권한을 모두 가져요.
- **탈퇴 처리**는 슈퍼관리자만 (`delete-user` 함수가 `is_superadmin()` 확인). 슈퍼관리자 지정·해제, 슈퍼관리자 계정 변경도 슈퍼관리자만 (DB 트리거 `guard_superadmin`).
- **관리 › 구성원 명단**: 구성원 표(연락처 없음) + **엑셀로 내려받기**
  1. 주의 문구·알림 메일 안내 확인, 비밀번호 다시 입력, 동의 체크
  2. `export-persons` 함수가 비밀번호 확인 → 다른 관리자·슈퍼관리자에게 알림 메일 → `export_logs` 기록 → 명단 반환
  3. 알림 메일을 못 보내면 내려받기를 막아요 (기록은 남음)
- **필요한 설정**: Supabase **Edge Functions → Secrets**에 `SMTP_USER`(보내는 Gmail 주소), `SMTP_PASS`(Gmail 앱 비밀번호 16자리). 선택: `SMTP_HOST`(기본 smtp.gmail.com), `SMTP_PORT`(기본 465), `SMTP_FROM`(보내는 이름)
- 구성원 상세의 휴대전화·이메일·카카오톡은 일부를 *로 가리고, 오른쪽 눈 아이콘을 누르면 전체가 보여요.
