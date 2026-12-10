"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { addInterest, saveNote, setStatus, type FormState } from "@/app/actions";
import { CATEGORIES, type Status } from "@/lib/constants";

/** Heart on the jobs board: empty = not tracked, filled = 관심. Other statuses show nothing to toggle. */
export function HeartButton({ jobId, status }: { jobId: string; status: Status | "" }) {
  const [on, setOn] = useState(status === "saved");
  const [pending, start] = useTransition();
  useEffect(() => setOn(status === "saved"), [status]);
  // applied and later: the row is tinted instead (see .mine in globals.css)
  if (status && status !== "saved") return null;
  return (
    <button
      type="button"
      className={`heart ${on ? "on" : ""}`}
      aria-pressed={on}
      aria-label={on ? "관심 해제" : "관심에 추가"}
      title={on ? "관심 해제" : "관심에 추가"}
      disabled={pending}
      onClick={() => {
        const next = !on;
        setOn(next);
        start(() => setStatus(jobId, next ? "saved" : ""));
      }}
    >
      {on ? "♥" : "♡"}
    </button>
  );
}

/** Paste a link (plus company/title if it's new) to add it to the interest list. */
export function InterestForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(addInterest, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="card interest-add">
      <div className="row">
        <label className="f" style={{ gridColumn: "1 / -1" }}>
          공고 링크
          <input id="int-url" name="url" type="url" required placeholder="https://" />
        </label>
      </div>
      <div className="row">
        <label className="f">회사 <small>새 공고일 때만</small><input id="int-company" name="company" /></label>
        <label className="f">직무명 <small>새 공고일 때만</small><input id="int-title" name="title" /></label>
        <label className="f">
          지역
          <select id="int-region" name="region" defaultValue="KR">
            <option value="KR">한국</option>
            <option value="UK">영국</option>
            <option value="Other">기타</option>
          </select>
        </label>
        <label className="f">
          직군
          <select id="int-cat" name="category" defaultValue="ML">
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className="f">마감일<input id="int-deadline" name="deadline" type="date" /></label>
      </div>
      <label className="f">
        메모 <small>왜 고민 중인지, 걸리는 점</small>
        <input id="int-notes" name="notes" placeholder="예: 3D 비전 팀이라 좋은데 경력 2년 요구" />
      </label>
      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
        <button className="btn primary" disabled={pending}>{pending ? "추가 중…" : "관심에 추가"}</button>
        {state?.ok && <span className="ok">{state.ok}</span>}
        {state?.error && <span className="err">{state.error}</span>}
      </div>
    </form>
  );
}

/** Inline memo on an interest card; saves when you leave the box. */
export function NoteBox({ jobId, value }: { jobId: string; value: string }) {
  const [v, setV] = useState(value);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  return (
    <div className="note">
      <textarea
        rows={2}
        value={v}
        placeholder="메모: 지원할지 고민되는 이유"
        aria-label="메모"
        onChange={(e) => {
          setV(e.target.value);
          setSaved(false);
        }}
        onBlur={() => {
          if (v === value) return;
          start(async () => {
            await saveNote(jobId, v);
            setSaved(true);
          });
        }}
      />
      <span className="dim note-st">{pending ? "저장 중…" : saved ? "저장됨" : ""}</span>
    </div>
  );
}

/** Decide: move to 지원함, or drop it. */
export function InterestActions({ jobId }: { jobId: string }) {
  const [pending, start] = useTransition();
  return (
    <div className="interest-actions">
      <button className="btn primary" disabled={pending} onClick={() => start(() => setStatus(jobId, "applied"))}>
        지원함으로
      </button>
      <button className="btn" disabled={pending} onClick={() => start(() => setStatus(jobId, ""))}>
        관심 해제
      </button>
    </div>
  );
}
