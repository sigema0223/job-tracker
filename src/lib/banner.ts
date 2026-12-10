// Medieval guild banner: a swallow-tailed cloth on a pole, trimmed and with an emblem.
// Text is escaped; colours come only from the tables below.

export type Rarity = "common" | "rare" | "epic" | "legendary" | "graduated";

export const RARITY: Record<Rarity, { cloth: string; trim: string; ink: string; label: string }> = {
  common: { cloth: "#6f7d8c", trim: "#c9ced6", ink: "#ffffff", label: "일반" },
  rare: { cloth: "#2f64b8", trim: "#9cc3ff", ink: "#ffffff", label: "희귀" },
  epic: { cloth: "#6b3fb5", trim: "#d6b8ff", ink: "#ffffff", label: "영웅" },
  legendary: { cloth: "#b8862b", trim: "#ffe39a", ink: "#3a2608", label: "전설" },
  graduated: { cloth: "#fbf6e6", trim: "#e2b23c", ink: "#6b4a0c", label: "성불" },
};

/** Banner colours bought in the shop override the rarity cloth. */
export const BANNER_STYLES: Record<string, { cloth: string; trim: string; ink: string }> = {
  banner_crimson: { cloth: "#a8323a", trim: "#f2c14e", ink: "#ffffff" },
  banner_forest: { cloth: "#2f6e4b", trim: "#e9d8a6", ink: "#ffffff" },
  banner_royal: { cloth: "#3b2a7a", trim: "#f4c542", ink: "#ffffff" },
  banner_midnight: { cloth: "#1f2a44", trim: "#8fb3ff", ink: "#ffffff" },
  banner_sakura: { cloth: "#f4c1cf", trim: "#ffffff", ink: "#7a3248" },
  banner_mint: { cloth: "#bfe5d3", trim: "#fffaf0", ink: "#2f5e4a" },
};

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function emblem(r: Rarity, x: number, y: number, c: string) {
  // tiny pixel emblems on a 9×9 grid, 3px per pixel
  const shapes: Record<Rarity, string[]> = {
    common: ["..xxxxx..", ".xxxxxxx.", ".xxxxxxx.", ".xxx.xxx.", ".xxx.xxx.", "..xxxxx..", "..xxxxx..", "...xxx...", "....x...."],
    rare: ["....x....", "...xxx...", "..xxxxx..", "xxxxxxxxx", ".xxxxxxx.", "..xxxxx..", "..xx.xx..", ".xx...xx.", "........."],
    epic: ["x...x...x", "xx.xxx.xx", "xxxxxxxxx", "xxxxxxxxx", ".xxxxxxx.", ".xxxxxxx.", "..xxxxx..", "...xxx...", "....x...."],
    legendary: ["x..x.x..x", "xx.xxx.xx", "xxxxxxxxx", "xxxxxxxxx", "xxxxxxxxx", ".........", "xxxxxxxxx", "xxxxxxxxx", "........."],
    graduated: ["..xxxxx..", ".x.....x.", "..xxxxx..", ".........", "...xxx...", "..xxxxx..", "..xxxxx..", "...xxx...", "..xxxxx.."],
  };
  let out = "";
  shapes[r].forEach((row, j) =>
    [...row].forEach((ch, i) => {
      if (ch === "x") out += `<rect x="${x + i * 3}" y="${y + j * 3}" width="3" height="3" fill="${c}"/>`;
    }),
  );
  return out;
}

export function bannerSvg(text: string, rarity: Rarity, style?: string) {
  const base = RARITY[rarity] ?? RARITY.common;
  const s = (style && BANNER_STYLES[style]) || base;
  const W = 260;
  const H = 76;
  const cloth = `M14 10 H${W - 4} L${W - 26} ${H / 2 + 3} L${W - 4} ${H - 4} H14 Z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(text)}">
<rect x="6" y="2" width="6" height="${H - 2}" fill="#6b4428"/><rect x="4" y="0" width="10" height="5" fill="${s.trim}"/>
<rect x="2" y="7" width="${W - 6}" height="4" fill="#6b4428"/>
<path d="${cloth}" fill="${s.cloth}"/>
<path d="${cloth}" fill="none" stroke="${s.trim}" stroke-width="3" stroke-dasharray="${rarity === "common" ? "0" : "6 3"}"/>
<path d="M20 16 H${W - 18}" stroke="${s.trim}" stroke-opacity=".5" stroke-width="1"/>
<circle cx="44" cy="${H / 2 + 3}" r="19" fill="${s.trim}" fill-opacity=".25" stroke="${s.trim}" stroke-width="2"/>
${emblem(rarity, 31, H / 2 - 10, s.trim)}
<text x="${(70 + W - 30) / 2}" y="${H / 2 + 11}" text-anchor="middle" font-family="Jua, 'Pretendard Variable', sans-serif" font-size="24" fill="${s.ink}">${esc(text)}</text>
</svg>`;
}
