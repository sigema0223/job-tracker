import { loadBoard } from "@/lib/data";
import { stageLabel, stageOf } from "@/lib/constants";
import JobsBoard, { type Row } from "@/components/JobsBoard";

export default async function JobsPage() {
  const { me, jobs, myScores, apps, rounds, companies } = await loadBoard();
  // my rounds per posting (already in seq order), for the stage picker
  const myRoundsByJob = new Map<string, typeof rounds>();
  for (const r of rounds) if (r.user_id === me.id) myRoundsByJob.set(r.job_id, [...(myRoundsByJob.get(r.job_id) ?? []), r]);

  const rows: Row[] = jobs.map((j) => {
    const s = myScores.get(j.id);
    const mine = apps.find((a) => a.job_id === j.id && a.user_id === me.id);
    const myRounds = myRoundsByJob.get(j.id) ?? [];
    return {
      id: j.id,
      url: j.url,
      title: j.title,
      company: j.company,
      oneLiner: companies.get(j.company)?.one_liner ?? "",
      pay: j.salary ? `연봉 ${j.salary}` : companies.get(j.company)?.pay_estimate ? `예상 ${companies.get(j.company)!.pay_estimate}` : "",
      tags: j.tags ?? [],
      location: j.location,
      region: j.region,
      category: j.category,
      source: j.source,
      deadline: j.deadline,
      closed: j.status === "closed",
      created_at: j.created_at,
      score: s?.score,
      reasons: s?.reasons ?? "",
      myStatus: mine?.status ?? "",
      stage: stageOf(mine?.status, myRounds),
      stageText: mine ? stageLabel(mine.status, myRounds) : "",
    };
  });

  const mine = apps.filter((a) => a.user_id === me.id);
  const active = mine.filter((a) => ["applied", "in_progress"].includes(a.status)).length;
  const weekAgo = Date.now() - 7 * 86400000;
  const newThisWeek = jobs.filter((j) => j.status === "open" && new Date(j.created_at).getTime() > weekAgo).length;
  const strong = rows.filter((r) => !r.closed && (r.score ?? 0) >= 75 && !r.myStatus).length;

  return (
    <>
      <div className="head">
        <div>
          <h1>공고</h1>
          <div className="sub">영국·한국 공고를 한곳에 모았어요. 적합도는 내 CV와 키워드 기준이에요.</div>
        </div>
      </div>
      <div className="stats">
        <div className="stat"><b>{jobs.filter((j) => j.status === "open").length}</b><span>진행 중인 공고</span></div>
        <div className="stat"><b>{newThisWeek}</b><span>이번 주 새 공고</span></div>
        <div className="stat"><b>{strong}</b><span>적합도 75+ 미지원</span></div>
        <div className="stat"><b>{mine.filter((a) => a.status !== "saved").length}</b><span>내 지원</span></div>
        <div className="stat"><b>{active}</b><span>진행 중 전형</span></div>
      </div>
      <JobsBoard rows={rows} />
    </>
  );
}
