# 브라우저 자동 수집 (Claude 데스크탑 앱 예약 작업)

LinkedIn은 로그인된 브라우저가 있어야 읽을 수 있어서, Claude 데스크탑 앱의 **예약 작업**이 본인 Chrome(Claude in Chrome)으로 돌아요.

- 예약 시간에 컴퓨터, Claude 데스크탑 앱, Chrome이 켜져 있어야 해요. 꺼져 있던 날은 건너뛰어요.
- LinkedIn·Indeed는 본인 계정이라도 자동 접근이 약관에 어긋나서 계정이 제한될 수 있어요.
  그래서 하루 한 번, 검색 결과 첫 페이지만 사람처럼 천천히 읽게 해뒀어요.

## 설정

데스크탑 앱에서 이 대화를 열고 "브라우저 수집 예약 작업 만들어줘"라고 하면 Claude가 아래 프롬프트로
예약 작업을 만들어요. 직접 만들 때는 `{{SITE_URL}}`과 `{{INGEST_SECRET}}`을 바꿔 넣으세요.

---

## 예약 작업 프롬프트

```
You are collecting new job postings into my job tracker at {{SITE_URL}}.
Use Claude in Chrome (my real, signed-in Chrome). Open a new tab for each site; never touch my other tabs.
Read pages only: never click Apply, Easy Apply, Save, Follow, Connect or message anyone, never submit forms.
Go slowly: one page at a time, wait a few seconds between pages, first page of results only.

1. Open a tab at {{SITE_URL}}/login (I am signed in already; if not, stop and tell me).
   In that tab, run with the javascript tool:
     fetch('/api/profiles', {headers:{authorization:'Bearer {{INGEST_SECRET}}'}}).then(r=>r.json())
   This returns `profiles` (display_name, cv_text, keywords) and `known_urls`. Skip any posting whose URL is in known_urls.

2. Visit each search page below. From the result list, keep postings that are entry-level / new-grad / graduate
   / 신입 / 공채 / 0-2 years, in software engineering, ML/AI, data, research or tech roles (PM, tech consulting).
   Skip senior/staff/lead/manager/경력 3년 이상 and internships.
   LinkedIn (last 24 hours, United Kingdom):
   - https://www.linkedin.com/jobs/search/?keywords=graduate%20software%20engineer&location=United%20Kingdom&f_TPR=r86400&f_E=1%2C2
   - https://www.linkedin.com/jobs/search/?keywords=graduate%20machine%20learning%20engineer&location=United%20Kingdom&f_TPR=r86400&f_E=1%2C2
   - https://www.linkedin.com/jobs/search/?keywords=new%20grad%20software%20engineer%202027&location=London&f_TPR=r86400
   LinkedIn (last 24 hours, South Korea):
   - https://www.linkedin.com/jobs/search/?keywords=software%20engineer&location=South%20Korea&f_TPR=r86400&f_E=1%2C2
   - https://www.linkedin.com/jobs/search/?keywords=machine%20learning%20engineer&location=South%20Korea&f_TPR=r86400&f_E=1%2C2

3. For each kept posting (at most 25 per run), open it and read: company, title, location, deadline (YYYY-MM-DD if shown),
   the main requirements (up to 10 short bullet strings, keep the original language), and the description text (trim to ~4000 chars).
   Use the posting's own https URL without tracking parameters.
   region: "UK" for UK locations, "KR" for Korea. category: one of SWE, ML, Data, Research, PM, Consulting, Other.
   source: linkedin. If the posting says "Apply on company website", still use the LinkedIn job URL (https://www.linkedin.com/jobs/view/<id>/).

4. For each posting and each profile, score fit 0-100 from that person's cv_text: seniority match, required skills they have,
   degree/visa/language requirements. Give `reasons` (one sentence, Korean) and `gaps` (one sentence, Korean, or "").

5. Back in the tracker tab, send everything in one call (split into batches of 20 if more):
     fetch('/api/ingest', {method:'POST', headers:{'content-type':'application/json', authorization:'Bearer {{INGEST_SECRET}}'},
       body: JSON.stringify({ jobs:[{url,source,company,title,location,region,category,deadline,requirements,description}],
                              scores:[{url,user:<display_name>,score,reasons,gaps}] })}).then(r=>r.json())

6. Close the tabs you opened. Finish with a short Korean summary: how many new postings per site, the top 5 by my score
   (company · title · score), and any site that blocked you or asked for a login/captcha (do not try to get around it).
```
