// Finds a building's façade windows in its own painted pixels (pure: runs in the paint worker or on the main thread).
// Glass panes (exact RAMP.glass colours, as buildings-facade.js / buildings-shop.js paint them) plus everything lit in
// the glow mask, on the façade rows (facadeY..ay). Components a glazing bar or curtain splits are merged; lit sign
// boards and sparse glints are dropped. Also the first opaque row per 8 px column (the roof line, for the plume).
import { RAMP } from './art/palette.js';

const GLASS = new Set(RAMP.glass.slice(0, 4).map((h) => parseInt(h.slice(1), 16)));

// painter output → { ax, ay, w, facadeY, wins:[{x,y,w,h,ground}], top:[first opaque row per 8 px column], doors }
export function analyse(out) {
  const W = out.w ?? out.canvas.width, H = out.h ?? out.canvas.height, ay = out.ay, fy = Math.max(0, Math.min(ay, out.facadeY ?? ay));
  const px = out.canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
  const gl = out.glow && out.glow.width === W && out.glow.height === H ? out.glow.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data : null;
  const top = []; for (let x = 0; x < W; x += 8) { let y = 0; while (y < H && px[(y * W + x) * 4 + 3] < 128) y++; top.push(y); }
  const y0 = fy, y1 = Math.min(H - 1, ay), RH = y1 - y0 + 1; if (RH <= 2) return { ax: out.ax, ay, w: W, facadeY: fy, wins: [], top, doors: out.doors || [] };
  const m = new Uint8Array(W * RH);
  for (let y = y0; y <= y1; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4; if (px[i + 3] < 128) continue;
    const glass = GLASS.has((px[i] << 16) | (px[i + 1] << 8) | px[i + 2]), lit = gl && gl[i + 3] > 127;
    if (glass || lit) m[(y - y0) * W + x] = glass ? 1 : 2;
  }
  // connected components (4-neighbour), as boxes
  const boxes = [], st = new Int32Array(W * RH);
  for (let s = 0; s < m.length; s++) {
    if (m[s] === 0 || m[s] > 2) continue;
    let n = 0, x0 = 1e9, x1 = -1, ya = 1e9, yb = -1, glass = 0, cnt = 0; st[n++] = s; const tag = m[s]; m[s] = 3;
    while (n) {
      const k = st[--n], x = k % W, y = (k / W) | 0; cnt++; if (tag === 1) glass++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < ya) ya = y; if (y > yb) yb = y;
      const nb = [k - 1, k + 1, k - W, k + W];
      for (let j = 0; j < 4; j++) { const q = nb[j]; if (q < 0 || q >= m.length || m[q] === 0 || m[q] > 2) continue; if ((j === 0 && x === 0) || (j === 1 && x === W - 1)) continue; m[q] = 3; st[n++] = q; }
    }
    boxes.push({ x0, x1, y0: ya + y0, y1: yb + y0, glass: glass > 0, cnt });
  }
  // merge boxes split by glazing bars / curtains (gap ≤ 2 px)
  for (let again = true; again;) {
    again = false;
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      if (a.x0 - 2 > b.x1 || b.x0 - 2 > a.x1 || a.y0 - 2 > b.y1 || b.y0 - 2 > a.y1) continue;
      a.x0 = Math.min(a.x0, b.x0); a.x1 = Math.max(a.x1, b.x1); a.y0 = Math.min(a.y0, b.y0); a.y1 = Math.max(a.y1, b.y1); a.glass = a.glass || b.glass; a.cnt += b.cnt;
      boxes.splice(j, 1); again = true; j--;
    }
  }
  const wins = [];
  for (const b of boxes) {
    const w = b.x1 - b.x0 + 1, h = b.y1 - b.y0 + 1;
    if (w < 3 || h < 4 || w > 120 || h > 90 || w * h < 14) continue;
    if (!b.glass && h <= 8 && w > h * 2.5) continue; // a lit sign board, not a window
    if (b.cnt < w * h * 0.3) continue;              // sparse: lamp glints, railings
    wins.push({ x: b.x0, y: b.y0, w, h, ground: b.y1 >= ay - 46 });
  }
  wins.sort((a, b) => b.y - a.y || a.x - b.x);
  return { ax: out.ax, ay, w: W, facadeY: fy, wins: wins.slice(0, 28), top, doors: out.doors || [] };
}
