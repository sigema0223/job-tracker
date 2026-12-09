import type { SupabaseClient } from "@supabase/supabase-js";
import { heuristicFit } from "./fit";

type JobRow = { id: string; title: string; description: string | null; requirements: string[]; category: string };
type ProfileRow = { id: string; keywords: string[] };

/**
 * Write heuristic scores for (jobs × profiles), skipping pairs Claude has already scored.
 * Uses whichever client it is given (admin for ingest, user client for own scores).
 */
export async function scoreJobs(db: SupabaseClient, jobs: JobRow[], profiles: ProfileRow[]) {
  if (!jobs.length || !profiles.length) return 0;
  const jobIds = jobs.map((j) => j.id);
  const userIds = profiles.map((p) => p.id);
  const { data: existing } = await db
    .from("job_scores")
    .select("job_id,user_id,scored_by")
    .in("job_id", jobIds)
    .in("user_id", userIds);
  const claude = new Set((existing ?? []).filter((r) => r.scored_by === "claude").map((r) => `${r.job_id}:${r.user_id}`));

  const rows = [];
  for (const p of profiles) {
    for (const j of jobs) {
      if (claude.has(`${j.id}:${p.id}`)) continue;
      const f = heuristicFit(j, p.keywords ?? []);
      rows.push({ job_id: j.id, user_id: p.id, ...f, scored_by: "heuristic", updated_at: new Date().toISOString() });
    }
  }
  for (let i = 0; i < rows.length; i += 500) {
    await db.from("job_scores").upsert(rows.slice(i, i + 500), { onConflict: "job_id,user_id" });
  }
  return rows.length;
}
