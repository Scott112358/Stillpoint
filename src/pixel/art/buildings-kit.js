// buildings-kit.js — low-level raster kit shared by the building, landmark and interior painters.
// Pure: no THREE, no ctx, no Math.random. Everything paints into a `Pix` (a Uint32 pixel buffer)
// and only becomes a canvas at the end (one putImageData per layer), which keeps the whole town fast.
//
// Exports
//   K                         vertical px per metre (PPM * VSCALE = 12)
//   cint(hex) -> uint32       '#rrggbb' -> packed ABGR (little-endian ImageData order), cached
//   class Pix(w, h)           pixel buffer: set/get/rect/hline/vline/poly/blit/outline/toCanvas/any
//   ramp(hex) -> [5 hex]      hue-shifted ramp dark→light built with palette.shade (index 2 = hex)
//   text(P, x, y, s, col, o)  tiny pixel font (5 px caps, variable width); o = { scale, shadow, bold }
//   textW(s, scale) -> px     width of a string in that font
//   fitText(s, maxW) -> { lines, scale }  1 or 2 lines that fit maxW (drops 'THE ' / wraps)
//   lerpC(a, b, t)            mix two hex colours (for building ramps only; still stepped output)
//   rampU(hex) / uints(arr)   the same ramps as packed uint32 (fast path for per-pixel fills)
import { PPM, VSCALE, shade, makeCanvas } from './palette.js';

export const K = PPM * VSCALE;

const CC = new Map();
export function cint(hex) {
  let v = CC.get(hex); if (v !== undefined) return v;
  const n = parseInt(hex.slice(1, 7), 16);
  v = (0xff000000 | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; CC.set(hex, v); return v;
}

export function lerpC(a, b, t) {
  const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
  const m = (s) => Math.round(((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t);
  return '#' + ((1 << 24) | (m(16) << 16) | (m(8) << 8) | m(0)).toString(16).slice(1);
}

const RC = new Map();
export function ramp(hex) {
  let r = RC.get(hex); if (r) return r;
  r = [shade(hex, -0.48), shade(hex, -0.24), hex, shade(hex, 0.22), shade(hex, 0.46)]; RC.set(hex, r); return r;
}

const RU = new Map();
export function rampU(hex) { let r = RU.get(hex); if (!r) { r = ramp(hex).map(cint); RU.set(hex, r); } return r; }
export const uints = (arr) => arr.map(cint);
// Periodic texture tile (cached by key): fn(u, v) -> uint|hex, sampled with tex(T, u, v) (u, v any integers).
const TT = new Map();
export function texTile(key, w, h, fn) { let T = TT.get(key); if (T) return T; const d = new Uint32Array(w * h); for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) { const c = fn(u, v); d[v * w + u] = typeof c === 'number' ? c : cint(c); } T = { d, w, h }; TT.set(key, T); return T; }
export const tex = (T, u, v) => T.d[(((v % T.h) + T.h) % T.h) * T.w + (((u % T.w) + T.w) % T.w)];

export class Pix {
  constructor(w, h) { this.w = Math.max(1, Math.ceil(w)); this.h = Math.max(1, Math.ceil(h)); this.d = new Uint32Array(this.w * this.h); }
  set(x, y, c) { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= this.w || y >= this.h || c == null) return; this.d[y * this.w + x] = typeof c === 'number' ? c : cint(c); }
  get(x, y) { x |= 0; y |= 0; return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.d[y * this.w + x]; }
  rect(x, y, w, h, c) {
    if (c == null) return; const v = typeof c === 'number' ? c : cint(c);
    let x0 = Math.round(x), y0 = Math.round(y), x1 = Math.round(x + w), y1 = Math.round(y + h);
    if (x0 < 0) x0 = 0; if (y0 < 0) y0 = 0; if (x1 > this.w) x1 = this.w; if (y1 > this.h) y1 = this.h;
    for (let j = y0; j < y1; j++) this.d.fill(v, j * this.w + x0, j * this.w + Math.max(x0, x1));
  }
  // rect with a per-pixel function f(x, y) -> hex|uint|null
  frect(x, y, w, h, f) {
    const x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y)), x1 = Math.min(this.w, Math.round(x + w)), y1 = Math.min(this.h, Math.round(y + h));
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const c = f(i, j); if (c != null) this.d[j * this.w + i] = typeof c === 'number' ? c : cint(c); }
  }
  // fill a rect from a texture tile: texel (u, v) = ((x - ux) mod T.w, (flip ? vy - y : y - vy) mod T.h)
  tfill(x, y, w, h, T, ux, vy, flip = false) {
    const x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y)), x1 = Math.min(this.w, Math.round(x + w)), y1 = Math.min(this.h, Math.round(y + h)); const { d: td, w: tw, h: th } = T;
    for (let j = y0; j < y1; j++) { let v = (flip ? vy - j : j - vy) % th; if (v < 0) v += th; const ro = v * tw, o = j * this.w; let u = (x0 - ux) % tw; if (u < 0) u += tw; for (let i = x0; i < x1; i++) { this.d[o + i] = td[ro + u]; if (++u === tw) u = 0; } }
  }
  hline(x, y, w, c) { this.rect(x, y, w, 1, c); }
  vline(x, y, h, c) { this.rect(x, y, 1, h, c); }
  // Convex (or simple y-monotone) polygon, pts [[x,y]...]; colour or f(x,y).
  poly(pts, c) {
    let y0 = Infinity, y1 = -Infinity; for (const p of pts) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    const f = typeof c === 'function' ? c : null; const v = f ? 0 : (typeof c === 'number' ? c : cint(c));
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(this.h, Math.ceil(y1)); y++) {
      const sy = y + 0.5; let a = Infinity, b = -Infinity;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i], q = pts[(i + 1) % pts.length];
        if ((p[1] <= sy && q[1] > sy) || (q[1] <= sy && p[1] > sy)) { const x = p[0] + ((sy - p[1]) / (q[1] - p[1])) * (q[0] - p[0]); if (x < a) a = x; if (x > b) b = x; }
      }
      if (a > b) continue;
      const xa = Math.max(0, Math.round(a)), xb = Math.min(this.w, Math.round(b));
      for (let x = xa; x < xb; x++) { if (f) { const cc = f(x, y); if (cc != null) this.d[y * this.w + x] = typeof cc === 'number' ? cc : cint(cc); } else this.d[y * this.w + x] = v; }
    }
  }
  // textured convex polygon: texel u = a·x + b·y + c, v = e·x + f·y + g  (A = [a, b, c, e, f, g], integer coeffs)
  ptex(pts, T, A) {
    let y0 = Infinity, y1 = -Infinity; for (const p of pts) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    const { d: td, w: tw, h: th } = T; const [a, b, c, e, f, g] = A;
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(this.h, Math.ceil(y1)); y++) {
      const sy = y + 0.5; let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; if ((p[1] <= sy && q[1] > sy) || (q[1] <= sy && p[1] > sy)) { const x = p[0] + ((sy - p[1]) / (q[1] - p[1])) * (q[0] - p[0]); if (x < lo) lo = x; if (x > hi) hi = x; } }
      if (lo > hi) continue; const xa = Math.max(0, Math.round(lo)), xb = Math.min(this.w, Math.round(hi)); const o = y * this.w;
      // incremental texel walk (a, e are small integers); |0 keeps indices Smi (a -0 index deopts badly)
      let u = ((a * xa + b * y + c) % tw) | 0, v = ((e * xa + f * y + g) % th) | 0; if (u < 0) u += tw; if (v < 0) v += th;
      for (let x = xa; x < xb; x++) { this.d[o + x] = td[v * tw + u]; u += a; if (u >= tw) u -= tw; else if (u < 0) u += tw; v += e; if (v >= th) v -= th; else if (v < 0) v += th; }
    }
  }
  // copy non-empty pixels of src at (dx, dy)
  blit(src, dx, dy) {
    for (let j = 0; j < src.h; j++) { const y = j + dy; if (y < 0 || y >= this.h) continue; for (let i = 0; i < src.w; i++) { const x = i + dx; if (x < 0 || x >= this.w) continue; const v = src.d[j * src.w + i]; if (v) this.d[y * this.w + x] = v; } }
  }
  // 1-px outline around every opaque region, coloured by f(innerColourUint) (selective outline)
  outline(colFn) {
    const { w, h, d } = this; const idx = []; const src = [];
    for (let y = 0; y < h; y++) {
      const row = y * w, up = row - w, dn = row + w;
      for (let x = 0; x < w; x++) {
        const i = row + x; if (d[i] !== 0) continue;
        const n = (x > 0 ? d[i - 1] : 0) || (x < w - 1 ? d[i + 1] : 0) || (y > 0 ? d[up + x] : 0) || (y < h - 1 ? d[dn + x] : 0);
        if (n !== 0) { idx.push(i); src.push(n); }
      }
    }
    const fixed = typeof colFn === 'function' ? 0 : cint(colFn);
    for (let k = 0; k < idx.length; k++) d[idx[k]] = fixed || colFn(src[k]);
  }
  any() { for (let i = 0; i < this.d.length; i++) if (this.d[i]) return true; return false; }
  toCanvas() {
    const { c, g } = makeCanvas(this.w, this.h); const id = g.createImageData(this.w, this.h); // CPU-backed, worker-safe (palette.js)
    new Uint32Array(id.data.buffer).set(this.d); g.putImageData(id, 0, 0); return c;
  }
}

// ── tiny pixel font (5 px tall caps, variable width) ─────────────────────────
const G = {
  A: '.#.|#.#|###|#.#|#.#', B: '##.|#.#|##.|#.#|##.', C: '.##|#..|#..|#..|.##', D: '##.|#.#|#.#|#.#|##.', E: '###|#..|##.|#..|###',
  F: '###|#..|##.|#..|#..', G: '.##|#..|#.#|#.#|.##', H: '#.#|#.#|###|#.#|#.#', I: '###|.#.|.#.|.#.|###', J: '..#|..#|..#|#.#|.#.',
  K: '#.#|#.#|##.|#.#|#.#', L: '#..|#..|#..|#..|###', M: '#...#|##.##|#.#.#|#...#|#...#', N: '#..#|##.#|#.##|#..#|#..#', O: '.#.|#.#|#.#|#.#|.#.',
  P: '##.|#.#|##.|#..|#..', Q: '.#.|#.#|#.#|##.|.##', R: '##.|#.#|##.|#.#|#.#', S: '.##|#..|.#.|..#|##.', T: '###|.#.|.#.|.#.|.#.',
  U: '#.#|#.#|#.#|#.#|###', V: '#.#|#.#|#.#|#.#|.#.', W: '#...#|#...#|#.#.#|##.##|#...#', X: '#.#|#.#|.#.|#.#|#.#', Y: '#.#|#.#|.#.|.#.|.#.',
  Z: '###|..#|.#.|#..|###', 0: '###|#.#|#.#|#.#|###', 1: '.#|##|.#|.#|.#', 2: '##.|..#|.#.|#..|###', 3: '##.|..#|.#.|..#|##.',
  4: '#.#|#.#|###|..#|..#', 5: '###|#..|##.|..#|##.', 6: '.##|#..|###|#.#|###', 7: '###|..#|.#.|.#.|.#.', 8: '###|#.#|###|#.#|###',
  9: '###|#.#|###|..#|##.', '&': '.#..|#.#.|.#..|#.##|.##.', "'": '#|#|.|.|.', '.': '.|.|.|.|#', ',': '.|.|.|#|#', '-': '..|..|##|..|..',
  '!': '#|#|#|.|#', '?': '##.|..#|.#.|...|.#.', ':': '.|#|.|#|.', '/': '..#|..#|.#.|#..|#..', '£': '.##|#..|###|#..|###', '+': '...|.#.|###|.#.|...',
  '⇄': '#.#.|####|....|####|.#.#', '·': '.|.|#|.|.',
};
const GL = {}; for (const k in G) GL[k] = G[k].split('|');
function glyph(ch) { return GL[ch] || GL[ch.toUpperCase()] || null; }
export const hasGlyph = ch => !!glyph(ch);
export function textW(s, scale = 1) {
  let w = 0; for (const ch of s) { if (ch === ' ') { w += 2; continue; } const g = glyph(ch); if (g) w += g[0].length + 1; }
  return Math.max(0, w - 1) * scale;
}
export function text(P, x, y, s, col, o = {}) {
  const sc = o.scale || 1; const c = cint(col); const sh = o.shadow ? cint(o.shadow) : 0;
  let cx = Math.round(x);
  for (const ch of s) {
    if (ch === ' ') { cx += 2 * sc; continue; }
    const g = glyph(ch); if (!g) continue;
    for (let r = 0; r < 5; r++) for (let q = 0; q < g[r].length; q++) if (g[r][q] === '#') {
      if (sh) P.rect(cx + q * sc + (o.shadowDx ?? 0), y + r * sc + sc, sc, sc, sh);
      P.rect(cx + q * sc, y + r * sc, sc, sc, c);
      if (o.bold) P.rect(cx + q * sc + 1, y + r * sc, sc, sc, c);
    }
    cx += (g[0].length + 1 + (o.bold ? 1 : 0)) * sc;
  }
  return cx - x;
}
// Fit a sign string into maxW px: scale 2 if it fits big (and big allowed), else 1 line, else 2 lines.
export function fitText(s, maxW, allowBig = false) {
  const u = s.toUpperCase();
  if (allowBig && textW(u, 2) <= maxW) return { lines: [u], scale: 2 };
  if (textW(u) <= maxW) return { lines: [u], scale: 1 };
  const v = u.replace(/^THE /, '');
  if (textW(v) <= maxW) return { lines: [v], scale: 1 };
  const words = v.split(' '); let best = null;
  for (let i = 1; i < words.length; i++) { const a = words.slice(0, i).join(' '), b = words.slice(i).join(' '); const m = Math.max(textW(a), textW(b)); if (!best || m < best.m) best = { m, lines: [a, b] }; }
  if (best && best.m <= maxW) return { lines: best.lines, scale: 1 };
  let t = v; while (t.length > 1 && textW(t) > maxW) t = t.slice(0, -1);
  return { lines: [t], scale: 1 };
}
