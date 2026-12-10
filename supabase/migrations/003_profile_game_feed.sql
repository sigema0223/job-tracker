-- 003: profiles you can decorate (avatar, title banner, room, shop), 성불, the friends feed with reactions.
-- Run once in Supabase → SQL Editor (after 002).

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
