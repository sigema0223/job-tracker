import Link from "next/link";
import { redirect } from "next/navigation";
import { loadMe } from "@/lib/data";
import { loadGameData, playerState } from "@/lib/gameServer";
import { KIND_LABEL, REROLL_COST, SHOP, type ShopItem } from "@/lib/game";
import { avatarSvg, normalizeAvatar } from "@/lib/avatar";
import { furniturePreviewSvg, roomSvg } from "@/lib/room";
import { Banner } from "@/components/Pixel";
import { BuyButton, ProfileButtons } from "@/components/ProfileClient";

export default async function ShopPage() {
  const viewer = await loadMe();
  if (!viewer) redirect("/login");
  const data = await loadGameData();
  const st = playerState(data, viewer.user.id);
  const p = st.profile!;
  const av = normalizeAvatar(p.avatar, p.id);
  const owned = p.owned ?? [];

  const preview = (it: ShopItem) => {
    switch (it.kind) {
      case "outfit":
        return avatarSvg({ ...av, outfit: it.id });
      case "acc":
        return avatarSvg({ ...av, acc: it.id });
      case "bg":
        return avatarSvg({ ...av, bg: it.id });
      case "furniture":
        return furniturePreviewSvg(it.id);
      case "wall":
        return roomSvg({ wall: it.id, items: [] });
      case "floor":
        return roomSvg({ floor: it.id, items: [] });
      default:
        return "";
    }
  };

  const kinds = Object.keys(KIND_LABEL) as ShopItem["kind"][];

  return (
    <>
      <div className="head">
        <div>
          <h1>상점</h1>
          <div className="sub">
            점수 1점 = 1코인이에요. 코인을 써도 랭킹 점수는 그대로예요. 지금 <b className="num">{st.coins}코인</b> 있어요.
          </div>
        </div>
        <Link className="btn" href={`/u/${p.id}`}>내 프로필 →</Link>
      </div>

      <section className="card" style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap", marginBottom: 24 }}>
        <span className="pxav" style={{ width: 72, height: 72 }} dangerouslySetInnerHTML={{ __html: avatarSvg(av) }} />
        <div style={{ flex: "1 1 220px" }}>
          <b>얼굴 다시 뽑기</b>
          <div className="dim" style={{ fontSize: 13 }}>머리, 눈, 입, 피부가 랜덤으로 바뀌어요. 옷과 액세서리는 그대로예요. 한 번에 {REROLL_COST}코인.</div>
        </div>
        <ProfileButtons coins={st.coins} hasOffer={false} graduated={false} rerollOnly />
      </section>

      {kinds.map((k) => (
        <section key={k} style={{ marginBottom: 26 }}>
          <h2>{KIND_LABEL[k]}</h2>
          <div className="shop">
            {SHOP.filter((it) => it.kind === k).map((it) => (
              <div key={it.id} className="scard">
                {it.kind === "banner" ? (
                  <Banner titleId={p.title_id} style={it.id} width={180} />
                ) : (
                  <span className={`sprev ${it.kind === "wall" || it.kind === "floor" ? "wide" : ""}`} dangerouslySetInnerHTML={{ __html: preview(it) }} />
                )}
                <b>{it.name}</b>
                <BuyButton id={it.id} price={it.price} owned={owned.includes(it.id)} canAfford={st.coins >= it.price} />
              </div>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
