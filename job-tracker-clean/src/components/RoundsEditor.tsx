"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { addRound, deleteRound, setRoundResult, type FormState } from "@/app/actions";
import { RESULT_LABEL, ROUND_KINDS, ROUND_PRESETS, type Round, type RoundResult } from "@/lib/constants";

export default function RoundsEditor({ jobId, rounds }: { jobId: string; rounds: Round[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addRound.bind(null, jobId), undefined);
  const [kind, setKind] = useState("interview");
  const formRef = useRef<HTMLFormElement>(null);

  return (
    <div>
      {rounds.length ? (
        <ol className="rounds">
          {rounds.map((r, i) => (
            <RoundRow key={r.id} r={r} n={i + 1} jobId={jobId} />
          ))}
        </ol>
      ) : (
        <p className="dim" style={{ margin: "0 0 12px" }}>
          서류 결과를 기다리는 중이에요. 테스트나 면접 연락이 오면 아래에 단계를 추가하세요.
        </p>
      )}

      <form
        ref={formRef}
        action={async (fd) => {
          await action(fd);
          formRef.current?.reset();
        }}
        className="addround"
      >
        <input
          id={`round-name-${jobId}`}
          name="name"
          list="round-presets"
          placeholder="단계 이름 (예: HackerRank, Superday, 임원 면접)"
          required
          onChange={(e) => {
            const p = ROUND_PRESETS.find((x) => x.name === e.target.value);
            if (p) setKind(p.kind);
          }}
        />
        <datalist id="round-presets">
          {ROUND_PRESETS.map((p) => (
            <option key={p.name} value={p.name} />
          ))}
        </datalist>
        <select id={`round-kind-${jobId}`} name="kind" value={kind} onChange={(e) => setKind(e.target.value)} aria-label="종류">
          {ROUND_KINDS.map((k) => (
            <option key={k.id} value={k.id}>{k.label}</option>
          ))}
        </select>
        <input id={`round-date-${jobId}`} name="date" type="date" aria-label="날짜" />
        <select id={`round-result-${jobId}`} name="result" defaultValue="pending" aria-label="결과">
          <option value="pending">대기</option>
          <option value="passed">통과</option>
          <option value="failed">탈락</option>
        </select>
        <button className="btn" disabled={pending}>{pending ? "추가 중…" : "단계 추가"}</button>
      </form>
      {state?.error && <p className="err" style={{ margin: "8px 0 0" }}>{state.error}</p>}
    </div>
  );
}

function RoundRow({ r, n, jobId }: { r: Round; n: number; jobId: string }) {
  const [busy, start] = useTransition();
  const kind = ROUND_KINDS.find((k) => k.id === r.kind)?.label ?? r.kind;
  return (
    <li className={`round res-${r.result}`}>
      <span className="round-n num">{n}</span>
      <span className="round-main">
        <b>{r.name}</b>
        <span className="dim"> · {kind}{r.date ? ` · ${r.date}` : ""}</span>
      </span>
      <select
        className="stsel"
        value={r.result}
        disabled={busy}
        aria-label={`${r.name} 결과`}
        onChange={(e) => start(() => setRoundResult(r.id, jobId, e.target.value as RoundResult))}
      >
        {(Object.keys(RESULT_LABEL) as RoundResult[]).map((k) => (
          <option key={k} value={k}>{RESULT_LABEL[k]}</option>
        ))}
      </select>
      <button
        className="btn"
        style={{ padding: "4px 8px" }}
        disabled={busy}
        aria-label={`${r.name} 삭제`}
        onClick={() => start(() => deleteRound(r.id, jobId))}
      >
        ×
      </button>
    </li>
  );
}
