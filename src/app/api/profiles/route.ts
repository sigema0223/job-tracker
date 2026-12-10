import { NextResponse } from "next/server";
import { createAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * GET /api/profiles  (Authorization: Bearer INGEST_SECRET)
 * For the daily collection task: who uses the tracker, their CV and keywords,
 * which job URLs already exist (so the task can skip them), and each person's 관심 기업
 * with the URLs already alerted.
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
  // 관심 기업: which official careers pages to check for each person (table exists after migration 004)
  const { data: watch } = await db.from("watch_companies").select("user_id,name,careers_url,region,last_checked_at");
  const { data: ids } = await db.from("profiles").select("id,display_name");
  const idToName = new Map((ids ?? []).map((p) => [p.id, p.display_name]));
  const { data: alerted } = await db.from("alerts").select("url");
  // 지원 목록·관심 rows open a company profile: companies people track that still have no profile
  // (select * so this works before and after migration 005)
  const { data: apps } = await db.from("applications").select("job_id");
  const trackedIds = [...new Set((apps ?? []).map((a) => a.job_id))];
  const { data: tracked } = trackedIds.length
    ? await db.from("jobs").select("*").in("id", trackedIds.slice(0, 1000))
    : { data: [] as Record<string, unknown>[] };
  const { data: allCompanies } = await db.from("companies").select("*");
  const profiled = new Set((allCompanies ?? []).filter((c) => c.overview).map((c) => c.name));
  const trackedRows = (tracked ?? []) as { url: string; company: string; start_info?: string | null }[];
  // AI summary queue (scripts/summarize.mjs): postings people track first, then the newest, with their text
  const trackedUrls = new Set(trackedRows.map((j) => j.url));
  const needSum = open.filter((j) => !j.summary?.length).map((j) => j.url);
  const queueUrls = [...needSum.filter((u) => trackedUrls.has(u)), ...needSum.filter((u) => !trackedUrls.has(u))].slice(0, 40);
  const { data: queueRows } = queueUrls.length
    ? await db.from("jobs").select("url,title,company,location,description,requirements").in("url", queueUrls)
    : { data: [] as { url: string; title: string; company: string; location: string | null; description: string | null; requirements: string[] }[] };
  const queueByUrl = new Map((queueRows ?? []).map((j) => [j.url, j]));
  const summaryQueue = queueUrls
    .map((u) => queueByUrl.get(u))
    .filter(Boolean)
    .map((j) => ({ ...j!, description: (j!.description ?? "").slice(0, 3500) }));
  // companies with no one-liner or no profile, each with one posting's text as context
  const coNeeds = [...new Set([...trackedRows.map((j) => j.company), ...open.map((j) => j.company)])]
    .filter((c) => !known.has(c) || !profiled.has(c))
    .slice(0, 20);
  const { data: coSamples } = coNeeds.length
    ? await db.from("jobs").select("company,title,description").in("company", coNeeds).limit(200)
    : { data: [] as { company: string; title: string; description: string | null }[] };
  const companyQueue = coNeeds.map((name) => {
    const sample = (coSamples ?? []).find((j) => j.company === name);
    return { name, has_one_liner: known.has(name), has_profile: profiled.has(name), sample_title: sample?.title ?? "", sample_text: (sample?.description ?? "").slice(0, 1500) };
  });
  return NextResponse.json({
    profiles: profiles ?? [],
    summary_queue: summaryQueue,
    company_queue: companyQueue,
    watch_companies: (watch ?? []).map((w) => ({ user: idToName.get(w.user_id) ?? "", name: w.name, careers_url: w.careers_url, region: w.region, last_checked_at: w.last_checked_at })),
    alerted_urls: (alerted ?? []).map((a) => a.url),
    known_urls: open.map((j) => j.url),
    // fill business, overview, listing, hq (and one_liner/pay if missing) for these, at most 15 a day
    companies_need_profile: [...new Set(trackedRows.map((j) => j.company))].filter((c) => !profiled.has(c)).slice(0, 15),
    // tracked postings with no 입사 시작일 yet: send summaries:[{url, start_info}]
    needs_start_info: trackedRows.filter((j) => !j.start_info).map((j) => j.url).slice(0, 30),
    // postings still missing a short summary (oldest first is fine; the task does up to 40 a day)
    needs_summary: open.filter((j) => !j.summary?.length).slice(0, 40).map((j) => j.url),
    companies_missing: [...new Set(open.map((j) => j.company))].filter((c) => !known.has(c)).slice(0, 30),
    // companies with no pay estimate, or one older than 90 days
    companies_need_pay: [...new Set(open.map((j) => j.company))].filter((c) => !payFresh.has(c)).slice(0, 15),
  });
}
