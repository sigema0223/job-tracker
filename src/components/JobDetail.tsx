import { sourceLabel } from "@/lib/constants";

type Co = Record<string, unknown> | undefined;
type J = Record<string, unknown>;

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : "");

/** Company and posting details shown when a 지원 목록 row is opened. */
export default function JobDetail({ job, company, notes }: { job: J; company: Co; notes: string }) {
  const c = company ?? {};
  const summary = Array.isArray(job.summary) ? (job.summary as string[]) : [];
  const reqs = Array.isArray(job.requirements) ? (job.requirements as string[]) : [];
  const payUrl = str(c.pay_url);
  const hasProfile = !!(str(c.business) || str(c.overview) || str(c.listing));
  const Row = ({ k, v }: { k: string; v: React.ReactNode }) => (
    <>
      <dt>{k}</dt>
      <dd>{v || <span className="dim">아직 수집 전</span>}</dd>
    </>
  );
  return (
    <div className="jdetail">
      <section>
        <h3>회사</h3>
        <dl className="kv">
          <Row k="한 줄 소개" v={str(c.one_liner)} />
          <Row k="회사 사업" v={str(c.business)} />
          <Row k="형태" v={str(c.listing)} />
          <Row k="업종·규모" v={[str(c.industry), str(c.size)].filter(Boolean).join(" · ")} />
          <Row k="본사" v={str(c.hq)} />
          <Row
            k="예상 연봉"
            v={
              str(c.pay_estimate) ? (
                <>
                  {str(c.pay_estimate)}
                  {str(c.pay_source) && <span className="dim"> · {str(c.pay_source)}</span>}
                  {payUrl && (
                    <>
                      {" "}
                      <a href={payUrl} target="_blank" rel="noopener noreferrer" className="link">근거 ↗</a>
                    </>
                  )}
                </>
              ) : (
                ""
              )
            }
          />
          <Row k="기업 현황" v={str(c.overview)} />
        </dl>
        {hasProfile && str(c.profile_sources) && (
          <p className="dim small">출처: {str(c.profile_sources)}{str(c.profile_checked) ? ` (${str(c.profile_checked)} 확인)` : ""}</p>
        )}
      </section>
      <section>
        <h3>공고</h3>
        <dl className="kv">
          <Row k="입사 시작일" v={str(job.start_info)} />
          <Row k="근무지" v={str(job.location)} />
          <Row k="마감일" v={str(job.deadline)} />
          <Row k="출처" v={sourceLabel(str(job.source))} />
          <Row
            k="맡을 일"
            v={summary.length ? <ul className="summary">{summary.map((l) => <li key={l}>{l}</li>)}</ul> : str(job.description).slice(0, 280)}
          />
          <Row k="요구사항" v={reqs.length ? <ul className="summary">{reqs.slice(0, 8).map((l) => <li key={l}>{l}</li>)}</ul> : ""} />
          {notes && <Row k="내 메모" v={notes} />}
        </dl>
        <p className="small">
          <a href={str(job.url)} target="_blank" rel="noopener noreferrer" className="link">공고 원문 ↗</a>
        </p>
      </section>
    </div>
  );
}
