import { postingInfo } from "@/lib/extract";
import PostingPanel from "./PostingPanel";

type Co = Record<string, unknown> | undefined;
type J = Record<string, unknown>;

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : "");

/** Company and posting details shown when a 지원 목록 row is opened. */
export default function JobDetail({ job, company, notes }: { job: J; company: Co; notes: string }) {
  const c = company ?? {};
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
      <PostingPanel p={postingInfo(job)} notes={notes} />
    </div>
  );
}
