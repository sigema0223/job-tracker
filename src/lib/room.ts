// 64×48 pixel room. Furniture sits in fixed spots so it always looks tidy.
import { Px, shade } from "./pixel";
import { HAIR_COLORS, OUTFIT_COLORS, SKINS, type AvatarConfig } from "./avatar";

export const WALLS: Record<string, [string, string]> = {
  wall_cream: ["#f4ead8", "#ebdcc3"],
  wall_mint: ["#d8efe4", "#c3e3d4"],
  wall_navy: ["#2f3a5f", "#3a4772"],
  wall_pink: ["#f7dde3", "#efc9d2"],
  wall_butter: ["#fbf1cc", "#f4e4ab"],
  wall_lilac: ["#e9e2f6", "#ddd3ef"],
};
export const FLOORS: Record<string, [string, string]> = {
  floor_wood: ["#c8935c", "#b07c48"],
  floor_tile: ["#e3e3e8", "#cfcfd6"],
  floor_carpet: ["#8fa6c9", "#7f96bb"],
  floor_check: ["#fbf3ec", "#f2cdd5"],
};

/** Draw order back → front. Each entry: item id and its box (used for shop previews). */
export const FURNITURE: { id: string; box: [number, number, number, number] }[] = [
  { id: "fairy_lights", box: [0, 0, 64, 6] },
  { id: "rain_window", box: [23, 4, 18, 19] },
  { id: "cloud_lamp", box: [51, 0, 13, 14] },
  { id: "bookshelf", box: [5, 5, 14, 24] },
  { id: "mini_shelf", box: [18, 7, 7, 10] },
  { id: "poster", box: [43, 5, 11, 14] },
  { id: "trophy", box: [43, 16, 12, 9] },
  { id: "rug", box: [22, 39, 21, 9] },
  { id: "bed", box: [1, 23, 22, 18] },
  { id: "teddy", box: [9, 22, 10, 10] },
  { id: "plant", box: [21, 25, 7, 14] },
  { id: "desk", box: [41, 23, 18, 18] },
  { id: "lamp", box: [56, 12, 8, 28] },
  { id: "cocoa", box: [23, 11, 8, 10] },
  { id: "succulent", box: [28, 12, 9, 9] },
  { id: "strawberry_milk", box: [35, 10, 6, 11] },
  { id: "tangerines", box: [43, 38, 12, 10] },
  { id: "sleep_cat", box: [1, 36, 17, 12] },
  { id: "dog", box: [17, 37, 9, 10] },
  { id: "cat", box: [36, 38, 8, 9] },
];

const WOOD = "#8b5a3c";
const WOOD_L = "#a8754d";

export function drawRoom(opts: {
  wall?: string;
  floor?: string;
  items: string[]; // furniture ids to show
  avatar?: AvatarConfig;
}) {
  const p = new Px(64, 48);
  const [w1, w2] = WALLS[opts.wall ?? ""] ?? WALLS.wall_cream;
  const [f1, f2] = FLOORS[opts.floor ?? ""] ?? FLOORS.floor_wood;
  const has = new Set(opts.items);

  // wall with stripes / pattern
  p.rect(0, 0, 63, 33, w1);
  for (let x = 2; x < 64; x += 5) p.rect(x, 0, x, 33, w2);
  // baseboard + floor
  p.rect(0, 34, 63, 35, shade(w1, -0.25));
  p.rect(0, 36, 63, 47, f1);
  if (opts.floor === "floor_check") {
    for (let y = 36; y < 48; y++) for (let x = 0; x < 64; x++) if ((Math.floor(x / 4) + Math.floor((y - 36) / 3)) % 2) p.set(x, y, f2);
  } else if ((opts.floor ?? "floor_wood") === "floor_tile") {
    for (let x = 0; x < 64; x += 6) p.rect(x, 36, x, 47, f2);
    for (let y = 39; y < 48; y += 4) p.hline(0, 63, y, f2);
  } else {
    for (let y = 38; y < 48; y += 3) p.hline(0, 63, y, f2);
    for (let y = 36; y < 48; y += 3) for (let x = (y * 7) % 11; x < 64; x += 11) p.set(x, y, f2);
  }

  // window (always there)
  p.rect(25, 5, 38, 19, "#ffffff");
  p.rect(26, 6, 37, 18, "#bfe1f7");
  p.rect(26, 6, 37, 9, "#d7eefc");
  p.rect(31, 6, 32, 18, "#ffffff");
  p.hline(26, 37, 12, "#ffffff");
  p.pts([[28, 8], [29, 8], [34, 15], [35, 15], [36, 15]], "#ffffff");
  p.rect(24, 20, 39, 21, "#d9c3a3");

  for (const f of FURNITURE) if (has.has(f.id)) drawItem(p, f.id, has.has("bed"));
  if (opts.avatar) drawSprite(p, opts.avatar, 29, 31);
  return p;
}

function drawItem(p: Px, id: string, bedHere = false) {
  switch (id) {
    case "fairy_lights": {
      const bulbs = ["#f5d04e", "#f28bb0", "#7fd1a8", "#7fb0ff"];
      for (let x = 1; x < 63; x++) p.set(x, 2 + Math.round(Math.sin(x / 3) * 0.8), "#5a5a5a");
      for (let x = 3, i = 0; x < 63; x += 5, i++) p.rect(x, 3 + Math.round(Math.sin(x / 3) * 0.8), x, 4 + Math.round(Math.sin(x / 3) * 0.8), bulbs[i % 4]);
      break;
    }
    case "bookshelf": {
      p.rect(5, 5, 18, 27, WOOD);
      p.rect(6, 6, 17, 26, "#5e3c28");
      for (const y of [12, 19, 26]) p.hline(5, 18, y, WOOD_L);
      const books = ["#c4463f", "#3f5ea8", "#6cbf73", "#f2cf4a", "#8a6cd1", "#f0a03c", "#e889b3"];
      let i = 0;
      for (const top of [7, 14, 21]) for (let x = 7; x <= 16; x += 2, i++) p.rect(x, top + (i % 2), x, top + 4, books[i % books.length]);
      break;
    }
    case "poster":
      p.rect(43, 5, 53, 15, "#ffffff");
      p.rect(44, 6, 52, 14, "#ffcf8a");
      p.ellipse(50, 8, 1.6, 1.6, "#ff8a5b");
      for (let x = 44; x <= 52; x++) p.rect(x, 14 - Math.max(0, 4 - Math.abs(x - 47)), x, 14, "#4f9b5a");
      break;
    case "trophy":
      p.rect(43, 23, 54, 24, WOOD_L);
      p.rect(46, 17, 49, 19, "#f4c542");
      p.pts([[45, 17], [50, 17], [45, 18], [50, 18]], "#e0a92a");
      p.rect(47, 20, 48, 20, "#e0a92a");
      p.rect(46, 21, 49, 22, "#c98f1e");
      p.set(46, 17, "#fff1b8");
      p.rect(51, 20, 53, 22, "#c0c0c8");
      p.set(52, 19, "#c0c0c8");
      break;
    case "rug":
      p.ellipse(32, 43, 10, 3.6, "#d97a6a");
      p.ellipse(32, 43, 8, 2.4, "#f2c4b0");
      p.ellipse(32, 43, 6, 1.4, "#d97a6a");
      break;
    case "bed":
      p.rect(2, 24, 4, 38, WOOD);
      p.rect(4, 31, 21, 37, "#f7f3ee");
      p.rect(9, 31, 21, 37, "#7fa6d9");
      p.hline(9, 21, 31, "#a9c5ea");
      p.rect(5, 29, 8, 31, "#ffffff");
      p.rect(4, 38, 21, 38, WOOD);
      p.pts([[4, 39], [21, 39]], "#5e3c28");
      break;
    case "plant":
      p.rect(22, 33, 26, 37, "#c56a45");
      p.hline(22, 26, 33, "#d98560");
      p.ellipse(24, 29, 2.8, 4, "#4f9b5a");
      p.pts([[23, 27], [25, 29], [24, 31], [22, 30]], "#74bd73");
      break;
    case "desk":
      p.rect(42, 29, 57, 30, WOOD_L);
      p.rect(43, 31, 43, 39, WOOD);
      p.rect(56, 31, 56, 39, WOOD);
      p.rect(50, 31, 55, 34, WOOD);
      p.set(52, 32, "#f2cf4a");
      p.rect(45, 24, 52, 28, "#3a3f4b");
      p.rect(46, 25, 51, 27, "#3a4a6b");
      p.pts([[47, 25], [48, 26], [50, 25]], "#7fb0ff");
      p.hline(44, 53, 28, "#9aa0ad");
      p.rect(54, 26, 55, 28, "#ffffff");
      break;
    case "lamp":
      p.rect(59, 18, 59, 36, "#4a4a52");
      p.rect(57, 37, 61, 38, "#4a4a52");
      p.rect(56, 13, 62, 17, "#f2c46b");
      p.hline(57, 61, 12, "#f2c46b");
      p.hline(56, 62, 17, "#e0a94a");
      break;
    case "rain_window": {
      p.rect(26, 6, 37, 18, "#9fb3c8");
      p.rect(26, 6, 37, 8, "#8ea3ba");
      p.rect(31, 6, 32, 18, "#ffffff");
      p.hline(26, 37, 12, "#ffffff");
      for (const [x, y, n] of [[27, 7, 2], [29, 9, 2], [34, 7, 3], [36, 10, 1], [27, 13, 2], [30, 15, 2], [34, 14, 2], [36, 16, 2]] as [number, number, number][])
        p.rect(x, y, x, y + n - 1, "#dce8f3");
      p.pts([[29, 17], [35, 11]], "#eaf2f9");
      break;
    }
    case "cloud_lamp": {
      p.rect(58, 0, 58, 5, "#8a8590");
      const puffs: [number, number, number, number][] = [[55.5, 8.5, 2.4, 2.2], [59.5, 7.5, 2.9, 2.6], [58, 9.6, 5, 1.6]];
      for (const [x, y, rx, ry] of puffs) p.ellipse(x, y, rx + 1, ry + 1, "#d9d3e4");
      for (const [x, y, rx, ry] of puffs) p.ellipse(x, y, rx, ry, "#fffdf7");
      p.recolor(52, 10, 63, 11, "#fffdf7", "#ece7f2");
      p.pts([[55, 13], [58, 13], [61, 13]], "#f6d77a");
      break;
    }
    case "mini_shelf":
      p.art(19, 8, ["......", "a...g.", "ab.ggg", "abcgg.", "abcpp.", "wwwwww", ".k..k."], {
        a: "#e8899a",
        b: "#8fb3e0",
        c: "#f2d07a",
        g: "#7cbf8a",
        p: "#f4f0ea",
        w: WOOD_L,
        k: WOOD,
      });
      break;
    case "teddy": {
      // sits on the bed, or on the floor when there is no bed
      const y = bedHere ? 24 : 31;
      p.art(10, y, ["ee...ee", "eBBBBBe", "BBkBkBB", "BBmnmBB", ".rrrrr.", "aBBBBBa", ".BB.BB."], {
        e: "#a8794e",
        B: "#cf9f6e",
        k: "#2a2230",
        m: "#ecd2b2",
        n: "#5a3a2a",
        r: "#f28bb0",
        a: "#a8794e",
      });
      break;
    }
    case "cocoa":
      p.art(24, 12, ["..s.s.", ".s.s..", "..s.s.", "MccmM.", "MMMMMh", "MMwMM.h", "MMMMMh", ".MMM.."], {
        s: "#d9d2dc",
        M: "#f4b6c8",
        h: "#e391aa",
        c: "#7a4a32",
        m: "#fffaf0",
        w: "#fffaf0",
      });
      break;
    case "succulent":
      p.art(29, 13, ["...t...", ".t.g.t.", ".glglg.", "gglglgg", ".ggggg.", ".PPPPP.", "..PPP.."], {
        g: "#7cbf8a",
        l: "#a8dab0",
        t: "#f2a0b4",
        P: "#f6e2c8",
      });
      break;
    case "strawberry_milk":
      p.art(36, 11, ["..y.", "..y.", ".pp.", "pppp", "pwwp", "pwrp", "pwwp", "pppp", "dddd"], {
        y: "#f2cf4a",
        p: "#f6b3c4",
        w: "#ffffff",
        r: "#e04a5a",
        d: "#e391aa",
      });
      break;
    case "tangerines":
      p.art(44, 39, ["...g.......", "..ooo.oog..", ".oOoooOoo..", "oooooooooo.", "wWwWwWwWwW.", ".wWwWwWwW..", "..wwwwww..."], {
        g: "#5faa5f",
        o: "#f39a3c",
        O: "#ffc27a",
        w: "#c99a5e",
        W: "#b5844a",
      });
      break;
    case "sleep_cat":
      p.art(2, 37, [
        "e.....e........",
        "eeBBBee..SSSS..",
        "BBBBBBBBSBBBBB.",
        "BkkBkkBBBSBBSBB",
        "BBBBpBBBBBBBBBB",
        ".BtttttttttBBB.",
        "PPPPPPPPPPPPPPP",
        "PPPPPPPPPPPPPPP",
        "PPPPPPPPPPPPPPP",
        ".DDDDDDDDDDDDD.",
      ], {
        e: "#a89f98",
        B: "#cfc8c2",
        S: "#a89f98",
        k: "#6f6670",
        p: "#f2a0b4",
        t: "#a89f98",
        P: "#f4b6c8",
        D: "#e391aa",
      });
      break;
    case "dog":
      p.rect(18, 41, 24, 44, "#f1e3cf");
      p.rect(19, 38, 22, 41, "#f1e3cf");
      p.pts([[18, 38], [18, 39], [23, 38], [23, 39]], "#b98a5e");
      p.pts([[20, 39], [21, 39]], "#2a2230");
      p.set(20, 40, "#2a2230");
      p.rect(18, 45, 18, 45, "#b98a5e");
      p.rect(24, 45, 24, 45, "#b98a5e");
      p.pts([[25, 41], [25, 40]], "#f1e3cf");
      break;
    case "cat":
      p.rect(37, 42, 42, 45, "#e8a24f");
      p.rect(37, 39, 41, 42, "#e8a24f");
      p.pts([[37, 38], [41, 38]], "#e8a24f");
      p.pts([[38, 40], [40, 40]], "#2a2230");
      p.pts([[43, 43], [43, 42], [43, 41]], "#e8a24f");
      p.pts([[38, 44], [40, 44], [42, 44]], "#d18837");
      break;
  }
}

/** Little standing version of the profile avatar. */
function drawSprite(p: Px, a: AvatarConfig, x: number, y: number) {
  const skin = SKINS[a.skin] ?? SKINS[1];
  const hair = HAIR_COLORS[a.hairColor] ?? HAIR_COLORS[0];
  const shirt = a.outfit === "shirt_tie" ? "#f4f4f2" : OUTFIT_COLORS[a.outfitColor] ?? OUTFIT_COLORS[4];
  p.rect(x, y + 1, x + 5, y + 6, skin);
  p.rect(x - 1, y, x + 6, y + 1, hair);
  p.rect(x - 1, y + 2, x - 1, y + 4, hair);
  p.rect(x + 6, y + 2, x + 6, y + 4, hair);
  p.pts([[x + 1, y + 4], [x + 4, y + 4]], "#2a2230");
  p.pts([[x + 1, y + 5], [x + 4, y + 5]], "#f3a8a6");
  p.rect(x, y + 7, x + 5, y + 11, shirt);
  p.rect(x - 1, y + 8, x - 1, y + 10, skin);
  p.rect(x + 6, y + 8, x + 6, y + 10, skin);
  if (a.outfit === "shirt_tie" || a.outfit === "suit") p.rect(x + 2, y + 7, x + 3, y + 10, OUTFIT_COLORS[a.outfitColor]);
  p.rect(x + 1, y + 12, x + 2, y + 13, "#4a4a52");
  p.rect(x + 3, y + 12, x + 4, y + 13, "#4a4a52");
  p.rect(x, y + 14, x + 2, y + 14, "#2a2230");
  p.rect(x + 3, y + 14, x + 5, y + 14, "#2a2230");
}

export function roomSvg(opts: Parameters<typeof drawRoom>[0]) {
  return drawRoom(opts).svg();
}

/** Crop of a single item for the shop card. */
export function furniturePreviewSvg(id: string) {
  const f = FURNITURE.find((x) => x.id === id);
  if (!f) return "";
  const p = new Px(64, 48);
  p.rect(0, 0, 63, 47, "#f4ead8");
  drawItem(p, id, true);
  return p.svg({ crop: f.box });
}
