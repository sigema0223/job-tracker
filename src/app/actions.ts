"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdmin, createClient, requireUser } from "@/lib/supabase/server";
import { postingInfo, type PostingInfo } from "@/lib/extract";
import { AUTO_ROUNDS, STAGES, STATUSES, today, type RoundKind, type RoundResult, type Stage, type Status } from "@/lib/constants";
import { scoreJobs } from "@/lib/scoring";
import { logActivity } from "@/lib/activity";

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
    const was = prev?.status ?? "saved";
    if (status === "applied" && was === "saved") await logActivity(userId, jobId, "applied");
    if (status === "offer") await logActivity(userId, jobId, "offer");
    if (status === "rejected") await logActivity(userId, jobId, "rejected");
  }
  return null;
}

/** One posting's details for the ▾ panel on the 공고 tab (read on demand, so the board stays light). */
export async function getPostingInfo(jobId: string): Promise<PostingInfo | null> {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("jobs").select("*").eq("id", jobId).maybeSingle();
  return data ? postingInfo(data) : null;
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

/* ---------- watched companies (관심 기업) ---------- */

export async function addWatchCompany(_: FormState, form: FormData): Promise<FormState> {
  const { supabase, user } = await requireUser();
  const name = String(form.get("name") ?? "").trim().slice(0, 80);
  if (!name) return { error: "회사 이름을 넣어주세요." };
  const careers = String(form.get("careers_url") ?? "").trim();
  if (careers && !/^https:\/\//.test(careers)) return { error: "채용 페이지 링크는 https:// 로 시작해야 해요." };
  const region = String(form.get("region") || "KR");
  const { error } = await supabase.from("watch_companies").insert({
    user_id: user.id,
    name,
    careers_url: careers || null,
    region: ["UK", "KR", "Other"].includes(region) ? region : "Other",
    notes: String(form.get("notes") ?? "").trim().slice(0, 1000),
  });
  if (error) {
    if (error.code === "23505") return { error: "이미 관심 기업에 있어요." };
    if (error.code === "42P01" || /does not exist|schema cache/.test(error.message)) return { error: NEEDS_004 };
    return { error: error.message };
  }
  revalidatePath("/interest");
  return { ok: `${name}을(를) 관심 기업에 추가했어요.` };
}

export async function removeWatchCompany(id: string) {
  const { supabase, user } = await requireUser();
  await supabase.from("watch_companies").delete().eq("id", id).eq("user_id", user.id);
  revalidatePath("/interest");
}

export async function saveWatchNote(id: string, notes: string) {
  const { supabase, user } = await requireUser();
  await supabase.from("watch_companies").update({ notes: notes.slice(0, 1000) }).eq("id", id).eq("user_id", user.id);
  revalidatePath("/interest");
}

/* ---------- alerts (알림) ---------- */

export async function markAlertsRead() {
  const { supabase, user } = await requireUser();
  await supabase.from("alerts").update({ read_at: new Date().toISOString() }).eq("user_id", user.id).is("read_at", null);
  revalidatePath("/", "layout");
}

export async function dismissAlert(id: number) {
  const { supabase, user } = await requireUser();
  await supabase.from("alerts").delete().eq("id", id).eq("user_id", user.id);
  revalidatePath("/", "layout");
}

/** Turn an alert into a posting in my interest list. */
export async function alertToInterest(id: number): Promise<FormState> {
  const { supabase, user } = await requireUser();
  const { data: a } = await supabase.from("alerts").select("*").eq("id", id).eq("user_id", user.id).maybeSingle();
  if (!a) return { error: "알림을 찾지 못했어요." };
  const form = new FormData();
  form.set("url", a.url);
  form.set("company", a.company);
  form.set("title", a.title);
  form.set("region", a.region ?? "Other");
  const res = await addInterest(undefined, form);
  if (!res?.error) await supabase.from("alerts").update({ read_at: new Date().toISOString() }).eq("id", id);
  revalidatePath("/", "layout");
  return res;
}

const NEEDS_004 = "DB에 관심 기업 테이블이 아직 없어요. Supabase SQL Editor에서 supabase/migrations/004_watch_alerts.sql을 실행해 주세요.";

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
  const cleanKind = ["test", "interview", "other"].includes(kind) ? kind : "other";
  const cleanResult = ["pending", "passed", "failed"].includes(result) ? result : "pending";
  const { error } = await supabase.from("application_rounds").insert({
    user_id: user.id,
    job_id: jobId,
    seq: (last?.seq ?? 0) + 1,
    kind: cleanKind,
    name: name.slice(0, 80),
    date: String(form.get("date") ?? "") || null,
    result: cleanResult,
    result_at: cleanResult === "pending" ? null : new Date().toISOString(),
  });
  if (error) return { error: error.message };
  if (!last) await logActivity(user.id, jobId, "invited", name);
  else if (cleanKind === "interview") await logActivity(user.id, jobId, "interview", name);
  if (cleanResult === "passed") await logActivity(user.id, jobId, "passed", name);
  await syncStatusFromRounds(supabase, user.id, jobId);
  revalidatePath("/", "layout");
  return { ok: "추가했어요." };
}

export async function setRoundResult(roundId: string, jobId: string, result: RoundResult) {
  const { supabase, user } = await requireUser();
  if (!["pending", "passed", "failed"].includes(result)) return;
  const { data: prev } = await supabase.from("application_rounds").select("result,name").eq("id", roundId).eq("user_id", user.id).maybeSingle();
  if (!prev) return;
  await supabase
    .from("application_rounds")
    .update({ result, result_at: result === "pending" ? null : new Date().toISOString() })
    .eq("id", roundId)
    .eq("user_id", user.id);
  if (result === "passed" && prev.result !== "passed") await logActivity(user.id, jobId, "passed", prev.name);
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

/**
 * One pick on the stage list (board, 지원 목록): 지원함 / 서류 통과 / n차 면접 / 최종 면접 / 오퍼 / 불합격 / 철회.
 * Interview stages fill the rounds behind them (earlier ones passed, the picked one pending), so
 * 불합격 afterwards records where it happened ("2차 면접 탈락"). Picking an earlier stage removes only the
 * rounds this list wrote (AUTO_ROUNDS); rounds typed on the posting page stay.
 */
export async function setStage(jobId: string, stage: Stage | "") {
  const { supabase, user } = await requireUser();
  if (stage !== "" && !STAGES.some((s) => s.id === stage)) return;
  if (stage === "" || stage === "saved" || stage === "offer" || stage === "withdrawn") {
    if (stage === "") await supabase.from("applications").delete().eq("user_id", user.id).eq("job_id", jobId);
    else await writeApplication(supabase, user.id, jobId, stage);
    revalidatePath("/", "layout");
    return;
  }

  const { data } = await supabase
    .from("application_rounds")
    .select("id,seq,kind,name,result")
    .eq("user_id", user.id)
    .eq("job_id", jobId)
    .order("seq");
  let rounds = data ?? [];
  const now = new Date().toISOString();
  const setResult = (id: string, result: RoundResult) =>
    supabase.from("application_rounds").update({ result, result_at: result === "pending" ? null : now }).eq("id", id).eq("user_id", user.id);
  const removeAuto = async (keep: (r: (typeof rounds)[number]) => boolean) => {
    const gone = rounds.filter((r) => AUTO_ROUNDS.includes(r.name) && !keep(r));
    if (gone.length) await supabase.from("application_rounds").delete().in("id", gone.map((r) => r.id)).eq("user_id", user.id);
    rounds = rounds.filter((r) => !gone.includes(r));
  };
  let seq = rounds.at(-1)?.seq ?? 0;
  const add = async (name: string, kind: RoundKind, result: RoundResult) => {
    await supabase.from("application_rounds").insert({
      user_id: user.id, job_id: jobId, seq: ++seq, kind, name, result, result_at: result === "pending" ? null : now,
    });
  };

  if (stage === "rejected") {
    // the step in progress failed; with nothing in progress it is 서류 탈락 or "<last step> 후 탈락"
    const pending = rounds.filter((r) => r.result === "pending").at(-1);
    if (pending) await setResult(pending.id, "failed");
    await writeApplication(supabase, user.id, jobId, "rejected");
    revalidatePath("/", "layout");
    return;
  }

  // any failed round is undone first: picking a stage means still in it
  for (const r of rounds.filter((x) => x.result === "failed")) await setResult(r.id, "pending");

  if (stage === "applied") {
    await removeAuto(() => false);
    await syncStatusFromRounds(supabase, user.id, jobId);
    if (!rounds.length) await writeApplication(supabase, user.id, jobId, "applied");
    revalidatePath("/", "layout");
    return;
  }

  const target = stage === "doc" ? 0 : stage === "iv1" ? 1 : stage === "iv2" ? 2 : stage === "iv3" ? 3 : -1; // -1 = 최종
  // drop auto interview rounds past the target (and 최종 unless it is the target)
  let n = 0;
  await removeAuto((r) => {
    if (r.kind !== "interview") return true;
    if (r.name === "최종 면접") return target === -1;
    return target === -1 || ++n <= target;
  });
  const ivs = rounds.filter((r) => r.kind === "interview" && r.name !== "최종 면접");
  const wasEmpty = rounds.length === 0;
  // everything before the picked step is passed
  const passBefore = async (keepPendingId?: string) => {
    for (const r of rounds) if (r.id !== keepPendingId && r.result !== "passed") await setResult(r.id, "passed");
  };
  if (target === 0) {
    await passBefore();
    if (!rounds.length) await add("서류 통과", "other", "passed");
  } else if (target > 0) {
    const missing = target - ivs.length;
    if (missing > 0) {
      await passBefore();
      for (let i = ivs.length + 1; i <= target; i++) await add(`${i}차 면접`, "interview", i === target ? "pending" : "passed");
    } else {
      const cur = ivs[target - 1];
      await passBefore(cur.id);
      await setResult(cur.id, "pending");
      for (const r of rounds.filter((x) => x.seq > cur.seq)) await setResult(r.id, "pending");
    }
    await logActivity(user.id, jobId, wasEmpty ? "invited" : "interview", `${target}차 면접`);
  } else {
    const fin = rounds.find((r) => r.name === "최종 면접");
    await passBefore(fin?.id);
    if (fin) await setResult(fin.id, "pending");
    else await add("최종 면접", "interview", "pending");
    await logActivity(user.id, jobId, wasEmpty ? "invited" : "interview", "최종 면접");
  }
  await syncStatusFromRounds(supabase, user.id, jobId);
  revalidatePath("/", "layout");
}
