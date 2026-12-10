"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import {
  addWatchCompany,
  alertToInterest,
  dismissAlert,
  markAlertsRead,
  removeWatchCompany,
  saveWatchNote,
  type FormState,
} from "@/app/actions";

/* ---------- 관심 기업 ---------- */

export function WatchForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(addWatchCompany, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="card interest-add">
      <div className="row">
        <label className="f">회사<input id="w-name" name="name" required placeholder="예: 루닛" /></label>
        <label className="f">
          채용 페이지 <small>공식 홈페이지 채용 메뉴</small>
          <input id="w-url" name="careers_url" type="url" placeholder="https://" />
        </label>
        <label className="f">
          지역
          <select id="w-region" name="region" defaultValue="KR">
            <option value="KR">한국</option>
            <option value="UK">영국</option>
            <option value="Other">기타</option>
          </select>
        </label>
      </div>
      <label className="f">
        메모 <small>어떤 직무가 열리면 지원할지</small>
        <input id="w-notes" name="notes" placeholder="예: 의료영상 AI 신입·석사 공고 나오면 바로 지원" />
      </label>
      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
        <button className="btn primary" disabled={pending}>{pending ? "추가 중…" : "관심 기업에 추가"}</button>
        {state?.ok && <span className="ok">{state.ok}</span>}
        {state?.error && <span className="err">{state.error}</span>}
      </div>
    </form>
  );
}

export function WatchNote({ id, value }: { id: string; value: string }) {
  const [v, setV] = useState(value);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  return (
    <div className="note">
      <textarea
        rows={1}
        value={v}
        placeholder="메모"
        aria-label="메모"
        onChange={(e) => {
          setV(e.target.value);
          setSaved(false);
        }}
        onBlur={() => {
          if (v === value) return;
          start(async () => {
            await saveWatchNote(id, v);
            setSaved(true);
          });
        }}
      />
      <span className="dim note-st">{pending ? "저장 중…" : saved ? "저장됨" : ""}</span>
    </div>
  );
}

export function WatchRemove({ id, name }: { id: string; name: string }) {
  const [pending, start] = useTransition();
  return (
    <button className="btn" disabled={pending} aria-label={`${name} 관심 기업에서 빼기`} onClick={() => start(() => removeWatchCompany(id))}>
      빼기
    </button>
  );
}

/* ---------- 알림 ---------- */

export function MarkAllRead() {
  const [pending, start] = useTransition();
  return (
    <button className="btn" disabled={pending} onClick={() => start(() => markAlertsRead())}>
      {pending ? "처리 중…" : "모두 읽음"}
    </button>
  );
}

export function AlertActions({ id }: { id: number }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<FormState>(undefined);
  return (
    <div className="interest-actions" style={{ alignItems: "center" }}>
      {msg?.ok && <span className="ok">{msg.ok}</span>}
      {msg?.error && <span className="err">{msg.error}</span>}
      <button
        className="btn primary"
        disabled={pending || !!msg?.ok}
        onClick={() =>
          start(async () => {
            setMsg(await alertToInterest(id));
          })
        }
      >
        관심에 추가
      </button>
      <button className="btn" disabled={pending} onClick={() => start(() => dismissAlert(id))}>
        지우기
      </button>
    </div>
  );
}
