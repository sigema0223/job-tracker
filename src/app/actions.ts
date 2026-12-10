"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdmin, createClient, requireUser } from "@/lib/supabase/server";
import { STATUSES, today, type RoundKind, type RoundResult, type Status } from "@/lib/constants";
import { scoreJobs } from "@/lib/scoring";

export type FormState = { error?: string; ok?: string } | undefined;

/* ---------- auth ---------- */

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(form.get("email") ?? "").trim(),
    password: String(form.get("password") ?? ""),
  });
  if (error) return { error: "이메일 또는 비밀번호가 맞지 않아요." };
  redirect("/");
}

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const code = String(form.get("code") ?? "").trim();
  const codes = (process.env.INVITE_CODES ?? "").split(",").map((c) => c.trim()).filter(Boolean);
  if (!codes.length || !codes.includes(code)) return { error: "초대 코드가 맞지 않아요." };

  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const name = String(form.get("name") ?? "").trim();
  if (!name) return { error: "이름을 입력해주세요." };
  if (password.length < 8) return { error: "비밀번호는 8자 이상이어야 해요." };

  // Public sign-up is switched off in Supabase; accounts are created here, behind the invite code.
  const admin = createAdmin();
  const { error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: name },
  });
  if (error) return { error: error.message.includes("already") ? "이미 가입된 이메일이에요." : error.message };

  const supabase = await createClient();
  await supabase.auth.signInWithPassword({ email, password });
  redirect("/settings?welcome=1");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

/* ---------- applications ---------- */

type Db = Awaited<ReturnType<typeof requireUser>>["supabase"];

/** Upsert one application and log the change. */
async function writeApplication(
  db: Db,
  userId: string,
  jobId: string,
  status: Status,
  extra: { applied_at?: string | null; notes?: string } = {},
) {
  if (!STATUSES.some((s) => s.id === status)) throw new Error("bad status");
  const { data: prev } = await db
    .from("applications")
    .select("status,applied_at")
    .eq("user_id", userId)
    .eq("job_id", jobId)
    .maybeSingle();
  const applied_at =
    extra.applied_at !== undefined ? extra.applied_at : prev?.applied_at ?? (status !== "saved" ? today() : null);
  const row: Record<string, unknown> = {
    user_id: userId,
    job_id: jobId,
    status,
    applied_at,
    updated_at: new Date().toISOString(),
  };
  if (extra.notes !== undefined) row.notes = extra.notes;
  const { error } = await db.from("applications").upsert(row, { onConflict: "user_id,job_id" });
  if (error) return error.message;
  if (prev?.status !== status) {
    await db.from("application_events").insert({ user_id: userId, job_id: jobId, status });
  }
  return null;
}

export async function setStatus(jobId: string, status: Status | "") {
  const { supabase, user } = await requireUser();
  if (status === "") {
    await supabase.from("applications").delete().eq("user_id", user.id).eq("job_id", jobId);
  } else {
    await writeApplication(supabase, user.id, jobId, status);
  }
  revalidatePath("/", "layout");
}

export async function saveApplication(jobId: string, _: FormState, form: FormData): Promise<FormState> {
  const { supabase, user } = await requireUser();
  const err = await writeApplication(supabase, user.id, jobId, String(form.get("status") ?? "saved") as Status, {
    applied_at: String(form.get("applied_at") ?? "") || null,
    notes: String(form.get("notes") ?? ""),
  });
  if (err) return { error: err };
  revalidatePath("/", "layout");
  return { ok: "저장했어요." };
}

/** Interest list: a short note on why I'm thinking about this one. */
export async function saveNote(jobId: string, notes: string) {
  const { supabase, user } = await requireUser();
  await supabase
    .from("applications")
    .update({ notes: notes.slice(0, 2000), updated_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .eq("job_id", jobId);
  revalidatePath("/interest");
}

/** Add a posting by link straight into my interest list (status "saved"), staying on the page. */
export async function addInterest(_: FormState, form: FormData): Promise<FormState> {
  const { supabase, user } = await requireUser();
  const url = String(form.get("url") ?? "").trim();
  if (!/^https:\/\//.test(url)) return { error: "https:// 로 시작하는 공고 링크를 넣어주세요." };

  const { data: existing } = await supabase.from("jobs").select("id").eq("url", url).maybeSingle();
  let jobId = existing?.id as string | undefined;
  if (!jobId) {
    const title = String(form.get("title") ?? "").trim();
    const company = String(form.get("company") ?? "").trim();
    if (!title || !company) return { error: "처음 보는 링크예요. 회사와 직무명을 같이 넣어주세요." };
    const { data, error } = await supabase
      .from("jobs")
      .insert({
        url,
        source: "manual",
        company,
        title,
        region: String(form.get("region") || "Other"),
        category: String(form.get("category") || "Other"),
        deadline: String(form.get("deadline") ?? "") || null,
        added_by: user.id,
      })
      .select("id,title,description,requirements,category")
      .single();
    if (error) return { error: error.message };
    jobId = data.id;
    const admin = createAdmin();
    const { data: profiles } = await admin.from("profiles").select("id,keywords");
    await scoreJobs(admin, [data], profiles ?? []);
  }

  const { data: app } = await supabase
    .from("applications")
    .select("status")
    .eq("user_id", user.id)
    .eq("job_id", jobId!)
    .maybeSingle();
  if (app && app.status !== "saved") return { error: "이미 지원 목록에 있는 공고예요." };
  const notes = String(form.get("notes") ?? "").trim();
  const err = await writeApplication(supabase, user.id, jobId!, "saved", notes ? { notes } : {});
  if (err) return { error: err };
  revalidatePath("/", "layout");
  return { ok: existing ? "이미 있던 공고라 관심에 추가했어요." : "관심에 추가했어요." };
}

/* ---------- jobs ---------- */

export async function addJob(_: FormState, form: FormData): Promise<FormState> {
  const { supabase, user } = await requireUser();
  const url = String(form.get("url") ?? "").trim();
  if (!/^https:\/\//.test(url)) return { error: "https:// 로 시작하는 공고 링크를 넣어주세요." };
  const title = String(form.get("title") ?? "").trim();
  const company = String(form.get("company") ?? "").trim();
  if (!title || !company) return { error: "회사와 직무명은 꼭 필요해요." };

  const requirements = String(form.get("requirements") ?? "")
    .split("\n")
    .map((s) => s.replace(/^[-•*]\s*/, "").trim())
    .filter(Boolean);
  const row = {
    url,
    source: String(form.get("source") || "manual"),
    company,
    title,
    location: String(form.get("location") ?? "").trim() || null,
    region: String(form.get("region") || "Other"),
    category: String(form.get("category") || "Other"),
    description: String(form.get("description") ?? "").trim() || null,
    requirements,
    deadline: String(form.get("deadline") ?? "") || null,
    added_by: user.id,
  };

  const { data: existing } = await supabase.from("jobs").select("id").eq("url", url).maybeSingle();
  let jobId = existing?.id as string | undefined;
  if (!jobId) {
    const { data, error } = await supabase.from("jobs").insert(row).select("id,title,description,requirements,category").single();
    if (error) return { error: error.message };
    jobId = data.id;
    // score for every member (admin: other people's score rows)
    const admin = createAdmin();
    const { data: profiles } = await admin.from("profiles").select("id,keywords");
    await scoreJobs(admin, [data], profiles ?? []);
  }
  if (form.get("track")) await setStatus(jobId!, (String(form.get("status") || "saved") as Status));
  revalidatePath("/", "layout");
  redirect(`/jobs/${jobId}`);
}

/* ---------- settings ---------- */

export async function saveSettings(_: FormState, form: FormData): Promise<FormState> {
  const { supabase, user } = await requireUser();
  const keywords = String(form.get("keywords") ?? "")
    .split(/[,\n]/)
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);
  const { error } = await createAdmin()
    .from("profiles")
    .update({
      display_name: String(form.get("display_name") ?? "").trim() || "me",
      cv_text: String(form.get("cv_text") ?? ""),
      keywords,
    })
    .eq("id", user.id);
  if (error) return { error: error.message };

  // re-score my heuristic scores with the new keywords
  const { data: jobs } = await supabase.from("jobs").select("id,title,description,requirements,category").eq("status", "open");
  const n = await scoreJobs(supabase, jobs ?? [], [{ id: user.id, keywords }]);
  revalidatePath("/", "layout");
  return { ok: `저장했어요. 공고 ${n}개 적합도를 다시 계산했어요.` };
}

/* ---------- rounds (each company's own steps) ---------- */

export async function addRound(jobId: string, _: FormState, form: FormData): Promise<FormState> {
  const { supabase, user } = await requireUser();
  const name = String(form.get("name") ?? "").trim();
  if (!name) return { error: "단계 이름을 넣어주세요." };
  const kind = String(form.get("kind") || "interview") as RoundKind;
  const result = String(form.get("result") || "pending") as RoundResult;
  const { data: last } = await supabase
    .from("application_rounds")
    .select("seq")
    .eq("user_id", user.id)
    .eq("job_id", jobId)
    .order("seq", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { error } = await supabase.from("application_rounds").insert({
    user_id: user.id,
    job_id: jobId,
    seq: (last?.seq ?? 0) + 1,
    kind: ["test", "interview", "other"].includes(kind) ? kind : "other",
    name: name.slice(0, 80),
    date: String(form.get("date") ?? "") || null,
    result: ["pending", "passed", "failed"].includes(result) ? result : "pending",
  });
  if (error) return { error: error.message };
  await syncStatusFromRounds(supabase, user.id, jobId);
  revalidatePath("/", "layout");
  return { ok: "추가했어요." };
}

export async function setRoundResult(roundId: string, jobId: string, result: RoundResult) {
  const { supabase, user } = await requireUser();
  await supabase.from("application_rounds").update({ result }).eq("id", roundId).eq("user_id", user.id);
  await syncStatusFromRounds(supabase, user.id, jobId);
  revalidatePath("/", "layout");
}

export async function deleteRound(roundId: string, jobId: string) {
  const { supabase, user } = await requireUser();
  await supabase.from("application_rounds").delete().eq("id", roundId).eq("user_id", user.id);
  await syncStatusFromRounds(supabase, user.id, jobId);
  revalidatePath("/", "layout");
}

/** A failed round means rejected; any round means past 서류. Offer/withdrawn are left alone. */
async function syncStatusFromRounds(db: Db, userId: string, jobId: string) {
  const [{ data: app }, { data: rounds }] = await Promise.all([
    db.from("applications").select("status").eq("user_id", userId).eq("job_id", jobId).maybeSingle(),
    db.from("application_rounds").select("result").eq("user_id", userId).eq("job_id", jobId),
  ]);
  const current = (app?.status ?? "saved") as Status;
  if (current === "offer" || current === "withdrawn") return;
  let next: Status = current;
  if ((rounds ?? []).some((r) => r.result === "failed")) next = "rejected";
  else if ((rounds ?? []).length) next = "in_progress";
  else if (current === "in_progress" || current === "rejected") next = "applied";
  if (next !== current || !app) await writeApplication(db, userId, jobId, next);
}
