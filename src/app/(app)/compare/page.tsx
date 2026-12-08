import Link from "next/link";
import { loadBoard } from "@/lib/data";
import { stageLabel } from "@/lib/constants";
import { personStats, POINTS_RULE, RANK_METRICS } from "@/lib/stats";
import { StatusText } from "@/components/bits";

export default async function ComparePage({ searchParams }: { searchParams: Promise<{ sort?: string }> }) {
  const { sort } = await searchParams;
  const metric = RANK_METRICS.find((m) => m.id === sort) ?? RANK_METRICS[0];
  const { me, jobs, apps, rounds, people } = await loadBoard();
  const byId = new Map(jobs.map((j) => [j.id, j]));

  const board = people
    .map((p) => ({
      p,
      s: personStats(apps.filter((a) => a.user_id === p.id), rounds.filter((r) => r.user_id === p.id), byId),
    }))
    .sort((a, b) => metric.get(b.s) - metric.get(a.s) || b.s.points - a.s.points);

  // rank with ties: equal value → same rank
  let lastVal = Number.NaN;
  let lastRank = 0;
  const ranked = board.map((row, i) => {
    const v = metric.get(row.s);
    if (v !== lastVal) {
      lastRank = i + 1;
      lastVal = v;
    }
    return { ...row, rank: lastRank };
  });

  const ppl = [...people].sort((a, b) => (a.id === me.id ? -1 : b.id === me.id ? 1 : a.display_name.localeCompare(b.display_name)));
  const real = apps.filter((a) => a.status !== "saved" && byId.has(a.job_id));
  const lookup = new Map(real.map((a) => [`${a.user_id}:${a.job_id}`, a]));
  const jobRows = [...new Set(real.map((a) => a.job_id))]
    .map((jid) => byId.get(jid)!)
    .sort((a, b) => a.company.localeCompare(b.company) || a.title.localeCompare(b.title));
  const shared = jobRows.filter((j) => ppl.filter((p) => lookup.has(`${p.id}:${j.id}`)).length > 1).length;
  const maxWeek = Math.max(1, ...board.flatMap((b) => b.s.weekly.map((w) => w.count)));

  return (
    <>
      <div className="head">
        <div>
          <h1>친구·랭킹</h1>
          <div className="sub">모두의 지원 현황을 서로 볼 수 있어요. 열 이름을 누르면 그 기준으로 순위가 바뀌어요.</div>
        </div>
      </div>

      <div className="tablewrap" style={{ marginBottom: 8 }}>
        <table>
          <thead>
            <tr>
              <th>순위</th>
              <th>이름</th>
              {RANK_METRICS.map((m) => (
                <th key={m.id} className="r">
                  <Link href={`/compare?sort=${m.id}`} aria-current={m.id === metric.id ? "true" : undefined} scroll={false}>
                    {m.label}{m.id === metric.id ? " ↓" : ""}
                  </Link>
                </th>
              ))}
              <th className="hide-m">최근 12주</th>
            </tr>
          </thead>
          <tbody>
            {ranked.map(({ p, s, rank }) => (
              <tr key={p.id} className={p.id === me.id ? "me-row" : ""}>
                <td><span className={`rank rank-${rank}`}>{rank}</span></td>
                <td className="nowrap">
                  <Link href={`/people/${p.id}`} className="role" style={{ display: "inline" }}>{p.display_name}</Link>
                  {p.id === me.id && <span className="dim"> (나)</span>}
                </td>
                {RANK_METRICS.map((m) => (
                  <td key={m.id} className="r num" style={m.id === metric.id ? { fontWeight: 650 } : undefined}>
                    {m.get(s)}{m.pct ? "%" : ""}
                  </td>
                ))}
                <td className="hide-m">
                  <div className="mini" title={s.weekly.map((w) => `${w.start}: ${w.count}`).join("\n")}>
                    {s.weekly.map((w) => <span key={w.start} style={{ height: `${(w.count / maxWeek) * 100}%` }} />)}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="dim" style={{ margin: "0 0 28px", fontSize: 12 }}>점수: {POINTS_RULE}</p>

      <h2>공고별 <span className="dim" style={{ fontWeight: 400 }}>· 같이 지원한 곳 {shared}개</span></h2>
      <div className="tablewrap">
        <table className="matrix">
          <thead>
            <tr>
              <th>회사·직무</th>
              {ppl.map((p) => <th key={p.id}>{p.id === me.id ? "나" : p.display_name}</th>)}
            </tr>
          </thead>
          <tbody>
            {jobRows.map((j) => (
              <tr key={j.id}>
                <td>
                  <Link href={`/jobs/${j.id}`} className="role">{j.company}</Link>
                  <span className="co">{j.title}</span>
                </td>
                {ppl.map((p) => {
                  const a = lookup.get(`${p.id}:${j.id}`);
                  return (
                    <td key={p.id} className="cell">
                      {a ? (
                        <StatusText status={a.status} label={stageLabel(a.status, rounds.filter((r) => r.user_id === p.id && r.job_id === j.id))} />
                      ) : (
                        <span className="dim">—</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
            {!jobRows.length && (
              <tr><td colSpan={ppl.length + 1} className="dim" style={{ padding: 40, textAlign: "center" }}>아직 지원한 공고가 없어요.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
