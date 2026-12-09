-- 002: keep each person's CV, keywords and fit-score reasons private.
-- Friends still see each other's names and applications (by design).
-- Run once in Supabase → SQL Editor.

-- profiles: everyone signed in may read only id + display_name; cv_text / keywords are server-only.
revoke select on public.profiles from anon, authenticated;
grant select (id, display_name, created_at) on public.profiles to authenticated;

-- fit scores (their reasons can quote your CV): only your own
drop policy if exists "scores read" on public.job_scores;
create policy "scores read" on public.job_scores for select to authenticated using (user_id = auth.uid());
