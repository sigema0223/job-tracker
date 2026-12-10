import Link from "next/link";
import { loadBoard } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { daysUntil } from "@/lib/constants";
import { Deadline, Fit, REGION_LABEL } from "@/components/bits";
import { InterestActions, InterestForm, NoteBox } from "@/components/Interest";
import { WatchForm, WatchNote, WatchRemove } from "@/components/Watch";

type Region = "all" | "UK" | "KR";
type Tab = "jobs" | "companies";
type Watch = { id: string; name: string; careers_url: string | null; region: string; notes: string; last_checked_at: string | null };

export default async function InterestPage({ searchParams }: { searchParams: Promise<{ region?: string; tab?: string }> }) {
  const sp = await searchParams;
  const region: Region = sp.region === "UK" || sp.region === "KR" ? sp.region : "all";
  const tab: Tab = sp.tab === "companies" ? "companies" : "jobs";
  const { me, jobs, myScores, apps, companies } = await loadBoard();

  // interest postings
  const byId = new Map(jobs.map((j) => [j.id, j]));
  const all = apps
    .filter((a) => a.user_id === me.id && a.status === "saved" && byId.has(a.job_id))
    .map((a) => ({ a, j: byId.get(a.job_id)! }));

  // watched companies (table comes with migration 004)
  const supabase = await createClient();
  const { data: watchRows, error: watchErr } = await supabase
    .from("watch_companies")
    .select("id,name,careers_url,region,notes,last_checked_at")
    .eq("user_id", me.id)
    .order("name");
  const watch = (watchRows ?? []) as Watch[];
  const needs004 = !!watchErr;

  const inRegion = (r: string) => region === "all" || r === region;
  const count =
    tab === "jobs"
      ? { all: all.length, UK: all.filter(({ j }) => j.region === "UK").length, KR: all.filter(({ j }) => j.region === "KR").length }
      : { all: watch.length, UK: watch.filter((w) => w.region === "UK").length, KR: watch.filter((w) => w.region === "KR").length };

  const list = all
    .filter(({ j }) => inRegion(j.region))
    // open first, then nearest deadline, then no deadline
    .sort((x, y) => {
      const cx = x.j.status === "closed" || (daysUntil(x.j.deadline) ?? 0) < 0 ? 1 : 0;
      const cy = y.j.status === "closed" || (daysUntil(y.j.deadline) ?? 0) < 0 ? 1 : 0;
      if (cx !== cy) return cx - cy;
      return (x.j.deadline ?? "9999-12-31").localeCompare(y.j.deadline ?? "9999-12-31");
    });
  const soon = all.filter(({ j }) => {
    const d = daysUntil(j.deadline);
    return d != null && d >= 0 && d <= 7;
  }).length;
  const watchList = watch.filter((w) => inRegion(w.region));
  const savedByCompany = new Map<string, number>();
  for (const { j } of all) savedByCompany.set(j.company, (savedByCompany.get(j.company) ?? 0) + 1);

  const href = (t: Tab, r: Region) => {
    const q = new URLSearchParams();
    if (t === "companies") q.set("tab", "companies");
    if (r !== "all") q.set("region", r);
    const s = q.toString();
    return s ? `/interest?${s}` : "/interest";
  };

  return (
    <>
      <div className="head">
        <div>
          <h1>관심</h1>
          <div className="sub">
            지원할지 고민 중인 공고와 지켜보는 회사예요. 공고 목록에서 ♡를 누르거나 링크를 붙여 넣으면 여기로 와요.
            지원하면 <Link href="/applications" className="link">지원 목록</Link>으로 넘어가요.
          </div>
        </div>
      </div>

      <div className="stats">
        <div className="stat"><b>{all.length}</b><span>관심 공고</span></div>
        <div className="stat"><b>{soon}</b><span>7일 안에 마감</span></div>
        <div className="stat"><b>{watch.length}</b><span>관심 기업</span></div>
      </div>

      <div className="bar">
        <div className="seg" role="group" aria-label="보기">
          <Link href={href("jobs", region)} aria-pressed={tab === "jobs"} className="segl">관심 공고</Link>
          <Link href={href("companies", region)} aria-pressed={tab === "companies"} className="segl">관심 기업</Link>
        </div>
        <div className="seg" role="group" aria-label="지역">
          {(["all", "UK", "KR"] as const).map((r) => (
            <Link key={r} href={href(tab, r)} aria-pressed={region === r} className="segl">
              {r === "all" ? "전체" : REGION_LABEL[r]} <span className="dim">{count[r]}</span>
            </Link>
          ))}
        </div>
      </div>

      {tab === "jobs" ? (
        <>
          <InterestForm />
          {list.length ? (
            <div className="interest-grid">
              {list.map(({ a, j }) => {
                const s = myScores.get(j.id);
                const c = companies.get(j.company);
                const closed = j.status === "closed" || (daysUntil(j.deadline) ?? 0) < 0;
                return (
                  <article key={j.id} className={`card interest ${closed ? "closed" : ""}`}>
                    <div className="interest-top">
                      <div>
                        <Link href={`/jobs/${j.id}`} className="role">{j.company}</Link>
                        <span className="co">{j.title}</span>
                      </div>
                      <span title={s?.reasons ?? ""}><Fit score={s?.score} /></span>
                    </div>
                    <div className="tags">
                      <span className="tag">{REGION_LABEL[j.region] ?? j.region}</span>
                      {j.location && <span className="dim">{j.location}</span>}
                      <Deadline date={j.deadline} />
                      {(j.salary || c?.pay_estimate) && (
                        <span className="chip pay">{j.salary ? `연봉 ${j.salary}` : `예상 ${c!.pay_estimate}`}</span>
                      )}
                    </div>
                    {j.summary?.length ? (
                      <ul className="summary">{j.summary.slice(0, 3).map((l) => <li key={l}>{l}</li>)}</ul>
                    ) : c?.one_liner ? (
                      <p className="dim" style={{ margin: 0 }}>{c.one_liner}</p>
                    ) : null}
                    <NoteBox jobId={j.id} value={a.notes ?? ""} />
                    <div className="interest-foot">
                      <a href={j.url} target="_blank" rel="noopener noreferrer" className="link">공고 원문 ↗</a>
                      <InterestActions jobId={j.id} />
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="card dim" style={{ textAlign: "center", padding: 40, marginTop: 14 }}>
              {all.length ? "이 지역에는 관심 공고가 없어요." : <>아직 관심 공고가 없어요. <Link href="/" className="link">공고 목록</Link>에서 ♡를 눌러보세요.</>}
            </div>
          )}
        </>
      ) : needs004 ? (
        <div className="card" style={{ padding: 24 }}>
          관심 기업을 쓰려면 DB 테이블이 필요해요. Supabase → SQL Editor에서{" "}
          <code>supabase/migrations/004_watch_alerts.sql</code> 내용을 한 번 실행해 주세요.
        </div>
      ) : (
        <>
          <WatchForm />
          {watchList.length ? (
            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>회사</th>
                    <th className="hide-m">지역</th>
                    <th>채용 페이지</th>
                    <th>메모</th>
                    <th className="hide-m">마지막 확인</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {watchList.map((w) => (
                    <tr key={w.id}>
                      <td>
                        <span className="role">{w.name}</span>
                        <span className="co">
                          {companies.get(w.name)?.one_liner ?? ""}
                          {savedByCompany.get(w.name) ? ` · 관심 공고 ${savedByCompany.get(w.name)}건` : ""}
                        </span>
                      </td>
                      <td className="hide-m"><span className="tag">{REGION_LABEL[w.region] ?? w.region}</span></td>
                      <td className="nowrap">
                        {w.careers_url ? (
                          <a href={w.careers_url} target="_blank" rel="noopener noreferrer" className="link">열기 ↗</a>
                        ) : (
                          <span className="dim">—</span>
                        )}
                      </td>
                      <td style={{ minWidth: 220 }}><WatchNote id={w.id} value={w.notes} /></td>
                      <td className="hide-m dim nowrap num">{w.last_checked_at ? w.last_checked_at.slice(0, 10) : "—"}</td>
                      <td><WatchRemove id={w.id} name={w.name} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="card dim" style={{ textAlign: "center", padding: 40, marginTop: 14 }}>
              {watch.length ? "이 지역에는 관심 기업이 없어요." : "아직 관심 기업이 없어요. 위에 회사 이름과 채용 페이지 링크를 넣어보세요."}
            </div>
          )}
        </>
      )}
    </>
  );
}
