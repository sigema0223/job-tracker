import { ACTIVE, type Application, type Job, type Round } from "./constants";

export type PersonStats = ReturnType<typeof personStats>;

/** Monday (local) of the week containing d. */
function weekStart(d: Date) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}
const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parse = (s: string) => {
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
};

/**
 * Stats for one person. `rounds` must be that person's rounds only.
 * Stages are whatever each company had, so everything is derived from the recorded rounds:
 *   서류 통과 = invited to at least one round (or got an offer)
 *   면접 n회+ = reached at least n interview rounds at that company
 */
export function personStats(apps: Application[], rounds: Round[], jobs: Map<string, Job>, weeks = 12) {
  const byApp = new Map<string, Round[]>();
  for (const r of rounds) {
    const list = byApp.get(r.job_id) ?? [];
    list.push(r);
    byApp.set(r.job_id, list);
  }
  for (const l of byApp.values()) l.sort((a, b) => a.seq - b.seq);
  const roundsOf = (a: Application) => byApp.get(a.job_id) ?? [];
  const interviewsOf = (a: Application) => roundsOf(a).filter((r) => r.kind === "interview").length;

  const real = apps.filter((a) => a.status !== "saved");
  const applied = real.length;
  const offers = real.filter((a) => a.status === "offer").length;
  const invited = real.filter((a) => roundsOf(a).length > 0 || a.status === "offer").length;
  const reachInterview = (n: number) => real.filter((a) => interviewsOf(a) >= n || (n === 1 && a.status === "offer")).length;
  const int1 = reachInterview(1);
  const int2 = reachInterview(2);
  const int3 = reachInterview(3);

  const myRounds = real.flatMap(roundsOf);
  const tests = myRounds.filter((r) => r.kind === "test" && r.result !== "pending");
  const testsPassed = tests.filter((r) => r.result === "passed").length;
  const interviewsDone = myRounds.filter((r) => r.kind === "interview" && r.result !== "pending");
  const interviewsPassed = interviewsDone.filter((r) => r.result === "passed").length;

  // where rejections happened
  const rejected = real.filter((a) => a.status === "rejected");
  const rejectedAt = { 서류: 0, 테스트: 0, "면접 1회": 0, "면접 2회": 0, "면접 3회+": 0, 기타: 0 } as Record<string, number>;
  for (const a of rejected) {
    const rs = roundsOf(a);
    const last = rs.at(-1);
    if (!last) rejectedAt["서류"]++;
    else if (last.kind === "test") rejectedAt["테스트"]++;
    else if (last.kind === "interview") {
      const n = rs.filter((r) => r.kind === "interview").length;
      rejectedAt[n >= 3 ? "면접 3회+" : `면접 ${n}회`]++;
    } else rejectedAt["기타"]++;
  }

  const active = real.filter((a) => ACTIVE.includes(a.status)).length;
  const waiting = real.filter((a) => a.status === "applied").length;
  const saved = apps.length - real.length;

  // weekly applications (by applied_at)
  const thisWeek = weekStart(new Date());
  const weekly = Array.from({ length: weeks }, (_, i) => {
    const d = new Date(thisWeek);
    d.setDate(d.getDate() - 7 * (weeks - 1 - i));
    return { start: ymd(d), count: 0 };
  });
  for (const a of real) {
    if (!a.applied_at) continue;
    const b = weekly.find((x) => x.start === ymd(weekStart(parse(a.applied_at!))));
    if (b) b.count++;
  }
  const sevenAgo = new Date();
  sevenAgo.setDate(sevenAgo.getDate() - 7);
  const lastWeek = real.filter((a) => a.applied_at && parse(a.applied_at) >= sevenAgo).length;

  const byRegion: Record<string, number> = { UK: 0, KR: 0, Other: 0 };
  const byCategory: Record<string, number> = {};
  for (const a of real) {
    const j = jobs.get(a.job_id);
    if (!j) continue;
    byRegion[j.region] = (byRegion[j.region] ?? 0) + 1;
    byCategory[j.category] = (byCategory[j.category] ?? 0) + 1;
  }

  // upcoming steps with a date
  const todayStr = ymd(new Date());
  const upcoming = myRounds
    .filter((r) => r.result === "pending" && r.date && r.date >= todayStr)
    .sort((a, b) => a.date!.localeCompare(b.date!));

  // weeks in a row with at least one application, counting back from this week (or last week)
  let streak = 0;
  for (let i = weekly.length - 1; i >= 0; i--) {
    if (weekly[i].count > 0) streak++;
    else if (i === weekly.length - 1) continue;
    else break;
  }

  const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);
  const points = applied + invited * 3 + interviewsDone.length * 4 + interviewsPassed * 2 + offers * 20;

  return {
    applied, invited, int1, int2, int3, offers, active, waiting, saved,
    rejected: rejected.length, rejectedAt,
    docRate: pct(invited, applied),
    interviewRate: pct(int1, applied),
    offerRate: pct(offers, applied),
    responseRate: pct(applied - waiting, applied),
    testsTaken: tests.length, testsPassed, testRate: pct(testsPassed, tests.length),
    interviewsPassed, streak,
    interviewsDone: interviewsDone.length, interviewPassRate: pct(interviewsPassed, interviewsDone.length),
    lastWeek, weekly, byRegion, byCategory, points, upcoming,
    funnel: [
      { label: "지원", n: applied },
      { label: "서류 통과", n: invited },
      { label: "면접 1회+", n: int1 },
      { label: "면접 2회+", n: int2 },
      { label: "면접 3회+", n: int3 },
      { label: "오퍼", n: offers },
    ],
  };
}

export const RANK_METRICS = [
  { id: "points", label: "점수", get: (s: PersonStats) => s.points, pct: false },
  { id: "applied", label: "지원", get: (s: PersonStats) => s.applied, pct: false },
  { id: "lastWeek", label: "최근 7일", get: (s: PersonStats) => s.lastWeek, pct: false },
  { id: "docRate", label: "서류 통과율", get: (s: PersonStats) => s.docRate, pct: true },
  { id: "int1", label: "면접 진출", get: (s: PersonStats) => s.int1, pct: false },
  { id: "interviewsDone", label: "본 면접 수", get: (s: PersonStats) => s.interviewsDone, pct: false },
  { id: "offers", label: "오퍼", get: (s: PersonStats) => s.offers, pct: false },
] as const;

export const POINTS_RULE = "지원 1 · 서류 통과 3 · 면접 1회 볼 때마다 4 (통과하면 +2) · 오퍼 20";
