"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { setStatus } from "@/app/actions";
import { CATEGORIES, STATUSES, type Status } from "@/lib/constants";
import { Deadline, Fit, REGION_LABEL, StatusText } from "./bits";

export type Row = {
  id: string;
  url: string;
  title: string;
  company: string;
  oneLiner: string;
  pay: string;
  tags: string[];
  location: string | null;
  region: string;
  category: string;
  source: string;
  deadline: string | null;
  closed: boolean;
  created_at: string;
  score?: number;
  reasons: string;
  myStatus: Status | "";
  others: { name: string; status: string; label: string }[];
};

type Sort = "fit" | "new" | "deadline";
const KEY = "jt.filters.v1";

export default function JobsBoard({ rows }: { rows: Row[] }) {
  const [region, setRegion] = useState<"all" | "UK" | "KR">("all");
  const [cat, setCat] = useState("all");
  const [track, setTrack] = useState<"all" | "untracked" | "tracked">("all");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("fit");
  const [showClosed, setShowClosed] = useState(false);

  // remember filters on this device
  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? "{}");
      if (s.region) setRegion(s.region);
      if (s.cat) setCat(s.cat);
      if (s.sort) setSort(s.sort);
      if (s.track) setTrack(s.track);
    } catch {}
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ region, cat, sort, track }));
    } catch {}
  }, [region, cat, sort, track]);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const out = rows.filter((r) => {
      if (!showClosed && r.closed) return false;
      if (region !== "all" && r.region !== region) return false;
      if (cat !== "all" && r.category !== cat) return false;
      if (track === "untracked" && r.myStatus) return false;
      if (track === "tracked" && !r.myStatus) return false;
      if (needle && !`${r.title} ${r.company} ${r.location ?? ""} ${r.tags.join(" ")} ${r.oneLiner}`.toLowerCase().includes(needle)) return false;
      return true;
    });
    out.sort((a, b) => {
      if (sort === "fit") return (b.score ?? -1) - (a.score ?? -1);
      if (sort === "new") return b.created_at.localeCompare(a.created_at);
      const da = a.deadline ?? "9999-12-31";
      const db = b.deadline ?? "9999-12-31";
      return da.localeCompare(db);
    });
    return out;
  }, [rows, region, cat, track, q, sort, showClosed]);

  return (
    <>
      <div className="bar">
        <div className="seg" role="group" aria-label="지역">
          {(["all", "UK", "KR"] as const).map((r) => (
            <button key={r} aria-pressed={region === r} onClick={() => setRegion(r)}>
              {r === "all" ? "전체" : REGION_LABEL[r]}
            </button>
          ))}
        </div>
        <select id="f-cat" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="직군">
          <option value="all">모든 직군</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select id="f-track" value={track} onChange={(e) => setTrack(e.target.value as typeof track)} aria-label="내 상태">
          <option value="all">전체 공고</option>
          <option value="untracked">아직 안 본 공고</option>
          <option value="tracked">내가 표시한 공고</option>
        </select>
        <select id="f-sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="정렬">
          <option value="fit">적합도순</option>
          <option value="new">최신순</option>
          <option value="deadline">마감 임박순</option>
        </select>
        <input id="f-q" className="search" placeholder="회사, 직무, 지역, 태그 검색" value={q} onChange={(e) => setQ(e.target.value)} />
        <label className="dim" style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
          <input type="checkbox" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} /> 마감 포함
        </label>
        <span className="dim" style={{ marginLeft: "auto" }}>{list.length}개</span>
      </div>

      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th>적합도</th>
              <th>직무</th>
              <th className="hide-m">지역</th>
              <th>마감</th>
              <th className="hide-m">출처</th>
              <th>내 상태</th>
              <th className="hide-m">친구</th>
            </tr>
          </thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.id} className={r.closed ? "closed" : ""}>
                <td title={r.reasons}><Fit score={r.score} /></td>
                <td>
                  <Link href={`/jobs/${r.id}`} className="role">{r.title}</Link>
                  <span className="co">
                    <b style={{ fontWeight: 550 }}>{r.company}</b>
                    {r.oneLiner ? ` · ${r.oneLiner}` : ` · ${r.category}`}
                  </span>
                  {(r.tags.length > 0 || r.pay) && (
                    <span className="tags">
                      {r.pay && <span className="chip pay" title={r.pay.startsWith("예상") ? "공고가 아니라 levels.fyi·크레딧잡 등에서 찾은 추정치" : "공고에 적힌 연봉"}>{r.pay}</span>}
                      {r.tags.slice(0, 3).map((t) => <span key={t} className="chip">{t}</span>)}
                    </span>
                  )}
                </td>
                <td className="hide-m">
                  <span className="tag">{REGION_LABEL[r.region] ?? r.region}</span>{" "}
                  <span className="dim">{r.location}</span>
                </td>
                <td><Deadline date={r.deadline} /></td>
                <td className="hide-m dim">{r.source}</td>
                <td><StatusSelect jobId={r.id} value={r.myStatus} /></td>
                <td className="hide-m">
                  {r.others.length ? (
                    r.others.map((o) => (
                      <div key={o.name} className="nowrap">
                        <span className="dim">{o.name}</span> <StatusText status={o.status} label={o.label} />
                      </div>
                    ))
                  ) : (
                    <span className="dim">—</span>
                  )}
                </td>
              </tr>
            ))}
            {!list.length && (
              <tr>
                <td colSpan={7} style={{ padding: 40, textAlign: "center" }} className="dim">
                  조건에 맞는 공고가 없어요. 필터를 풀거나 <Link className="link" href="/add">공고를 직접 추가</Link>해 보세요.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function StatusSelect({ jobId, value }: { jobId: string; value: Status | "" }) {
  const [v, setV] = useState(value);
  const [pending, start] = useTransition();
  useEffect(() => setV(value), [value]);
  return (
    <select
      className={`stsel ${v ? `st-${v}` : ""}`}
      value={v}
      disabled={pending}
      aria-label="내 상태"
      onChange={(e) => {
        const next = e.target.value as Status | "";
        setV(next);
        start(() => setStatus(jobId, next));
      }}
    >
      <option value="">—</option>
      {STATUSES.map((s) => (
        <option key={s.id} value={s.id}>{s.label}</option>
      ))}
    </select>
  );
}
