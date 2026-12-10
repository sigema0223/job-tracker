import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { loadMe } from "@/lib/data";
import { loadGameData, monthWinners, playerState } from "@/lib/gameServer";
import { FREE_ITEMS, KIND_LABEL, SHOP, TITLES } from "@/lib/game";
import { BACKGROUNDS, OUTFIT_COLORS, normalizeAvatar } from "@/lib/avatar";
import { FURNITURE, roomSvg } from "@/lib/room";
import { RARITY } from "@/lib/banner";
import { Banner, PixelAvatar } from "@/components/Pixel";
import { BioForm, DeleteAccount, EquipTitleButton, LookEditor, ProfileButtons, ShareRejectionsToggle } from "@/components/ProfileClient";

const NAMES: Record<string, string> = { tee: "기본 티셔츠", sky: "하늘 배경", mint: "민트 배경", peach: "복숭아 배경", wall_cream: "크림 벽지", floor_wood: "나무 바닥" };
const nameOf = (id: string) => SHOP.find((s) => s.id === id)?.name ?? NAMES[id] ?? id;

export default async function ProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id: raw } = await params;
  const viewer = await loadMe();
  if (!viewer) redirect("/login");
  if (raw === "me") redirect(`/u/${viewer.user.id}`);

  const data = await loadGameData();
  const wins = monthWinners(data);
  const st = playerState(data, raw, wins);
  const p = st.profile;
  if (!p) notFound();
  const isMe = raw === viewer.user.id;
  const av = normalizeAvatar(p.avatar, p.id);
  const graduated = !!p.graduated_at;
  const gradJob = p.graduated_job_id ? data.jobMap.get(p.graduated_job_id) : undefined;
  const owned = p.owned ?? [];
  const room = p.room ?? {};
  const hidden = room.hidden ?? [];
  const furniture = FURNITURE.map((f) => f.id).filter((fid) => owned.includes(fid));
  const own = (kind: string) =>
    [...FREE_ITEMS.filter((fid) => (kind === "outfit" ? fid === "tee" : kind === "bg" ? BACKGROUNDS[fid] : kind === "wall" ? fid.startsWith("wall_") : kind === "floor" ? fid.startsWith("floor_") : false)), ...SHOP.filter((s) => s.kind === kind && owned.includes(s.id)).map((s) => s.id)].map((fid) => ({ id: fid, name: nameOf(fid) }));

  const sortedTitles = [...TITLES].sort((a, b) => Number(st.earned.includes(b.id)) - Number(st.earned.includes(a.id)));

  return (
    <>
      <section className="hero">
        <figure className="idphoto">
          <PixelAvatar avatar={p.avatar} seed={p.id} size={176} halo={graduated} />
          <figcaption>{p.display_name}</figcaption>
        </figure>
        <div className="hero-info">
          <h1>{p.display_name}</h1>
          {graduated && (
            <div className="grad">
              성불 · {gradJob?.company ?? "축하해요"} · {String(p.graduated_at).slice(0, 10)}
            </div>
          )}
          <Banner titleId={p.title_id} graduated={graduated && !p.title_id} style={av.banner || undefined} width={300} />
          {p.bio ? <p className="bio">{p.bio}</p> : isMe ? null : <p className="bio dim">소개가 아직 없어요.</p>}
          <div className="tags">
            <span className="chip strong">{st.coins}코인</span>
            <span className="chip">칭호 {st.earned.length}/{TITLES.length}</span>
            <span className="chip">지원 {st.stats.applied}</span>
            <span className="chip">면접 {st.stats.interviewsDone}</span>
            <span className="chip">오퍼 {st.stats.offers}</span>
            <Link className="chip" href={`/people/${p.id}`}>지원 현황 보기 →</Link>
          </div>
          {isMe && (
            <>
              <BioForm bio={p.bio} />
              <ProfileButtons coins={st.coins} hasOffer={st.hasOffer} graduated={graduated} />
            </>
          )}
        </div>
      </section>

      {isMe && (
        <details className="card" style={{ marginBottom: 20 }}>
          <summary style={{ cursor: "pointer", fontWeight: 650 }}>꾸미기 (옷 · 액세서리 · 배경 · 깃발 · 방)</summary>
          <div style={{ marginTop: 12 }}>
            <LookEditor
              outfit={av.outfit}
              outfitColor={av.outfitColor}
              acc={av.acc}
              bg={av.bg}
              banner={av.banner ?? ""}
              wall={room.wall ?? "wall_cream"}
              floor={room.floor ?? "floor_wood"}
              hidden={hidden}
              outfits={own("outfit")}
              accs={own("acc")}
              bgs={own("bg")}
              banners={own("banner")}
              walls={own("wall")}
              floors={own("floor")}
              furniture={furniture.map((fid) => ({ id: fid, name: nameOf(fid) }))}
              colors={OUTFIT_COLORS}
            />
            <p className="dim" style={{ margin: "10px 0 0", fontSize: 13 }}>
              더 많은 {Object.values(KIND_LABEL).join(", ")}은 <Link className="link" href="/shop">상점</Link>에서 살 수 있어요.
            </p>
          </div>
        </details>
      )}

      <section style={{ marginBottom: 28 }}>
        <h2>칭호 <span className="dim" style={{ fontWeight: 400 }}>· {st.earned.length}개 획득</span></h2>
        <div className="titles">
          {sortedTitles.map((t) => {
            const [cur, goal] = t.progress(st.ctx);
            const got = st.earned.includes(t.id);
            const r = RARITY[t.rarity];
            return (
              <div key={t.id} className={`tcard ${got ? "" : "locked"}`} style={{ borderColor: got ? r.trim : undefined }}>
                <div className="tcard-top">
                  <span className="tchip" style={{ background: got ? r.cloth : "var(--hover)", color: got ? r.ink : "var(--muted)", borderColor: got ? r.trim : "var(--line-2)" }}>
                    {t.name}
                  </span>
                  <span className="dim" style={{ fontSize: 12 }}>{r.label}</span>
                </div>
                <div className="dim" style={{ fontSize: 13 }}>{t.desc}</div>
                {got ? (
                  isMe && <EquipTitleButton id={t.id} equipped={p.title_id === t.id} />
                ) : (
                  <div className="prog">
                    <span style={{ width: `${Math.min(100, (cur / goal) * 100)}%` }} />
                    <em className="num">{Math.min(cur, goal)}/{goal}</em>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section style={{ marginBottom: 28 }}>
        <h2>
          {isMe ? "내 방" : `${p.display_name}의 방`}
          {isMe && (
            <Link className="link" href="/shop" style={{ fontWeight: 400, fontSize: 14, marginLeft: 10 }}>
              상점에서 꾸미기 →
            </Link>
          )}
        </h2>
        <div
          className="room"
          dangerouslySetInnerHTML={{
            __html: roomSvg({ wall: room.wall, floor: room.floor, items: furniture.filter((fid) => !hidden.includes(fid)), avatar: av }),
          }}
        />
        {!furniture.length && <p className="dim" style={{ marginTop: 8 }}>아직 텅 빈 방이에요. 지원하고 코인을 모아서 가구를 들여보세요.</p>}
      </section>

      {isMe && (
        <section className="card" style={{ marginBottom: 14 }}>
          <h2>공개 설정</h2>
          <ShareRejectionsToggle on={p.share_rejections} />
        </section>
      )}
      {isMe && (
        <section className="card dangerzone">
          <h2>탈퇴</h2>
          <DeleteAccount />
        </section>
      )}
    </>
  );
}
