"use client";

import { useActionState } from "react";
import { addJob, type FormState } from "@/app/actions";
import { CATEGORIES, SOURCES, STATUSES, sourceLabel } from "@/lib/constants";

export default function AddPage() {
  const [state, action, pending] = useActionState<FormState, FormData>(addJob, undefined);
  return (
    <>
      <div className="head">
        <div>
          <h1>공고 추가</h1>
          <div className="sub">자동 수집에 안 잡힌 공고를 직접 넣어요. 링크가 이미 있으면 그 공고로 이동해요.</div>
        </div>
      </div>
      <form action={action} className="form">
        <label className="f">
          공고 링크
          <input id="add-url" name="url" type="url" required placeholder="https://" />
        </label>
        <div className="row">
          <label className="f">회사<input id="add-company" name="company" required /></label>
          <label className="f">직무명<input id="add-title" name="title" required /></label>
        </div>
        <div className="row">
          <label className="f">근무지<input id="add-loc" name="location" placeholder="London / 서울" /></label>
          <label className="f">
            지역
            <select id="add-region" name="region" defaultValue="UK">
              <option value="UK">영국</option>
              <option value="KR">한국</option>
              <option value="Other">기타</option>
            </select>
          </label>
          <label className="f">
            직군
            <select id="add-cat" name="category" defaultValue="SWE">
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
        </div>
        <div className="row">
          <label className="f">마감일<input id="add-deadline" name="deadline" type="date" /></label>
          <label className="f">
            출처
            <select id="add-source" name="source" defaultValue="manual">
              {SOURCES.map((s) => <option key={s} value={s}>{sourceLabel(s)}</option>)}
            </select>
          </label>
          <label className="f">
            내 상태
            <select id="add-status" name="status" defaultValue="saved">
              {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </label>
        </div>
        <label className="f">
          요구사항 <small>한 줄에 하나씩</small>
          <textarea id="add-req" name="requirements" rows={5} placeholder={"BSc/MSc in Computer Science\nPython, PyTorch\n…"} />
        </label>
        <label className="f">
          공고 본문 <small>붙여넣으면 적합도 계산에 쓰여요</small>
          <textarea id="add-desc" name="description" rows={8} />
        </label>
        <input type="hidden" name="track" value="1" />
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <button className="btn primary" disabled={pending}>{pending ? "추가 중…" : "추가"}</button>
          {state?.error && <span className="err">{state.error}</span>}
        </div>
      </form>
    </>
  );
}
