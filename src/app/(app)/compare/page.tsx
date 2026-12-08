import Link from "next/link";
import { loadBoard } from "@/lib/data";
import { STATUSES } from "@/lib/constants";
import { StatusText } from "@/components/bits";

const COLORS: Record<string, string> = {
  saved: "var(--s-saved)", applied: "var(--s-applied)", oa: "var(--s-oa)", interview: "var(--s-interview)",
  offer: "var(--s-offer)", rejected: "var(--s-rejected)", withdrawn: "var(--s-withdrawn)",
};

export default async function ComparePage() {
  const { me, jobs, apps, people } = await loadBoard();
  const byId = new Map(jobs.map((j) => [j.id, j]));
  // me first, then everyone else
  const ppl = [...people].sort((a, b) => (a.id === me.id ? -1 : b.id === me.id ? 1 : a.display_name.localeCompare(b.display_name)));

  const real = apps.filter((a) => a.status !== "saved" && byId.has(a.job_id));
  const jobIds = [...new Set(real.map((a) => a.job_id))];
  const lookup = new Map(real.map((a) => [`${a.user_id}:${a.job_id}`, a]));
  const rows = jobIds
    .map((id) => byId.get(id)!)
    .sort((a, b) => a.company.localeCompare(b.company) || a.title.localeCompare(b.title));

  const both = rows.filter((j) => ppl.filter((p) => lookup.has(`${p.id}:${j.id}`)).length > 1).length;

  return (
    <>
      <div className="head">
        <div>
          <h1>비교</h1>
          <div className="sub">
            누가 어디에 지원했고 어느 단계인지 나란히 봐요. 같이 지원한 공고 {both}개.
          </div>
        </div>
      </div>

      <div className="tablewrap" style={{ marginBottom: 24 }}>
        <table>
          <thead>
            <tr>
              <th>이름</th>
              <th className="r">지원</th>
              <th className="r">진행 중</th>
              <th className="r">오퍼</th>
              <th style={{ width: "40%" }}>단계 분포</th>
            </tr>
          </thead>
          <tbody>
            {ppl.map((p) => {
              const mine = real.filter((a) => a.user_id === p.id);
              const n = mine.length || 1;
              return (
                <tr key={p.id}>
                  <td style={{ fontWeight: 600 }}>{p.display_name}{p.id === me.id && <span className="dim"> (나)</span>}</td>
                  <td className="r num">{mine.length}</td>
                  <td className="r num">{mine.filter((a) => ["oa", "interview"].includes(a.status)).length}</td>
                  <td className="r num">{mine.filter((a) => a.status === "offer").length}</td>
                  <td>
                    <div className="pipe" title={STATUSES.map((s) => `${s.label} ${mine.filter((a) => a.status === s.id).length}`).join(" · ")}>
                      {STATUSES.filter((s) => s.id !== "saved").map((s) => {
                        const c = mine.filter((a) => a.status === s.id).length;
                        return c ? <span key={s.id} style={{ width: `${(c / n) * 100}%`, background: COLORS[s.id] }} /> : null;
                      })}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <h2>공고별</h2>
      <div className="tablewrap">
        <table className="matrix">
          <thead>
            <tr>
              <th>직무</th>
              {ppl.map((p) => <th key={p.id}>{p.display_name}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((j) => (
              <tr key={j.id}>
                <td>
                  <Link href={`/jobs/${j.id}`} className="role">{j.company}</Link>
                  <span className="co">{j.title}</span>
                </td>
                {ppl.map((p) => {
                  const a = lookup.get(`${p.id}:${j.id}`);
                  return (
                    <td key={p.id} className="cell">
                      {a ? <StatusText status={a.status} /> : <span className="dim">—</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
            {!rows.length && (
              <tr><td colSpan={ppl.length + 1} className="dim" style={{ padding: 40, textAlign: "center" }}>아직 지원한 공고가 없어요.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
