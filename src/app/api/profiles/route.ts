import { NextResponse } from "next/server";
import { createAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * GET /api/profiles  (Authorization: Bearer INGEST_SECRET)
 * For the daily collection task: who uses the tracker, their CV and keywords,
 * and which job URLs already exist (so the task can skip them).
 */
export async function GET(req: Request) {
  const secret = process.env.INGEST_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const db = createAdmin();
  const { data: profiles } = await db.from("profiles").select("display_name,cv_text,keywords");
  const { data: jobs } = await db.from("jobs").select("url").eq("status", "open").limit(5000);
  return NextResponse.json({ profiles: profiles ?? [], known_urls: (jobs ?? []).map((j) => j.url) });
}
