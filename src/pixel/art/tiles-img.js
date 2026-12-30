// tiles-img.js: tiny software pixel buffer + noise helpers shared by the terrain painters
// (tiles*.js, nature*.js, props*.js). Pure: no DOM except toCanvas(). No Math.random.
//
// Img stores ABGR uint32 (0 = fully transparent). Colours are '#rrggbb' strings or 0xRRGGBB ints.
import { makeCanvas } from './palette.js';

const packCache = new Map();
export function pack(c) {
  if (typeof c === 'number') c = '#' + c.toString(16).padStart(6, '0');
  let v = packCache.get(c);
  if (v === undefined) {
    const n = parseInt(c.slice(1), 16);
    v = (0xff000000 | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
    packCache.set(c, v);
  }
  return v;
}
export function hexOf(p) { return '#' + (((p & 255) << 16) | (p & 0xff00) | ((p >> 16) & 255)).toString(16).padStart(6, '0'); }
// Hue-shifted shade of a packed pixel (k<0 toward cool violet shadow, k>0 toward warm light).
export function shadeP(p, k) {
  if (!p) return 0;
  let r = p & 255, g = (p >> 8) & 255, b = (p >> 16) & 255;
  if (k < 0) { const t = -k; r = r * (1 - t) + 40 * t; g = g * (1 - t) + 34 * t; b = b * (1 - t) + 70 * t; }
  else { r = r * (1 - k) + 255 * k; g = g * (1 - k) + 236 * k; b = b * (1 - k) + 190 * k; }
  return (0xff000000 | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r)) >>> 0;
}
export function mixHex(a, b, t) {
  const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16); const f = (s) => Math.round(((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t);
  return '#' + ((1 << 24) | (f(16) << 16) | (f(8) << 8) | f(0)).toString(16).slice(1);
}

export class Img {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Uint32Array(w * h); }
  clone() { const o = new Img(this.w, this.h); o.d.set(this.d); return o; }
  get(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.d[y * this.w + x]; }
  setP(x, y, p) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = p; }
  set(x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c === 0 ? 0 : pack(c); }
  // wrapped set (for seamless tiles)
  wset(x, y, c) { this.d[(((y % this.h) + this.h) % this.h) * this.w + (((x % this.w) + this.w) % this.w)] = pack(c); }
  wget(x, y) { return this.d[(((y % this.h) + this.h) % this.h) * this.w + (((x % this.w) + this.w) % this.w)]; }
  clear() { this.d.fill(0); return this; }
  fill(c) { this.d.fill(pack(c)); return this; }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); return this; }
  hline(x, y, w, c) { for (let i = 0; i < w; i++) this.set(x + i, y, c); return this; }
  vline(x, y, h, c) { for (let j = 0; j < h; j++) this.set(x, y + j, c); return this; }
  line(x0, y0, x1, y1, c) {
    x0 |= 0; y0 |= 0; x1 |= 0; y1 |= 0; const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
    for (;;) { this.set(x0, y0, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
    return this;
  }
  // filled ellipse; fn(x,y,nx,ny,d) may return a colour (or 0/undefined to skip). nx,ny in -1..1, d = normalised radius.
  ell(cx, cy, rx, ry, fn) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry, d = nx * nx + ny * ny;
      if (d <= 1) { const c = typeof fn === 'function' ? fn(x, y, nx, ny, Math.sqrt(d)) : fn; if (c) this.set(x, y, c); }
    }
    return this;
  }
  disc(cx, cy, r, fn) { return this.ell(cx, cy, r, r, fn); }
  blit(src, ox, oy, flipX = false) {
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) { const p = src.d[y * src.w + x]; if (p) this.setP(ox + (flipX ? src.w - 1 - x : x), oy + y, p); }
    return this;
  }
  // new image mirrored / transposed
  flipH() { const o = new Img(this.w, this.h); for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) o.d[y * this.w + x] = this.d[y * this.w + this.w - 1 - x]; return o; }
  transpose() { const o = new Img(this.h, this.w); for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) o.d[x * this.h + y] = this.d[y * this.w + x]; return o; }
  // selective outline: every transparent pixel 4-adjacent to an opaque one becomes a darker version of that neighbour
  outline(k = -0.55, diag = false) {
    const o = this.clone();
    for (let y = -1; y <= this.h; y++) for (let x = -1; x <= this.w; x++) {
      if (this.get(x, y)) continue;
      let best = 0, hit = 0;
      const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]]; if (diag) nb.push([1, 1], [-1, 1], [1, -1], [-1, -1]);
      for (const [dx, dy] of nb) { const p = this.get(x + dx, y + dy); if (p) { hit++; if (!best || dy > 0) best = p; } }
      if (hit) o.setP(x, y, shadeP(best, k));
    }
    return o;
  }
  trim() {
    let x0 = this.w, y0 = this.h, x1 = -1, y1 = -1;
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.d[y * this.w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return { x0, y0, x1, y1 };
  }
  toCanvas() {
    const { c, g } = makeCanvas(this.w, this.h); const id = g.createImageData(this.w, this.h); new Uint32Array(id.data.buffer).set(this.d); g.putImageData(id, 0, 0); return c;
  }
}

// ---- deterministic noise ----
export function h2(x, y, s = 0) { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
const sm = (t) => t * t * (3 - 2 * t);
// value noise that repeats every `period` pixels (lattice step = cell); returns 0..1
export function pnoise(x, y, s = 0, cell = 4, period = 16) {
  const n = Math.max(1, Math.round(period / cell)); const fx = x / cell, fy = y / cell; const ix = Math.floor(fx), iy = Math.floor(fy); const tx = sm(fx - ix), ty = sm(fy - iy);
  const v = (a, b) => h2(((a % n) + n) % n, ((b % n) + n) % n, s);
  return (v(ix, iy) * (1 - tx) + v(ix + 1, iy) * tx) * (1 - ty) + (v(ix, iy + 1) * (1 - tx) + v(ix + 1, iy + 1) * tx) * ty;
}
// non-periodic value noise for sprites
export function vnoise(x, y, s = 0, cell = 4) {
  const fx = x / cell, fy = y / cell; const ix = Math.floor(fx), iy = Math.floor(fy); const tx = sm(fx - ix), ty = sm(fy - iy);
  return (h2(ix, iy, s) * (1 - tx) + h2(ix + 1, iy, s) * tx) * (1 - ty) + (h2(ix, iy + 1, s) * (1 - tx) + h2(ix + 1, iy + 1, s) * tx) * ty;
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const bayer = (x, y) => (BAYER[((y & 3) << 2) | (x & 3)] + 0.5) / 16;

// Sprite packaging helper: {canvas,w,h,ax,ay,...extra}
export function sprite(img, ax, ay, extra = {}) { return { canvas: img.toCanvas(), w: img.w, h: img.h, ax, ay, ...extra }; }
// Animation frames drawn side by side: frames = array of Img (same size). glows optional.
export function sheet(imgs, ax, ay, glows) {
  const w = imgs[0].w, h = imgs[0].h; const big = new Img(w * imgs.length, h); imgs.forEach((im, i) => big.blit(im, i * w, 0));
  const out = { canvas: big.toCanvas(), w, h, ax, ay, frames: imgs.map((_, i) => ({ x: i * w, y: 0, w, h })) };
  if (glows && glows.some(Boolean)) { const gb = new Img(w * imgs.length, h); glows.forEach((im, i) => im && gb.blit(im, i * w, 0)); out.glow = gb.toCanvas(); }
  return out;
}
export function shadeHex(hex, k) { return hexOf(shadeP(pack(hex), k)); }
