// Tiny pixel canvas that renders to a crisp SVG string.
// Only colours from our own palettes ever reach the SVG, never user text.

export class Px {
  readonly w: number;
  readonly h: number;
  private g: (string | null)[];

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.g = new Array(w * h).fill(null);
  }

  set(x: number, y: number, c: string) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.g[y * this.w + x] = c;
  }

  get(x: number, y: number) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.g[y * this.w + x];
  }

  /** inclusive rectangle */
  rect(x0: number, y0: number, x1: number, y1: number, c: string) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, c);
  }

  /** horizontal span */
  hline(x0: number, x1: number, y: number, c: string) {
    this.rect(x0, y, x1, y, c);
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, c: string) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x - cx) / rx;
        const dy = (y - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.set(x, y, c);
      }
  }

  pts(list: [number, number][], c: string) {
    for (const [x, y] of list) this.set(x, y, c);
  }

  /** Little sprite from rows of characters; a character missing from `pal` (e.g. ".") is transparent. */
  art(x0: number, y0: number, rows: string[], pal: Record<string, string>) {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const c = pal[row[i]];
        if (c) this.set(x0 + i, y0 + j, c);
      }
    });
  }

  /** Replace only pixels that already hold colour `from` inside a box (for shading). */
  recolor(x0: number, y0: number, x1: number, y1: number, from: string, to: string) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (this.get(x, y) === from) this.set(x, y, to);
  }

  svg(opts: { title?: string; crop?: [number, number, number, number] } = {}) {
    const [cx, cy, cw, ch] = opts.crop ?? [0, 0, this.w, this.h];
    let out = "";
    for (let y = cy; y < cy + ch; y++) {
      let x = cx;
      while (x < cx + cw) {
        const c = this.g[y * this.w + x];
        if (!c) {
          x++;
          continue;
        }
        let run = 1;
        while (x + run < cx + cw && this.g[y * this.w + x + run] === c) run++;
        out += `<rect x="${x - cx}" y="${y - cy}" width="${run}" height="1" fill="${c}"/>`;
        x += run;
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cw} ${ch}" shape-rendering="crispEdges" role="img">${out}</svg>`;
  }
}

/** Darken (t<0) or lighten (t>0) a #rrggbb colour. */
export function shade(hex: string, t: number) {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) =>
    Math.round(t < 0 ? v * (1 + t) : v + (255 - v) * t),
  );
  return "#" + ch.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("");
}

/** Small deterministic PRNG from a string seed. */
export function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  let s = h >>> 0 || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}
