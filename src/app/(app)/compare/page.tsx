import Link from "next/link";
import { loadBoard } from "@/lib/data";
import { stageLabel } from "@/lib/constants";
import { personStats, POINTS_RULE, RANK_METRICS } from "@/lib/stats";
import { loadGameData, monthWinners } from "@/lib/gameServer";
import { monthLabel, monthRange, pointsBetween } from "@/lib/game";
import { NameTag, PixelAvatar, TitleChip } from "@/components/Pixel";
import { StatusText } from "@/components/bits";
import FriendFeed, { PageLinks } from "@/components/FriendFeed";
import { createClient } from "@/lib/supabase/server";

const JOBS_PER_PAGE = 15;

export default async function RankingPage({ searchParams }: { searchParams: Promise<{ sort?: string; jp?: string; fp?: string }> }) {
  const sp = await searchParams;
  const { sort } = sp;
  // one URL keeps the sort and both page numbers, so paging one list leaves the other where it was
  const href = (patch: Record<string, string | number>, hash: string) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ sort: sp.sort ?? "", jp: sp.jp ?? "", fp: sp.fp ?? "", ...patch })) if (v && String(v) !== "1") q.set(k, String(v));
    const qs = q.toString();
    return `/compare${qs ? `?${qs}` : ""}#${hash}`;
  };
  const metric = RANK_METRICS.find((m) => m.id === sort) ?? RANK_METRICS[0];
  const [{ me, jobs, apps, rounds }, game] = await Promise.all([loadBoard(), loadGameData()]);
  const byId = new Map(jobs.map((j) => [j.id, j]));
  const prof = new Map(game.people.map((p) => [p.id, p]));
  const tag = (id: string, size = 24) => {
    const p = prof.get(id);
    return p ? <NameTag id={id} name={p.display_name} avatar={p.avatar} titleId={p.title_id} graduated={!!p.graduated_at} size={size} me={id === me.id} /> : null;
  };

  const graduated = game.people.filter((p) => p.graduated_at).sort((a, b) => String(a.graduated_at).localeCompare(String(b.graduated_at)));
  const racing = game.people.filter((p) => !p.graduated_at);

  // overall ranking (people still job hunting)
  const board = racing
    .map((p) => ({ p, s: personStats(apps.filter((a) => a.user_id === p.id), rounds.filter((r) => r.user_id === p.id), byId) }))
    .sort((a, b) => metric.get(b.s) - metric.get(a.s) || b.s.points - a.s.points);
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

  // this month's podium
  const now = new Date();
  const [from, to] = monthRange(now.getFullYear(), now.getMonth());
  const month = racing
    .map((p) => ({
      p,
      pts: pointsBetween(
        game.apps.filter((a) => a.user_id === p.id),
        game.rounds.filter((r) => r.user_id === p.id),
        game.offers.filter((o) => o.user_id === p.id),
        from,
        to,
      ),
    }))
    .filter((x) => x.pts > 0)
    .sort((a, b) => b.pts - a.pts)
    .slice(0, 3);
  const podium = [month[1], month[0], month[2]]; // 2nd, 1st, 3rd
  const past = monthWinners(game, 6);

  // per-job matrix
  const ppl = [...game.people].sort((a, b) => (a.id === me.id ? -1 : b.id === me.id ? 1 : a.display_name.localeCompare(b.display_name)));
  const real = apps.filter((a) => a.status !== "saved" && byId.has(a.job_id));
  const lookup = new Map(real.map((a) => [`${a.user_id}:${a.job_id}`, a]));
  const jobRows = [...new Set(real.map((a) => a.job_id))]
    .map((jid) => byId.get(jid)!)
    .sort((a, b) => a.company.localeCompare(b.company) || a.title.localeCompare(b.title));
  const jobPages = Math.max(1, Math.ceil(jobRows.length / JOBS_PER_PAGE));
  const jp = Math.min(jobPages, Math.max(1, Number(sp.jp) || 1));
  const jobPage = jobRows.slice((jp - 1) * JOBS_PER_PAGE, jp * JOBS_PER_PAGE);
  const fp = Math.max(1, Number(sp.fp) || 1);
  const supabase = await createClient();
  const maxWeek = Math.max(1, ...board.flatMap((b) => b.s.weekly.map((w) => w.count)));

  return (
    <>
      <div className="head">
        <div>
          <h1>랭킹</h1>
          <div className="sub">모두의 지원 현황을 서로 볼 수 있어요. 열 이름을 누르면 기준이 바뀌어요. 성불한 사람은 순위 경쟁에서 빠져요.</div>
        </div>
      </div>

      {graduated.length > 0 && (
        <section className="nirvana">
          <h2>성불</h2>
          <div className="nirvana-row">
            {graduated.map((p) => (
              <Link key={p.id} href={`/u/${p.id}`} className="nv">
                <PixelAvatar avatar={p.avatar} seed={p.id} size={64} halo />
                <b>{p.display_name}</b>
                <TitleChip titleId={p.title_id} />
                <span className="dim" style={{ fontSize: 13 }}>
                  {(p.graduated_job_id && game.jobMap.get(p.graduated_job_id)?.company) || "취업"} · {String(p.graduated_at).slice(0, 10)}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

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
                <td className="nowrap">{tag(p.id)}</td>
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
      <p className="dim" style={{ margin: "0 0 30px", fontSize: 12 }}>점수: {POINTS_RULE}</p>

      <section className="hall">
        <h2>명예의 전당 <span className="dim" style={{ fontWeight: 400 }}>· {monthLabel(from)} 점수 기준</span></h2>
        {month.length ? (
          <div className="podium">
            {podium.map((x, i) =>
              x ? (
                <Link key={x.p.id} href={`/u/${x.p.id}`} className={`step step-${[2, 1, 3][i]}`}>
                  <PixelAvatar avatar={x.p.avatar} seed={x.p.id} size={[64, 84, 56][i]} />
                  <b>{x.p.display_name}</b>
                  <span className="num dim">{x.pts}점</span>
                  <span className="block"><span className="place">{[2, 1, 3][i]}</span></span>
                </Link>
              ) : (
                <span key={i} className={`step step-${[2, 1, 3][i]} empty`}>
                  <span className="block"><span className="place">{[2, 1, 3][i]}</span></span>
                </span>
              ),
            )}
          </div>
        ) : (
          <p className="dim">이번 달엔 아직 점수가 없어요. 첫 지원으로 1등을 차지하세요.</p>
        )}
        {past.length > 0 && (
          <ul className="list" style={{ marginTop: 16 }}>
            {past.map((m) => (
              <li key={m.start.toISOString()}>
                <span className="dim">{monthLabel(m.start)} 1등</span>
                <span style={{ display: "inline-flex", gap: 10, flexWrap: "wrap", justifyContent: "flex-end" }}>
                  {m.winners.map((w) => (
                    <span key={w.id} style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                      {tag(w.id, 20)} <span className="num dim">{w.pts}점</span>
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section id="feed" style={{ marginTop: 30 }}>
        <h2>친구 소식 <span className="dim" style={{ fontWeight: 400 }}>· 누가 어디에 지원했고 어디까지 갔는지, 반응으로 응원해 주세요</span></h2>
        <FriendFeed supabase={supabase} meId={me.id} page={fp} href={(n) => href({ fp: n }, "feed")} />
      </section>

      <h2 id="byjob" style={{ marginTop: 30 }}>공고별 <span className="dim" style={{ fontWeight: 400 }}>· {jobRows.length}개</span></h2>
      <div className="tablewrap">
        <table className="matrix">
          <thead>
            <tr>
              <th>회사·직무</th>
              {ppl.map((p) => <th key={p.id}>{p.id === me.id ? "나" : p.display_name}</th>)}
            </tr>
          </thead>
          <tbody>
            {jobPage.map((j) => (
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
      <PageLinks page={jp} pages={jobPages} href={(n) => href({ jp: n }, "byjob")} />
    </>
  );
}
