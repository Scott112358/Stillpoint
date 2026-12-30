// buildings-parts.js — helpers for composite (civic) buildings and landmarks.
//
// Yw(B, zm, ym)            sprite y of a point zm metres from the footprint's north edge at height ym (fit-aware)
// vyOf(B, m)               px a height of m metres rises in this building's fitted projection
// Xw(B, xm)                sprite x of a point xm metres from the footprint's west edge
// section(B, o) -> Bs      one block of a composite building: o = { x0m, x1m, z0, z1 (m), eaves (m),
//                          roof (paintRoof opts; rise in px), wall, col }; paints roof + south wall, returns
//                          a sub-context (same P/G) whose x0/x1/top/yE/yG describe that block
// dome(P, cx, cy, r, h, R) lathe/dome by stacked discs: base centre (cx, cy) px, radius r px, height h px,
//                          profile r(t) (t 0..1 up) via o.profile; shaded from the upper-left
// column(P, x, y0, y1, w, R)  classical column with base and capital
// arches(B, x0, x1, y0, y1, n, col)  open arcade: n round arches, dark recess behind
// flagFrames(colA, colB) -> [Pix x4]  waving flag on a short pole stub (anim frames)
// boxFace(P, x, yTop, w, h, R)  flat lit-left / shaded-right face
import { RAMP } from './palette.js';
import { K, Pix, ramp } from './buildings-kit.js';
import { paintRoof } from './buildings-roof.js';
import { wallFill } from './buildings-facade.js';

// footprint-fit projection (buildings-fit.js): the plan is foreshortened by B.sz, heights go through B.vy
export const vyOf = (B, m) => (B.vy ? B.vy(m) : m * K);
export const Yw = (B, zm, ym) => Math.round(B.yG - (B.Dpx / 16 - zm) * 16 * (B.sz ?? 1) - vyOf(B, ym));
export const Xw = (B, xm) => Math.round(B.x0 + xm * 16);

export function section(B, o) {
  const yG = Yw(B, o.z1, 0), yE = Math.round(yG - vyOf(B, o.eaves)), top = Math.round(yE - (o.z1 - o.z0) * 16 * (B.sz ?? 1));
  const Bs = { ...B, x0: Xw(B, o.x0m), x1: Xw(B, o.x1m), top, yE, yG };
  // roof rises are given in px at real scale (n·K): map them through the fit like any height above the eaves
  const rise = o.roof?.rise != null ? Math.round(vyOf(B, o.eaves + o.roof.rise / K) - vyOf(B, o.eaves)) : undefined;
  if (o.roof) { const info = paintRoof(Bs, { over: o.roof.kind === 'flat' ? 0 : 3, ...o.roof, ...(rise != null ? { rise } : {}), wall: o.col }); Bs.ridgeY = info.ridgeY; B.out.chimneys.push(...info.chimneys); }
  if (o.wall && o.face !== false) wallFill(Bs, Bs.x0, Bs.x1, yE, yG, o.wall, o.col);
  return Bs;
}

export function dome(P, cx, cy, r, h, R, profile = (t) => Math.sqrt(Math.max(0, 1 - t * t)), o = {}) {
  // silhouette: stacked discs (plan ellipses squashed by o.sq, default 0.55) rising h px; shading: a sphere-ish
  // normal from the pixel's place in the silhouette, light from the upper-left, ribs, a specular glint
  const sq = o.sq ?? 0.55; const steps = Math.max(2, Math.round(h)); const pts = new Map();
  let minY = Infinity, maxY = -Infinity;
  for (let s = 0; s <= steps; s++) {
    const t = s / steps; const rr = r * profile(t); const yc = cy - h * t; if (rr < 0.5) { pts.set(Math.round(yc) * 4096 + cx, 1); continue; }
    const ry = Math.max(0.5, rr * sq);
    for (let y = Math.floor(yc - ry); y <= Math.ceil(yc + ry); y++) { const dy = (y - yc) / ry; if (Math.abs(dy) > 1) continue; const span = rr * Math.sqrt(1 - dy * dy); for (let x = Math.round(cx - span); x <= Math.round(cx + span); x++) { pts.set(y * 4096 + x, 1); if (y < minY) minY = y; if (y > maxY) maxY = y; } }
  }
  const midY = (minY + maxY) / 2, hy = Math.max(1, (maxY - minY) / 2); const ribs = o.ribs ?? 4;
  for (const k of pts.keys()) {
    const y = Math.floor(k / 4096), x = k - y * 4096; const nx = (x - cx) / r, ny = (y - midY) / hy; const q = Math.max(0, 1 - nx * nx - ny * ny);
    let l = -nx * 0.55 - ny * 0.45 + q * 0.55; const dith = ((x + y) & 1) * 0.06; l += dith;
    let idx = l > 0.62 ? 4 : l > 0.25 ? 3 : l > -0.15 ? 2 : l > -0.5 ? 1 : 0;
    const w = Math.sqrt(Math.max(0.0001, 1 - ny * ny * 0.6)); for (let j = 1; j < ribs; j++) { const rx = -1 + (2 * j) / ribs; if (Math.abs(nx - rx * w) < 0.6 / r * 2) { idx = Math.max(0, idx - 1); break; } }
    if (nx < -0.25 && nx > -0.45 && ny < -0.2 && ny > -0.5) idx = Math.min(4, idx + 1);
    P.set(x, y, R[idx]);
  }
}

export function column(P, x, y0, y1, w, R) {
  P.rect(x, y0 + 3, w, y1 - y0 - 6, R[3]); P.vline(x, y0 + 3, y1 - y0 - 6, R[4]); P.vline(x + w - 1, y0 + 3, y1 - y0 - 6, R[1]);
  if (w >= 6) for (let i = x + 2; i < x + w - 2; i += 2) P.vline(i, y0 + 4, y1 - y0 - 8, R[2]);
  P.rect(x - 1, y0, w + 2, 3, R[3]); P.hline(x - 1, y0, w + 2, R[4]); P.hline(x - 1, y0 + 2, w + 2, R[1]);
  P.rect(x - 2, y1 - 3, w + 4, 3, R[3]); P.hline(x - 2, y1 - 3, w + 4, R[4]); P.hline(x - 2, y1 - 1, w + 4, R[1]);
}

export function arches(B, x0, x1, y0, y1, n, col) {
  const { P } = B; const R = ramp(col); const bw = (x1 - x0) / n; const pw = Math.max(6, Math.round(bw * 0.2));
  for (let k = 0; k < n; k++) {
    const a = Math.round(x0 + k * bw + pw / 2), b = Math.round(x0 + (k + 1) * bw - pw / 2); const r = (b - a) / 2; const sp = y0 + r * 0.9;
    for (let x = a; x < b; x++) {
      const t = (x + 0.5 - a) / (b - a) * 2 - 1; const top = Math.round(sp - Math.sqrt(Math.max(0, 1 - t * t)) * r * 0.9);
      for (let y = top; y < y1; y++) { const deep = y - top < 4 || x - a < 3; P.set(x, y, y > y1 - 6 ? RAMP.cobble[deep ? 0 : 1] : deep ? RAMP.ink[1] : RAMP.ink[2]); }
      P.set(x, top, R[0]);
    }
    // glimpse of the far columns through the arcade
    const fc = Math.round((a + b) / 2) - 2; P.rect(fc, Math.round(sp + 4), 4, y1 - Math.round(sp + 4) - 6, RAMP.stone[1]); P.vline(fc, Math.round(sp + 4), y1 - Math.round(sp + 4) - 6, RAMP.stone[2]);
    P.set(Math.round((a + b) / 2), Math.round(sp - r * 0.9) - 1, R[4]); P.rect(Math.round((a + b) / 2) - 1, Math.round(sp - r * 0.9) - 3, 3, 3, R[3]);
  }
}

export function flagFrames(colA = '#2f6f7a', colB = '#e9c98f') {
  const out = [];
  for (let f = 0; f < 4; f++) {
    const P = new Pix(18, 12); const A = ramp(colA);
    for (let x = 0; x < 15; x++) { const wv = Math.round(Math.sin((x / 15) * Math.PI * 1.5 + f * (Math.PI / 2)) * 1.4 * (x / 15)); for (let y = 0; y < 8; y++) { const yy = y + 2 + wv; const band = y === 3 || y === 4; P.set(x + 2, yy, band ? colB : x > 9 && wv > 0 ? A[1] : A[2]); } P.set(x + 2, 2 + wv, A[3]); }
    P.vline(1, 0, 12, '#3a3f52'); P.set(1, 0, RAMP.gold[3]);
    out.push(P);
  }
  return out;
}

export function boxFace(P, x, yTop, w, h, R) { P.rect(x, yTop, w, h, R[2]); P.vline(x, yTop, h, R[3]); P.vline(x + w - 1, yTop, h, R[1]); }
