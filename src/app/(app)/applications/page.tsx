import Link from "next/link";
import { loadBoard } from "@/lib/data";
import { STATUSES, stageLabel, stageOf } from "@/lib/constants";
import { Deadline, Fit, REGION_LABEL } from "@/components/bits";
import { StageSelect } from "@/components/JobsBoard";
import ExpandRow from "@/components/ExpandRow";
import JobDetail from "@/components/JobDetail";
import { createClient } from "@/lib/supabase/server";

export default async function ApplicationsPage() {
  const { me, jobs, myScores, apps, rounds } = await loadBoard();
  const byId = new Map(jobs.map((j) => [j.id, j]));
  const mine = apps
    .filter((a) => a.user_id === me.id && a.status !== "saved" && byId.has(a.job_id))
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const myRounds = rounds.filter((r) => r.user_id === me.id);
  const roundsFor = (jobId: string) => myRounds.filter((r) => r.job_id === jobId);

  // full posting and company rows for the detail panel (select * works before and after migration 005)
  const supabase = await createClient();
  const ids = mine.map((a) => a.job_id);
  const names = [...new Set(mine.map((a) => byId.get(a.job_id)!.company))];
  const [{ data: fullJobs }, { data: cos }] = await Promise.all([
    ids.length ? supabase.from("jobs").select("*").in("id", ids) : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    names.length ? supabase.from("companies").select("*").in("name", names) : Promise.resolve({ data: [] as Record<string, unknown>[] }),
  ]);
  const jobFull = new Map((fullJobs ?? []).map((j) => [j.id as string, j as Record<string, unknown>]));
  const coFull = new Map((cos ?? []).map((c) => [c.name as string, c as Record<string, unknown>]));

  return (
    <>
      <div className="head">
        <div>
          <h1>지원 목록</h1>
          <div className="sub">
            상태별로 묶었어요. ▾를 누르면 회사·공고 상세정보가 열려요. 회사마다 다른 전형 단계는 공고를 열어서 추가하세요. 통계는{" "}
            <Link href={`/people/${me.id}`} className="link">내 현황</Link>에, 아직 고민 중인 공고는{" "}
            <Link href="/interest" className="link">관심</Link>에 있어요.
          </div>
        </div>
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
                    <th aria-label="상세"></th>
                    <th>직무</th>
                    <th>지금 단계</th>
                    <th className="hide-m">지역</th>
                    <th className="hide-m">적합도</th>
                    <th>지원일</th>
                    <th className="hide-m">마감</th>
                    <th>상태</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((a) => {
                    const j = byId.get(a.job_id)!;
                    const rs = roundsFor(j.id);
                    return (
                      <ExpandRow
                        key={a.job_id}
                        colSpan={8}
                        label={j.company}
                        detail={<JobDetail job={jobFull.get(j.id) ?? (j as unknown as Record<string, unknown>)} company={coFull.get(j.company)} notes={a.notes ?? ""} />}
                        cells={<>
                        <td>
                          <Link href={`/jobs/${j.id}`} className="role">{j.company}</Link>
                          <span className="co">{j.title}</span>
                        </td>
                        <td className="nowrap">
                          {stageLabel(a.status, rs)}
                          {rs.length > 0 && <span className="dim"> · {rs.length}단계</span>}
                        </td>
                        <td className="hide-m"><span className="tag">{REGION_LABEL[j.region]}</span></td>
                        <td className="hide-m"><Fit score={myScores.get(j.id)?.score} /></td>
                        <td className="num nowrap">{a.applied_at ?? <span className="dim">—</span>}</td>
                        <td className="hide-m"><Deadline date={j.deadline} /></td>
                        <td><StageSelect jobId={j.id} value={stageOf(a.status, rs)} text={stageLabel(a.status, rs)} /></td>
                        </>}
                      />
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
          아직 지원한 공고가 없어요. <Link href="/interest" className="link">관심</Link>에서 고민 중인 공고를 지원함으로 옮겨보세요.
        </div>
      )}
    </>
  );
}
