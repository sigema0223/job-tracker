-- 004: 관심 기업 (companies each person watches) and 알림 (new postings found at them).
-- Run once in Supabase → SQL Editor (after 003).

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
