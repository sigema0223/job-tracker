import { NextResponse } from "next/server";
import { createAdmin } from "@/lib/supabase/server";
import { scoreJobs } from "@/lib/scoring";
import { companyKey, dedupeJobs } from "@/lib/dedupe";
import { eligibilityOf, extractParts, sponsorshipOf } from "@/lib/extract";

export const dynamic = "force-dynamic";

/**
 * POST /api/ingest  (Authorization: Bearer INGEST_SECRET)
 * {
 *   jobs: [{ url, source, company, title, location?, region?, category?, description?,
 *            requirements?: string[], deadline?: "YYYY-MM-DD", posted_at? }],
 *   scores?: [{ url, user: "<display name>", score, reasons?, gaps? }],   // Claude's scores
 *   boards?: [{ source, company, urls: string[] }],  // full current board: other open jobs get closed
 *   summaries?: [{ url, summary: [3 short lines], tags?: string[], salary?, requirements?, start_info? }],
 *   companies?: [{ name, one_liner?, industry?, size?, pay_estimate?, pay_source?, pay_url?,
 *                  business?, overview?, listing?, hq?, profile_sources? }],   // profile fields need migration 005
 *   alerts?: [{ user: "<display name>", company, title, url, region?, note? }],  // new postings at a watched company
 *   checked?: [{ user: "<display name>", company }]   // watched companies checked in this run
 * }
 * A job whose company + title is already open under another link is dropped (counted in `duplicates`),
 * and company names take the spelling the tracker already uses (src/lib/dedupe.ts).
 */
export async function POST(req: Request) {
  const secret = process.env.INGEST_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  let body: IngestBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  const db = createAdmin();
  const result = { upserted: 0, duplicates: 0, scored: 0, closed: 0, claudeScores: 0, summaries: 0, companies: 0, alerts: 0, checked: 0, skipped: [] as string[] };

  // 1. Jobs
  const clean = (body.jobs ?? [])
    .filter((j) => {
      const ok = typeof j.url === "string" && /^https:\/\//.test(j.url) && j.company && j.title && j.source;
      if (!ok) result.skipped.push(String(j?.url ?? "(no url)"));
      return ok;
    })
    .map((j) => ({
      url: j.url.trim(),
      source: String(j.source).toLowerCase(),
      company: String(j.company).trim(),
      title: String(j.title).trim(),
      location: j.location ?? null,
      region: ["UK", "KR", "Other"].includes(j.region ?? "") ? j.region : guessRegion(j.location ?? ""),
      category: j.category ?? guessCategory(j.title),
      description: j.description ? String(j.description).slice(0, 20000) : null,
      requirements: Array.isArray(j.requirements) ? j.requirements.slice(0, 30).map(String) : [],
      deadline: isDate(j.deadline) ? j.deadline : null,
      posted_at: isDate(j.posted_at) ? j.posted_at : null,
      status: "open",
      updated_at: new Date().toISOString(),
    }));

  // de-duplicate by url within the batch
  const byUrl = new Map(clean.map((j) => [j.url, j]));
  // one spelling per company, and a role already open under another link is not added again (src/lib/dedupe.ts)
  const openJobs = clean.length || body.boards?.length ? await loadOpenJobs(db) : [];
  const { data: coNames } = await db.from("companies").select("name");
  const { kept, dropped, nameFor } = dedupeJobs([...byUrl.values()], openJobs, (coNames ?? []).map((c) => c.name));
  result.duplicates = dropped.length;
  // a collector that sees a posting again sends only the short search text: keep the full text and
  // requirements already stored, and pull 자격요건 out of the text when no collector gave them
  const prev = new Map<string, { description: string | null; requirements: string[] | null }>();
  const keptUrls = kept.map((j) => j.url);
  for (let i = 0; i < keptUrls.length; i += 300) {
    const { data } = await db.from("jobs").select("url,description,requirements").in("url", keptUrls.slice(i, i + 300));
    for (const r of data ?? []) prev.set(r.url, r);
  }
  const startInfo = new Map<string, string>();
  const rows = kept.map((j) => {
    const old = prev.get(j.url);
    const description = (old?.description?.length ?? 0) > (j.description?.length ?? 0) ? old!.description : j.description;
    const parts = extractParts(description);
    if (parts.startInfo) startInfo.set(j.url, parts.startInfo);
    const requirements = j.requirements.length ? j.requirements : old?.requirements?.length ? old.requirements : parts.requirements;
    return { ...j, description, requirements };
  });
  let saved: { id: string; url: string; title: string; description: string | null; requirements: string[]; category: string }[] = [];
  for (let i = 0; i < rows.length; i += 200) {
    const { data, error } = await db
      .from("jobs")
      .upsert(rows.slice(i, i + 200), { onConflict: "url" })
      .select("id,url,title,description,requirements,category");
    if (error) return NextResponse.json({ error: error.message, ...result }, { status: 500 });
    saved = saved.concat(data ?? []);
  }
  result.upserted = saved.length;
  // 입사 시작일 from the posting text, only where none is stored (column from migration 005; skipped before it)
  if (startInfo.size) {
    const { data: haveStart, error: noCol } = await db.from("jobs").select("url,start_info").in("url", [...startInfo.keys()].slice(0, 1000));
    if (!noCol) {
      for (const r of (haveStart ?? []) as { url: string; start_info: string | null }[]) {
        if (!r.start_info) await db.from("jobs").update({ start_info: startInfo.get(r.url)!.slice(0, 200) }).eq("url", r.url);
      }
    }
  }

  // 비자 스폰서 and 지원 자격 from the posting text (columns from migration 006; skipped before it).
  // Only rows whose value changed are written; rows that get the same value go in one update.
  {
    const group = (m: Map<string | null, string[]>, v: string | null, url: string) => m.set(v, [...(m.get(v) ?? []), url]);
    const urls = rows.map((r) => r.url);
    const stored = new Map<string, { sponsorship: string | null; eligibility: string | null }>();
    let hasCols = true;
    for (let i = 0; i < urls.length && hasCols; i += 300) {
      const { data, error } = await db.from("jobs").select("url,sponsorship,eligibility").in("url", urls.slice(i, i + 300));
      if (error) hasCols = false;
      for (const r of (data ?? []) as { url: string; sponsorship: string | null; eligibility: string | null }[]) stored.set(r.url, r);
    }
    if (hasCols) {
      const bySponsor = new Map<string | null, string[]>();
      const byElig = new Map<string | null, string[]>();
      for (const r of rows) {
        const sp = sponsorshipOf(`${r.title}\n${r.description ?? ""}`);
        const el = eligibilityOf(r.description, r.title) || null;
        const old = stored.get(r.url);
        if ((old?.sponsorship ?? null) !== sp) group(bySponsor, sp, r.url);
        if ((old?.eligibility ?? null) !== el) group(byElig, el, r.url);
      }
      for (const [col, m] of [["sponsorship", bySponsor], ["eligibility", byElig]] as const) {
        for (const [v, list] of m) {
          for (let i = 0; i < list.length; i += 300) await db.from("jobs").update({ [col]: v }).in("url", list.slice(i, i + 300));
        }
      }
    }
  }

  // 2. Heuristic scores for everyone
  const { data: profiles } = await db.from("profiles").select("id,display_name,keywords");
  result.scored = await scoreJobs(db, saved, profiles ?? []);

  // 3. Claude scores (override heuristics)
  if (body.scores?.length && profiles?.length) {
    const nameToId = new Map(profiles.map((p) => [p.display_name.toLowerCase(), p.id]));
    const urls = [...new Set(body.scores.map((s) => s.url))];
    const { data: jobRows } = await db.from("jobs").select("id,url").in("url", urls);
    const urlToId = new Map((jobRows ?? []).map((j) => [j.url, j.id]));
    const scoreRows = body.scores
      .map((s) => ({
        job_id: urlToId.get(s.url),
        user_id: nameToId.get(String(s.user ?? "").toLowerCase()),
        score: Math.max(0, Math.min(100, Math.round(Number(s.score)))),
        reasons: String(s.reasons ?? "").slice(0, 2000),
        gaps: String(s.gaps ?? "").slice(0, 2000),
        scored_by: "claude",
        updated_at: new Date().toISOString(),
      }))
      .filter((r) => r.job_id && r.user_id && Number.isFinite(r.score));
    if (scoreRows.length) {
      await db.from("job_scores").upsert(scoreRows, { onConflict: "job_id,user_id" });
      result.claudeScores = scoreRows.length;
    }
  }

  // 4. Short summaries / tags / salary for existing postings (only these fields change)
  for (const x of body.summaries ?? []) {
    if (typeof x?.url !== "string") continue;
    const patch: Record<string, unknown> = {};
    if (Array.isArray(x.summary)) patch.summary = x.summary.slice(0, 3).map((v) => String(v).slice(0, 160));
    if (Array.isArray(x.tags)) patch.tags = x.tags.slice(0, 6).map((v) => String(v).slice(0, 24));
    if (typeof x.salary === "string") patch.salary = x.salary.slice(0, 80) || null;
    if (Array.isArray(x.requirements) && x.requirements.length) patch.requirements = x.requirements.slice(0, 12).map(String);
    // 입사 시작일 is its own update so a missing column (before migration 005) cannot block the summary
    if (typeof x.start_info === "string" && x.start_info.trim()) {
      await db.from("jobs").update({ start_info: x.start_info.trim().slice(0, 200) }).eq("url", x.url);
    }
    if (!Object.keys(patch).length) continue;
    const { error } = await db.from("jobs").update(patch).eq("url", x.url);
    if (!error) result.summaries++;
  }

  // 5. Company one-liners
  // Only the fields that were sent are written, so a pay-only update keeps the one-liner and vice versa.
  for (const c of body.companies ?? []) {
    if (!c?.name) continue;
    const row: Record<string, unknown> = { name: String(c.name).trim(), updated_at: new Date().toISOString() };
    if (c.one_liner) row.one_liner = String(c.one_liner).slice(0, 140);
    if (c.industry) row.industry = String(c.industry).slice(0, 40);
    if (c.size) row.size = String(c.size).slice(0, 40);
    if (c.pay_estimate) {
      row.pay_estimate = String(c.pay_estimate).slice(0, 80);
      row.pay_source = c.pay_source ? String(c.pay_source).slice(0, 120) : null;
      row.pay_url = typeof c.pay_url === "string" && /^https:\/\//.test(c.pay_url) ? c.pay_url : null;
      row.pay_checked = new Date().toISOString().slice(0, 10);
    }
    // profile fields (migration 005) are written separately so the rest still saves before the migration
    const profile: Record<string, unknown> = {};
    const prof: [keyof typeof c, number][] = [["business", 300], ["overview", 1200], ["listing", 80], ["hq", 120], ["profile_sources", 200]];
    for (const [k, max] of prof) {
      const v = c[k];
      if (typeof v === "string" && v.trim()) profile[k] = v.trim().slice(0, max);
    }
    if (Object.keys(profile).length) {
      profile.profile_checked = new Date().toISOString().slice(0, 10);
      if (Object.keys(row).length <= 2) {
        const { error } = await db.from("companies").upsert({ ...row, ...profile }, { onConflict: "name" });
        if (!error) result.companies++;
        continue;
      }
    }
    if (Object.keys(row).length <= 2) continue;
    const { error } = await db.from("companies").upsert(row, { onConflict: "name" });
    if (!error) result.companies++;
    if (Object.keys(profile).length) await db.from("companies").update(profile).eq("name", row.name as string);
  }

  // 6. Close postings that disappeared from a board
  // (matched by company key, so rows saved under another spelling of the company close too)
  for (const b of body.boards ?? []) {
    if (!b?.source || !b?.company || !Array.isArray(b.urls)) continue;
    const key = companyKey(nameFor(b.company));
    const keep = new Set(b.urls);
    const gone = openJobs
      .filter((j) => j.source === String(b.source).toLowerCase() && companyKey(j.company) === key && !keep.has(j.url))
      .map((j) => j.id);
    if (gone.length) {
      await db.from("jobs").update({ status: "closed" }).in("id", gone);
      result.closed += gone.length;
    }
  }

  // 7. Alerts for watched companies (per person; a URL already alerted is skipped)
  if (body.alerts?.length || body.checked?.length) {
    const people = profiles ?? (await db.from("profiles").select("id,display_name")).data ?? [];
    const nameToId = new Map(people.map((p) => [p.display_name.toLowerCase(), p.id]));
    const alertRows = (body.alerts ?? [])
      .filter((a) => typeof a?.url === "string" && /^https:\/\//.test(a.url) && a.company && a.title)
      .map((a) => ({
        user_id: nameToId.get(String(a.user ?? "").toLowerCase()),
        company: String(a.company).trim().slice(0, 80),
        title: String(a.title).trim().slice(0, 200),
        url: a.url.trim(),
        region: ["UK", "KR", "Other"].includes(a.region ?? "") ? a.region : "Other",
        note: String(a.note ?? "").slice(0, 500),
      }))
      .filter((a) => a.user_id);
    if (alertRows.length) {
      const { data } = await db.from("alerts").upsert(alertRows, { onConflict: "user_id,url", ignoreDuplicates: true }).select("id");
      result.alerts = data?.length ?? 0;
    }
    const now = new Date().toISOString();
    for (const c of body.checked ?? []) {
      const uid = nameToId.get(String(c?.user ?? "").toLowerCase());
      if (!uid || !c?.company) continue;
      const { error } = await db.from("watch_companies").update({ last_checked_at: now }).eq("user_id", uid).eq("name", c.company);
      if (!error) result.checked++;
    }
  }

  return NextResponse.json(result);
}

type IngestBody = {
  jobs?: {
    url: string;
    source: string;
    company: string;
    title: string;
    location?: string;
    region?: string;
    category?: string;
    description?: string;
    requirements?: string[];
    deadline?: string;
    posted_at?: string;
  }[];
  scores?: { url: string; user: string; score: number; reasons?: string; gaps?: string }[];
  boards?: { source: string; company: string; urls: string[] }[];
  summaries?: { url: string; summary?: string[]; tags?: string[]; salary?: string; requirements?: string[]; start_info?: string }[];
  companies?: {
    name: string;
    one_liner?: string;
    industry?: string;
    size?: string;
    pay_estimate?: string;
    pay_source?: string;
    pay_url?: string;
    business?: string;
    overview?: string;
    listing?: string;
    hq?: string;
    profile_sources?: string;
  }[];
  alerts?: { user: string; company: string; title: string; url: string; region?: string; note?: string }[];
  checked?: { user: string; company: string }[];
};

/** Every open posting (id, link, source, company, title), read in pages of 1000. */
async function loadOpenJobs(db: ReturnType<typeof createAdmin>) {
  const out: { id: string; url: string; source: string; company: string; title: string }[] = [];
  for (let from = 0; from < 50000; from += 1000) {
    const { data } = await db.from("jobs").select("id,url,source,company,title").eq("status", "open").order("created_at").range(from, from + 999);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);

function guessRegion(loc: string): "UK" | "KR" | "Other" {
  const l = loc.toLowerCase();
  if (/london|united kingdom|\buk\b|england|cambridge|manchester|edinburgh|oxford|bristol/.test(l)) return "UK";
  if (/seoul|korea|서울|경기|판교|성남|대전|부산|한국|인천|수원/.test(l)) return "KR";
  return "Other";
}

function guessCategory(title: string) {
  const t = title.toLowerCase();
  if (/machine learning|\bml\b|\bai\b|deep learning|llm|머신러닝|인공지능|ai엔지니어/.test(t)) return "ML";
  if (/research|scientist|연구/.test(t)) return "Research";
  if (/data|analytics|데이터/.test(t)) return "Data";
  if (/product manager|\bpm\b|기획/.test(t)) return "PM";
  if (/consult|컨설/.test(t)) return "Consulting";
  if (/engineer|developer|software|swe|sde|backend|frontend|full.?stack|개발|엔지니어/.test(t)) return "SWE";
  return "Other";
}
