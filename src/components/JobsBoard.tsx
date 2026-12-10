"use client";

import Link from "next/link";
import { Fragment, useEffect, useMemo, useState, useTransition } from "react";
import { setStage } from "@/app/actions";
import { CATEGORIES, STAGES, sourceLabel, type Stage, type Status } from "@/lib/constants";
import { placeLabel } from "@/lib/place";
import { Deadline, Fit, REGION_LABEL } from "./bits";
import { HeartButton } from "./Interest";
import CompanyLogo from "./CompanyLogo";
import { DropButton, PostingDetails } from "./PostingDrop";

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
  stage: Stage | "";
  /** "2차 면접 탈락", "서류 대기": where I am, shown next to 불합격 */
  stageText: string;
  /** visa sponsorship as the posting says it: yes / no / null (not said) */
  sponsorship: string | null;
  /** "26·27년 졸업 · 학사 이상" */
  eligibility: string;
  /** company website for the logo ("" → letter tile) */
  domain: string;
  /** Korean company that is 중견 or bigger (src/lib/tier.ts); always false for other regions */
  big: boolean;
};

type Visa = "all" | "yes" | "notno";

type Sort = "fit" | "new" | "deadline";
type View = "company" | "job";
const KEY = "jt.filters.v1";
const PER_PAGE = 15;

export default function JobsBoard({ rows }: { rows: Row[] }) {
  const [region, setRegion] = useState<"all" | "UK" | "KR">("all");
  const [cat, setCat] = useState("all");
  const [track, setTrack] = useState<"all" | "untracked" | "tracked">("all");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("fit");
  const [showClosed, setShowClosed] = useState(false);
  const [visa, setVisa] = useState<Visa>("all");
  const [bigOnly, setBigOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [view, setView] = useState<View>("company");
  const [open, setOpen] = useState<Set<string>>(new Set());

  // remember filters on this device
  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? "{}");
      if (s.region) setRegion(s.region);
      if (s.cat) setCat(s.cat);
      if (s.sort) setSort(s.sort);
      if (s.track) setTrack(s.track);
      if (s.view) setView(s.view);
      if (s.visa) setVisa(s.visa);
      if (s.bigOnly) setBigOnly(true);
    } catch {}
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ region, cat, sort, track, view, visa, bigOnly }));
    } catch {}
  }, [region, cat, sort, track, view, visa, bigOnly]);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const out = rows.filter((r) => {
      if (!showClosed && r.closed) return false;
      if (region !== "all" && r.region !== region) return false;
      if (cat !== "all" && r.category !== cat) return false;
      if (track === "untracked" && r.myStatus) return false;
      if (track === "tracked" && !r.myStatus) return false;
      if (visa === "yes" && r.sponsorship !== "yes") return false;
      if (visa === "notno" && r.sponsorship === "no") return false;
      // 한국: 중견 이상만 — UK postings all stay
      if (bigOnly && r.region === "KR" && !r.big) return false;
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
  }, [rows, region, cat, track, q, sort, showClosed, visa, bigOnly]);

  // 회사별: one group per company, in the order its best posting appears in the sorted list
  const groups = useMemo(() => {
    const by = new Map<string, Row[]>();
    for (const r of list) by.set(r.company, [...(by.get(r.company) ?? []), r]);
    return [...by].map(([company, roles]) => ({ company, roles }));
  }, [list]);

  // back to page 1 whenever the filters change
  useEffect(() => setPage(1), [region, cat, track, q, sort, showClosed, view, visa, bigOnly]);
  const total = view === "company" ? groups.length : list.length;
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const cur = Math.min(page, pages);
  const shown = list.slice((cur - 1) * PER_PAGE, cur * PER_PAGE);
  const shownGroups = groups.slice((cur - 1) * PER_PAGE, cur * PER_PAGE);
  const searching = q.trim() !== "";
  const toggle = (company: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(company)) next.delete(company);
      else next.add(company);
      return next;
    });
  const go = (p: number) => {
    setPage(p);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <>
      <div className="bar">
        <div className="seg" role="group" aria-label="보기">
          <button aria-pressed={view === "company"} onClick={() => setView("company")}>회사별</button>
          <button aria-pressed={view === "job"} onClick={() => setView("job")}>공고별</button>
        </div>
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
        <select id="f-visa" value={visa} onChange={(e) => setVisa(e.target.value as Visa)} aria-label="비자 스폰서">
          <option value="all">비자 전체</option>
          <option value="notno">스폰서 안 됨 빼기</option>
          <option value="yes">스폰서 가능만</option>
        </select>
        <select id="f-sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="정렬">
          <option value="fit">적합도순</option>
          <option value="new">최신순</option>
          <option value="deadline">마감 임박순</option>
        </select>
        <input id="f-q" className="search" placeholder="회사, 직무, 지역, 태그 검색" value={q} onChange={(e) => setQ(e.target.value)} />
        <label className="dim check">
          <input type="checkbox" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} /> 마감 포함
        </label>
        <label
          className="dim check"
          title="사람인 기업형태가 대기업·1000대기업·중견기업·코스피·공기업인 한국 회사와 잘 알려진 곳만 보여요. 영국 공고는 그대로 다 보여요."
        >
          <input type="checkbox" checked={bigOnly} disabled={region === "UK"} onChange={(e) => setBigOnly(e.target.checked)} /> 한국: 중견 이상만
        </label>
        <span className="dim bar-count">{view === "company" ? `${groups.length}곳 · ` : ""}{list.length}개</span>
      </div>

      <div className="tablewrap">
        <table className={view === "company" ? "cotable" : "jtable"}>
          <thead>
            {view === "job" ? (
              <tr>
                <th aria-label="공고 내용"></th>
                <th aria-label="관심"></th>
                <th>적합도</th>
                <th>직무</th>
                <th className="hide-m">지역</th>
                <th>마감</th>
                <th className="hide-m">출처</th>
                <th>내 상태</th>
              </tr>
            ) : (
              <tr>
                <th aria-label="펼치기"></th>
                <th>적합도</th>
                <th>회사</th>
                <th aria-label="내 상태"></th>
              </tr>
            )}
          </thead>
          <tbody>
            {view === "job"
              ? shown.map((r) => <JobRow key={r.id} r={r} />)
              : shownGroups.map((g) => {
                  const isOpen = searching || open.has(g.company);
                  const scores = g.roles.map((r) => r.score).filter((n): n is number => n != null);
                  const best = scores.length ? Math.max(...scores) : undefined;
                  const strong = g.roles.filter((r) => (r.score ?? 0) >= 75).length;
                  const mine = g.roles.filter((r) => r.myStatus).length;
                  return (
                    <Fragment key={g.company}>
                      <tr className={isOpen ? "corow open" : "corow"} onClick={() => toggle(g.company)}>
                        <td className="hcell">
                          <button
                            type="button"
                            className="xbtn"
                            aria-expanded={isOpen}
                            aria-label={`${g.company} 공고 ${isOpen ? "접기" : "펼치기"}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggle(g.company);
                            }}
                          >
                            {isOpen ? "▴" : "▾"}
                          </button>
                        </td>
                        <td title="이 회사에서 나한테 제일 잘 맞는 공고"><Fit score={best} /></td>
                        <td colSpan={2}>
                          <div className="co-line">
                            <CompanyLogo name={g.company} domain={g.roles[0].domain} size={28} />
                            <span className="co-title">{g.company}</span>
                            <span className="co-meta">
                              <span className="cchip">공고 {g.roles.length}개</span>
                              {strong > 0 && <span className="cchip hi">75+ {strong}개</span>}
                              {mine > 0 && <span className="cchip mine">내가 표시 {mine}개</span>}
                            </span>
                            {g.roles[0].oneLiner && <span className="co-one">{g.roles[0].oneLiner}</span>}
                          </div>
                        </td>
                      </tr>
                      <tr className="coroles-row">
                        <td colSpan={4}>
                          {/* always rendered so opening can slide; inert keeps closed rows out of tab order */}
                          <div className={isOpen ? "coroles open" : "coroles"} inert={!isOpen}>
                            <div className="coroles-in">
                              {g.roles.map((r) => <RoleItem key={r.id} r={r} />)}
                            </div>
                          </div>
                        </td>
                      </tr>
                    </Fragment>
                  );
                })}
            {!list.length && (
              <tr>
                <td colSpan={view === "job" ? 8 : 4} style={{ padding: 40, textAlign: "center" }} className="dim">
                  조건에 맞는 공고가 없어요. 필터를 풀거나 <Link className="link" href="/add">공고를 직접 추가</Link>해 보세요.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {pages > 1 && <Pager page={cur} pages={pages} onGo={go} />}
    </>
  );
}

/** Row background by my status: applied / in progress tinted, offer stronger, rejected and withdrawn faded. */
function mineClass(status: Status | "") {
  if (status === "applied" || status === "in_progress") return "mine";
  if (status === "offer") return "mine offer";
  if (status === "rejected" || status === "withdrawn") return "mine out";
  return "";
}

function Chips({ r }: { r: Row }) {
  const visa = r.region === "UK" && r.sponsorship;
  if (!r.tags.length && !r.pay && !visa && !r.eligibility) return null;
  return (
    <span className="tags">
      {visa === "yes" && <span className="chip visa yes" title="공고에 비자 스폰서가 가능하다고 적혀 있어요">스폰서 가능</span>}
      {visa === "no" && <span className="chip visa no" title="공고에 비자 스폰서가 안 되거나 영국 취업 자격이 필요하다고 적혀 있어요">스폰서 안 됨</span>}
      {r.eligibility && <span className="chip elig" title="공고 본문에서 읽은 지원 자격">{r.eligibility}</span>}
      {r.pay && <span className="chip pay" title={r.pay.startsWith("예상") ? "공고가 아니라 levels.fyi·크레딧잡 등에서 찾은 추정치" : "공고에 적힌 연봉"}>{r.pay}</span>}
      {r.tags.slice(0, 3).map((t) => <span key={t} className="chip">{t}</span>)}
    </span>
  );
}

function JobRow({ r }: { r: Row }) {
  const [open, setOpen] = useState(false);
  return (
    <>
    <tr className={["jrow", r.closed ? "closed" : "", mineClass(r.myStatus), open ? "xrow open" : ""].join(" ").trim()}>
      <td className="xcell"><DropButton open={open} onToggle={() => setOpen(!open)} label={r.title} /></td>
      <td className="hcell"><HeartButton jobId={r.id} status={r.myStatus} /></td>
      <td className="c-fit" title={r.reasons}><Fit score={r.score} /></td>
      <td className="c-main">
        <Link href={`/jobs/${r.id}`} className="role">{r.title}</Link>
        <span className="co">
          <span className="co-name"><CompanyLogo name={r.company} domain={r.domain} size={16} /><b style={{ fontWeight: 550 }}>{r.company}</b></span>
          {r.oneLiner ? ` · ${r.oneLiner}` : ` · ${r.category}`}
        </span>
        <Chips r={r} />
      </td>
      <td className="hide-m nowrap" title={r.location ?? ""}>{placeLabel(r.location, r.region)}</td>
      <td className="c-dead"><Deadline date={r.deadline} /></td>
      <td className="hide-m dim">{sourceLabel(r.source)}</td>
      <td className="c-stage"><StageSelect jobId={r.id} value={r.stage} text={r.stageText} /></td>
    </tr>
    {open && (
      <tr className="xdetail">
        <td colSpan={8}><PostingDetails jobId={r.id} /></td>
      </tr>
    )}
    </>
  );
}

/** One posting under an opened company: title, then place · deadline · field on one line, and my stage. */
function RoleItem({ r }: { r: Row }) {
  const [open, setOpen] = useState(false);
  return (
    <>
    <div className={["role-item", r.closed ? "closed" : "", mineClass(r.myStatus)].join(" ").trim()}>
      <span className="ri-drop"><DropButton open={open} onToggle={() => setOpen(!open)} label={r.title} /></span>
      <span className="ri-heart"><HeartButton jobId={r.id} status={r.myStatus} /></span>
      <span className="ri-fit" title={r.reasons}><Fit score={r.score} /></span>
      <span className="ri-main">
        <Link href={`/jobs/${r.id}`} className="role">{r.title}</Link>
        <span className="co">
          <span title={r.location ?? ""}>{placeLabel(r.location, r.region)}</span> · <Deadline date={r.deadline} /> · {r.category}
        </span>
        <Chips r={r} />
      </span>
      <span className="ri-stage"><StageSelect jobId={r.id} value={r.stage} text={r.stageText} /></span>
    </div>
    {open && (
      <div className="ri-detail">
        <PostingDetails jobId={r.id} />
      </div>
    )}
    </>
  );
}

/** Stage picker; 불합격 shows where it happened ("불합격 · 2차 면접 탈락"). */
export function StageSelect({ jobId, value, text }: { jobId: string; value: Stage | ""; text?: string }) {
  const [v, setV] = useState(value);
  const [pending, start] = useTransition();
  useEffect(() => setV(value), [value]);
  const cls = v === "doc" || v === "iv1" || v === "iv2" || v === "iv3" || v === "final" ? "in_progress" : v;
  return (
    <select
      className={`stsel ${cls ? `st-${cls}` : ""}`}
      value={v}
      disabled={pending}
      aria-label="내 단계"
      onChange={(e) => {
        const next = e.target.value as Stage | "";
        setV(next);
        start(() => setStage(jobId, next));
      }}
    >
      <option value="">—</option>
      {STAGES.map((s) => (
        <option key={s.id} value={s.id}>
          {s.id === "rejected" && value === "rejected" && text ? `불합격 · ${text}` : s.label}
        </option>
      ))}
    </select>
  );
}

function Pager({ page, pages, onGo }: { page: number; pages: number; onGo: (p: number) => void }) {
  // first, last, and two either side of the current page
  const nums: (number | "…")[] = [];
  for (let p = 1; p <= pages; p++) {
    if (p === 1 || p === pages || Math.abs(p - page) <= 2) nums.push(p);
    else if (nums[nums.length - 1] !== "…") nums.push("…");
  }
  return (
    <nav className="pager" aria-label="페이지">
      <button className="btn" disabled={page === 1} onClick={() => onGo(page - 1)}>이전</button>
      {nums.map((n, i) =>
        n === "…" ? (
          <span key={`e${i}`} className="dim">…</span>
        ) : (
          <button key={n} className="btn" aria-current={n === page ? "page" : undefined} onClick={() => onGo(n)}>
            {n}
          </button>
        ),
      )}
      <button className="btn" disabled={page === pages} onClick={() => onGo(page + 1)}>다음</button>
    </nav>
  );
}
