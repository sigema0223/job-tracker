// Original 32×32 pixel ID-photo portrait. Every part is drawn here from our own palettes.
import { Px, rng, shade } from "./pixel";

export const SKINS = ["#fbe3cf", "#f3cfae", "#e5b48d", "#c98e64", "#a26b48", "#7b4e34"];
export const HAIR_COLORS = ["#2e2725", "#4a3426", "#7a5232", "#d9b45c", "#b5502e", "#8f8a8a", "#e48bb0", "#5b7fd6"];
export const HAIR_STYLES = ["short", "bob", "long", "spiky", "bun", "curly", "sidepart", "buzz"] as const;
export const EYES = ["dot", "round", "happy", "sleepy", "sparkle"] as const;
export const MOUTHS = ["smile", "open", "cat", "o"] as const;
export const OUTFIT_COLORS = [
  "#e8655a", "#f0a03c", "#f2cf4a", "#6cbf73", "#4f9bd9",
  "#3f5ea8", "#8a6cd1", "#e889b3", "#f2efe8", "#4a4a52",
];

export const BACKGROUNDS: Record<string, [string, string]> = {
  sky: ["#cfe3f5", "#bcd6ee"],
  mint: ["#d3efe3", "#bfe4d3"],
  peach: ["#fbe0d2", "#f6cdb9"],
  lilac: ["#e4dcf5", "#d3c8ef"],
  lemon: ["#fbf1c4", "#f3e39f"],
  night: ["#2d3557", "#232a47"],
  gingham: ["#f6e7ea", "#eed3d9"],
  blossom: ["#fce8ee", "#f7d6e0"],
  clouds: ["#cfe6fa", "#bcdaf3"],
};

export type AvatarConfig = {
  skin: number;
  hair: number;
  hairColor: number;
  eyes: number;
  mouth: number;
  blush: boolean;
  outfit: string; // item id, "tee" is free
  outfitColor: number;
  acc: string; // item id or ""
  bg: string; // background id
  banner?: string; // banner item id or ""
};

const clampIdx = (v: unknown, n: number, d = 0) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < n ? (v as number) : d);

/** Random face from a seed (used for the default face and for 다시 뽑기). */
export function randomFace(seed: string): Pick<AvatarConfig, "skin" | "hair" | "hairColor" | "eyes" | "mouth" | "blush"> {
  const r = rng(seed);
  const pick = (n: number) => Math.floor(r() * n);
  return {
    skin: pick(SKINS.length),
    hair: pick(HAIR_STYLES.length),
    hairColor: pick(HAIR_COLORS.length),
    eyes: pick(EYES.length),
    mouth: pick(MOUTHS.length),
    blush: r() < 0.7,
  };
}

/** Fill gaps and drop anything invalid, so stored JSON can never break rendering. */
export function normalizeAvatar(raw: unknown, seed: string): AvatarConfig {
  const a = (raw && typeof raw === "object" ? raw : {}) as Partial<AvatarConfig>;
  const face = randomFace(seed);
  return {
    skin: clampIdx(a.skin, SKINS.length, face.skin),
    hair: clampIdx(a.hair, HAIR_STYLES.length, face.hair),
    hairColor: clampIdx(a.hairColor, HAIR_COLORS.length, face.hairColor),
    eyes: clampIdx(a.eyes, EYES.length, face.eyes),
    mouth: clampIdx(a.mouth, MOUTHS.length, face.mouth),
    blush: typeof a.blush === "boolean" ? a.blush : face.blush,
    outfit: typeof a.outfit === "string" ? a.outfit : "tee",
    outfitColor: clampIdx(a.outfitColor, OUTFIT_COLORS.length, 4),
    acc: typeof a.acc === "string" ? a.acc : "",
    bg: typeof a.bg === "string" && BACKGROUNDS[a.bg] ? a.bg : "sky",
    banner: typeof a.banner === "string" ? a.banner : "",
  };
}

const INK = "#2a2230";
const WHITE = "#fbfbf8";

export function drawAvatar(cfg: AvatarConfig, opts: { halo?: boolean } = {}) {
  const p = new Px(32, 32);
  const skin = SKINS[cfg.skin];
  const skinS = shade(skin, -0.12);
  const hair = HAIR_COLORS[cfg.hairColor];
  const hairS = shade(hair, -0.28);
  const hairL = shade(hair, 0.22);
  const style = HAIR_STYLES[cfg.hair];
  const oc = OUTFIT_COLORS[cfg.outfitColor];
  const ocS = shade(oc, -0.2);

  // background: ID-photo two-tone
  const [b1, b2] = BACKGROUNDS[cfg.bg] ?? BACKGROUNDS.sky;
  p.rect(0, 0, 31, 31, b1);
  p.rect(0, 20, 31, 31, b2);
  if (cfg.bg === "night") p.pts([[3, 4], [27, 3], [6, 12], [24, 9], [29, 14], [2, 17]], "#f4e9b0");
  if (cfg.bg === "gingham") for (let y = 0; y < 32; y += 4) for (let x = 0; x < 32; x += 4) p.rect(x, y, x + 1, y + 1, "#f0c9d1");
  if (cfg.bg === "blossom")
    for (const [x, y] of [[2, 3], [26, 2], [5, 10], [28, 9], [1, 16], [25, 17], [4, 23], [27, 24]] as [number, number][]) {
      p.pts([[x, y], [x + 1, y], [x, y + 1]], "#f2a7bd");
      p.set(x + 1, y + 1, "#fff4f7");
    }
  if (cfg.bg === "clouds") {
    const cloud = (x: number, y: number) => {
      p.hline(x + 1, x + 3, y, "#ffffff");
      p.hline(x, x + 5, y + 1, "#ffffff");
      p.hline(x, x + 5, y + 2, "#eef6fd");
    };
    cloud(1, 4);
    cloud(25, 9);
    cloud(-2, 14);
    cloud(27, 19);
  }

  // long hair falls behind the shoulders
  if (style === "long") p.rect(7, 10, 24, 28, hairS);

  // clothes (shoulders)
  drawOutfit(p, cfg.outfit, oc, ocS);

  // neck
  p.rect(14, 21, 17, 25, skin);
  p.hline(14, 17, 21, skinS);
  p.hline(14, 17, 22, skinS);
  if (cfg.outfit === "turtleneck") {
    p.rect(13, 22, 18, 25, oc);
    for (let x = 13; x <= 18; x += 2) p.rect(x, 22, x, 25, ocS);
  }
  if (cfg.outfit === "knit_scarf") drawScarf(p);

  // head
  const spans: Record<number, number> = { 8: 3, 9: 5, 10: 6, 11: 7, 12: 7, 13: 7, 14: 7, 15: 7, 16: 7, 17: 7, 18: 7, 19: 7, 20: 6, 21: 5, 22: 3 };
  for (const [ys, hw] of Object.entries(spans)) {
    const y = Number(ys);
    p.hline(16 - hw, 15 + hw, y, skin);
    p.set(15 + hw, y, skinS);
  }
  p.hline(13, 18, 22, skinS);
  p.pts([[8, 15], [8, 16], [23, 15], [23, 16]], skin);
  p.pts([[23, 16]], skinS);

  // brows, eyes, blush, nose, mouth
  p.hline(11, 13, 13, hairS);
  p.hline(18, 20, 13, hairS);
  drawEyes(p, EYES[cfg.eyes]);
  if (cfg.blush) p.pts([[10, 18], [11, 18], [20, 18], [21, 18]], "#f3a8a6");
  p.set(15, 17, skinS);
  drawMouth(p, MOUTHS[cfg.mouth]);

  // hair on top
  drawHair(p, style, hair, hairS, hairL);

  // accessory
  drawAcc(p, cfg.acc, hair);

  if (opts.halo) {
    const g = "#f4c542";
    p.hline(12, 19, 1, g);
    p.pts([[10, 2], [11, 2], [20, 2], [21, 2]], g);
    p.hline(12, 19, 3, g);
    p.pts([[13, 1], [16, 1]], "#fff1b8");
  }
  return p;
}

function drawEyes(p: Px, kind: (typeof EYES)[number]) {
  if (kind === "dot") {
    p.rect(11, 15, 12, 16, INK);
    p.rect(19, 15, 20, 16, INK);
    p.set(11, 15, WHITE);
    p.set(19, 15, WHITE);
  } else if (kind === "round" || kind === "sparkle") {
    p.rect(11, 14, 13, 16, INK);
    p.rect(18, 14, 20, 16, INK);
    p.set(11, 14, WHITE);
    p.set(18, 14, WHITE);
    if (kind === "sparkle") {
      p.set(13, 16, "#9fb8ff");
      p.set(20, 16, "#9fb8ff");
    }
  } else if (kind === "happy") {
    p.pts([[11, 16], [12, 15], [13, 16], [18, 16], [19, 15], [20, 16]], INK);
  } else {
    p.hline(11, 13, 16, INK);
    p.hline(18, 20, 16, INK);
  }
}

function drawMouth(p: Px, kind: (typeof MOUTHS)[number]) {
  const m = "#7a3b3b";
  if (kind === "smile") p.pts([[14, 19], [15, 20], [16, 20], [17, 19]], m);
  else if (kind === "open") {
    p.hline(14, 17, 19, m);
    p.hline(15, 16, 20, "#d9666f");
  } else if (kind === "cat") p.pts([[13, 19], [14, 20], [15, 19], [16, 19], [17, 20], [18, 19]], m);
  else p.rect(15, 19, 16, 20, m);
}

function hairCap(p: Px, c: string, grow = 0) {
  const rows: Record<number, number> = { 6: 4, 7: 6, 8: 7, 9: 8, 10: 8 };
  for (const [ys, hw] of Object.entries(rows)) p.hline(16 - hw - grow, 15 + hw + grow, Number(ys), c);
}

function drawHair(p: Px, style: (typeof HAIR_STYLES)[number], c: string, s: string, l: string) {
  const sides = (to: number, x0 = 8, x1 = 9) => {
    p.rect(x0, 10, x1, to, c);
    p.rect(31 - x1, 10, 31 - x0, to, c);
    p.rect(x0, 10, x0, to, s);
    p.rect(31 - x0, 10, 31 - x0, to, s);
  };
  switch (style) {
    case "short":
      hairCap(p, c);
      p.hline(9, 13, 11, c);
      p.hline(17, 22, 11, c);
      p.pts([[9, 12], [10, 12], [21, 12], [22, 12]], c);
      sides(14);
      break;
    case "bob":
      hairCap(p, c);
      p.hline(9, 22, 11, c);
      p.pts([[9, 12], [10, 12], [21, 12], [22, 12]], c);
      sides(21, 7, 9);
      break;
    case "long":
      hairCap(p, c);
      p.hline(9, 22, 11, c);
      p.pts([[9, 12], [22, 12]], c);
      sides(27, 6, 9);
      break;
    case "spiky":
      hairCap(p, c);
      for (const x of [9, 12, 15, 18, 21]) {
        p.rect(x, 4, x + 1, 5, c);
        p.set(x, 3, c);
      }
      for (let x = 9; x <= 22; x++) if (x % 2 === 0) p.set(x, 11, c);
      sides(13);
      break;
    case "bun":
      hairCap(p, c);
      p.ellipse(15.5, 3.5, 3, 2.4, c);
      p.hline(14, 17, 2, l);
      p.hline(9, 17, 11, c);
      p.hline(9, 13, 12, c);
      p.hline(21, 22, 11, c);
      sides(14);
      break;
    case "curly":
      hairCap(p, c, 1);
      p.hline(10, 21, 5, c);
      for (let x = 8; x <= 23; x += 2) p.set(x, 11, c);
      for (let y = 10; y <= 18; y++) {
        p.rect(6 + (y % 2), y, 9, y, c);
        p.rect(22, y, 25 - (y % 2), y, c);
      }
      p.pts([[11, 5], [15, 5], [19, 5]], s);
      break;
    case "sidepart":
      hairCap(p, c);
      p.hline(9, 18, 11, c);
      p.hline(9, 15, 12, c);
      p.hline(9, 11, 13, c);
      p.hline(21, 22, 11, c);
      sides(14);
      break;
    case "buzz":
      p.hline(11, 20, 7, s);
      p.hline(9, 22, 8, s);
      p.hline(9, 22, 9, s);
      p.hline(9, 22, 10, s);
      p.pts([[9, 11], [9, 12], [22, 11], [22, 12]], s);
      return;
  }
  // highlight streak
  p.hline(11, 13, 7, l);
  p.hline(10, 11, 8, l);
}

function drawOutfit(p: Px, id: string, c: string, s: string) {
  const body = (col: string) => {
    p.hline(12, 19, 24, col);
    p.hline(9, 22, 25, col);
    p.hline(7, 24, 26, col);
    p.rect(5, 27, 26, 31, col);
  };
  const edges = (col: string) => {
    p.rect(5, 27, 6, 31, col);
    p.rect(25, 27, 26, 31, col);
  };
  switch (id) {
    case "hoodie":
      p.rect(11, 21, 20, 24, s);
      body(c);
      edges(s);
      p.pts([[14, 26], [14, 27], [14, 28], [17, 26], [17, 27], [17, 28]], WHITE);
      p.hline(11, 20, 30, s);
      break;
    case "shirt_tie": {
      const w = "#f4f4f2";
      body(w);
      edges("#d9d9d6");
      p.pts([[13, 24], [14, 25], [18, 24], [17, 25]], "#cfcfcc");
      p.rect(15, 25, 16, 31, c);
      p.hline(15, 16, 25, s);
      break;
    }
    case "suit": {
      body(c);
      edges(s);
      const w = "#f4f4f2";
      p.hline(13, 18, 24, w);
      p.hline(14, 17, 25, w);
      p.hline(14, 17, 26, w);
      p.hline(15, 16, 27, w);
      p.hline(15, 16, 28, w);
      p.rect(15, 25, 16, 28, "#b8333a");
      p.pts([[13, 25], [13, 26], [14, 27], [14, 28], [18, 25], [18, 26], [17, 27], [17, 28]], s);
      break;
    }
    case "sweater":
      body(c);
      edges(s);
      p.hline(13, 18, 25, shade(c, 0.3));
      for (let x = 7; x <= 24; x += 2) p.set(x, 29, shade(c, 0.3));
      break;
    case "overalls":
      body(c);
      edges(s);
      p.rect(8, 28, 23, 31, "#4f6fa8");
      p.rect(10, 25, 11, 27, "#4f6fa8");
      p.rect(20, 25, 21, 27, "#4f6fa8");
      p.pts([[10, 28], [21, 28]], "#f2cf4a");
      break;
    case "turtleneck":
      body(c);
      edges(s);
      break;
    case "pajamas": {
      body(c);
      edges(s);
      const l = shade(c, 0.45);
      p.pts([[12, 24], [13, 25], [19, 24], [18, 25]], l);
      for (let y = 27; y <= 31; y += 2) for (let x = 8 + (y % 4 === 1 ? 1 : 0); x <= 23; x += 4) p.set(x, y, l);
      p.pts([[15, 27], [15, 29], [15, 31]], WHITE);
      break;
    }
    case "knit_scarf":
      body(c);
      edges(s);
      for (let x = 7; x <= 24; x += 2) p.set(x, 30, shade(c, 0.25));
      break;
    case "cardigan": {
      body(c);
      edges(s);
      const inner = "#f6f1e7";
      p.hline(13, 18, 24, inner);
      p.hline(13, 18, 25, inner);
      p.rect(14, 26, 17, 31, inner);
      p.rect(13, 25, 13, 31, s);
      p.rect(18, 25, 18, 31, s);
      p.pts([[12, 27], [12, 29], [12, 31]], shade(c, 0.5));
      p.rect(8, 29, 10, 30, s);
      p.rect(21, 29, 23, 30, s);
      break;
    }
    case "sailor": {
      const w = "#f6f5f1";
      body(w);
      edges("#dedcd6");
      p.hline(9, 13, 25, c);
      p.hline(18, 22, 25, c);
      p.hline(7, 14, 26, c);
      p.hline(17, 24, 26, c);
      p.rect(6, 27, 14, 27, c);
      p.rect(17, 27, 25, 27, c);
      p.hline(13, 18, 24, c);
      p.pts([[14, 25], [17, 25]], c);
      p.hline(8, 13, 26, w);
      p.hline(18, 23, 26, w);
      p.pts([[14, 28], [17, 28], [15, 28], [16, 28], [14, 29], [17, 29], [15, 30], [16, 30]], "#e8606e");
      p.pts([[15, 29], [16, 29]], "#c94a58");
      break;
    }
    default: // tee
      body(c);
      edges(s);
      p.pts([[13, 24], [18, 24], [14, 25], [17, 25]], s);
  }
}

function drawScarf(p: Px) {
  const r = "#e0675c";
  const rs = "#c2514a";
  const cream = "#f6e9cf";
  p.hline(13, 18, 22, r);
  p.hline(12, 19, 23, r);
  p.hline(12, 19, 24, rs);
  for (let x = 13; x <= 18; x += 2) p.set(x, 23, cream);
  p.rect(16, 25, 18, 29, r);
  p.hline(16, 18, 27, cream);
  p.pts([[16, 30], [18, 30]], cream);
  p.rect(18, 25, 18, 29, rs);
}

function drawAcc(p: Px, id: string, hair: string) {
  const frame = "#3b3340";
  switch (id) {
    case "beret": {
      const c = "#c25b52";
      const d = shade(c, -0.22);
      p.art(6, 3, [
        "......l.......",
        "....cccccc....",
        "..cccccccccc..",
        ".cccccccccccccc",
        "cccccccccccccc",
        ".dddddddddddd",
      ], { c, d, l: d });
      p.pts([[10, 5], [11, 5], [9, 6]], shade(c, 0.2));
      break;
    }
    case "clover_pin": {
      const g = "#5faa5f";
      const l = "#8fd08a";
      p.art(20, 6, ["lg.lg", "gg.gg", "..d..", "lg.lg", "gg.gg"], { g, l, d: "#3f7f45" });
      p.set(25, 11, "#3f7f45");
      break;
    }
    case "ribbon": {
      const c = "#f28bb0";
      const d = "#d9668f";
      const l = "#fbc3d6";
      p.art(15, 3, ["cc.....cc", "clcc.ccdc", "cccckcccc", "ccdc.cddc", "cc.....cc"], { c, d, l, k: d });
      break;
    }
    case "sprout": {
      const g = "#6cc06a";
      const d = "#4b9a52";
      p.art(13, 0, ["gg...gg", "ggg.ggg", ".gdsdg.", "...s...", "...s..."], { g, d, s: d });
      break;
    }
    case "earmuffs": {
      const band = "#e58fa8";
      const fur = "#f7c3d2";
      const lt = "#fde4ec";
      p.hline(11, 20, 3, band);
      p.pts([[9, 4], [10, 4], [21, 4], [22, 4], [8, 5], [23, 5], [7, 6], [24, 6], [7, 7], [24, 7], [7, 8], [24, 8], [7, 9], [24, 9], [7, 10], [24, 10]], band);
      for (const cx of [6.5, 24.5]) {
        p.ellipse(cx, 15, 2.6, 3.3, fur);
        p.pts([[Math.floor(cx) - 1, 13], [Math.floor(cx), 13], [Math.floor(cx) - 1, 14]], lt);
      }
      for (const [x, y] of [[4, 13], [9, 17], [22, 13], [27, 17]] as [number, number][]) p.set(x, y, lt);
      break;
    }
    case "glasses":
      for (const x0 of [10, 17]) {
        p.hline(x0, x0 + 4, 13, frame);
        p.hline(x0, x0 + 4, 17, frame);
        p.rect(x0, 13, x0, 17, frame);
        p.rect(x0 + 4, 13, x0 + 4, 17, frame);
      }
      p.hline(15, 16, 15, frame);
      break;
    case "sunglasses":
      p.rect(10, 14, 14, 16, "#26262e");
      p.rect(17, 14, 21, 16, "#26262e");
      p.set(11, 14, "#6b6b7a");
      p.set(18, 14, "#6b6b7a");
      p.hline(15, 16, 14, "#26262e");
      break;
    case "beanie": {
      const c = "#c4463f";
      p.rect(9, 5, 22, 10, c);
      p.hline(11, 20, 4, c);
      p.rect(8, 10, 23, 11, shade(c, -0.25));
      p.rect(15, 2, 16, 3, WHITE);
      for (let x = 10; x <= 21; x += 3) p.rect(x, 5, x, 9, shade(c, 0.15));
      break;
    }
    case "cap": {
      const c = "#3d6bd6";
      p.rect(9, 5, 22, 10, c);
      p.hline(11, 20, 4, c);
      p.rect(3, 10, 12, 11, shade(c, -0.25));
      p.set(16, 7, WHITE);
      break;
    }
    case "headphones":
      p.hline(11, 20, 3, "#33333b");
      p.pts([[9, 4], [10, 4], [21, 4], [22, 4], [8, 5], [23, 5], [8, 6], [23, 6]], "#33333b");
      p.rect(5, 12, 8, 18, "#e0567a");
      p.rect(23, 12, 26, 18, "#e0567a");
      p.rect(7, 7, 7, 11, "#33333b");
      p.rect(24, 7, 24, 11, "#33333b");
      break;
    case "flower":
      p.pts([[21, 8], [23, 8], [22, 7], [22, 9], [21, 10], [23, 10]], "#f28bb0");
      p.set(22, 8, "#f5d04e");
      break;
    case "cat_ears":
      for (const [x0, dir] of [[9, 1], [22, -1]] as const) {
        p.rect(Math.min(x0, x0 + 3 * dir), 5, Math.max(x0, x0 + 3 * dir), 5, hair);
        p.pts([[x0, 4], [x0 + dir, 4], [x0 + 2 * dir, 4], [x0, 3], [x0 + dir, 3], [x0, 2]], hair);
        p.set(x0 + dir, 4, "#f2a0b4");
      }
      break;
  }
}

export function avatarSvg(cfg: AvatarConfig, opts: { halo?: boolean } = {}) {
  return drawAvatar(cfg, opts).svg();
}
