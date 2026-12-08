"use client";

import { useActionState } from "react";
import { saveSettings, type FormState } from "@/app/actions";

export default function SettingsForm({ name, keywords, cv }: { name: string; keywords: string; cv: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveSettings, undefined);
  return (
    <form action={action} className="form">
      <label className="f">
        이름 <small>비교 화면과 Claude 점수에 쓰여요</small>
        <input id="set-name" name="display_name" defaultValue={name} required />
      </label>
      <label className="f">
        키워드 <small>쉼표로 구분. 공고에 많이 겹칠수록 적합도가 올라가요</small>
        <textarea id="set-kw" name="keywords" rows={4} defaultValue={keywords} />
      </label>
      <label className="f">
        CV 텍스트 <small>매일 수집 작업에서 Claude가 이걸 읽고 공고별 점수와 근거를 매겨요</small>
        <textarea id="set-cv" name="cv_text" rows={16} defaultValue={cv} placeholder="CV 내용을 붙여넣으세요" />
      </label>
      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
        <button className="btn primary" disabled={pending}>{pending ? "저장 중…" : "저장"}</button>
        {state?.ok && <span className="ok">{state.ok}</span>}
        {state?.error && <span className="err">{state.error}</span>}
      </div>
    </form>
  );
}
