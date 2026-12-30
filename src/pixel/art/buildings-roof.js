// buildings-roof.js — roofs seen from above in the 3/4 projection (light from the upper-left).
//
// paintRoof(B, o) -> { ridgeY, chimneys: [{x, y}] }
//   B: { P: Pix, R: rng, x0, x1 (wall px span), top (y of the north eave line), yE (y of the south eave
//        line = top of the south façade) }
//   o: { kind: 'gable' (ridge E–W) | 'gableNS' (ridge N–S, south gable end is wall) | 'hip' | 'pyramid' |
//        'flat' | 'barrel', mat: 'slate'|'tile'|'lead'|'copper'|'felt'|'gravel'|'glass', rise (px),
//        over (px eaves overhang), wall (hex, gable-end wall colour), chimneys: [{fx, fz, w, h, pots, col}],
//        dormers, skylights, vents, ac, tank, hatch, helipad, terrace, seed, col (roof colour override:
//        any hex, e.g. a green-grey or purple slate; felt/gravel colour for flat roofs is o.felt) }
//   Flat roofs get warm felt or stone gravel, a parapet with coping highlight and lead flashing, repair
//   patches, a slab walkway and, by area, extra roof lights / AC / vents so no large dead areas remain.
// chimney(B, cx, baseY, c, out) paints one chimney stack whose base sits at (cx, baseY); pots pushed to out.
//   Chimney/vent positions are fractions (fx across, fz from the north edge). Chimney tops are returned
//   (sprite px) so the engine can emit smoke puffs (see landmarks.paintSmoke).
// box3(P, x, y, w, d, h, ramp) draws a 3/4 box: top face (w × d px) at (x, y), south face h px below it.
import { RAMP, rng, hashStr } from './palette.js';
import { K, ramp, rampU, cint, uints, texTile, tex } from './buildings-kit.js';

export const ROOF_RAMP = {
  slate: RAMP.slate, tile: RAMP.terracotta, lead: ramp('#6c7b82'), copper: ramp('#5e8f84'),
  felt: ramp('#68655f'), gravel: RAMP.pave, glass: RAMP.glass,
};
const MOSS = ['#6b7f66', '#8fa58a'];
const hh = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// Course pattern for a pitched slope. u runs along the courses, v down the slope (px). t = tone index.
function courseFn(mat, t, R) {
  const f = courseRaw(mat, t, R); const T = texTile(`c:${mat}:${t}:${R[2]}`, 140, 140, f); const g = (u, v) => tex(T, u, v); g.T = T; return g;
}
// clip a polygon to y in [ya, yb] (or x when axis = 0)
function clip(pts, lo, hi, axis = 1) {
  const cut = (P, k, keep) => { const out = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; const ia = keep(a[axis]), ib = keep(b[axis]); if (ia) out.push(a); if (ia !== ib) { const t = (k - a[axis]) / (b[axis] - a[axis]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return out; };
  let P = cut(pts, lo, (v) => v >= lo); if (P.length) P = cut(P, hi, (v) => v <= hi); return P;
}
function courseRaw(mat, t, R) {
  const r = uints(R); const MOSSU = uints(MOSS); const S0 = cint(RAMP.sage[0]), G4 = cint(RAMP.glass[0] === R[0] ? R[4] : RAMP.glass[4]); const tt = (i) => r[Math.max(0, Math.min(4, i))];
  if (mat === 'tile') return (u, v) => {
    const row = Math.floor(v / 5), vv = v - row * 5, col = Math.floor((u + (row & 1) * 2) / 4), uu = (u + (row & 1) * 2) - col * 4;
    if (vv === 4) return tt(t - 2); if (uu === 3) return tt(t - 1); if (uu === 0 && vv < 3) return tt(t + 1);
    return hh(col, row) < 0.07 ? tt(t - 1) : tt(t);
  };
  if (mat === 'lead' || mat === 'copper') return (u, v) => { const s = u % 7; if (s === 0) return tt(t + 1); if (s === 1) return tt(t - 1); return hh(Math.floor(u / 7), Math.floor(v / 9)) < 0.1 ? tt(t + 1) : tt(t); };
  if (mat === 'glass') return (u, v) => { if (u % 9 === 0 || v % 12 === 0) return S0; return (u + v) % 13 < 2 ? tt(4) : tt(t); };
  // slate (default): 4-px courses, staggered joints, the odd darker/lighter slate
  return (u, v) => {
    const row = Math.floor(v / 4), vv = v - row * 4, off = (row * 3) % 7, col = Math.floor((u + off) / 7), uu = (u + off) % 7;
    if (vv === 3) return tt(t - 1);
    if (uu === 0 && vv < 3) return tt(t - 1);
    const n = hh(col, row);  return n < 0.035 ? tt(t + 1) : n > 0.965 ? tt(t - 1) : tt(t);
  };
}

export function box3(P, x, y, w, d, h, R, o = {}) {
  x = Math.round(x); y = Math.round(y);
  P.rect(x, y, w, d, R[3]); P.hline(x, y, w, R[4]); P.vline(x, y, d, R[4]);
  P.rect(x, y + d, w, h, R[o.face ?? 2]); P.vline(x + w - 1, y + d, h, R[1]); P.vline(x + w - 1, y, d, R[2]);
  if (h > 2) P.hline(x, y + d + h - 1, w, R[1]);
}

export function chimney(B, cx, baseY, c, out) {
  const { P } = B; const R = ramp(c.col || '#8a4a36');
  const w = Math.round((c.w ?? 1.2) * 16), d = 7, h = Math.round((c.h ?? 1.3) * K);
  if (B.fitTop != null) baseY = Math.max(baseY, B.fitTop + h + d + 3); // pots stay inside the footprint
  const x = Math.round(cx - w / 2), y = Math.round(baseY - h - d);
  // stack: south face brick courses, top face, coping band
  P.rect(x, y + d, w, h + 2, R[2]);
  for (let j = y + d + 2; j < y + d + h + 2; j += 3) P.hline(x, j, w, R[1]);
  P.vline(x, y + d, h + 2, R[3]); P.vline(x + w - 1, y + d, h + 2, R[0]);
  P.rect(x - 1, y + d - 1, w + 2, 3, '#cfc6b6'); P.hline(x - 1, y + d + 1, w + 2, '#8f877a'); P.hline(x - 1, y + d - 1, w + 2, '#ece6da');
  P.rect(x, y, w, d - 1, R[1]); P.hline(x, y, w, R[3]);
  const n = c.pots ?? 2; const step = w / n;
  for (let k = 0; k < n; k++) {
    const px = Math.round(x + step * (k + 0.5) - 1.5), py = y - 3;
    P.rect(px, py, 3, 6, '#b8613f'); P.vline(px, py, 6, '#d47f55'); P.vline(px + 2, py, 6, '#94462f'); P.rect(px, py, 3, 1, '#3a2a22'); P.set(px + 1, py + 1, '#3a2a22');
    out.push({ x: px + 1, y: py });
  }
}

function dormer(B, cx, yBase, R, wall) {
  const { P } = B; const w = 22, fh = 16, x = Math.round(cx - w / 2), y = Math.round(yBase - fh);
  const W = ramp(wall || '#f4f1ea');
  P.rect(x, y, w, fh, W[3]); P.vline(x, y, fh, W[4]); P.vline(x + w - 1, y, fh, W[1]);
  P.rect(x + 5, y + 4, w - 10, fh - 6, '#2d4a5e'); P.rect(x + 5, y + 4, w - 10, 1, '#8fbccb'); P.vline(x + w / 2, y + 4, fh - 6, '#f3ede2'); P.hline(x + 4, y + fh - 2, w - 8, '#e2d9c8');
  P.rect(x + 4, y + 3, 1, fh - 4, '#f3ede2'); P.rect(x + w - 5, y + 3, 1, fh - 4, '#f3ede2'); P.hline(x + 4, y + 3, w - 8, '#f3ede2');
  P.poly([[x - 2, y + 1], [cx, y - 8], [x + w + 2, y + 1]], R[3]); P.poly([[cx, y - 8], [x + w + 2, y + 1], [cx, y + 1]], R[2]);
  P.hline(x - 2, y + 1, w + 4, R[1]);
}

export function paintRoof(B, o) {
  if (o.seed != null && !Number.isInteger(o.seed)) o = { ...o, seed: Math.round(o.seed) >>> 0 }; // texture offsets must be whole px
  const { P } = B; const R = o.col ? ramp(o.col) : ROOF_RAMP[o.mat] || ROOF_RAMP.slate; const out = [];
  const over = o.over ?? 3; const x0 = B.x0 - over, x1 = B.x1 + over, top = B.top, yE = B.yE, D = yE - top;
  const kind = o.kind || 'gable'; const midY = top + D / 2;
  // footprint fit: no ridge, apex or vault may rise above the footprint's north edge (B.fitTop)
  let rise = Math.round(o.rise ?? 0); if (B.fitTop != null) rise = Math.max(0, Math.min(rise, Math.floor((kind === 'gableNS' || kind === 'barrel' ? top : midY) - B.fitTop)));
  const ridgeY = Math.round(midY - rise); if (kind === 'barrel') o = { ...o, rise: Math.max(1, rise) }; const r2 = rng((o.seed || 1) + 77);
  if (kind === 'flat' || kind === 'helipad') flat(B, o, R, out);
  else if (kind === 'gable' || kind === 'hip' || kind === 'pyramid') {
    const W = x1 - x0; const inset = kind === 'gable' ? 0 : kind === 'pyramid' ? W / 2 : Math.min(W / 2 - 2, (D / 2) * 0.9);
    const N = courseFn(o.mat, 3, R), N2 = courseFn(o.mat, 4, R), S = courseFn(o.mat, 2, R), S3 = courseFn(o.mat, 3, R), S1 = courseFn(o.mat, 1, R), Wf = courseFn(o.mat, 3, R), Ef = courseFn(o.mat, 1, R);
    const sH = Math.max(1, yE - ridgeY), nH = Math.max(1, ridgeY - top);
    // north slope (lit), south slope (mid, lighter under the ridge, darker at the eaves), hips
    const NP = [[x0, top], [x1, top], [x1 - inset, ridgeY], [x0 + inset, ridgeY]], SP = [[x0 + inset, ridgeY], [x1 - inset, ridgeY], [x1, yE], [x0, yE]];
    const so = ((o.seed || 0) * 53) % 140, sv = ((o.seed || 0) * 29) % 112;
    const An = [1, 0, -x0 + so, 0, -1, ridgeY + 40 + sv], As = [1, 0, -x0 + so, 0, 1, -ridgeY + sv];
    P.ptex(NP, N.T, An); const nb = clip(NP, ridgeY - 0.14 * nH, ridgeY); if (nb.length > 2) P.ptex(nb, N2.T, An);
    P.ptex(SP, S.T, As); const s1 = clip(SP, ridgeY, ridgeY + 0.1 * sH); if (s1.length > 2) P.ptex(s1, S3.T, As); const s2 = clip(SP, ridgeY + 0.93 * sH, yE); if (s2.length > 2) P.ptex(s2, S1.T, As);
    if (inset > 0) {
      P.poly([[x0, top], [x0 + inset, ridgeY], [x0, yE]], (x, y) => Wf(y, x - x0));
      P.poly([[x1, top], [x1 - inset, ridgeY], [x1, yE]], (x, y) => Ef(y, x1 - x));
      for (let y = top; y < yE; y++) { const t = y < ridgeY ? (y - top) / Math.max(1, ridgeY - top) : (yE - y) / Math.max(1, yE - ridgeY); P.set(Math.round(x0 + inset * t), y, R[4]); P.set(Math.round(x1 - inset * t), y, R[1]); }
    }
    // ridge cap, eaves edges
    P.hline(x0 + inset, ridgeY - 1, Math.max(1, x1 - x0 - 2 * inset), R[4]); P.hline(x0 + inset, ridgeY, Math.max(1, x1 - x0 - 2 * inset), R[1]);
    P.hline(x0, top, x1 - x0, R[4]); P.hline(x0, yE - 1, x1 - x0, R[0]);
    if (inset === 0) { P.vline(x0, top, D, R[4]); P.vline(x1 - 1, top, D, R[1]); }
  } else if (kind === 'gableNS') {
    const xm = Math.round((x0 + x1) / 2); const Wf = courseFn(o.mat, 3, R), W4 = courseFn(o.mat, 4, R), W2 = courseFn(o.mat, 2, R), Ef = courseFn(o.mat, 2, R), E1 = courseFn(o.mat, 1, R);
    const hw = Math.max(1, xm - x0);
    const WP = [[x0, top], [xm, top - rise], [xm, yE - rise], [x0, yE]], EP = [[xm, top - rise], [x1, top], [x1, yE], [xm, yE - rise]];
    const so = ((o.seed || 0) * 53) % 140; const Aw = [0, 1, 40 - top + so, -1, 0, xm], Ae = [0, 1, 40 - top + so, 1, 0, -xm];
    P.ptex(WP, Wf.T, Aw); let c = clip(WP, xm - 0.1 * hw, xm, 0); if (c.length > 2) P.ptex(c, W4.T, Aw); c = clip(WP, x0, xm - 0.93 * hw, 0); if (c.length > 2) P.ptex(c, W2.T, Aw);
    P.ptex(EP, Ef.T, Ae); c = clip(EP, xm + 0.55 * hw, x1, 0); if (c.length > 2) P.ptex(c, E1.T, Ae);
    // south gable end: wall triangle with a little vent
    const Wl = ramp(o.wall || '#d8d0c0');
    P.poly([[B.x0, yE], [xm, yE - rise + 2], [B.x1, yE]], Wl[2]);
    P.rect(xm - 2, yE - Math.round(rise / 2), 4, 3, Wl[0]);
    for (let y = 0; y < rise; y++) { const t = y / rise; P.set(Math.round(x0 + (xm - x0) * t), Math.round(yE - y), R[4]); P.set(Math.round(x1 - (x1 - xm) * t), Math.round(yE - y), R[1]); P.set(Math.round(x0 + (xm - x0) * t) + 1, Math.round(yE - y) + 1, Wl[4]); }
    P.vline(xm, top - rise, D, R[4]); P.vline(xm + 1, top - rise, D, R[1]);
  } else if (kind === 'barrel') barrel(B, o, R, x0, x1, top, yE);
  // moss and lichen clumps scattered on old slate / tile (not tiled, so no repeating grid)
  if ((o.mat === 'slate' || o.mat === 'tile') && kind !== 'flat') {
    const n = Math.round(((x1 - x0) * (yE - top)) / 2600); const M = [cint('#6b7f66'), cint('#8fa58a'), cint('#4d5e4a')];
    for (let k = 0; k < n; k++) { const mx = Math.round(x0 + 3 + r2() * (x1 - x0 - 6)), my = Math.round(top + 3 + r2() * (yE - top - 6)); if (!P.get(mx, my)) continue; const sz = 1 + Math.floor(r2() * 3); for (let j = 0; j < sz; j++) for (let i = 0; i < sz + 1; i++) if (P.get(mx + i, my + j) && r2() < 0.8) P.set(mx + i, my + j, M[(i + j + k) % 3]); }
  }
  // chimneys (on the roof surface: sit them by fz, lift by the slope height there)
  for (const c of o.chimneys || []) {
    const cx = B.x0 + c.fx * (B.x1 - B.x0); const zy = top + c.fz * D;
    let lift = 0; if (kind === 'gable' || kind === 'hip') lift = rise * (1 - Math.abs(c.fz - 0.5) * 2); else if (kind === 'gableNS') lift = rise * (1 - Math.abs(c.fx - 0.5) * 2);
    chimney(B, cx, zy - lift + 3, c, out);
  }
  for (let k = 0; k < (o.dormers || 0); k++) { const cx = B.x0 + ((k + 0.5) / o.dormers) * (B.x1 - B.x0); dormer(B, cx, Math.round(yE - (yE - ridgeY) * 0.25), R, o.wall); }
  for (let k = 0; k < (o.skylights || 0); k++) {
    const cx = Math.round(B.x0 + (r2() * 0.6 + 0.2) * (B.x1 - B.x0)), cy = Math.round(ridgeY + (yE - ridgeY) * 0.45);
    P.rect(cx - 5, cy - 4, 10, 8, '#e2d9c8'); P.rect(cx - 4, cy - 3, 8, 6, '#2d4a5e'); P.set(cx - 3, cy - 2, '#8fbccb'); P.set(cx - 2, cy - 2, '#8fbccb'); P.set(cx - 3, cy - 1, '#8fbccb'); P.hline(cx - 5, cy + 4, 10, R[0]);
  }
  return { ridgeY, chimneys: out };
}

function flat(B, o, R0, out) {
  const { P } = B; const x0 = B.x0, x1 = B.x1, top = B.top, yE = B.yE; const W = x1 - x0, D = yE - top;
  const fc = o.felt || (o.mat === 'gravel' ? '#bdb3a0' : '#b0a189'); const R = o.mat === 'lead' ? uints(R0) : rampU(fc);
  const pc = ramp(o.parapet || '#d8cfbe'); const pw = 3; const r = rng((o.seed || 3) * 31 + 7);
  const key = 'flat:' + (o.mat || 'felt') + ':' + R[2];
  const T = o.mat === 'gravel' ? texTile(key, 96, 96, (u, v) => { const n = hh(u, v); return n < 0.06 ? R[1] : n > 0.985 ? R[4] : n > 0.93 ? R[3] : R[2]; })
    : o.mat === 'lead' ? texTile(key, 9, 1, (u) => (u === 0 ? R[3] : u === 1 ? R[1] : R[2]))
    : texTile(key, 128, 88, (u, v) => { const vv = v % 22; if (vv === 0) return R[1]; if (vv === 1) return R[3]; if (u % 32 === 0 && (Math.floor(v / 22) & 1)) return R[1]; const n = hh(u >> 1, v >> 1); return n < 0.015 ? R[1] : n > 0.985 ? R[3] : R[2]; });
  P.tfill(x0, top, W, D, T, x0 + ((o.seed || 0) * 13) % 96, top);
  // repair patches: felt laid at different times reads as slightly different values
  if (o.mat !== 'lead') for (let k = 0, n = Math.round((W * D) / 9000); k < n; k++) {
    const pw2 = 14 + Math.round(r() * 30), ph = 10 + Math.round(r() * 20); const px = Math.round(x0 + pw + r() * Math.max(1, W - pw2 - 2 * pw)), py = Math.round(top + pw + r() * Math.max(1, D - ph - 2 * pw));
    const c = r() < 0.5 ? R[3] : R[1]; P.frect(px, py, pw2, ph, (x, y) => (hh(x, y) < 0.08 ? R[2] : c)); P.hline(px, py + ph, pw2, R[1]);
  }
  // inner shadow cast by the north and west parapets (light from the upper-left)
  P.rect(x0 + pw, top + pw, W - 2 * pw, 3, R[1]); P.rect(x0 + pw, top + pw, 2, D - 2 * pw, R[1]);
  // lead flashing inside the parapet ring
  P.hline(x0 + pw, top + pw + 3, W - 2 * pw, '#9aa7ad'); P.hline(x0 + pw, yE - pw - 1, W - 2 * pw, '#c3cdd1'); P.vline(x1 - pw - 1, top + pw, D - 2 * pw, '#9aa7ad');
  // parapet ring with a bright coping on the lit edges
  P.rect(x0, top, W, pw, pc[3]); P.rect(x0, yE - pw, W, pw, pc[2]); P.rect(x0, top, pw, D, pc[3]); P.rect(x1 - pw, top, pw, D, pc[2]);
  P.hline(x0, top, W, pc[4]); P.vline(x0, top, D, pc[4]); P.hline(x0, yE - 1, W, pc[0]); P.vline(x1 - 1, top, D, pc[1]);
  P.hline(x0 + pw, yE - pw, W - 2 * pw, pc[1]); for (let x = x0 + 6; x < x1 - 2; x += 12) P.set(x, top + 1, pc[2]);
  const occ = []; const free = (x, y, w, d) => !occ.some((q) => x < q[0] + q[2] + 2 && q[0] < x + w + 2 && y < q[1] + q[3] + 4 && q[1] < y + d + 4);
  const spot = (w, d) => { for (let t = 0; t < 12; t++) { const s = [Math.round(x0 + pw + 3 + r() * Math.max(1, W - 2 * pw - 6 - w)), Math.round(top + pw + 5 + r() * Math.max(1, D - 2 * pw - 12 - d))]; if (free(s[0], s[1], w, d) || t === 11) { occ.push([s[0], s[1], w, d]); return s; } } };
  if (o.terrace && W > 60 && D > 60) { // roof garden: decking, planters, a parasol, deckchairs and a bench
    const tx0 = x0 + pw + 4, ty0 = top + pw + 4, tw = Math.min(W - 2 * pw - 8, 90), th = Math.min(D - 2 * pw - 8, 64); const Wd = RAMP.wood; occ.push([tx0, ty0 - 4, tw, th + 4]);
    P.frect(tx0, ty0, tw, th, (x, y) => ((y - ty0) % 4 === 3 ? Wd[1] : (x * 3 + ((y - ty0) >> 2) * 17) % 41 === 0 ? Wd[2] : Wd[3]));
    for (let x = tx0; x < tx0 + tw; x += 7) { P.rect(x, ty0 - 1, 6, 5, '#94462f'); P.set(x + 1, ty0 - 3, RAMP.foliage[3]); P.set(x + 3, ty0 - 4, RAMP.foliage[2]); P.set(x + 4, ty0 - 2, RAMP.flower[(x >> 3) % 4]); P.set(x + 2, ty0 - 2, RAMP.foliage[4]); }
    for (let y = ty0 + 6; y < ty0 + th - 4; y += 9) { P.rect(tx0 - 1, y, 5, 6, '#94462f'); P.set(tx0, y - 1, RAMP.foliage[3]); P.set(tx0 + 2, y - 2, RAMP.foliage[4]); P.set(tx0 + 1, y - 1, RAMP.flower[(y >> 2) % 4]); }
    const pcx = tx0 + Math.round(tw * 0.6), pcy = ty0 + Math.round(th * 0.55); const pc2 = ramp(r() < 0.5 ? '#2a7f86' : '#c2593b');
    for (let j = -9; j <= 9; j++) for (let i = -12; i <= 12; i++) if ((i * i) / 144 + (j * j) / 81 <= 1) P.set(pcx + i, pcy - 12 + j, ((Math.atan2(j, i) * 4 / Math.PI) & 1) ? pc2[3] : RAMP.cream[4]);
    P.vline(pcx, pcy - 3, 8, '#3a3f52'); P.rect(pcx - 16, pcy + 6, 10, 4, Wd[2]); P.rect(pcx + 8, pcy + 6, 10, 4, Wd[2]);
    const DC = [['#c2593b', '#f4ead2'], ['#2a7f86', '#f4ead2'], ['#e3b23c', '#f4f1ea']]; // deckchairs: striped canvas on a frame
    for (let k = 0; k < 2; k++) { const dx = tx0 + 8 + k * 12, dy = ty0 + th - 16; const [a, b] = DC[(k + ((o.seed || 0) >>> 0)) % 3]; /* >>> 0: seeds above 2^31 went negative (b54 fell back to the placeholder) */ P.rect(dx - 1, dy - 1, 7, 12, Wd[1]); P.frect(dx, dy, 5, 10, (x) => ((x - dx) & 1 ? b : a)); P.hline(dx, dy + 4, 5, Wd[1]); }
  }
  if (o.helipad) {
    const cx = Math.round((x0 + x1) / 2), cy = Math.round((top + yE) / 2), s = Math.min(W, D) * 0.32; occ.push([cx - s, cy - s, 2 * s, 2 * s]);
    P.poly(Array.from({ length: 16 }, (_, i) => [cx + Math.cos(i * Math.PI / 8) * s, cy + Math.sin(i * Math.PI / 8) * s * 0.9]), '#3a3d47');
    P.poly(Array.from({ length: 16 }, (_, i) => [cx + Math.cos(i * Math.PI / 8) * (s - 3), cy + Math.sin(i * Math.PI / 8) * (s - 3) * 0.9]), '#4a4e59');
    const hs = Math.round(s * 0.45); P.rect(cx - hs, cy - hs, 4, hs * 2, '#f3ede2'); P.rect(cx + hs - 4, cy - hs, 4, hs * 2, '#f3ede2'); P.rect(cx - hs, cy - 2, hs * 2, 4, '#f3ede2');
  }
  // shed roof lights: regular strips of translucent sheeting across the profiled metal
  for (let k = 0; k < (o.lightRows || 0); k++) { const y = Math.round(top + ((k + 0.5) * D) / o.lightRows) - 3; occ.push([x0, y - 2, W, 10]); for (let x = x0 + 8; x < x1 - 8; x++) { const pnl = Math.floor((x - x0) / 9) & 1; P.vline(x, y, 6, (x - x0) % 9 === 0 ? '#8a9692' : pnl ? '#c9d6d0' : '#b3c4c0'); } P.hline(x0 + 8, y + 6, W - 16, '#5d656f'); P.hline(x0 + 8, y, W - 16, '#e3ebe6'); }
  // by area: big empty roofs get more plant so no dead expanse remains
  const area = (W * D) / 10000; const extra = o.sparse ? 0 : Math.floor(area * 0.9);
  const nAC = (o.ac || 0) + (extra > 1 ? 1 : 0), nSky = (o.skylights || 0) + Math.floor(extra / 2), nVent = (o.vents || 0) + extra;
  if ((o.tank || area > 3.2) && W > 40 && D > 30) { const [x, y] = spot(26, 18); box3(P, x, y, 24, 12, 12, ramp(r() < 0.5 ? '#8f9a98' : '#a39a86')); P.hline(x + 2, y + 3, 20, '#6f7a78'); }
  if (o.hatch || area > 2) { const [x, y] = spot(14, 10); box3(P, x, y, 14, 10, 4, pc); }
  // slab walkway (maintenance path) running north to south across the felt
  if (area > 1.5 && o.mat !== 'lead') { const wx = Math.round(x0 + W * (0.3 + r() * 0.4)); for (let y = top + pw + 6; y < yE - pw - 2; y += 7) if (free(wx, y, 8, 5)) { P.rect(wx, y, 8, 6, '#ddd6c8'); P.hline(wx, y + 6, 8, '#a9a294'); P.vline(wx + 7, y, 6, '#c2bbad'); } }
  for (let k = 0; k < nSky; k++) { const big = r() < 0.4; const w = big ? 28 : 20, d = big ? 16 : 12; const [x, y] = spot(w, d); P.rect(x, y, w, d, pc[3]); P.rect(x + 2, y + 2, w - 4, d - 4, '#2d4a5e'); for (let i = 0; i < 4; i++) P.set(x + 4 + i, y + 3 + (i >> 1), '#8fbccb'); for (let i = x + 9; i < x + w - 3; i += 8) P.vline(i, y + 2, d - 4, pc[3]); P.hline(x, y + d, w, pc[0]); }
  for (let k = 0; k < nAC; k++) { const [x, y] = spot(22, 14); box3(P, x, y, 22, 12, 9, RAMP.metal, { face: 3 }); P.rect(x + 3, y + 2, 8, 8, RAMP.metal[2]); P.rect(x + 4, y + 3, 6, 6, RAMP.metal[3]); P.set(x + 7, y + 6, RAMP.metal[1]); for (let i = 2; i < 20; i += 3) P.vline(x + i, y + 13, 7, RAMP.metal[2]); }
  for (let k = 0; k < nVent; k++) { const [x, y] = spot(5, 6); P.rect(x, y + 2, 4, 6, RAMP.metal[3]); P.vline(x, y + 2, 6, RAMP.metal[4]); P.rect(x - 1, y, 6, 3, RAMP.metal[2]); P.hline(x - 1, y, 6, RAMP.metal[4]); }
  for (const c of o.chimneys || []) chimney(B, x0 + c.fx * W, top + c.fz * D, c, out);
}

function barrel(B, o, R, x0, x1, top, yE) {
  // iron-and-glass barrel vault, axis N–S: bands across x shade from lit west to shaded east
  const { P } = B; const W = x1 - x0, D = yE - top; const rise = o.rise || 30; const iron = ramp(o.iron || '#2f5d46');
  const GL = o.metal ? ['#4f585e', '#69737a', '#838d93', '#a3acb1', '#c3cbd0'] : ['#2d4a5e', '#3e6577', '#56848f', '#7fa9ad', '#a9cdc8'];
  for (let x = x0; x < x1; x++) {
    const t = (x - x0) / W; const lift = Math.round(Math.sin(t * Math.PI) * rise); const tone = t < 0.12 ? 4 : t < 0.32 ? 3 : t < 0.58 ? 2 : t < 0.8 ? 1 : 0;
    const spine = Math.abs(t - 0.5) < 0.035;
    for (let y = top - lift; y < yE - lift; y++) {
      const v = y - (top - lift); const rib = (x - x0) % 10 === 0, purlin = v % 12 === 0, frame = v % 48 < 3;
      let c = rib || purlin ? iron[tone >= 3 ? 3 : tone >= 1 ? 2 : 1] : GL[tone];
      if (!rib && !purlin && ((x - x0) >> 2) % 7 === ((v / 12) | 0) % 7) c = GL[Math.min(4, tone + 1)];
      if (frame) c = iron[tone >= 2 ? 2 : 1];
      if (spine) c = (x - x0) % 3 === 0 ? iron[1] : iron[2];
      P.set(x, y, c);
    }
    P.set(x, top - lift, iron[3]); P.set(x, top - lift + 1, iron[2]);
    // the south end is a semicircular brick gable under the vault
    const Wl = ramp(o.wall || '#9a5a3f'); for (let y = yE - lift; y < yE; y++) P.set(x, y, (y - (yE - lift)) % 4 === 3 ? Wl[1] : Wl[2]);
    P.set(x, yE - lift, iron[2]);
  }
  if (o.metal) return;
  // fanlight in the gable end
  const cx = Math.round((x0 + x1) / 2), r = Math.round(rise * 0.6);
  P.poly(Array.from({ length: 13 }, (_, i) => [cx - r + (i / 12) * 2 * r, yE - Math.sin((i / 12) * Math.PI) * r * 0.9]), '#2d4a5e');
  for (let k = -2; k <= 2; k++) P.poly([[cx, yE], [cx + k * r * 0.45 - 1, yE - r * 0.85 + Math.abs(k) * r * 0.25], [cx + k * r * 0.45 + 1, yE - r * 0.85 + Math.abs(k) * r * 0.25]], iron[2]);
  void cint; void hashStr;
}
