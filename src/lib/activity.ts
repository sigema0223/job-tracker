import "server-only";
import { createAdmin } from "@/lib/supabase/server";

export type ActivityKind = "applied" | "invited" | "interview" | "passed" | "offer" | "rejected" | "graduated";

/** Post to the friends feed. Written with the service key: browsers can't insert activities. */
export async function logActivity(userId: string, jobId: string | null, kind: ActivityKind, detail = "") {
  const db = createAdmin();
  let company = "";
  if (jobId) {
    const { data } = await db.from("jobs").select("company").eq("id", jobId).maybeSingle();
    company = data?.company ?? "";
  }
  // Rejections are always recorded; the feed hides them from friends when the owner turns sharing off.
  await db.from("activities").insert({ user_id: userId, job_id: jobId, kind, company, detail: detail.slice(0, 120) });
}
