import Link from "next/link";
import { loadBoard } from "@/lib/data";
import { daysUntil } from "@/lib/constants";
import { Deadline, Fit, REGION_LABEL } from "@/components/bits";
import { InterestActions, InterestForm, NoteBox } from "@/components/Interest";

type Region = "all" | "UK" | "KR";

export default async function InterestPage({ searchParams }: { searchParams: Promise<{ region?: string }> }) {
  const sp = await searchParams;
  const region: Region = sp.region === "UK" || sp.region === "KR" ? sp.region : "all";
  const { me, jobs, myScores, apps, companies } = await loadBoard();
  const byId = new Map(jobs.map((j) => [j.id, j]));
  const all = apps
    .filter((a) => a.user_id === me.id && a.status === "saved" && byId.has(a.job_id))
    .map((a) => ({ a, j: byId.get(a.job_id)! }));
  const count = { all: all.length, UK: all.filter(({ j }) => j.region === "UK").length, KR: all.filter(({ j }) => j.region === "KR").length };
  const list = all
    .filter(({ j }) => region === "all" || j.region === region)
    // open first, then nearest deadline, then no deadline
    .sort((x, y) => {
      const cx = x.j.status === "closed" || (daysUntil(x.j.deadline) ?? 0) < 0 ? 1 : 0;
      const cy = y.j.status === "closed" || (daysUntil(y.j.deadline) ?? 0) < 0 ? 1 : 0;
      if (cx !== cy) return cx - cy;
      return (x.j.deadline ?? "9999-12-31").localeCompare(y.j.deadline ?? "9999-12-31");
    });
  const soon = list.filter(({ j }) => {
    const d = daysUntil(j.deadline);
    return d != null && d >= 0 && d <= 7;
  }).length;

  return (
    <>
      <div className="head">
        <div>
          <h1>관심</h1>
          <div className="sub">
            지원할지 고민 중인 공고예요. 공고 목록에서 ♡를 누르거나 아래에 링크를 붙여 넣으면 여기로 와요.
            지원하면 <Link href="/applications" className="link">지원 목록</Link>으로 넘어가요.
          </div>
        </div>
      </div>

      <div className="stats">
        <div className="stat"><b>{list.length}</b><span>관심 공고</span></div>
        <div className="stat"><b>{soon}</b><span>7일 안에 마감</span></div>
      </div>

      <InterestForm />

      <div className="bar">
        <div className="seg" role="group" aria-label="지역">
          {(["all", "UK", "KR"] as const).map((r) => (
            <Link key={r} href={r === "all" ? "/interest" : `/interest?region=${r}`} aria-pressed={region === r} className="segl">
              {r === "all" ? "전체" : REGION_LABEL[r]} <span className="dim">{count[r]}</span>
            </Link>
          ))}
        </div>
      </div>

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
  );
}
