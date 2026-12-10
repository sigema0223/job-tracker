import Link from "next/link";

// One month on 내 현황: deadlines of postings I marked (관심 / 지원) and my interview and test dates.

export type CalItem = { date: string; kind: "deadline" | "round"; label: string; href: string; done?: boolean };

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export default function MonthCalendar({ month, items, href }: { month: string; items: CalItem[]; href: (month: string) => string }) {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(y, m - 1, 1);
  // weeks start on Monday
  const start = new Date(first);
  start.setDate(1 - ((first.getDay() + 6) % 7));
  const days = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
  // drop a last row that is entirely next month
  const cells = days.slice(0, days[35].getMonth() === m - 1 ? 42 : 35);
  const byDate = new Map<string, CalItem[]>();
  for (const it of items) byDate.set(it.date, [...(byDate.get(it.date) ?? []), it]);
  const today = ymd(new Date());
  const shift = (n: number) => {
    const d = new Date(y, m - 1 + n, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  };
  const inMonth = items.filter((it) => it.date.startsWith(month)).length;

  return (
    <div className="cal">
      <div className="cal-head">
        <h2 style={{ margin: 0 }}>
          {y}년 {m}월 <span className="dim" style={{ fontWeight: 400 }}>· 마감 {items.filter((i) => i.kind === "deadline" && i.date.startsWith(month)).length} · 전형 {items.filter((i) => i.kind === "round" && i.date.startsWith(month)).length}</span>
        </h2>
        <span className="cal-nav">
          <Link className="btn" href={href(shift(-1))} scroll={false} aria-label="지난달">‹</Link>
          <Link className="btn" href={href(today.slice(0, 7))} scroll={false}>이번 달</Link>
          <Link className="btn" href={href(shift(1))} scroll={false} aria-label="다음 달">›</Link>
        </span>
      </div>
      <div className="cal-grid" role="grid" aria-label={`${y}년 ${m}월`}>
        {["월", "화", "수", "목", "금", "토", "일"].map((d) => <span key={d} className="cal-dow">{d}</span>)}
        {cells.map((d) => {
          const key = ymd(d);
          const list = byDate.get(key) ?? [];
          const out = d.getMonth() !== m - 1;
          return (
            <div key={key} className={["cal-day", out ? "out" : "", key === today ? "today" : ""].join(" ").trim()}>
              <span className="cal-n num">{d.getDate()}</span>
              {list.slice(0, 3).map((it, i) => (
                <Link key={i} href={it.href} className={`cal-item ${it.kind} ${it.done ? "done" : ""}`} title={it.label}>
                  {it.label}
                </Link>
              ))}
              {list.length > 3 && <span className="cal-more dim">+{list.length - 3}</span>}
            </div>
          );
        })}
      </div>
      <p className="dim small">
        <span className="cal-key deadline" /> 마감 (관심·지원한 공고) <span style={{ marginLeft: 10 }} /><span className="cal-key round" /> 전형 날짜 (단계에 날짜를 넣은 것)
        {!inMonth && " · 이번 달엔 일정이 없어요."}
      </p>
    </div>
  );
}
