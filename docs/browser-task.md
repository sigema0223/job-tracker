# 브라우저 자동 수집 (Claude 데스크탑 앱 예약 작업)

LinkedIn은 서버(GitHub Actions)에서 바로 막혀서, Claude 데스크탑 앱의 **예약 작업**이 앱의 내장 브라우저로 하루 한 번 읽어요.
같은 작업이 잡코리아·사람인·원티드·잡플래닛·점핏·리멤버의 공개 검색 결과도 함께 읽어요.

- 내장 브라우저는 내 Chrome과 로그인이 분리돼 있어요. 구직 사이트에는 로그인하지 않고 공개 공고만 읽어서 내 계정은 쓰이지 않아요.
- 내장 브라우저로 이 사이트에 한 번 로그인해 두세요. 수집한 공고를 사이트로 보낼 때 그 로그인 탭을 써요.
- 예약 시간에 컴퓨터와 Claude 데스크탑 앱이 켜져 있어야 해요. 꺼져 있던 날은 건너뛰어요.
- 하루 한 번, 검색 결과 첫 페이지만 천천히 읽어요. 로그인 요구나 캡차가 뜨는 사이트는 건너뛰어요.

## 설정

데스크탑 앱에서 이 대화를 열고 "브라우저 수집 예약 작업 만들어줘"라고 하면 Claude가 아래 프롬프트로
예약 작업을 만들어요. 직접 만들 때는 `{{SITE_URL}}`과 `{{INGEST_SECRET}}`을 바꿔 넣으세요.

---

## 예약 작업 프롬프트

```
You are collecting new job postings into my job tracker at {{SITE_URL}}.
Use the Claude desktop app's built-in browser (not my real Chrome). Open a new tab for each site; never touch my other tabs.
Never log in to any job site: read public pages only. If LinkedIn shows a login wall, use its public guest pages
(https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=<q>&location=<loc>&f_TPR=r86400&start=0).
Read pages only: never click Apply, Easy Apply, Save, Follow, Connect or message anyone, never submit forms.
Go slowly: one page at a time, wait a few seconds between pages, first page of results only.

1. Open a tab at {{SITE_URL}}/login (I am signed in already; if not, stop and tell me).
   In that tab, run with the javascript tool:
     fetch('/api/profiles', {headers:{authorization:'Bearer {{INGEST_SECRET}}'}}).then(r=>r.json())
   This returns `profiles` (display_name, cv_text, keywords), `known_urls` (skip these on LinkedIn),
   `needs_summary` (posting URLs that still need a short summary), `companies_missing` (companies with no one-liner)
   and `companies_need_pay` (companies with no recent pay estimate).

2. Visit each search page below. From the result list, keep postings that are entry-level / new-grad / graduate
   / 신입 / 공채 / 0-2 years, in software engineering, ML/AI, data, research or tech roles (PM, tech consulting).
   Skip senior/staff/lead/manager/경력 3년 이상. Internships are welcome (mark them with the tag "인턴").
   LinkedIn (last 24 hours, United Kingdom):
   - https://www.linkedin.com/jobs/search/?keywords=graduate%20software%20engineer&location=United%20Kingdom&f_TPR=r86400&f_E=1%2C2
   - https://www.linkedin.com/jobs/search/?keywords=graduate%20machine%20learning%20engineer&location=United%20Kingdom&f_TPR=r86400&f_E=1%2C2
   - https://www.linkedin.com/jobs/search/?keywords=new%20grad%20software%20engineer%202027&location=London&f_TPR=r86400
   LinkedIn (last 24 hours, South Korea):
   - https://www.linkedin.com/jobs/search/?keywords=software%20engineer&location=South%20Korea&f_TPR=r86400&f_E=1%2C2
   - https://www.linkedin.com/jobs/search/?keywords=machine%20learning%20engineer&location=South%20Korea&f_TPR=r86400&f_E=1%2C2
   Korean job sites (신입 filter where the site has one; newest first; first page only). Keywords for each site:
   머신러닝, 컴퓨터비전, 의료영상 AI, 소프트웨어 엔지니어. These are public pages; do not log in.
   If a URL below no longer opens a search, open the site and use its own search box with the same keyword.
   - 잡코리아: https://www.jobkorea.co.kr/Search/?stext=<keyword>&careerType=1
   - 사람인: https://www.saramin.co.kr/zf_user/search/recruit?searchword=<keyword>&exp_cd=1
   - 원티드: https://www.wanted.co.kr/search?query=<keyword>&tab=position
   - 잡플래닛: https://www.jobplanet.co.kr/job/search?q=<keyword>
   - 점핏: https://jumpit.saramin.co.kr/search?keyword=<keyword>
   - 리멤버: https://career.rememberapp.co.kr/job/postings?search=<keyword>
   The same posting often appears on several sites: keep one (prefer the company's own page, then the site where the
   full text is readable) and skip URLs in `known_urls`.

3. For each kept posting (at most 40 per run), open it and read: company, title, location, deadline (YYYY-MM-DD if shown),
   the main requirements (up to 10 short bullet strings, keep the original language), and the description text (trim to ~4000 chars).
   Use the posting's own https URL without tracking parameters.
   region: "UK" for UK locations, "KR" for Korea. category: one of SWE, ML, Data, Research, PM, Consulting, Other.
   source: linkedin, jobkorea, saramin, wanted, jobplanet, jumpit or remember (the site you read it on).
   If a LinkedIn posting says "Apply on company website", still use the LinkedIn job URL (https://www.linkedin.com/jobs/view/<id>/).

4. For each posting and each profile, score fit 0-100 from that person's cv_text: seniority match, required skills they have,
   degree/visa/language requirements. Give `reasons` (one sentence, Korean) and `gaps` (one sentence, Korean, or "").

5. Back in the tracker tab, send everything in one call (split into batches of 20 if more):
     fetch('/api/ingest', {method:'POST', headers:{'content-type':'application/json', authorization:'Bearer {{INGEST_SECRET}}'},
       body: JSON.stringify({ jobs:[{url,source,company,title,location,region,category,deadline,requirements,description}],
                              scores:[{url,user:<display_name>,score,reasons,gaps}] })}).then(r=>r.json())

6. Make every posting quick to read. For each new LinkedIn posting from step 3 and each URL in `needs_summary`
   (open it; these are public pages), write in Korean, plain and short:
   - summary: exactly 3 lines, each under 60 characters:
       1) 어느 팀/제품에서  2) 무슨 일을 하는지  3) 주로 쓰는 기술·필요한 것
   - tags: up to 5 from this list only, when the posting clearly says so:
       신입 가능, 졸업예정자 가능, 경력 1-2년, 비자 스폰서, 비자 스폰서 없음, 원격, 하이브리드, 출근, 영어 필수, 한국어 필수, 정규직, 계약직
   - salary: only if the posting states it (e.g. "£45k–55k", "연 5,000만원"), else omit.
   - start_info: 입사 시작일 as the posting states it (e.g. "2027년 6월 14일 (8주 인턴)"), or "공고에 명시 없음".
   For each name in `companies_missing` (and any new company), write one_liner (Korean, under 50 characters, what the company does),
   industry (e.g. AI, 핀테크, 이커머스, 반도체, 투자은행) and size (스타트업 / 중견 / 대기업·빅테크).
   Send them in the tracker tab (batches of 20):
     fetch('/api/ingest', {method:'POST', headers:{'content-type':'application/json', authorization:'Bearer {{INGEST_SECRET}}'},
       body: JSON.stringify({ summaries:[{url,summary,tags,salary,start_info}], companies:[{name,one_liner,industry,size}] })}).then(r=>r.json())

7. Estimated new-grad pay for each name in `companies_need_pay` (at most 15 per run). Use web search and read the pages;
   this is an estimate for a graduate / entry-level (0-2 years) software or ML engineer, not a posted salary.
   - UK: levels.fyi (company → Software Engineer → entry level, London), Glassdoor, Reddit
     (r/cscareerquestionsuk, r/UKJobs, r/cscareerquestionsEU). Prefer levels.fyi when it has London entry-level data.
     Write base and, if known, total comp: e.g. "£55k–65k (총보상 £75k)".
   - Korea: 크레딧잡 (국민연금 기반 평균), 블라인드, 잡플래닛, 사람인 기업정보, 원티드 공고의 연봉 정보, 기사.
     Write 신입 초봉 if known, else note it is 평균: e.g. "초봉 5,200만원" or "평균 6,800만원 (전체 직원)".
   - If sources disagree, give the range. If nothing reliable, skip the company (do not guess).
   Send: companies:[{name, pay_estimate, pay_source:"levels.fyi, Reddit" (short list of what you used), pay_url:<one https link>}]

8. Company profiles for 지원 목록 (needs migration 005). For each name in `companies_need_profile` (at most 15 per run),
   if the person keeps their own company sheet, read it first (read only); otherwise research (official site, DART 전자공시,
   THE VC, 잡플래닛, 크레딧잡, Crunchbase, Companies House, news). Write in Korean:
   business (under 120 characters), overview (2-4 sentences: size, funding or revenue, what matters for a new grad, caveats;
   mark guesses with "(추정)"), listing (e.g. 코스피 상장, 비상장 스타트업 (시리즈 B), Canon 자회사), hq, profile_sources.
   Send companies:[{name,business,overview,listing,hq,profile_sources}].
   For each URL in `needs_start_info` (at most 30), send summaries:[{url,start_info}].

9. Close the tabs you opened. Finish with a short Korean summary: how many new postings per site, the top 5 by my score
   (company · title · score), and any site that blocked you or asked for a login/captcha (do not try to get around it).
```
