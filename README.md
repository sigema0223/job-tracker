# Job Tracker

영국·한국 신입 SWE / ML / 테크 직무 공고를 한곳에 모아서 적합도를 보고, 지원 상태를 관리하고, 친구와 비교하는 개인용 트래커예요.

- **공고**: 회사 채용 페이지(Greenhouse·Lever·Ashby)와 사람인·잡코리아·점핏 검색 결과(각자 설정에 넣은 키워드로 검색)는 GitHub Actions가 매일 자동으로 수집하고, LinkedIn·원티드·잡플래닛·리멤버는 Claude 데스크탑 앱 예약 작업이 브라우저로 수집해요. 직접 추가할 수도 있어요.
- **적합도**: 처음엔 키워드 기준으로 자동 계산되고, 브라우저 수집 때 Claude가 CV를 읽고 근거와 함께 다시 매겨요.
- **지원 관리**: 회사마다 다른 전형 단계(OA, HackerRank, Superday, GSAT, 임원 면접 …)를 지원별로 자유롭게 기록하고 결과(대기·통과·탈락)를 남겨요. 지원일, 메모.
- **내 현황**: 총 지원·서류 통과율·면접 진출·오퍼·불합격 KPI, 단계별 퍼널, 어디서 떨어졌는지, 주간 지원 그래프, 다가오는 전형, 최근 활동.
- **프로필**: 픽셀 증명사진 아바타, 칭호 깃발(조건 달성 시 획득), 꾸밀 수 있는 내 방, 성불 배지, 탈퇴.
- **상점**: 점수 1점 = 1코인. 옷·액세서리·배경·가구·벽지·깃발, 얼굴 다시 뽑기(3코인). 코인을 써도 랭킹 점수는 그대로.
- **친구 현황**: 지원·서류 통과·면접·오퍼·불합격·성불 소식 피드, 좋아요/화이팅/슬퍼요 반응, 20개씩 페이지. 불합격 공개는 프로필에서 끌 수 있어요.
- **친구·랭킹**: 점수·지원 수·서류 통과율·면접·오퍼 기준 랭킹, 각자의 현황 페이지, 회사별로 누가 어느 단계인지. 모두 서로 볼 수 있고, 각자 자기 기록만 수정할 수 있어요.
- **입장**: 초대 코드가 있어야 가입할 수 있어요(Supabase 공개 가입은 꺼두고 서버에서만 계정을 만들어요).

스택: Next.js 15 · Supabase(Postgres, Auth, RLS) · Vercel · GitHub Actions. 전부 무료 플랜으로 돌아가요.

---

## 설치 (한 번만, 15분 정도)

### 1. Supabase
1. https://supabase.com 에 가입하고 **New project**를 만들어요(Region은 London 또는 Seoul).
2. **SQL Editor**에서 `supabase/schema.sql` 내용을 붙여넣고 **Run**을 눌러요. (이미 예전 schema.sql을 실행했다면 `supabase/migrations/` 안의 파일을 번호 순서대로 실행해요.)
3. **Authentication → Sign In / Providers**에서 **Allow new users to sign up**을 꺼요. 가입은 초대 코드를 거쳐서만 돼요.
4. **Project Settings → API**에서 `Project URL`, `anon public` 키, `service_role` 키를 확인해요(다음 단계에서 써요).

### 2. GitHub
이 폴더를 **비공개(private)** 저장소로 올려요.
```bash
git remote add origin https://github.com/<아이디>/job-tracker.git
git push -u origin main
```

### 3. Vercel
1. https://vercel.com 에 GitHub 계정으로 가입하고 **Add New → Project**에서 저장소를 골라요.
2. **Environment Variables**에 `.env.example`의 다섯 개를 넣어요.
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`: 1-4에서 본 값
   - `INVITE_CODES`: 아무 문자열, 쉼표로 여러 개(예: `hyun-2027,friend-ab12`)
   - `INGEST_SECRET`: 긴 랜덤 문자열(`openssl rand -hex 32`로 만들어요)
3. **Deploy**를 누르면 `https://<이름>.vercel.app` 주소가 생겨요.

### 4. 자동 수집 켜기
GitHub 저장소 → **Settings → Secrets and variables → Actions → New repository secret**에 두 개를 넣어요.
- `SITE_URL`: Vercel 주소(예: `https://job-tracker-xxx.vercel.app`)
- `INGEST_SECRET`: Vercel에 넣은 것과 같은 값

그다음 **Actions → Collect jobs → Run workflow**를 한 번 눌러서 첫 수집을 돌려요. 그 뒤로는 매일 자동으로 돌아요.

### 5. 가입하고 CV 넣기
사이트의 `/signup`에서 초대 코드로 가입하고 **설정**에 CV 텍스트와 키워드를 붙여넣어요. 친구에게는 사이트 주소와 초대 코드를 보내면 돼요.

### 6. 브라우저 수집 (선택)
`docs/browser-task.md`를 보세요. Claude 데스크탑 앱과 Claude in Chrome이 필요해요.

---

## 업데이트할 때 DB 바꾸기
새 버전에 `supabase/migrations/00N_….sql`이 추가되면, 코드를 올린 뒤 Supabase SQL Editor에서 그 파일을 한 번 실행하세요.

## 같이 개발하기
PR이 올라오면 `Check pull request`가 자동으로 빌드를 확인해요. 빨간 X면 합치지 마세요.

## 수집 회사 바꾸기
`config/companies.json`에 회사를 추가하거나 빼면 돼요. 채용 페이지 주소가
`boards.greenhouse.io/<slug>`, `jobs.lever.co/<slug>`, `jobs.ashbyhq.com/<slug>` 꼴이면 자동 수집이 돼요.
slug가 틀리면 Actions 로그에 `not found`로 나오고 그 회사만 건너뛰어요.
Google·Meta·Amazon·삼성처럼 자체 채용 사이트를 쓰는 회사는 브라우저 수집으로 잡아요.

## 한국 구직 사이트 검색어
각자 **설정 → 키워드**에 넣은 단어를 모아서 검색해요(여럿이 같이 쓴 단어 먼저, 최대 15개). 내 직무를 바꾸고 싶으면 설정의 키워드만 고치면 되고,
공고 목록은 각자 키워드·CV 기준 적합도순으로 보여요. 사이트마다 신입 필터를 걸고 최신순 첫 페이지만 읽어요.
`config/kr-boards.json`의 `keywords`는 사이트의 프로필을 못 읽을 때만 쓰는 예비 검색어예요.
`include`/`exclude`로 직무명을 거르고, 사이트를 끄려면 `sites`에서 `false`로 바꿔요.
사이트가 막거나 화면 구조를 바꾸면 Actions 로그에 `✗`로 나오고 그 사이트만 건너뛰어요.

## 공고 요약·회사 소개 (Claude API)
수집이 끝나면 `scripts/summarize.mjs`가 공고 본문을 Claude에 보내 3줄 요약, 태그, 요구사항, 입사 시작일과
회사 한 줄 소개·회사 사업·기업 현황·상장 여부를 채워요(하루 공고 40개, 회사 20곳까지, 지원·관심 공고 먼저).
켜려면 GitHub 저장소 **Settings → Secrets and variables → Actions**에 `ANTHROPIC_API_KEY`를 넣어요(console.anthropic.com에서 발급).
없으면 이 단계는 건너뛰어요. 모델은 `CLAUDE_MODEL` 환경변수로 바꿀 수 있어요(기본 claude-haiku-5-5).

## 로컬 실행
```bash
cp .env.example .env.local   # 값 채우기
npm install
npm run dev
```

## 알아둘 것
- Supabase 무료 프로젝트는 일주일 동안 요청이 없으면 일시 정지되는데, 매일 수집이 돌면 정지되지 않아요.
- Vercel Hobby 플랜은 개인·비상업 용도로만 쓸 수 있어요.
- 수집 API(`/api/ingest`, `/api/profiles`)는 `INGEST_SECRET`이 있어야만 호출돼요. 이 값은 저장소에 커밋하지 마세요.
