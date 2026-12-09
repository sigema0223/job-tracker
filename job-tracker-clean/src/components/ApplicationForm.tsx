"use client";

import { useActionState } from "react";
import { saveApplication, type FormState } from "@/app/actions";
import { STATUSES } from "@/lib/constants";

export default function ApplicationForm(props: { jobId: string; status: string; appliedAt: string; notes: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveApplication.bind(null, props.jobId), undefined);
  return (
    <form action={action} className="form" style={{ gap: 10 }}>
      <label className="f">
        상태
        <select id="app-status" name="status" defaultValue={props.status}>
          {STATUSES.map((s) => (
            <option key={s.id} value={s.id}>{s.label}</option>
          ))}
        </select>
      </label>
      <label className="f">
        지원일
        <input id="app-date" type="date" name="applied_at" defaultValue={props.appliedAt} />
      </label>
      <label className="f">
        메모
        <textarea id="app-notes" name="notes" rows={5} defaultValue={props.notes} placeholder="리크루터, 코테 일정, 면접 질문, 레퍼럴 등" />
      </label>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <button className="btn primary" disabled={pending}>{pending ? "저장 중…" : "저장"}</button>
        {state?.ok && <span className="ok">{state.ok}</span>}
        {state?.error && <span className="err">{state.error}</span>}
      </div>
    </form>
  );
}
