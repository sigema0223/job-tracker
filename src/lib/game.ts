// Shop catalog, titles (칭호), coins and monthly points. Pure functions: used by pages and server actions.
import type { Application, Round } from "./constants";
import type { PersonStats } from "./stats";
import type { Rarity } from "./banner";

export const REROLL_COST = 1;

export type ShopItem = {
  id: string;
  name: string;
  kind: "outfit" | "acc" | "bg" | "furniture" | "wall" | "floor" | "banner";
  price: number;
};

/** Free from the start. */
export const FREE_ITEMS = ["tee", "sky", "mint", "peach", "wall_cream", "floor_wood"];

export const SHOP: ShopItem[] = [
  { id: "hoodie", name: "후드티", kind: "outfit", price: 3 },
  { id: "sweater", name: "니트", kind: "outfit", price: 4 },
  { id: "pajamas", name: "땡땡이 잠옷", kind: "outfit", price: 4 },
  { id: "knit_scarf", name: "뜨개 목도리", kind: "outfit", price: 4 },
  { id: "turtleneck", name: "터틀넥", kind: "outfit", price: 5 },
  { id: "shirt_tie", name: "셔츠와 넥타이", kind: "outfit", price: 5 },
  { id: "cardigan", name: "가디건", kind: "outfit", price: 5 },
  { id: "sailor", name: "세일러 카라", kind: "outfit", price: 5 },
  { id: "overalls", name: "멜빵바지", kind: "outfit", price: 6 },
  { id: "suit", name: "면접 정장", kind: "outfit", price: 8 },

  { id: "clover_pin", name: "네잎클로버 핀", kind: "acc", price: 2 },
  { id: "flower", name: "꽃 핀", kind: "acc", price: 3 },
  { id: "glasses", name: "동그란 안경", kind: "acc", price: 3 },
  { id: "ribbon", name: "큰 리본", kind: "acc", price: 3 },
  { id: "sprout", name: "새싹", kind: "acc", price: 3 },
  { id: "beanie", name: "비니", kind: "acc", price: 4 },
  { id: "cap", name: "야구모자", kind: "acc", price: 4 },
  { id: "beret", name: "베레모", kind: "acc", price: 4 },
  { id: "earmuffs", name: "털 귀마개", kind: "acc", price: 4 },
  { id: "sunglasses", name: "선글라스", kind: "acc", price: 5 },
  { id: "headphones", name: "헤드폰", kind: "acc", price: 6 },
  { id: "cat_ears", name: "고양이 귀", kind: "acc", price: 7 },

  { id: "lilac", name: "라일락 배경", kind: "bg", price: 2 },
  { id: "lemon", name: "레몬 배경", kind: "bg", price: 2 },
  { id: "gingham", name: "체크 배경", kind: "bg", price: 3 },
  { id: "night", name: "밤하늘 배경", kind: "bg", price: 3 },
  { id: "blossom", name: "벚꽃 배경", kind: "bg", price: 3 },
  { id: "clouds", name: "뭉게구름 배경", kind: "bg", price: 3 },

  { id: "cocoa", name: "코코아 한 잔", kind: "furniture", price: 2 },
  { id: "strawberry_milk", name: "딸기우유", kind: "furniture", price: 2 },
  { id: "succulent", name: "다육이", kind: "furniture", price: 2 },
  { id: "plant", name: "화분", kind: "furniture", price: 3 },
  { id: "poster", name: "포스터", kind: "furniture", price: 3 },
  { id: "lamp", name: "스탠드", kind: "furniture", price: 3 },
  { id: "tangerines", name: "귤 바구니", kind: "furniture", price: 3 },
  { id: "rug", name: "러그", kind: "furniture", price: 4 },
  { id: "mini_shelf", name: "꼬마 책꽂이", kind: "furniture", price: 4 },
  { id: "bed", name: "침대", kind: "furniture", price: 5 },
  { id: "fairy_lights", name: "꼬마전구", kind: "furniture", price: 5 },
  { id: "rain_window", name: "비 오는 창문", kind: "furniture", price: 5 },
  { id: "cloud_lamp", name: "구름 조명", kind: "furniture", price: 5 },
  { id: "teddy", name: "곰인형", kind: "furniture", price: 6 },
  { id: "desk", name: "책상과 노트북", kind: "furniture", price: 7 },
  { id: "bookshelf", name: "책장", kind: "furniture", price: 7 },
  { id: "sleep_cat", name: "방석 위 낮잠 고양이", kind: "furniture", price: 10 },
  { id: "trophy", name: "트로피 선반", kind: "furniture", price: 10 },
  { id: "cat", name: "고양이", kind: "furniture", price: 13 },
  { id: "dog", name: "강아지", kind: "furniture", price: 13 },

  { id: "wall_mint", name: "민트 벽지", kind: "wall", price: 3 },
  { id: "wall_pink", name: "핑크 벽지", kind: "wall", price: 3 },
  { id: "wall_butter", name: "버터 벽지", kind: "wall", price: 3 },
  { id: "wall_lilac", name: "라일락 벽지", kind: "wall", price: 3 },
  { id: "wall_navy", name: "남색 벽지", kind: "wall", price: 4 },
  { id: "floor_tile", name: "타일 바닥", kind: "floor", price: 3 },
  { id: "floor_carpet", name: "카펫 바닥", kind: "floor", price: 4 },
  { id: "floor_check", name: "체크 바닥", kind: "floor", price: 4 },

  { id: "banner_crimson", name: "진홍 깃발", kind: "banner", price: 5 },
  { id: "banner_forest", name: "숲 깃발", kind: "banner", price: 5 },
  { id: "banner_sakura", name: "벚꽃 깃발", kind: "banner", price: 5 },
  { id: "banner_mint", name: "민트 깃발", kind: "banner", price: 5 },
  { id: "banner_midnight", name: "자정 깃발", kind: "banner", price: 7 },
  { id: "banner_royal", name: "왕실 깃발", kind: "banner", price: 10 },
];

export const KIND_LABEL: Record<ShopItem["kind"], string> = {
  outfit: "옷",
  acc: "액세서리",
  bg: "사진 배경",
  furniture: "가구",
  wall: "벽지",
  floor: "바닥",
  banner: "깃발",
};

export const itemById = (id: string) => SHOP.find((i) => i.id === id);

export function ownsItem(owned: string[], id: string) {
  return FREE_ITEMS.includes(id) || owned.includes(id);
}

/* ---------- titles ---------- */

export type TitleCtx = {
  s: PersonStats;
  reactsGiven: number;
  reactsReceived: number;
  monthWins: number;
  graduated: boolean;
};

export type Title = {
  id: string;
  name: string;
  desc: string;
  rarity: Exclude<Rarity, "graduated">;
  progress: (c: TitleCtx) => [number, number];
};

const t = (id: string, name: string, desc: string, rarity: Title["rarity"], progress: Title["progress"]): Title => ({ id, name, desc, rarity, progress });

export const TITLES: Title[] = [
  t("first_step", "첫 발걸음", "첫 지원", "common", (c) => [c.s.applied, 1]),
  t("doc_pass", "서류 합격생", "서류 통과 1번", "common", (c) => [c.s.invited, 1]),
  t("first_interview", "첫 면접", "면접 1번 보기", "common", (c) => [c.s.interviewsDone, 1]),
  t("cheer", "응원단원", "반응 10번 누르기", "common", (c) => [c.reactsGiven, 10]),
  t("apply_10", "지원 새싹", "지원 10번", "common", (c) => [c.s.applied, 10]),

  t("apply_30", "지원 머신", "지원 30번", "rare", (c) => [c.s.applied, 30]),
  t("doc_10", "서류 장인", "서류 통과 10번", "rare", (c) => [c.s.invited, 10]),
  t("test_5", "코테 해결사", "코테·과제 5번 통과", "rare", (c) => [c.s.testsPassed, 5]),
  t("streak_3", "꾸준함", "3주 연속 지원", "rare", (c) => [c.s.streak, 3]),
  t("uk_15", "런던 헌터", "영국 공고 15번 지원", "rare", (c) => [c.s.byRegion.UK ?? 0, 15]),
  t("kr_15", "서울 헌터", "한국 공고 15번 지원", "rare", (c) => [c.s.byRegion.KR ?? 0, 15]),
  t("comeback", "칠전팔기", "불합격 7번 + 서류 통과 1번", "rare", (c) => [Math.min(c.s.rejected, 7) + Math.min(c.s.invited, 1), 8]),

  t("interview_10", "면접 중독자", "면접 10번 보기", "epic", (c) => [c.s.interviewsDone, 10]),
  t("interview_win_10", "면접 달인", "면접 10번 통과", "epic", (c) => [c.s.interviewsPassed, 10]),
  t("apply_100", "백전노장", "지원 100번", "epic", (c) => [c.s.applied, 100]),
  t("phoenix", "불사조", "불합격 20번에도 계속", "epic", (c) => [c.s.rejected, 20]),
  t("popular", "인기쟁이", "반응 50번 받기", "epic", (c) => [c.reactsReceived, 50]),
  t("streak_8", "개근상", "8주 연속 지원", "epic", (c) => [c.s.streak, 8]),

  t("offer_1", "오퍼 헌터", "오퍼 1개", "legendary", (c) => [c.s.offers, 1]),
  t("offer_3", "다관왕", "오퍼 3개", "legendary", (c) => [c.s.offers, 3]),
  t("hall", "명예의 전당", "월간 1등 1번", "legendary", (c) => [c.monthWins, 1]),
  t("enlightened", "성불자", "성불하기", "legendary", (c) => [c.graduated ? 1 : 0, 1]),
];

export const titleById = (id: string | null | undefined) => TITLES.find((x) => x.id === id);

export function earnedTitles(ctx: TitleCtx) {
  return TITLES.filter((x) => {
    const [cur, goal] = x.progress(ctx);
    return cur >= goal;
  }).map((x) => x.id);
}

/* ---------- coins ---------- */

export const coinsOf = (lifetimePoints: number, spent: number) => Math.max(0, lifetimePoints - spent);

/* ---------- monthly points (명예의 전당) ---------- */

export type OfferEvent = { user_id: string; job_id: string; at: string };

const inRange = (iso: string | null | undefined, from: Date, to: Date) => {
  if (!iso) return false;
  const d = iso.length === 10 ? new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) : new Date(iso);
  return d >= from && d < to;
};

/** Points earned by one person inside [from, to): same rule as the ranking, by when things happened. */
export function pointsBetween(apps: Application[], rounds: Round[], offers: OfferEvent[], from: Date, to: Date) {
  let pts = 0;
  for (const a of apps) if (a.status !== "saved" && inRange(a.applied_at, from, to)) pts += 1;
  const firstRound = new Map<string, Round>();
  for (const r of [...rounds].sort((a, b) => a.seq - b.seq)) if (!firstRound.has(r.job_id)) firstRound.set(r.job_id, r);
  for (const r of firstRound.values()) if (inRange(r.created_at, from, to)) pts += 3;
  for (const r of rounds) {
    if (r.kind === "interview" && r.result !== "pending" && inRange(r.result_at, from, to)) pts += 4 + (r.result === "passed" ? 2 : 0);
  }
  for (const o of offers) if (inRange(o.at, from, to)) pts += 20;
  return pts;
}

export function monthRange(year: number, month: number) {
  return [new Date(year, month, 1), new Date(year, month + 1, 1)] as const;
}

export const monthLabel = (d: Date) => `${d.getFullYear()}년 ${d.getMonth() + 1}월`;
