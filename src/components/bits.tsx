import { daysUntil, statusLabel } from "@/lib/constants";

export function Fit({ score }: { score: number | undefined }) {
  if (score == null) return <span className="dim">—</span>;
  const cls = score >= 75 ? "fit hi" : score < 45 ? "fit lo" : "fit";
  return (
    <span className={cls} title={`적합도 ${score}`}>
      {score}
      <i style={{ ["--w" as string]: `${score}%` }} />
    </span>
  );
}

export function StatusText({ status, label }: { status: string | null | undefined; label?: string }) {
  if (!status) return <span className="dim">—</span>;
  return <span className={`st st-${status}`}>{label ?? statusLabel(status)}</span>;
}

/** D-n, or 롤링 when the posting has no deadline (rolling basis). */
export function Deadline({ date }: { date: string | null }) {
  const d = daysUntil(date);
  if (d == null) return <span className="dim nowrap" title="마감일이 없어요 (상시·롤링)">롤링</span>;
  if (d < 0) return <span className="dim nowrap">마감</span>;
  const label = d === 0 ? "오늘 마감" : `D-${d}`;
  return (
    <span className={`nowrap num ${d <= 7 ? "due-soon" : ""}`} title={date ?? ""}>
      {label}
    </span>
  );
}

export const REGION_LABEL: Record<string, string> = { UK: "영국", KR: "한국", Other: "기타" };
