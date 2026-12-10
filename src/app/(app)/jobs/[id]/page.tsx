import Link from "next/link";
import { notFound } from "next/navigation";
import { loadMe } from "@/lib/data";
import { sourceLabel, stageLabel, type Application, type Company, type Job, type Round, type Score } from "@/lib/constants";
import { Deadline, REGION_LABEL, StatusText } from "@/components/bits";
import { postingInfo } from "@/lib/extract";
import ApplicationForm from "@/components/ApplicationForm";
import RoundsEditor from "@/components/RoundsEditor";

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await loadMe();
  if (!me) notFound();
  const { supabase, user } = me;

  const [{ data: job }, { data: score }, { data: apps }, { data: people }, { data: roundRows }] = await Promise.all([
    supabase.from("jobs").select("*").eq("id", id).maybeSingle(),
    supabase.from("job_scores").select("*").eq("job_id", id).eq("user_id", user.id).maybeSingle(),
    supabase.from("applications").select("*").eq("job_id", id),
    supabase.from("profiles").select("id,display_name"),
    supabase.from("application_rounds").select("*").eq("job_id", id).order("seq"),
  ]);
  const rounds = (roundRows ?? []) as Round[];
  const myRounds = rounds.filter((r) => r.user_id === user.id);
  if (!job) notFound();
  const j = job as Job;
  const { data: co } = await supabase.from("companies").select("*").eq("name", j.company).maybeSingle();
  const company = co as Company | null;
  const s = score as Score | null;
  const all = (apps ?? []) as Application[];
  const mine = all.find((a) => a.user_id === user.id);
  const names = new Map((people ?? []).map((p) => [p.id, p.display_name as string]));
  const others = all.filter((a) => a.user_id !== user.id);
  const safeUrl = /^https:\/\//.test(j.url) ? j.url : undefined;
  const info = postingInfo(j);

  return (
    <>
      <div className="head">
        <div>
          <div className="sub" style={{ marginTop: 0, marginBottom: 6 }}>
            <Link href="/" className="link">공고</Link> / {j.company}
          </div>
          <h1>{j.title}</h1>
          <div className="sub">
            {j.company} · {j.location ?? REGION_LABEL[j.region]} · {j.category}
            {j.status === "closed" && " · 마감됨"}
          </div>
        </div>
        {safeUrl && (
          <a className="btn primary" href={safeUrl} target="_blank" rel="noopener noreferrer">
            공고 열기 ↗
          </a>
        )}
      </div>

      <div className="grid2">
        <div>
          <div className="card glance">
            <div className="glance-co">
              <b>{j.company}</b>
              {company?.one_liner && <span> · {company.one_liner}</span>}
              {(company?.industry || company?.size) && (
                <div className="dim" style={{ fontSize: 13, marginTop: 2 }}>{[company.industry, company.size].filter(Boolean).join(" · ")}</div>
              )}
            </div>
            {j.summary?.length ? (
              <ul className="glance-sum">
                {j.summary.map((x, i) => <li key={i}>{x}</li>)}
              </ul>
            ) : (
              null
            )}
            {company?.pay_estimate && (
              <div className="paybox">
                <span className="dim">신입 예상 연봉</span>
                <b>{company.pay_estimate}</b>
                <span className="dim" style={{ fontSize: 12 }}>
                  {company.pay_source}
                  {company.pay_url && /^https:\/\//.test(company.pay_url) && (
                    <> · <a className="link" href={company.pay_url} target="_blank" rel="noopener noreferrer">출처 보기</a></>
                  )}
                  {company.pay_checked && ` · ${company.pay_checked} 확인`}
                </span>
              </div>
            )}
            {(j.tags?.length > 0 || j.salary) && (
              <div className="tags" style={{ marginTop: 10 }}>
                {j.salary && <span className="chip strong" title="공고에 적힌 연봉">공고 연봉 {j.salary}</span>}
                {j.tags.map((t) => <span key={t} className="chip">{t}</span>)}
              </div>
            )}
          </div>
          {mine && mine.status !== "saved" && (
            <div className="card">
              <h2>
                전형 단계 <span className="dim" style={{ fontWeight: 400 }}>· 지금: {stageLabel(mine.status, myRounds)}</span>
              </h2>
              <RoundsEditor jobId={j.id} rounds={myRounds} />
            </div>
          )}
          {info.duties.length > 0 && (
            <div className="card">
              <h2>맡을 일</h2>
              <ul className="req">{info.duties.map((r, i) => <li key={i}>{r}</li>)}</ul>
            </div>
          )}
          <div className="card">
            <h2>자격요건</h2>
            {info.requirements.length ? (
              <ul className="req">{info.requirements.map((r, i) => <li key={i}>{r}</li>)}</ul>
            ) : (
              <p className="dim" style={{ margin: 0 }}>{info.fullText ? "공고 본문에서 자격요건 항목을 찾지 못했어요. 아래 본문을 보세요." : "공고 본문이 아직 수집되지 않았어요. 공고 열기로 원문을 보세요."}</p>
            )}
          </div>
          {info.preferred.length > 0 && (
            <div className="card">
              <h2>우대사항</h2>
              <ul className="req">{info.preferred.map((r, i) => <li key={i}>{r}</li>)}</ul>
            </div>
          )}
          {j.description && (
            <details className="card">
              <summary style={{ cursor: "pointer", fontWeight: 650 }}>공고 본문 전체 보기</summary>
              <div className="desc" style={{ marginTop: 10 }}>{j.description}</div>
            </details>
          )}
        </div>

        <aside>
          <div className="card">
            <h2>내 적합도</h2>
            {s ? (
              <>
                <div className="bigfit">{s.score}<span className="dim" style={{ fontSize: 16, fontWeight: 500 }}> / 100</span></div>
                <p style={{ margin: "10px 0 4px" }}>{s.reasons}</p>
                {s.gaps && <p className="dim" style={{ margin: 0 }}>보완할 점: {s.gaps}</p>}
                <p className="dim" style={{ margin: "8px 0 0", fontSize: 12 }}>
                  {s.scored_by === "claude" ? "Claude가 CV를 읽고 매긴 점수" : "키워드 기준 자동 점수"}
                </p>
              </>
            ) : (
              <p className="dim" style={{ margin: 0 }}>아직 점수가 없어요.</p>
            )}
          </div>

          <div className="card">
            <h2>내 지원</h2>
            <ApplicationForm jobId={j.id} status={mine?.status ?? "saved"} appliedAt={mine?.applied_at ?? ""} notes={mine?.notes ?? ""} />
          </div>

          <div className="card">
            <h2>정보</h2>
            <dl className="kv">
              <dt>마감</dt><dd><Deadline date={j.deadline} /> <span className="dim">{j.deadline ?? ""}</span></dd>
              {info.startInfo && <><dt>입사 시작일</dt><dd>{info.startInfo}</dd></>}
              <dt>지역</dt><dd>{REGION_LABEL[j.region]}</dd>
              <dt>출처</dt><dd>{sourceLabel(j.source)}</dd>
              <dt>등록</dt><dd className="num">{j.created_at.slice(0, 10)}</dd>
            </dl>
          </div>

          <div className="card">
            <h2>친구들</h2>
            {others.length ? (
              <dl className="kv">
                {others.map((a) => (
                  <div key={a.user_id} style={{ display: "contents" }}>
                    <dt>{names.get(a.user_id) ?? "?"}</dt>
                    <dd>
                      <StatusText status={a.status} label={stageLabel(a.status, rounds.filter((r) => r.user_id === a.user_id))} />{" "}
                      <span className="dim num">{a.applied_at ?? ""}</span>
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="dim" style={{ margin: 0 }}>아직 아무도 표시하지 않았어요.</p>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}
