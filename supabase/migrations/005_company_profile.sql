-- 005: company profile and per-posting start date, shown when you open a row in 지원 목록.
-- Filled by the daily collection task (from the '취업 타깃 기업' sheet when it has the company, otherwise from research).
-- Run once in Supabase → SQL Editor (after 004).

alter table public.companies
  add column if not exists business text,      -- 회사 사업: what they make / sell
  add column if not exists overview text,      -- 기업 현황: size, funding or revenue, recent news, caveats
  add column if not exists listing text,       -- 형태: e.g. 코스피 상장, 나스닥 상장 자회사, 비상장 스타트업 (시리즈 B)
  add column if not exists hq text,            -- 본사·주요 근무지
  add column if not exists profile_sources text, -- where the profile came from, short
  add column if not exists profile_checked date;

alter table public.jobs
  add column if not exists start_info text;    -- 입사 시작일 as the posting says it, e.g. "2027년 6월 14일 (8주 인턴)", "공고에 명시 없음"
