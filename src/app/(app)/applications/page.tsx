import Link from "next/link";
import { loadBoard } from "@/lib/data";
import { STATUSES } from "@/lib/constants";
import { Deadline, Fit, REGION_LABEL } from "@/components/bits";
import { StatusSelect } from "@/components/JobsBoard";

export default async function ApplicationsPage() {
  const { me, jobs, myScores, apps } = await loadBoard();
  const byId = new Map(jobs.map((j) => [j.id, j]));
  const mine = apps
    .filter((a) => a.user_id === me.id && byId.has(a.job_id))
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));

  const count = (s: string) => mine.filter((a) => a.status === s).length;
  const submitted = mine.filter((a) => a.status !== "saved" && a.status !== "withdrawn").length;
  const progressed = mine.filter((a) => ["oa", "interview", "offer"].includes(a.status)).length;
  const rate = submitted ? Math.round((progressed / submitted) * 100) : 0;

  return (
    <>
      <div className="head">
        <div>
          <h1>내 지원</h1>
          <div className="sub">단계별로 묶었어요. 상태를 바꾸면 바로 저장돼요.</div>
        </div>
      </div>

      <div className="stats">
        {STATUSES.filter((s) => s.id !== "withdrawn").map((s) => (
          <div className="stat" key={s.id}>
            <b>{count(s.id)}</b>
            <span className={`st st-${s.id}`}>{s.label}</span>
          </div>
        ))}
        <div className="stat"><b>{rate}%</b><span>서류 통과율</span></div>
      </div>

      {STATUSES.map((s) => {
        const list = mine.filter((a) => a.status === s.id);
        if (!list.length) return null;
        return (
          <section key={s.id} style={{ marginBottom: 24 }}>
            <h2><span className={`st st-${s.id}`}>{s.label}</span> <span className="dim">{list.length}</span></h2>
            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>직무</th>
                    <th className="hide-m">지역</th>
                    <th>적합도</th>
                    <th>지원일</th>
                    <th>마감</th>
                    <th>상태</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((a) => {
                    const j = byId.get(a.job_id)!;
                    return (
                      <tr key={a.job_id}>
                        <td>
                          <Link href={`/jobs/${j.id}`} className="role">{j.title}</Link>
                          <span className="co">{j.company}{a.notes ? ` · ${a.notes.split("\n")[0].slice(0, 60)}` : ""}</span>
                        </td>
                        <td className="hide-m"><span className="tag">{REGION_LABEL[j.region]}</span></td>
                        <td><Fit score={myScores.get(j.id)?.score} /></td>
                        <td className="num nowrap">{a.applied_at ?? <span className="dim">—</span>}</td>
                        <td><Deadline date={j.deadline} /></td>
                        <td><StatusSelect jobId={j.id} value={a.status} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}

      {!mine.length && (
        <div className="card dim" style={{ textAlign: "center", padding: 40 }}>
          아직 표시한 공고가 없어요. <Link href="/" className="link">공고 목록</Link>에서 상태를 골라보세요.
        </div>
      )}
    </>
  );
}
