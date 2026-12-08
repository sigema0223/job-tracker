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
  const { data: jobs } = await db.from("jobs").select("url,company,summary").eq("status", "open").limit(5000);
  const { data: companies } = await db.from("companies").select("name,one_liner,pay_checked");
  const known = new Set((companies ?? []).filter((c) => c.one_liner).map((c) => c.name));
  const staleBefore = new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);
  const payFresh = new Set((companies ?? []).filter((c) => c.pay_checked && c.pay_checked >= staleBefore).map((c) => c.name));
  const open = jobs ?? [];
  return NextResponse.json({
    profiles: profiles ?? [],
    known_urls: open.map((j) => j.url),
    // postings still missing a short summary (oldest first is fine; the task does up to 40 a day)
    needs_summary: open.filter((j) => !j.summary?.length).slice(0, 40).map((j) => j.url),
    companies_missing: [...new Set(open.map((j) => j.company))].filter((c) => !known.has(c)).slice(0, 30),
    // companies with no pay estimate, or one older than 90 days
    companies_need_pay: [...new Set(open.map((j) => j.company))].filter((c) => !payFresh.has(c)).slice(0, 15),
  });
}
