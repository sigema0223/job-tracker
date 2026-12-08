"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signIn, type FormState } from "@/app/actions";

export default function LoginPage() {
  const [state, action, pending] = useActionState<FormState, FormData>(signIn, undefined);
  return (
    <main className="auth">
      <form action={action}>
        <h1>Job Tracker</h1>
        <p className="dim" style={{ margin: "0 0 8px" }}>초대받은 사람만 쓸 수 있어요.</p>
        <label className="f">이메일<input id="login-email" name="email" type="email" required autoComplete="email" /></label>
        <label className="f">비밀번호<input id="login-pw" name="password" type="password" required autoComplete="current-password" /></label>
        <button className="btn primary" disabled={pending} style={{ justifyContent: "center" }}>
          {pending ? "로그인 중…" : "로그인"}
        </button>
        {state?.error && <span className="err">{state.error}</span>}
        <span className="dim">초대 코드가 있나요? <Link className="link" href="/signup">가입하기</Link></span>
      </form>
    </main>
  );
}
