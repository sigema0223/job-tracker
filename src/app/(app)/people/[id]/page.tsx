import Link from "next/link";
import { notFound } from "next/navigation";
import { loadBoard } from "@/lib/data";
import { daysUntil, statusLabel } from "@/lib/constants";
import { personStats, POINTS_RULE } from "@/lib/stats";
import { REGION_LABEL } from "@/components/bits";
import { createClient } from "@/lib/supabase/server";
import MonthCalendar, { type CalItem } from "@/components/MonthCalendar";

export default async function PersonPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ m?: string }> }) {
  const { id } = await params;
  const { m } = await searchParams;
  const { me, jobs, apps, rounds, people } = await loadBoard();
  const person = people.find((p) => p.id === id);
  if (!person) notFound();
  const isMe = id === me.id;
  const jobMap = new Map(jobs.map((j) => [j.id, j]));

  const all = people
    .map((p) => ({
      p,
      s: personStats(apps.filter((a) => a.user_id === p.id), rounds.filter((r) => r.user_id === p.id), jobMap),
    }))
    .sort((a, b) => b.s.points - a.s.points);
  const rank = all.findIndex((x) => x.p.id === id) + 1;
  const s = all[rank - 1].s;

  const supabase = await createClient();
  const { data: events } = await supabase
    .from("application_events")
    .select("job_id,status,at")
    .eq("user_id", id)
    .order("at", { ascending: false })
    .limit(12);

  const maxWeek = Math.max(1, ...s.weekly.map((w) => w.count));

  // my calendar: deadlines of postings I marked and the dates on my rounds (only on my own page)
  const now = new Date();
  const month = /^d{4}-d{2}$/.test(m ?? "") ? m! : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const cal: CalItem[] = [];
  if (isMe) {
    for (const a of apps.filter((x) => x.user_id === id && !["rejected", "withdrawn", "offer"].includes(x.status))) {
      const j = jobMap.get(a.job_id);
      if (j?.deadline) cal.push({ date: j.deadline, kind: "deadline", label: `${j.company} 마감`, href: `/jobs/${j.id}`, done: a.status !== "saved" });
    }
    for (const r of rounds.filter((x) => x.user_id === id && x.date)) {
      cal.push({ date: r.date!, kind: "round", label: `${jobMap.get(r.job_id)?.company ?? "?"} ${r.name}`, href: `/jobs/${r.job_id}`, done: r.result !== "pending" });
    }
  }
  const rejectedEntries = Object.entries(s.rejectedAt).filter(([, n]) => n > 0);
  const rejMax = Math.max(1, ...rejectedEntries.map(([, n]) => n));

  return (
    <>
      <div className="head">
        <div>
          <h1>{isMe ? "내 지원 현황" : `${person.display_name}의 지원 현황`}</h1>
          <div className="sub">
            최근 7일 {s.lastWeek}건 지원 · 점수 {s.points}점 · 랭킹 {rank}위 / {people.length}명
          </div>
        </div>
        <div className="seg" role="group" aria-label="사람">
          {people.map((p) => (
            <Link key={p.id} href={`/people/${p.id}`} style={{ padding: "5px 10px", borderRadius: 6, background: p.id === id ? "var(--ink)" : undefined, color: p.id === id ? "var(--bg)" : "var(--ink-2)" }}>
              {p.id === me.id ? "나" : p.display_name}
            </Link>
          ))}
        </div>
      </div>

      <div className="stats">
        <div className="stat"><b>{s.applied}</b><span>총 지원</span></div>
        <div className="stat"><b>{s.active}</b><span>진행 중</span></div>
        <div className="stat"><b>{s.docRate}%</b><span>서류 통과율 ({s.invited}/{s.applied})</span></div>
        <div className="stat"><b>{s.int1}</b><span>면접 진출</span></div>
        <div className="stat"><b>{s.offers}</b><span>오퍼</span></div>
        <div className="stat"><b>{s.rejected}</b><span>불합격</span></div>
        <div className="stat"><b>{s.responseRate}%</b><span>응답률</span></div>
      </div>

      <div className="dash">
        <div className="card">
          <h2>어디까지 갔나</h2>
          {s.funnel.map((f, i) => {
            const prev = i ? s.funnel[i - 1].n : f.n;
            return (
              <div className="hbar" key={f.label}>
                <span>{f.label}</span>
                <span className="track"><span className="fill" style={{ display: "block", width: `${s.applied ? (f.n / s.applied) * 100 : 0}%` }} /></span>
                <span className="v">{f.n}</span>
                <span className="p">{i === 0 ? "" : prev ? `${Math.round((f.n / prev) * 100)}%` : "—"}</span>
              </div>
            );
          })}
          <p className="dim" style={{ margin: "10px 0 0", fontSize: 12 }}>오른쪽 %는 바로 앞 단계에서 넘어간 비율이에요.</p>
        </div>

        <div className="card">
          <h2>어디서 떨어졌나 <span className="dim" style={{ fontWeight: 400 }}>· 불합격 {s.rejected}건</span></h2>
          {rejectedEntries.length ? (
            rejectedEntries.map(([k, n]) => (
              <div className="hbar" key={k}>
                <span>{k}</span>
                <span className="track"><span className="fill alt" style={{ display: "block", width: `${(n / rejMax) * 100}%` }} /></span>
                <span className="v">{n}</span>
                <span className="p">{Math.round((n / s.rejected) * 100)}%</span>
              </div>
            ))
          ) : (
            <p className="dim" style={{ margin: 0 }}>아직 불합격 기록이 없어요.</p>
          )}
          <dl className="kv" style={{ marginTop: 14 }}>
            <dt>테스트</dt><dd>{s.testsTaken}번 봤고 통과율 {s.testRate}%</dd>
            <dt>면접</dt><dd>{s.interviewsDone}번 봤고 통과율 {s.interviewPassRate}%</dd>
          </dl>
        </div>

        {isMe && (
          <div className="card wide" id="cal">
            <MonthCalendar month={month} items={cal} href={(mm) => `/people/${id}?m=${mm}#cal`} />
          </div>
        )}

        <div className="card wide">
          <h2>주간 지원 <span className="dim" style={{ fontWeight: 400 }}>· 최근 12주</span></h2>
          <div className="cols">
            {s.weekly.map((w, i) => (
              <div className="col" key={w.start} title={`${w.start} 주: ${w.count}건`}>
                <span className="n" style={{ bottom: `calc(${(w.count / maxWeek) * 100}% + 2px)` }}>{w.count || ""}</span>
                <span className={`b ${i === s.weekly.length - 1 ? "now" : ""}`} style={{ height: `${(w.count / maxWeek) * 100}%` }} />
              </div>
            ))}
          </div>
          <div className="colx">
            {s.weekly.map((w) => <span key={w.start}>{Number(w.start.slice(5, 7))}/{Number(w.start.slice(8, 10))}</span>)}
          </div>
        </div>

        <div className="card">
          <h2>다가오는 전형</h2>
          {s.upcoming.length ? (
            <ul className="list">
              {s.upcoming.slice(0, 8).map((r) => {
                const j = jobMap.get(r.job_id);
                const d = daysUntil(r.date);
                return (
                  <li key={r.id}>
                    <span><Link href={`/jobs/${r.job_id}`} className="role" style={{ display: "inline" }}>{j?.company ?? "?"}</Link> <span className="dim">{r.name}</span></span>
                    <span className="num nowrap">{d === 0 ? "오늘" : `D-${d}`} <span className="dim">{r.date}</span></span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="dim" style={{ margin: 0 }}>날짜가 잡힌 전형이 없어요.</p>
          )}
        </div>

        <div className="card">
          <h2>최근 활동</h2>
          {events?.length ? (
            <ul className="list">
              {events.map((e, i) => (
                <li key={i}>
                  <span>{jobMap.get(e.job_id)?.company ?? "?"} <span className="dim">→ {statusLabel(e.status)}</span></span>
                  <span className="dim num nowrap">{String(e.at).slice(5, 10).replace("-", "/")}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="dim" style={{ margin: 0 }}>아직 활동이 없어요.</p>
          )}
        </div>

        <div className="card wide">
          <h2>어디에 지원했나</h2>
          <div className="row">
            <dl className="kv">
              {Object.entries(s.byRegion).filter(([, n]) => n).map(([k, n]) => (
                <div key={k} style={{ display: "contents" }}><dt>{REGION_LABEL[k] ?? k}</dt><dd className="num">{n}건</dd></div>
              ))}
            </dl>
            <dl className="kv">
              {Object.entries(s.byCategory).sort((a, b) => b[1] - a[1]).map(([k, n]) => (
                <div key={k} style={{ display: "contents" }}><dt>{k}</dt><dd className="num">{n}건</dd></div>
              ))}
            </dl>
          </div>
          <p className="dim" style={{ margin: "12px 0 0", fontSize: 12 }}>점수 계산: {POINTS_RULE}</p>
        </div>
      </div>
    </>
  );
}
