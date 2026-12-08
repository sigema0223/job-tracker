"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signUp, type FormState } from "@/app/actions";

export default function SignupPage() {
  const [state, action, pending] = useActionState<FormState, FormData>(signUp, undefined);
  return (
    <main className="auth">
      <form action={action}>
        <h1>가입</h1>
        <p className="dim" style={{ margin: "0 0 8px" }}>받은 초대 코드를 넣어주세요.</p>
        <label className="f">초대 코드<input id="su-code" name="code" required autoComplete="off" /></label>
        <label className="f">이름<input id="su-name" name="name" required placeholder="비교 화면에 보일 이름" /></label>
        <label className="f">이메일<input id="su-email" name="email" type="email" required autoComplete="email" /></label>
        <label className="f">비밀번호<input id="su-pw" name="password" type="password" required minLength={8} autoComplete="new-password" /></label>
        <button className="btn primary" disabled={pending} style={{ justifyContent: "center" }}>
          {pending ? "가입 중…" : "가입"}
        </button>
        {state?.error && <span className="err">{state.error}</span>}
        <span className="dim">이미 계정이 있나요? <Link className="link" href="/login">로그인</Link></span>
      </form>
    </main>
  );
}
