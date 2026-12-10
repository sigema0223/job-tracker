-- 006: visa sponsorship and who can apply, read from each posting's own text when it is collected (src/lib/extract.ts).
-- Shown as small tags on the 공고 board, with a 비자 filter. Run once in Supabase → SQL Editor (after 005).

alter table public.jobs
  add column if not exists sponsorship text,   -- 'yes' (sponsor available) / 'no' (no sponsorship, right to work needed) / null (not said)
  add column if not exists eligibility text;   -- e.g. "26·27년 졸업 · 학사 이상"
