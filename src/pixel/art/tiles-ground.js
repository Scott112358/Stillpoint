// tiles-ground.js: painters for the natural ground materials (16x16, seamless, 8 variants each).
// Each painter(v) returns an Img. Everything wraps at the tile edge so neighbours never show a seam.
import { RAMP, rng } from './palette.js';
import { Img, pnoise, h2 } from './tiles-img.js';

const G = RAMP.grass, LW = RAMP.lawn, SA = RAMP.sand, SH = RAMP.shingle, WA = RAMP.water, FL = RAMP.flower;
const T = 16;
const mk = () => new Img(T, T);

function tuft(im, x, y, dark, mid, light, tall = 2) {
  im.wset(x, y, dark); im.wset(x, y - 1, mid); if (tall > 1) im.wset(x, y - 2, light);
  im.wset(x + 1, y, dark); im.wset(x + 1, y - 1, light); im.wset(x - 1, y - 1, mid);
}

export function grass(v) {
  const im = mk(), r = rng(1000 + v * 77), s = 11 + v;
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const n = pnoise(x, y, s, 4) * 0.7 + pnoise(x, y, s + 5, 2) * 0.3, j = h2(x, y, s) * 0.25;
    const q = n + j - 0.125;
    im.set(x, y, q < 0.3 ? G[1] : q > 0.74 ? G[3] : G[2]);
  }
  // dark patches (dithered)
  if (v % 3 === 1) { const cx = r.int(3, 12), cy = r.int(3, 12); for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) { const d = Math.hypot(x, y * 1.3); if (d < 3 && ((x + y) & 1 || d < 1.6)) im.wset(cx + x, cy + y, G[1]); } }
  // tufts
  const nt = 2 + (v & 1) + (v > 5 ? 2 : 0);
  for (let i = 0; i < nt; i++) tuft(im, r.int(0, 15), r.int(2, 15), G[1], G[3], G[4], r.chance(0.6) ? 2 : 1);
  // clover clusters
  if (v === 2 || v === 5 || v === 7) { const x = r.int(2, 13), y = r.int(2, 13); for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [-1, 1], [1, 1]]) im.wset(x + dx, y + dy, (dx + dy) & 1 ? G[4] : G[3]); im.wset(x, y + 1, G[1]); }
  // tiny flowers
  if (v === 3 || v === 6 || v === 7) {
    const cols = v === 3 ? [FL[4], FL[1]] : v === 6 ? [FL[2], FL[4]] : [FL[1], FL[5], FL[4]];
    for (let i = 0; i < 2 + (v === 7 ? 1 : 0); i++) { const x = r.int(1, 14), y = r.int(1, 14); im.wset(x, y, r.pick(cols)); im.wset(x, y + 1, G[1]); }
  }
  // single dry blades
  if (v === 4) { const x = r.int(2, 13), y = r.int(2, 13); im.wset(x, y, SA[1]); im.wset(x + 1, y, SA[2]); im.wset(x, y + 1, G[0]); }
  return im;
}

export function lawn(v) {
  const im = mk(), r = rng(2000 + v * 53), s = 31 + v;
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const n = pnoise(x, y, s, 8) * 0.6 + pnoise(x, y, s + 3, 2) * 0.4, j = h2(x, y, s) * 0.2;
    const q = n + j - 0.1;
    im.set(x, y, q < 0.34 ? LW[1] : q > 0.7 ? LW[3] : LW[2]);
  }
  for (let i = 0; i < 5; i++) { const x = r.int(0, 15), y = r.int(1, 15); im.wset(x, y, LW[1]); im.wset(x, y - 1, LW[3]); }
  if (v === 1 || v === 4 || v === 6) { for (let i = 0; i < 2; i++) { const x = r.int(1, 14), y = r.int(1, 14); im.wset(x, y, FL[4]); im.wset(x + 1, y, FL[4]); im.wset(x, y, FL[1]); } }
  if (v === 5) { const x = r.int(2, 12), y = r.int(2, 12); for (const [dx, dy] of [[0, 0], [1, 0], [0, 1]]) im.wset(x + dx, y + dy, LW[3]); }
  return im;
}

const BEDS = [[FL[0], FL[2], FL[4]], [FL[1], '#f08a40', FL[0]], [FL[3], FL[5], FL[4]], [FL[4], FL[2], FL[1]], [FL[2], FL[0], '#f6c9c6'], [FL[1], FL[0], FL[3], FL[4]], [FL[5], FL[3], '#8f88e0'], ['#f08a40', FL[1], FL[0]]];
export function flowerbed(v) {
  const im = mk(), r = rng(3000 + v * 91), W = RAMP.wood;
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const j = h2(x, y, 7 + v); im.set(x, y, j < 0.18 ? W[0] : j > 0.9 ? W[2] : W[1]); }
  const cols = BEDS[v % 8], F = RAMP.foliage;
  const spots = [[3, 3], [11, 4], [7, 9], [2, 12], [13, 12], [8, 1], [14, 8], [1, 8]].slice(0, 5 + (v & 1));
  for (const [sx, sy] of spots) {
    const cx = sx + r.int(-1, 1), cy = sy + r.int(-1, 1), c1 = r.pick(cols);
    im.disc(cx + 0.5, cy + 0.5, 2.1, (x, y, nx, ny) => (nx + ny < -0.3 ? F[3] : nx + ny > 0.5 ? F[1] : F[2]));
    im.wset(cx, cy - 1, c1); im.wset(cx + 1, cy, r.pick(cols));
  }
  return im;
}

const DT = ['#5e4630', '#7a5c3e', '#957452', '#b0906a', '#c8aa84'];
export function dirt(v) {
  const im = mk(), r = rng(4000 + v * 29), s = 51 + v;
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const n = pnoise(x, y, s, 4), j = h2(x, y, s);
    im.set(x, y, n < 0.3 ? DT[1] : n > 0.72 ? DT[3] : j < 0.12 ? DT[1] : j > 0.92 ? DT[3] : DT[2]);
  }
  for (let i = 0; i < 4; i++) { const x = r.int(0, 14), y = r.int(0, 14); im.wset(x, y, DT[3]); im.wset(x + 1, y, DT[4]); im.wset(x, y + 1, DT[0]); im.wset(x + 1, y + 1, DT[0]); }
  if (v & 1) { const y = r.int(3, 12); for (let x = 0; x < T; x++) if (((x + v) >> 1) & 1) im.wset(x, y, DT[1]); }
  if (v === 6) { const x = r.int(2, 12), y = r.int(3, 12); im.wset(x, y, G[2]); im.wset(x, y - 1, G[3]); im.wset(x + 1, y, G[1]); }
  return im;
}

export function sand(v) {
  const im = mk(), r = rng(5000 + v * 17), s = 71 + v;
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const j = h2(x, y, s);
    im.set(x, y, j < 0.07 ? SA[1] : j > 0.94 ? SA[3] : SA[2]);
  }
  if (v % 4 !== 3) { // wind ripples: lit crest above shaded trough
    const rows = v % 2 ? [3, 11] : [6, 14]; const ph = r() * 6.28;
    for (const y0 of rows) for (let x = 0; x < T; x++) {
      const dy = Math.round(1.1 * Math.sin((x / T) * 6.283 + ph + y0)); if (x % 5 === 4 && (v & 4)) continue;
      im.wset(x, y0 + dy, SA[1]); im.wset(x, y0 + dy - 1, SA[3]);
    }
  }
  if (v === 2 || v === 5) { const x = r.int(2, 12), y = r.int(2, 12); im.wset(x, y, '#f6ece0'); im.wset(x + 1, y, '#e6b4a8'); im.wset(x, y + 1, SA[0]); }
  if (v === 6) { const x = r.int(2, 12), y = r.int(2, 12); im.wset(x, y, SH[2]); im.wset(x + 1, y, SH[3]); im.wset(x, y + 1, SH[0]); im.wset(x + 1, y + 1, SH[1]); }
  if (v === 7) { const x = r.int(2, 12), y = r.int(3, 12); im.wset(x, y, SA[0]); im.wset(x + 1, y, SA[0]); im.wset(x + 2, y + 1, SA[1]); im.wset(x - 1, y + 1, SA[1]); }
  return im;
}

const WS = ['#8a7048', '#a68a5c', '#b9a174', '#cdb98a'];
export function wetsand(v) {
  const im = mk(), r = rng(6000 + v * 13), s = 91 + v;
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const j = h2(x, y, s), n = pnoise(x, y, s, 4);
    im.set(x, y, n < 0.3 ? WS[1] : j < 0.08 ? WS[0] : j > 0.95 ? WS[3] : WS[2]);
  }
  const y0 = r.int(3, 12); for (let x = 0; x < T; x++) if (h2(x, y0, v) > 0.35) im.wset(x, y0, WS[3]);
  for (let i = 0; i < 2; i++) im.wset(r.int(0, 15), r.int(0, 15), WA[5]);
  if (v & 1) { const x = r.int(2, 12), y = r.int(2, 12); im.wset(x, y, WA[4]); im.wset(x + 1, y, WA[5]); im.wset(x, y + 1, WS[0]); }
  if (v === 4) { const x = r.int(2, 12), y = r.int(2, 12); im.wset(x, y, '#3a5a3a'); im.wset(x + 1, y + 1, '#4a6a40'); im.wset(x + 2, y + 1, '#3a5a3a'); }
  return im;
}

export function shingle(v) {
  const im = mk().fill(SH[0]), r = rng(7000 + v * 41);
  const cols = [SH[1], SH[1], SH[2], SH[2], SH[3], '#a8998a', '#8f8478', '#b8a88f'];
  const stones = [];
  for (let tries = 0; tries < 90 && stones.length < 30; tries++) {
    const w = r.int(2, 4), h = r.int(2, 3), x = r.int(0, 15), y = r.int(0, 15);
    if (stones.every((s) => Math.min(Math.abs(s.x - x), 16 - Math.abs(s.x - x)) > (s.w + w) / 2 + 0.3 || Math.min(Math.abs(s.y - y), 16 - Math.abs(s.y - y)) > (s.h + h) / 2 + 0.3)) stones.push({ x, y, w, h, c: r.pick(cols) });
  }
  for (const s of stones) {
    for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) {
      if ((i === 0 || i === s.w - 1) && (j === 0 || j === s.h - 1) && s.w > 2) continue;
      let c = s.c; if (j === 0 && i < s.w - 1) c = SH[3]; else if (j === s.h - 1 || i === s.w - 1) c = SH[1];
      im.wset(s.x + i, s.y + j, c);
    }
  }
  for (let i = 0; i < 6; i++) im.wset(r.int(0, 15), r.int(0, 15), SH[0]);
  if (v === 5) im.wset(r.int(1, 14), r.int(1, 14), '#e6b4a8');
  return im;
}

// Water: the 8 variants are a seamless 8-frame loop (ripples drift 2 px per frame, period 16).
function water(frame, deep) {
  const im = mk(), TAU = Math.PI * 2, t = frame / 8;
  const base = deep ? WA[1] : WA[3], dark = deep ? WA[0] : WA[2], lite = deep ? WA[2] : WA[4], glint = deep ? WA[3] : WA[5];
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const a = Math.sin(TAU * ((x * 1 + y * 2) / T - t * 1)) + Math.sin(TAU * ((x * 2 - y * 1) / T + t * 1 + 0.3)) * 0.8 + Math.sin(TAU * ((y * 3 + x * 1) / T - t * 2)) * 0.45;
    let c = base;
    if (a > 0.95 && a < 1.3) c = lite; else if (a < -0.9 && a > -1.2) c = dark;
    if (a > 1.55) c = glint;
    if (!deep && h2(x, y, 5) > 0.97) c = lite;
    im.set(x, y, c);
  }
  for (let k = 0; k < (deep ? 2 : 3); k++) {
    const px = ((Math.floor(h2(k, 3, deep ? 9 : 4) * 16) + frame * 2 * (k % 2 ? 1 : -1)) % 16 + 16) % 16, py = Math.floor(h2(k, 8, deep ? 9 : 4) * 16);
    im.wset(px, py, glint); if (!deep) im.wset(px + 1, py, lite);
  }
  return im;
}
export const waterShallow = (v) => water(v, false);
export const waterDeep = (v) => water(v, true);
