import { sourceLabel } from "@/lib/constants";
import type { PostingInfo } from "@/lib/extract";

/** The 공고 part of an opened row: what the posting itself says. Pure, so both the board and 지원 목록 use it. */
export default function PostingPanel({ p, notes }: { p: PostingInfo; notes?: string }) {
  const missing = <span className="dim">{p.fullText ? "공고에 없음" : "아직 수집 전"}</span>;
  const list = (xs: string[]) => (xs.length ? <ul className="summary">{xs.map((l, i) => <li key={i}>{l}</li>)}</ul> : missing);
  return (
    <section>
      <h3>공고</h3>
      <dl className="kv">
        <dt>입사 시작일</dt>
        <dd>{p.startInfo || missing}</dd>
        <dt>근무지</dt>
        <dd>{p.location || missing}</dd>
        <dt>마감일</dt>
        <dd>{p.deadline || <span className="dim">채용 시 마감이거나 공고에 없음</span>}</dd>
        <dt>출처</dt>
        <dd>{sourceLabel(p.source)}</dd>
        <dt>맡을 일</dt>
        <dd>{list(p.duties)}</dd>
        <dt>자격요건</dt>
        <dd>{list(p.requirements)}</dd>
        <dt>우대사항</dt>
        <dd>{list(p.preferred)}</dd>
        {notes ? (
          <>
            <dt>내 메모</dt>
            <dd>{notes}</dd>
          </>
        ) : null}
      </dl>
      {/^https:\/\//.test(p.url) && (
        <p className="small">
          <a href={p.url} target="_blank" rel="noopener noreferrer" className="link">공고 원문 ↗</a>
        </p>
      )}
    </section>
  );
}
