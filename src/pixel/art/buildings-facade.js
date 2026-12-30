// buildings-facade.js — façade parts for the south face of a building (sprite px coordinates).
// All functions take a painting context B = { P: Pix (colour), G: Pix (night glow), R: rng, yG (ground y) }
// and paint in place. Heights in metres convert with yAt(B, m) = yG - B.vy(m) (m * K unless the building is fitted).
//
// wallFill(B, x0, x1, y0, y1, mat, col)        brick | render | stone | glass | clad | timber, with edge light
// win(B, cx, y, w, h, o)                       sash/casement/arched/lancet/office window; o.lit adds glow
// door(B, cx, w, h, col, o)                    panelled door, fanlight, step below the ground line
// bay(B, cx, w, y0, y1, o)                     canted ground-floor bay with lead cap
// cornice(B, x0, x1, y, col, deep)             moulded band with dentils and a shadow line
// quoins(B, x, y0, y1, col, right)             alternating stone quoins on a corner
// pipe(B, x, y0, y1)                           cast-iron downpipe with hopper head
// flowerBox(B, x, y, w, seed)                  window box with flowers
// stringCourse(B, x0, x1, y, col)              1-px light band + shadow
import { RAMP, LIGHT } from './palette.js';
import { K, ramp, rampU, cint, lerpC, uints, texTile, tex } from './buildings-kit.js';

export const yAt = (B, m) => Math.round(B.yG - (B.vy ? B.vy(m) : m * K)); // B.vy: footprint-fit heights (buildings-fit.js)
const hh = (a, b) => { let h = (a * 2246822519 + b * 3266489917) | 0; h = Math.imul(h ^ (h >>> 15), 2654435761); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
const CURTAINS = ['#c96b7c', '#8fa58a', '#e6d8b8', '#3f8f94', '#d2a656', '#9b4558', '#6fb3b0', '#e9a77b'];

export function wallFill(B, x0, x1, y0, y1, mat, col) {
  const { P } = B; const R = rampU(col); const w = x1 - x0, h = y1 - y0;
  if (mat === 'brick') {
    const mortar = cint(lerpC(ramp(col)[2], '#d8cfc0', 0.28));
    const T = texTile('brick' + col, 128, 96, (u, v) => { const r = Math.floor(v / 4); if (v % 4 === 0) return mortar; const uu = (u + (r & 1) * 4) % 8; if (uu === 0) return R[1]; const n = hh(Math.floor((u + (r & 1) * 4) / 8), r); return n < 0.1 ? R[1] : n > 0.9 ? R[3] : R[2]; });
    P.tfill(x0, y0, w, h, T, x0, y1, true);
  } else if (mat === 'stone') {
    const T = texTile('stone' + col, 140, 96, (u, v) => { const r = Math.floor(v / 6), vv = v % 6; if (vv === 0) return R[1]; if (vv === 5) return R[3]; const uu = (u + (r & 1) * 7) % 14; if (uu === 0) return R[1]; return hh(Math.floor((u + (r & 1) * 7) / 14), r) < 0.12 ? R[3] : R[2]; });
    P.tfill(x0, y0, w, h, T, x0, y1, true);
  } else if (mat === 'glass') {
    const Gl = uints(RAMP.glass); const fr = rampU(col);
    P.frect(x0, y0, w, h, (x, y) => {
      const u = (x - x0) % 12, v = (y1 - y) % 14; if (u === 0 || v === 0) return fr[1]; if (u === 1) return fr[3];
      const d = (((x - y) % 37) + 37) % 37; return d < 3 ? Gl[3] : d < 5 ? Gl[2] : v > 9 ? Gl[1] : Gl[2];
    });
  } else if (mat === 'clad') {
    P.frect(x0, y0, w, h, (x) => { const u = (x - x0) % 5; return u === 0 ? R[3] : u === 4 ? R[1] : R[2]; });
  } else if (mat === 'timber') {
    P.frect(x0, y0, w, h, (x, y) => { const v = (y1 - y) % 5; return v === 0 ? R[1] : v === 1 ? R[3] : R[2]; });
  } else { // render / stucco
    const T = texTile('render' + col, 96, 96, (u, v) => { const n = hh(u, v); return n < 0.015 ? R[1] : n > 0.985 ? R[3] : R[2]; });
    P.tfill(x0, y0, w, h, T, 0, 0);
  }
  // light from the upper-left: lit left edge, shaded right edge, damp/contact band at the foot
  P.vline(x0, y0, h, R[3]); P.vline(x1 - 1, y0, h, R[1]);
  if (y1 >= B.yG - 1) { P.hline(x0, y1 - 2, w, R[1]); P.hline(x0, y1 - 1, w, R[0]); }
}

export function stringCourse(B, x0, x1, y, col = '#e8e0d0') { const R = ramp(col); B.P.hline(x0, y, x1 - x0, R[3]); B.P.hline(x0, y + 1, x1 - x0, R[1]); }

export function cornice(B, x0, x1, y, col = '#efe8da', deep = 4) {
  const { P } = B; const R = ramp(col); x0 -= 1; x1 += 1;
  P.rect(x0, y, x1 - x0, deep, R[3]); P.hline(x0, y, x1 - x0, R[4]);
  if (deep >= 4) for (let x = x0 + 1; x < x1 - 1; x += 3) P.set(x, y + deep - 2, R[1]);
  P.hline(x0, y + deep - 1, x1 - x0, R[2]); P.hline(x0 + 1, y + deep, x1 - x0 - 2, R[0]);
}

export function quoins(B, x, y0, y1, col = '#e6dcc6', right = false) {
  const R = ramp(col); let k = 0;
  for (let y = y1 - 6; y >= y0; y -= 6, k++) { const w = k & 1 ? 4 : 7; const xx = right ? x - w : x; B.P.rect(xx, y + 1, w, 5, R[2]); B.P.hline(xx, y + 1, w, R[3]); B.P.hline(xx, y + 5, w, R[1]); }
}

export function pipe(B, x, y0, y1, col = '#2b2e33') {
  const { P } = B; P.rect(x - 2, y0, 5, 3, col); P.hline(x - 2, y0, 5, '#5d656f');
  P.rect(x, y0 + 3, 2, y1 - y0 - 3, col); P.vline(x, y0 + 3, y1 - y0 - 3, '#4a4e59');
  for (let y = y0 + 10; y < y1 - 4; y += 14) P.hline(x - 1, y, 4, '#14181f');
  P.rect(x, y1 - 2, 3, 2, col);
}

export function flowerBox(B, x, y, w, seed = 1) {
  const { P } = B; const F = RAMP.flower; const fol = RAMP.foliage;
  P.rect(x, y, w, 3, '#94462f'); P.hline(x, y, w, '#d47f55'); P.hline(x, y + 2, w, '#6e3326');
  for (let i = 0; i < w; i++) {
    const n = hh(i + seed * 13, seed); const hgt = 2 + Math.floor(n * 3);
    for (let j = 1; j <= hgt; j++) P.set(x + i, y - j, j === hgt && n > 0.35 ? F[Math.floor(hh(i, seed + j) * 4)] : fol[2 + ((i + j) & 1)]);
  }
}

// Sash / casement window with frame, sill, lintel, curtains; glow when o.lit.
export function win(B, cx, y, w, h, o = {}) {
  const { P, G } = B; const x = Math.round(cx - w / 2); y = Math.round(y);
  const fr = o.frame || '#f3ede2', Fr = ramp(fr); const Gl = RAMP.glass; const r = hh(x, y + (o.seed || 0));
  const lintel = o.lintel; if (lintel) { const L = ramp(lintel); P.rect(x - 1, y - 3, w + 2, 3, L[2]); P.hline(x - 1, y - 3, w + 2, L[3]); for (let i = x; i < x + w + 1; i += 3) P.set(i, y - 2, L[1]); }
  if (o.arch) { for (let i = 0; i < w; i++) { const t = (i + 0.5) / w * 2 - 1; const a = Math.round((1 - Math.sqrt(1 - t * t)) * Math.min(5, w / 3)); P.rect(x + i, y - 4 + a, 1, 4 - a, Fr[2]); } }
  P.rect(x, y, w, h, Fr[2]); P.hline(x, y, w, Fr[3]); P.vline(x, y, h, Fr[3]);
  const gx = x + 1, gy = y + 1, gw = w - 2, gh = h - 2;
  // Keep even bare glass addressable for later repairs and window boxes.
  if (B.out && gw >= 6 && gh > 3) (B.out.glazing ||= []).push({ x: gx, y: gy, w: gw, h: gh });
  P.frect(gx, gy, gw, gh, (i, j) => { const d = (i - gx) - (j - gy) * 0.8; return d > gw * 0.25 && d < gw * 0.25 + 2 ? Gl[2] : j - gy < 2 ? Gl[0] : Gl[1]; });
  P.set(gx, gy, Gl[3]); P.set(gx + 1, gy, Gl[3]); P.set(gx, gy + 1, Gl[3]);
  const lit = !!o.lit; const glw = cint(LIGHT.window), hot = cint(LIGHT.windowHot);
  if (lit && G) G.frect(gx, gy, gw, gh, (i, j) => (j - gy < gh * 0.5 && Math.abs(i - (gx + gw / 2)) < gw * 0.3 ? hot : glw));
  // curtains
  if (o.curtains !== false && gw >= 6 && !o.office) {
    const cc = CURTAINS[Math.floor(r * CURTAINS.length)], C = ramp(cc); const cw = Math.max(1, Math.floor(gw / 5)); const ch = Math.round(gh * (0.6 + r * 0.35));
    if (B.out && !o.lancet && gh > 3) (B.out.curtains ||= []).push({ x: gx, y: gy, w: gw, h: gh, colour: cc });
    P.rect(gx, gy, cw, ch, C[2]); P.rect(gx + gw - cw, gy, cw, ch, C[1]); P.hline(gx, gy, gw, C[3]);
    if (lit && G) { G.rect(gx, gy, cw, ch, '#c87a3a'); G.rect(gx + gw - cw, gy, cw, ch, '#b86a30'); }
    if (r > 0.82 && gw > 8) { const px = gx + Math.floor(gw / 2) - 1; P.rect(px, gy + gh - 3, 3, 3, '#b8613f'); P.set(px + 1, gy + gh - 4, RAMP.foliage[3]); P.set(px, gy + gh - 5, RAMP.foliage[2]); P.set(px + 2, gy + gh - 5, RAMP.foliage[3]); }
  }
  // glazing bars
  if (o.office) { for (let i = gx + 5; i < gx + gw - 1; i += 6) P.vline(i, gy, gh, Fr[1]); }
  else if (!o.lancet) { P.hline(gx, gy + Math.floor(gh / 2), gw, Fr[3]); if (gw >= 9) P.vline(gx + Math.floor(gw / 2), gy, gh, Fr[2]); }
  else { P.vline(gx + Math.floor(gw / 2), gy, gh, Fr[1]); for (let j = gy + 4; j < gy + gh; j += 5) P.hline(gx, j, gw, Fr[1]); }
  if (lit && G) { if (!o.lancet) G.hline(gx, gy + Math.floor(gh / 2), gw, 0); }
  // sill
  if (o.sill !== false) { const S = ramp(o.sillCol || '#e2d9c8'); P.rect(x - 1, y + h, w + 2, 2, S[2]); P.hline(x - 1, y + h, w + 2, S[3]); P.hline(x, y + h + 2, w, B.shadow || '#3a2f2a'); }
  if (o.box) flowerBox(B, x - 1, y + h + 2, w + 2, Math.floor(r * 100));
  if (o.shutters) { const S = ramp(o.shutters); for (const sx of [x - 4, x + w + 1]) { P.rect(sx, y, 3, h, S[2]); for (let j = y + 1; j < y + h; j += 2) P.hline(sx, j, 3, S[1]); P.vline(sx, y, h, S[3]); } }
}

export function door(B, cx, w, h, col, o = {}) {
  const { P, G } = B; const x = Math.round(cx - w / 2), y = B.yG - h; const D = ramp(col);
  if (B.out) (B.out.doors ||= []).push({ x: Math.round(cx), y: B.yG, w, h, back: !!o.back }); // drawn doors (audit + entrance hint sizing)
  const sur = ramp(o.surround || '#efe8da');
  // surround + fanlight
  P.rect(x - 2, y - (o.fan === false ? 2 : 7), w + 4, h + (o.fan === false ? 2 : 7), sur[3]); P.vline(x - 2, y - 7, h + 7, sur[4]); P.vline(x + w + 1, y - 7, h + 7, sur[1]);
  if (o.fan !== false) {
    P.rect(x, y - 5, w, 4, RAMP.glass[1]); for (let i = 0; i < w; i += 3) P.vline(x + i, y - 5, 4, sur[2]); P.set(x + 1, y - 5, RAMP.glass[3]);
    if (o.lit && G) G.rect(x, y - 5, w, 4, LIGHT.window);
    P.hline(x - 2, y - 1, w + 4, sur[2]);
  }
  if (o.glass) { P.rect(x, y, w, h, D[1]); P.rect(x + 2, y + 2, w - 4, h - 4, RAMP.glass[1]); P.set(x + 3, y + 3, RAMP.glass[3]); if (o.lit && G) G.rect(x + 2, y + 2, w - 4, h - 4, LIGHT.window); }
  else {
    P.rect(x, y, w, h, D[2]); P.vline(x, y, h, D[3]); P.vline(x + w - 1, y, h, D[0]);
    const pw = Math.max(2, Math.floor((w - 5) / 2)); for (const px of [x + 2, x + w - 2 - pw]) { P.rect(px, y + 3, pw, Math.floor(h * 0.35), D[1]); P.rect(px, y + Math.floor(h * 0.5), pw, Math.floor(h * 0.38), D[1]); P.hline(px, y + 3, pw, D[3]); }
    P.set(x + w - 3, y + Math.floor(h * 0.5), '#e9c98f'); P.hline(x + Math.floor(w / 2) - 1, y + Math.floor(h * 0.42), 3, '#14181f'); P.set(x + Math.floor(w / 2), y + 2, '#d2a656');
  }
  // step(s) below the ground line (sit on the pavement in front)
  const S = RAMP.pave; const n = o.steps ?? 1;
  for (let k = 0; k < n; k++) { const sx = x - 2 - k * 2, sw = w + 4 + k * 4, sy = B.yG + k * 2; P.rect(sx, sy, sw, 2, S[2]); P.hline(sx, sy, sw, S[3]); P.vline(sx + sw - 1, sy, 2, S[1]); }
  if (o.number) { P.rect(x + Math.floor(w / 2) - 2, y - 11, 5, 1, sur[1]); }
}

export function bay(B, cx, w, y0, y1, o = {}) {
  const { P } = B; const fr = ramp(o.frame || '#f4f1ea'); const x = Math.round(cx - w / 2); const s = Math.max(3, Math.round(w * 0.18));
  const base = ramp(o.base || o.wall || '#d8d0c0');
  // base panel, three glazed faces (left lit, front, right shaded), lead cap
  P.rect(x, y1 - 6, w, 6, base[2]); P.rect(x, y1 - 6, s, 6, base[3]); P.rect(x + w - s, y1 - 6, s, 6, base[1]); P.hline(x, y1 - 6, w, base[4]);
  const gy = y0 + 4, gh = y1 - 6 - gy;
  P.rect(x, gy - 1, w, gh + 1, fr[2]);
  win({ ...B, P, G: B.G }, x + s + Math.round((w - 2 * s) / 2), gy, w - 2 * s, gh, { frame: o.frame || '#f4f1ea', sill: false, lit: o.lit, curtains: o.curtains, seed: o.seed });
  for (const [sx, tone] of [[x, 3], [x + w - s, 1]]) { P.rect(sx, gy, s, gh, fr[tone]); P.rect(sx + 1, gy + 1, s - 2, gh - 2, tone === 3 ? RAMP.glass[2] : RAMP.glass[0]); P.hline(sx + 1, gy + Math.floor(gh / 2), s - 2, fr[tone]); if (o.lit && B.G) B.G.rect(sx + 1, gy + 1, s - 2, gh - 2, '#d8964a'); }
  const L = ramp(o.cap || '#6c7b82');
  P.poly([[x - 1, y0 + 4], [x + 2, y0], [x + w - 2, y0], [x + w + 1, y0 + 4]], L[3]); P.hline(x + 2, y0, w - 4, L[4]); P.hline(x - 1, y0 + 3, w + 2, L[1]);
}

export function lerpWall(a, b) { return lerpC(a, b, 0.5); }
