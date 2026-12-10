"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdmin, createClient, requireUser } from "@/lib/supabase/server";
import { loadGameData, playerState } from "@/lib/gameServer";
import { FREE_ITEMS, REROLL_COST, itemById, ownsItem, titleById } from "@/lib/game";
import { BACKGROUNDS, OUTFIT_COLORS, normalizeAvatar, randomFace } from "@/lib/avatar";
import { logActivity } from "@/lib/activity";
import type { FormState } from "./actions";

async function me() {
  const { user } = await requireUser();
  const data = await loadGameData();
  const st = playerState(data, user.id);
  if (!st.profile) throw new Error("profile missing");
  return { user, st, admin: createAdmin() };
}

const done = (id: string) => {
  revalidatePath(`/u/${id}`);
  revalidatePath("/shop");
  revalidatePath("/compare");
  revalidatePath("/compare");
};

/* ---------- avatar ---------- */

export async function rerollFace(): Promise<FormState> {
  const { user, st, admin } = await me();
  if (st.coins < REROLL_COST) return { error: `코인이 부족해요 (${REROLL_COST}코인 필요).` };
  const cur = normalizeAvatar(st.profile!.avatar, user.id);
  const face = randomFace(`${user.id}:${Date.now()}:${Math.random()}`);
  const { error } = await admin
    .from("profiles")
    .update({ avatar: { ...cur, ...face }, coins_spent: st.profile!.coins_spent + REROLL_COST })
    .eq("id", user.id);
  if (error) return { error: error.message };
  done(user.id);
  return { ok: `새 얼굴! ${REROLL_COST}코인을 썼어요.` };
}

export async function saveLook(_: FormState, form: FormData): Promise<FormState> {
  const { user, st, admin } = await me();
  const owned = st.profile!.owned ?? [];
  const cur = normalizeAvatar(st.profile!.avatar, user.id);
  const pick = (name: string) => String(form.get(name) ?? "");
  const outfit = pick("outfit");
  const acc = pick("acc");
  const bg = pick("bg");
  const banner = pick("banner");
  const color = Number(pick("outfitColor"));
  if (outfit && !ownsItem(owned, outfit)) return { error: "아직 없는 옷이에요." };
  if (acc && !ownsItem(owned, acc)) return { error: "아직 없는 액세서리예요." };
  if (bg && (!BACKGROUNDS[bg] || !ownsItem(owned, bg))) return { error: "아직 없는 배경이에요." };
  if (banner && !ownsItem(owned, banner)) return { error: "아직 없는 깃발이에요." };

  const wall = pick("wall");
  const floor = pick("floor");
  if (wall && !ownsItem(owned, wall)) return { error: "아직 없는 벽지예요." };
  if (floor && !ownsItem(owned, floor)) return { error: "아직 없는 바닥이에요." };
  const hidden = form.getAll("hidden").map(String).filter((id) => owned.includes(id));

  const { error } = await admin
    .from("profiles")
    .update({
      avatar: {
        ...cur,
        outfit: outfit || "tee",
        acc,
        bg: bg || "sky",
        banner,
        outfitColor: Number.isInteger(color) && color >= 0 && color < OUTFIT_COLORS.length ? color : cur.outfitColor,
      },
      room: { wall: wall || "wall_cream", floor: floor || "floor_wood", hidden },
    })
    .eq("id", user.id);
  if (error) return { error: error.message };
  done(user.id);
  return { ok: "저장했어요." };
}

/* ---------- shop ---------- */

export async function buyItem(itemId: string): Promise<FormState> {
  const { user, st, admin } = await me();
  const item = itemById(itemId);
  if (!item || FREE_ITEMS.includes(itemId)) return { error: "살 수 없는 물건이에요." };
  const owned = st.profile!.owned ?? [];
  if (owned.includes(itemId)) return { error: "이미 갖고 있어요." };
  if (st.coins < item.price) return { error: `코인이 ${item.price - st.coins}개 모자라요.` };
  const { error } = await admin
    .from("profiles")
    .update({ owned: [...owned, itemId], coins_spent: st.profile!.coins_spent + item.price })
    .eq("id", user.id);
  if (error) return { error: error.message };
  done(user.id);
  return { ok: `${item.name}을(를) 샀어요.` };
}

/* ---------- title, bio, 성불, sharing ---------- */

export async function equipTitle(titleId: string): Promise<FormState> {
  const { user, st, admin } = await me();
  if (titleId && (!titleById(titleId) || !st.earned.includes(titleId))) return { error: "아직 얻지 못한 칭호예요." };
  await admin.from("profiles").update({ title_id: titleId || null }).eq("id", user.id);
  done(user.id);
  return { ok: "칭호를 바꿨어요." };
}

export async function saveBio(_: FormState, form: FormData): Promise<FormState> {
  const { user } = await requireUser();
  const bio = String(form.get("bio") ?? "").trim().slice(0, 60);
  await createAdmin().from("profiles").update({ bio }).eq("id", user.id);
  done(user.id);
  return { ok: "저장했어요." };
}

export async function setGraduated(on: boolean): Promise<FormState> {
  const { user, st, admin } = await me();
  if (on) {
    const data = await loadGameData();
    const offer = data.apps.find((a) => a.user_id === user.id && a.status === "offer");
    if (!offer) return { error: "오퍼가 있어야 성불할 수 있어요." };
    await admin.from("profiles").update({ graduated_at: new Date().toISOString(), graduated_job_id: offer.job_id }).eq("id", user.id);
    if (!st.profile!.graduated_at) await logActivity(user.id, offer.job_id, "graduated");
  } else {
    await admin.from("profiles").update({ graduated_at: null, graduated_job_id: null }).eq("id", user.id);
  }
  done(user.id);
  return { ok: on ? "성불을 축하해요!" : "다시 취준 모드예요. 화이팅!" };
}

export async function setShareRejections(on: boolean) {
  const { user } = await requireUser();
  await createAdmin().from("profiles").update({ share_rejections: on }).eq("id", user.id);
  revalidatePath("/settings");
  revalidatePath("/compare");
}

/* ---------- reactions ---------- */

export async function toggleReaction(activityId: number, kind: "like" | "sad" | "fire") {
  if (!["like", "sad", "fire"].includes(kind) || !Number.isInteger(activityId)) return;
  const { supabase, user } = await requireUser();
  const { data } = await supabase
    .from("reactions")
    .select("kind")
    .eq("activity_id", activityId)
    .eq("user_id", user.id)
    .eq("kind", kind)
    .maybeSingle();
  if (data) await supabase.from("reactions").delete().eq("activity_id", activityId).eq("user_id", user.id).eq("kind", kind);
  else await supabase.from("reactions").insert({ activity_id: activityId, user_id: user.id, kind });
  revalidatePath("/compare");
}

/* ---------- 탈퇴 ---------- */

export async function deleteAccount(_: FormState, form: FormData): Promise<FormState> {
  if (String(form.get("confirm") ?? "").trim() !== "탈퇴") return { error: "확인 칸에 '탈퇴'라고 입력해주세요." };
  const { user } = await requireUser();
  const { error } = await createAdmin().auth.admin.deleteUser(user.id);
  if (error) return { error: error.message };
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login?bye=1");
}
