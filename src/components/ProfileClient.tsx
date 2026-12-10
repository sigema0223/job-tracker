"use client";

import { useActionState, useState, useTransition } from "react";
import type { FormState } from "@/app/actions";
import { buyItem, deleteAccount, equipTitle, rerollFace, saveBio, saveLook, setGraduated, setShareRejections } from "@/app/gameActions";
import { REROLL_COST } from "@/lib/game";

function Msg({ s }: { s: FormState }) {
  if (!s) return null;
  return s.error ? <span className="err">{s.error}</span> : <span className="ok">{s.ok}</span>;
}

export function ProfileButtons({ coins, hasOffer, graduated, rerollOnly = false }: { coins: number; hasOffer: boolean; graduated: boolean; rerollOnly?: boolean }) {
  const [msg, setMsg] = useState<FormState>();
  const [busy, start] = useTransition();
  return (
    <div className="pbtns">
      <button className="btn" disabled={busy || coins < REROLL_COST} onClick={() => start(async () => setMsg(await rerollFace()))}>
        얼굴 다시 뽑기 · {REROLL_COST}코인
      </button>
      {rerollOnly ? null : graduated ? (
        <button className="btn" disabled={busy} onClick={() => start(async () => setMsg(await setGraduated(false)))}>
          다시 취준하기
        </button>
      ) : (
        <button
          className="btn primary"
          disabled={busy || !hasOffer}
          title={hasOffer ? "" : "오퍼를 받으면 누를 수 있어요"}
          onClick={() => start(async () => setMsg(await setGraduated(true)))}
        >
          성불하기
        </button>
      )}
      <Msg s={msg} />
    </div>
  );
}

export function BioForm({ bio }: { bio: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveBio, undefined);
  return (
    <form action={action} className="bioform">
      <input id="bio" name="bio" defaultValue={bio} maxLength={60} placeholder="한 줄 소개 (예: ML 엔지니어 준비 중)" />
      <button className="btn" disabled={pending}>저장</button>
      <Msg s={state} />
    </form>
  );
}

export function EquipTitleButton({ id, equipped }: { id: string; equipped: boolean }) {
  const [busy, start] = useTransition();
  return (
    <button className={`btn ${equipped ? "primary" : ""}`} style={{ padding: "3px 10px" }} disabled={busy} onClick={() => start(async () => void (await equipTitle(equipped ? "" : id)))}>
      {equipped ? "장착 중" : "장착"}
    </button>
  );
}

type Opt = { id: string; name: string };
export function LookEditor(props: {
  outfit: string;
  outfitColor: number;
  acc: string;
  bg: string;
  banner: string;
  wall: string;
  floor: string;
  hidden: string[];
  outfits: Opt[];
  accs: Opt[];
  bgs: Opt[];
  banners: Opt[];
  walls: Opt[];
  floors: Opt[];
  furniture: Opt[];
  colors: string[];
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveLook, undefined);
  const [color, setColor] = useState(props.outfitColor);
  const sel = (name: string, value: string, opts: Opt[], label: string, none?: string) => (
    <label className="f">
      {label}
      <select id={`look-${name}`} name={name} defaultValue={value}>
        {none !== undefined && <option value="">{none}</option>}
        {opts.map((o) => (
          <option key={o.id} value={o.id}>{o.name}</option>
        ))}
      </select>
    </label>
  );
  return (
    <form action={action} className="form" style={{ maxWidth: "none" }}>
      <div className="row">
        {sel("outfit", props.outfit, props.outfits, "옷")}
        {sel("acc", props.acc, props.accs, "액세서리", "없음")}
        {sel("bg", props.bg, props.bgs, "사진 배경")}
        {sel("banner", props.banner, props.banners, "깃발 색", "칭호 등급 색")}
      </div>
      <div className="f">
        옷 색
        <div className="swatches" role="radiogroup" aria-label="옷 색">
          {props.colors.map((c, i) => (
            <button
              type="button"
              key={c}
              role="radio"
              aria-checked={color === i}
              aria-label={`색 ${i + 1}`}
              className="swatch"
              style={{ background: c }}
              onClick={() => setColor(i)}
            />
          ))}
        </div>
        <input type="hidden" name="outfitColor" value={color} />
      </div>
      <div className="row">
        {sel("wall", props.wall, props.walls, "벽지")}
        {sel("floor", props.floor, props.floors, "바닥")}
      </div>
      {props.furniture.length > 0 && (
        <div className="f">
          방에서 숨길 가구
          <div className="tags">
            {props.furniture.map((f) => (
              <label key={f.id} className="chip" style={{ display: "inline-flex", gap: 4, alignItems: "center" }}>
                <input type="checkbox" name="hidden" value={f.id} defaultChecked={props.hidden.includes(f.id)} /> {f.name}
              </label>
            ))}
          </div>
        </div>
      )}
      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
        <button className="btn primary" disabled={pending}>{pending ? "저장 중…" : "저장"}</button>
        <Msg s={state} />
      </div>
    </form>
  );
}

export function BuyButton({ id, price, owned, canAfford }: { id: string; price: number; owned: boolean; canAfford: boolean }) {
  const [msg, setMsg] = useState<FormState>();
  const [busy, start] = useTransition();
  if (owned) return <span className="chip">보유 중</span>;
  return (
    <span style={{ display: "inline-flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
      <button className="btn primary" style={{ padding: "4px 10px" }} disabled={busy || !canAfford} onClick={() => start(async () => setMsg(await buyItem(id)))}>
        {price}코인
      </button>
      <Msg s={msg} />
    </span>
  );
}

export function ShareRejectionsToggle({ on }: { on: boolean }) {
  const [v, setV] = useState(on);
  const [busy, start] = useTransition();
  return (
    <label style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
      <input
        id="share-rej"
        type="checkbox"
        checked={v}
        disabled={busy}
        onChange={(e) => {
          const next = e.target.checked;
          setV(next);
          start(() => setShareRejections(next));
        }}
      />
      친구 현황에 내 불합격 소식도 보여주기
    </label>
  );
}

export function DeleteAccount() {
  const [state, action, pending] = useActionState<FormState, FormData>(deleteAccount, undefined);
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <button className="btn danger" onClick={() => setOpen(true)}>
        탈퇴하기
      </button>
    );
  return (
    <form action={action} className="form" style={{ gap: 10 }}>
      <p style={{ margin: 0 }}>
        지원 기록, 전형 단계, 메모, CV, 칭호, 방, 친구 현황 소식과 반응이 <b>모두 영구 삭제</b>돼요. 되돌릴 수 없어요. 내가 추가한 공고만 공용 목록에 남아요.
      </p>
      <label className="f">
        확인을 위해 &lsquo;탈퇴&rsquo;라고 입력하세요
        <input id="confirm-delete" name="confirm" autoComplete="off" />
      </label>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <button className="btn danger" disabled={pending}>{pending ? "삭제 중…" : "영구 탈퇴"}</button>
        <button type="button" className="btn" onClick={() => setOpen(false)}>취소</button>
        <Msg s={state} />
      </div>
    </form>
  );
}
