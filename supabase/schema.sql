-- Job Tracker schema. Run once in Supabase → SQL Editor.

create extension if not exists pgcrypto;

-- People using the tracker (you + friends)
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text not null,
  cv_text text not null default '',
  keywords text[] not null default '{}',
  created_at timestamptz not null default now()
);

-- Shared pool of postings
create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  url text not null unique,
  source text not null,               -- greenhouse | lever | ashby | linkedin | indeed | saramin | jobkorea | wanted | linkareer | company | manual
  company text not null,
  title text not null,
  location text,
  region text not null default 'Other' check (region in ('UK','KR','Other')),
  category text not null default 'Other', -- SWE | ML | Data | Research | PM | Consulting | Other
  description text,
  requirements text[] not null default '{}',
  summary text[] not null default '{}',   -- 3 short lines: team, what you do, stack (filled by Claude)
  tags text[] not null default '{}',      -- e.g. 신입 가능, 비자 스폰서, 하이브리드
  salary text,
  deadline date,
  posted_at date,
  status text not null default 'open' check (status in ('open','closed')),
  added_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists jobs_region_idx on public.jobs(region);
create index if not exists jobs_company_idx on public.jobs(company);

-- One line about each company, shared by all its postings (filled by Claude)
create table if not exists public.companies (
  name text primary key,
  one_liner text not null default '',
  industry text,
  size text,
  -- estimated new-grad pay (not from the posting): e.g. "£55k–70k (총보상 £75k)", "초봉 5,000–5,500만원"
  pay_estimate text,
  pay_source text,       -- where it came from, e.g. "levels.fyi, r/cscareerquestionsuk" / "크레딧잡, 블라인드"
  pay_url text,          -- one https link to check it
  pay_checked date,
  updated_at timestamptz not null default now()
);

-- Fit score per person per job
create table if not exists public.job_scores (
  job_id uuid not null references public.jobs on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  score int not null check (score between 0 and 100),
  reasons text not null default '',
  gaps text not null default '',
  scored_by text not null default 'heuristic', -- heuristic | claude
  updated_at timestamptz not null default now(),
  primary key (job_id, user_id)
);

-- Each person's application state
create table if not exists public.applications (
  user_id uuid not null references auth.users on delete cascade,
  job_id uuid not null references public.jobs on delete cascade,
  -- coarse state; the actual steps (OA, Superday, GSAT, 임원면접 …) live in application_rounds
  status text not null default 'saved'
    check (status in ('saved','applied','in_progress','offer','rejected','withdrawn')),
  applied_at date,
  notes text not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, job_id)
);

-- Each company's own steps, in order: tests, interviews, anything else
create table if not exists public.application_rounds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  job_id uuid not null references public.jobs on delete cascade,
  seq int not null default 1,
  kind text not null default 'interview' check (kind in ('test','interview','other')),
  name text not null,
  date date,
  result text not null default 'pending' check (result in ('pending','passed','failed')),
  created_at timestamptz not null default now()
);
create index if not exists rounds_app_idx on public.application_rounds(user_id, job_id, seq);

-- Every status change, for activity feeds and charts over time
create table if not exists public.application_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  job_id uuid not null references public.jobs on delete cascade,
  status text not null,
  at timestamptz not null default now()
);
create index if not exists app_events_user_idx on public.application_events(user_id, at desc);

-- New auth user → profile row
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Row level security: everyone signed in can read everything (so friends can compare),
-- but each person only writes their own scores, applications and profile.
alter table public.profiles enable row level security;
alter table public.jobs enable row level security;
alter table public.companies enable row level security;
drop policy if exists "companies read" on public.companies;
create policy "companies read" on public.companies for select to authenticated using (true);
alter table public.job_scores enable row level security;
alter table public.applications enable row level security;
alter table public.application_events enable row level security;
alter table public.application_rounds enable row level security;

drop policy if exists "rounds read" on public.application_rounds;
create policy "rounds read" on public.application_rounds for select to authenticated using (true);
drop policy if exists "rounds write own" on public.application_rounds;
create policy "rounds write own" on public.application_rounds for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "events read" on public.application_events;
create policy "events read" on public.application_events for select to authenticated using (true);
drop policy if exists "events insert own" on public.application_events;
create policy "events insert own" on public.application_events for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select to authenticated using (true);
drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles for update to authenticated using (id = auth.uid());

drop policy if exists "jobs read" on public.jobs;
create policy "jobs read" on public.jobs for select to authenticated using (true);
drop policy if exists "jobs insert" on public.jobs;
create policy "jobs insert" on public.jobs for insert to authenticated with check (added_by = auth.uid());
drop policy if exists "jobs update" on public.jobs;
create policy "jobs update" on public.jobs for update to authenticated using (true);

drop policy if exists "scores read" on public.job_scores;
create policy "scores read" on public.job_scores for select to authenticated using (user_id = auth.uid());
drop policy if exists "scores write own" on public.job_scores;
create policy "scores write own" on public.job_scores for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "apps read" on public.applications;
create policy "apps read" on public.applications for select to authenticated using (true);
drop policy if exists "apps write own" on public.applications;
create policy "apps write own" on public.applications for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- CV and keywords are private: signed-in users may read only id + display_name of profiles.
-- (The app reads your own CV on the server with the service key.)
revoke select on public.profiles from anon, authenticated;
grant select (id, display_name, created_at) on public.profiles to authenticated;

-- ===== 003: profile game fields, feed, reactions (same as migrations/003) =====

-- 1. Profile fields --------------------------------------------------------
alter table public.profiles
  add column if not exists bio text not null default '',
  add column if not exists avatar jsonb not null default '{}'::jsonb,      -- face + equipped outfit
  add column if not exists title_id text,                                  -- equipped title
  add column if not exists room jsonb not null default '{}'::jsonb,        -- placed furniture by slot
  add column if not exists owned text[] not null default '{}',             -- shop item ids
  add column if not exists coins_spent int not null default 0,
  add column if not exists graduated_at timestamptz,                       -- 성불
  add column if not exists graduated_job_id uuid references public.jobs on delete set null,
  add column if not exists share_rejections boolean not null default true;

-- Everyone signed in can see these (CV and keywords stay private, as set in 002).
grant select (id, display_name, created_at, bio, avatar, title_id, room, owned, coins_spent,
              graduated_at, graduated_job_id, share_rejections)
  on public.profiles to authenticated;

-- Coins and items must not be editable from the browser: all profile writes go through the server.
revoke update, insert, delete on public.profiles from anon, authenticated;

-- 2. When a round's result was decided (for this month's podium) --------------
alter table public.application_rounds add column if not exists result_at timestamptz;
update public.application_rounds set result_at = created_at where result <> 'pending' and result_at is null;

-- 3. Friends feed ----------------------------------------------------------------
create table if not exists public.activities (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  job_id uuid references public.jobs on delete set null,
  kind text not null check (kind in ('applied','invited','interview','passed','offer','rejected','graduated')),
  company text not null default '',
  detail text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists activities_time_idx on public.activities(created_at desc);

create table if not exists public.reactions (
  activity_id bigint not null references public.activities on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  kind text not null check (kind in ('like','sad','fire')),
  created_at timestamptz not null default now(),
  primary key (activity_id, user_id, kind)
);

alter table public.activities enable row level security;
alter table public.reactions enable row level security;

-- Rejections show only if their owner shares them (default on; can be turned off in 설정).
drop policy if exists "activities read" on public.activities;
create policy "activities read" on public.activities for select to authenticated using (
  kind <> 'rejected'
  or user_id = auth.uid()
  or exists (select 1 from public.profiles p where p.id = activities.user_id and p.share_rejections)
);
-- activities are written by the server only (no insert policy)

drop policy if exists "reactions read" on public.reactions;
create policy "reactions read" on public.reactions for select to authenticated using (true);
drop policy if exists "reactions write own" on public.reactions;
create policy "reactions write own" on public.reactions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ===== 004: 관심 기업 and 알림 =====
-- 1. Watched companies: private to each person -------------------------------------
create table if not exists public.watch_companies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  name text not null,
  careers_url text,                                  -- official careers page to check
  region text not null default 'KR' check (region in ('UK','KR','Other')),
  notes text not null default '',
  last_checked_at timestamptz,                       -- set by the daily check
  created_at timestamptz not null default now(),
  unique (user_id, name)
);
create index if not exists watch_companies_user_idx on public.watch_companies(user_id);

alter table public.watch_companies enable row level security;
drop policy if exists "watch own" on public.watch_companies;
create policy "watch own" on public.watch_companies for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 2. Alerts: postings found on a watched company's site, private to each person ------
create table if not exists public.alerts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  company text not null,
  title text not null,
  url text not null,
  region text not null default 'Other' check (region in ('UK','KR','Other')),
  note text not null default '',                     -- e.g. why it fits, deadline
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique (user_id, url)
);
create index if not exists alerts_user_idx on public.alerts(user_id, created_at desc);

alter table public.alerts enable row level security;
drop policy if exists "alerts read own" on public.alerts;
create policy "alerts read own" on public.alerts for select to authenticated using (user_id = auth.uid());
drop policy if exists "alerts update own" on public.alerts;
create policy "alerts update own" on public.alerts for update to authenticated using (user_id = auth.uid());
drop policy if exists "alerts delete own" on public.alerts;
create policy "alerts delete own" on public.alerts for delete to authenticated using (user_id = auth.uid());
-- alerts are created by the server (/api/ingest with INGEST_SECRET); no insert policy

-- ===== 005: company profile and start date =====
alter table public.companies
  add column if not exists business text,      -- 회사 사업: what they make / sell
  add column if not exists overview text,      -- 기업 현황: size, funding or revenue, recent news, caveats
  add column if not exists listing text,       -- 형태: e.g. 코스피 상장, 나스닥 상장 자회사, 비상장 스타트업 (시리즈 B)
  add column if not exists hq text,            -- 본사·주요 근무지
  add column if not exists profile_sources text, -- where the profile came from, short
  add column if not exists profile_checked date;

alter table public.jobs
  add column if not exists start_info text;    -- 입사 시작일 as the posting says it, e.g. "2027년 6월 14일 (8주 인턴)", "공고에 명시 없음"

-- 006: visa sponsorship and who can apply, read from each posting's own text when it is collected (src/lib/extract.ts).
alter table public.jobs
  add column if not exists sponsorship text,   -- 'yes' (sponsor available) / 'no' (no sponsorship, right to work needed) / null (not said)
  add column if not exists eligibility text;   -- e.g. "26·27년 졸업 · 학사 이상"
