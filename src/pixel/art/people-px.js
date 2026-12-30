// people-px.js: tiny software pixel buffer shared by the character painters (people, vehicles, animals).
// Pure: no DOM except creating canvases in toCanvas(). Binary alpha by construction (a pixel is 0 or opaque).
// Colours are packed ABGR uint32 (little-endian ImageData order). `C(hex)` packs, `unpack` reads.
import { makeCanvas, shade } from './palette.js';

const memo = new Map();
export function C(hex) {
  let v = memo.get(hex);
  if (v === undefined) { const n = parseInt(hex.slice(1), 16); v = (0xff000000 | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; memo.set(hex, v); }
  return v;
}
export const rgb = (c) => [c & 255, (c >> 8) & 255, (c >> 16) & 255];
export const pack = (r, g, b) => (0xff000000 | (Math.max(0, Math.min(255, b | 0)) << 16) | (Math.max(0, Math.min(255, g | 0)) << 8) | Math.max(0, Math.min(255, r | 0))) >>> 0;
export function hexOf(c) { return '#' + ((1 << 24) | ((c & 255) << 16) | (c & 0xff00) | ((c >> 16) & 255)).toString(16).slice(1); }
export const numHex = (n) => '#' + (n & 0xffffff).toString(16).padStart(6, '0');

// Hue-shifted ramp for one material: hi (lit, warm), b (base), sh (shade, cool), ol (deep, for details).
const rcache = new Map();
export function ramp(hex) {
  let r = rcache.get(hex);
  if (!r) { r = { hi: C(shade(hex, 0.3)), hi2: C(shade(hex, 0.55)), b: C(hex), sh: C(shade(hex, -0.28)), sh2: C(shade(hex, -0.5)), ol: C(shade(hex, -0.62)), hex }; rcache.set(hex, r); }
  return r;
}
// Darker, cooler, slightly saturated version of a packed colour: the selective outline.
export function darken(c, k = 0.5) {
  const r = c & 255, g = (c >> 8) & 255, b = (c >> 16) & 255;
  return pack(r * (1 - k) + 34 * k * 0.8, g * (1 - k) + 24 * k * 0.8, b * (1 - k) + 56 * k);
}

export class Px {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Uint32Array(w * h); }
  set(x, y, c) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c; }
  get(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.d[y * this.w + x]; }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); }
  // centred row of width w around cx
  row(cx, y, w, c) { const x0 = cx - (w >> 1); for (let i = 0; i < w; i++) this.set(x0 + i, y, c); }
  // shaded rect: highlight on top-left, shade bottom-right. Small rects are flat + one shade edge.
  box(x, y, w, h, r, lit = true) {
    this.rect(x, y, w, h, r.b);
    if (w >= 3 && h >= 2 && lit) { for (let i = 0; i < w; i++) this.set(x + i, y, r.hi); for (let j = 1; j < h; j++) this.set(x, y + j, r.hi); }
    if (w >= 2) for (let j = 0; j < h; j++) this.set(x + w - 1, y + j, r.sh);
    if (h >= 3) for (let i = 0; i < w; i++) this.set(x + i, y + h - 1, r.sh);
  }
  blit(src, dx, dy, sx = 0, sy = 0, sw = src.w, sh = src.h) {
    for (let j = 0; j < sh; j++) for (let i = 0; i < sw; i++) { const c = src.d[(sy + j) * src.w + sx + i]; if (c) this.set(dx + i, dy + j, c); }
  }
  clear() { this.d.fill(0); }
  count() { let n = 0; for (let i = 0; i < this.d.length; i++) if (this.d[i]) n++; return n; }
  toCanvas() {
    const { c, g } = makeCanvas(this.w, this.h);
    const id = g.createImageData(this.w, this.h); new Uint32Array(id.data.buffer).set(this.d); g.putImageData(id, 0, 0);
    return c;
  }
}

// Add a 1px coloured outline around the silhouette: each empty pixel touching an opaque one (4-neighbour)
// takes a darkened copy of that neighbour, preferring the neighbour below/right of it (so the dark edge
// sits where the shade is). Returns the same Px.
export function outline(px, k = 0.55) {
  const { w, h, d } = px, add = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (d[y * w + x]) continue;
    const n = [px.get(x, y + 1), px.get(x + 1, y), px.get(x - 1, y), px.get(x, y - 1)];
    const c = n[0] || n[1] || n[2] || n[3];
    if (c) add.push(y * w + x, darken(c, k));
  }
  for (let i = 0; i < add.length; i += 2) d[add[i]] = add[i + 1];
  return px;
}
// Make `glow` a mask copy: only opaque where `src` has the colour mark. Used for emissive layers.
export function mirrorH(px) {
  const o = new Px(px.w, px.h);
  for (let y = 0; y < px.h; y++) for (let x = 0; x < px.w; x++) o.d[y * px.w + (px.w - 1 - x)] = px.d[y * px.w + x];
  return o;
}
// Pack frames (all fw x fh) into a grid sheet. Returns { canvas, frames:[{x,y,w,h}] }.
export function packSheet(list, fw, fh, cols) {
  const rows = Math.ceil(list.length / cols), sheet = new Px(cols * fw, rows * fh), frames = [];
  list.forEach((f, i) => { const x = (i % cols) * fw, y = Math.floor(i / cols) * fh; sheet.blit(f, x, y); frames.push({ x, y, w: fw, h: fh }); });
  return { px: sheet, frames };
}
// Small deterministic hash for texture noise.
export const hash2 = (x, y, s = 0) => { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export { shade };
