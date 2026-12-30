import { signLetters } from './sign-letters.js';
// buildings-civic2.js — composite painters: bank, Calder & Finch tower, town hall + clock tower, police,
// hospital, library. Each is (B, S, spec) and paints its own roofs via section(). Station, market,
// school, church and fire station live in buildings-civic3.js. Collected as CIVIC_PAINTERS.
import { RAMP, LIGHT } from './palette.js';
import { K, ramp, text, textW } from './buildings-kit.js';
import { win, door, cornice, stringCourse, quoins } from './buildings-facade.js';
import { signBoard, ghostSign } from './buildings-shop.js';
import { frontMarker } from './buildings-types.js';
import { section, Yw, Xw, dome, column, arches, flagFrames } from './buildings-parts.js';
import { CIVIC3 } from './buildings-civic3.js';
import { paintClockInto } from './landmarks-clock.js';
import { emergencyDoor } from './emergency-door.js';

const Dm = (B) => B.Dpx / 16, Wm = (B) => B.Wpx / 16;
const lit = (B, f = 0.45) => B.R() < f;

function windowGrid(B, Bs, g, fh, floors, n, o = {}) {
  for (let f = 0; f < floors; f++) {
    const yb = Math.round(Bs.yG - (g + f * fh) * K);
    for (let k = 0; k < n; k++) { const cx = Bs.x0 + ((k + 0.5) * (Bs.x1 - Bs.x0)) / n; win(B, cx, yb - Math.round(fh * K * 0.82), o.w || 16, Math.round(fh * K * (o.hf || 0.6)), { frame: o.frame || '#efe9dc', lintel: o.lintel, lit: lit(B, o.lit), arch: o.arch, office: o.office, seed: k * 7 + f, curtains: o.curtains }); }
  }
}

function bank(B, S) {
  const { P } = B; const Bs = section(B, { x0m: 0, x1m: Wm(B), z0: 0, z1: Dm(B), eaves: 22, roof: { kind: 'flat', mat: 'gravel', ac: 2, vents: 2, hatch: true, parapet: '#efe8da', seed: S.seed }, wall: 'stone', col: S.col });
  const g = 5.0, yg = Math.round(Bs.yG - g * K); const R = ramp(S.col);
  for (let y = yg + 6; y < Bs.yG - 2; y += 6) P.hline(Bs.x0 + 1, y, Bs.x1 - Bs.x0 - 2, R[0]); // rusticated ground floor
  cornice(B, Bs.x0, Bs.x1, yg - 2, '#efe8da', 4);
  windowGrid(B, Bs, g + 0.6, 3.4, 4, 7, { lintel: '#efe8da', lit: 0.3 });
  cornice(B, Bs.x0, Bs.x1, Bs.yE + 1, '#efe8da', 6);
  // portico: recess, six columns, entablature with inscription, pediment
  const cx = (Bs.x0 + Bs.x1) / 2, pw = 18.4 * 16, px0 = Math.round(cx - pw / 2), C = ramp('#ece5d6');
  const yEnt = Math.round(Bs.yG - (g + 1.4) * K), yPed = Math.round(Bs.yG - (g + 2.4) * K);
  P.rect(px0 + 6, yEnt, pw - 12, Bs.yG - yEnt, '#9a8e78'); P.rect(px0 + 6, yEnt + 4, 8, Bs.yG - yEnt - 4, '#7d725f'); P.rect(px0 + 6, yEnt, pw - 12, 4, RAMP.ink[2]);
  door(B, cx, 36, 44, '#7a5a26', { fan: false, surround: '#ece5d6', lit: true, steps: 0 });
  for (let k = 0; k < 6; k++) column(P, Math.round(cx + (-7.5 + k * 3) * 16 - 7), yEnt, Bs.yG, 14, C);
  P.rect(px0, yPed, pw, yEnt - yPed, C[3]); P.hline(px0, yPed, pw, C[4]); P.hline(px0, yEnt - 1, pw, C[1]);
  const bank=signLetters('MERROWBY SAVINGS BANK',pw-8,7);
  if(bank)bank(P,cx,yPed+2,'#3a3428');
  else text(P, Math.round(cx - textW('MERROWBY SAVINGS BANK') / 2), yPed + 3, 'MERROWBY SAVINGS BANK', '#3a3428');
  const pk = Math.round(2.2 * K) + 10;
  P.poly([[px0 - 4, yPed + 1], [cx, yPed - pk], [px0 + pw + 4, yPed + 1]], C[1]); P.poly([[px0 + 6, yPed - 1], [cx, yPed - pk + 6], [px0 + pw - 6, yPed - 1]], C[3]);
  for (let i = 0; i < 5; i++) P.set(Math.round(cx - 2 + i), yPed - Math.round(pk / 2), RAMP.gold[2]);
  for (let s = 0; s < 3; s++) { P.rect(px0 - 4 - s * 3, Bs.yG + s * 2, pw + 8 + s * 6, 2, RAMP.pave[3 - (s & 1)]); P.hline(px0 - 4 - s * 3, Bs.yG + s * 2, pw + 8 + s * 6, RAMP.pave[3]); }
}

function tower(B, S) {
  const { P, G } = B; const W = Wm(B), D = Dm(B);
  const pod = section(B, { x0m: 0, x1m: W, z0: 0, z1: D, eaves: 6, roof: { kind: 'flat', mat: 'gravel', parapet: '#3a3f44' }, wall: 'stone', col: '#cfc3ad' });
  windowGrid(B, pod, 0.6, 5, 1, 6, { w: 20, hf: 0.7, lintel: '#efe9dc', lit: 0.8 });
  const shaft = section(B, { x0m: 1, x1m: W - 1, z0: 1, z1: D - 1, eaves: 56, roof: { kind: 'flat', mat: 'gravel', parapet: '#3a3f44' }, wall: 'glass', col: '#8fa3ad' });
  const fp = Math.max(10, Math.round(3.5 * K * (B.su ?? 1))); // floor pitch (compressed when the tower is fitted to its footprint)
  for (let y = shaft.yG; y > shaft.yE; y -= fp) { P.hline(shaft.x0, y, shaft.x1 - shaft.x0, '#3a3f44'); for (let x = shaft.x0 + 1; x < shaft.x1 - 12; x += 12) if (lit(B, 0.33)) G.rect(x + 1, y - fp + 2, 10, fp - 3, LIGHT.window); }
  const top = section(B, { x0m: 4, x1m: W - 4, z0: 4, z1: D - 4, eaves: 64, roof: { kind: 'flat', mat: 'gravel', parapet: '#3a3f44', ac: 2, tank: true, seed: 5 }, wall: 'glass', col: '#8fa3ad' });
  for (const Bs of [pod, shaft, top]) P.rect(Bs.x0 - 2, Bs.yE - 2, Bs.x1 - Bs.x0 + 4, 4, '#3a3f44');
  const mx = Math.round((top.x0 + top.x1) / 2), my = Math.round((top.top + top.yE) / 2);
  const mh = Math.max(20, Math.min(140, my - (B.fitTop ?? -1e3) - 6)); // the mast stays over the footprint
  P.rect(mx - 1, my - mh, 3, mh, RAMP.metal[3]); P.vline(mx + 1, my - mh, mh, RAMP.metal[1]); for (let y = my - mh + 10; y < my; y += 12) P.hline(mx - 2, y, 5, RAMP.metal[2]);
  P.rect(mx - 1, my - mh - 3, 3, 3, '#e85d4a'); G.rect(mx - 2, my - mh - 4, 5, 5, '#ff4a3a');
  signBoard(B, (pod.x0 + pod.x1) / 2, pod.yE + 6, 150, 11, S.sign, { bg: '#1d2328', fg: '#e9c98f', lit: true });
}

function townhall(B, S) {
  const { P } = B; const W = Wm(B), D = Dm(B), g = 5.2, H = 18;
  const hall = section(B, { x0m: 0, x1m: W, z0: 0, z1: D, eaves: H, roof: { kind: 'hip', mat: 'slate', rise: Math.round(5 * K), seed: S.seed }, wall: 'stone', col: S.col });
  const yg = Math.round(hall.yG - g * K);
  arches(B, hall.x0 + 6, hall.x1 - 6, yg + 4, hall.yG, 6, '#e6dcc6');
  P.rect(hall.x0, yg - 4, hall.x1 - hall.x0, 9, '#efe7d6'); P.hline(hall.x0, yg - 4, hall.x1 - hall.x0, '#fbf6ea'); P.hline(hall.x0, yg + 4, hall.x1 - hall.x0, '#a8987e');
  signBoard(B, (hall.x0 + hall.x1) / 2, yg - 16, 150, 10, 'MERROWBY TOWN HALL', { bg: '#d9ccb2', fg: '#3a3428', border: false, shadow: false });
  const bw = (hall.x1 - hall.x0) / 6;
  for (let k = 0; k < 6; k++) win(B, hall.x0 + (k + 0.5) * bw, Math.round(hall.yG - (H - 3.2) * K), 22, Math.round(7.2 * K), { frame: '#f1ead9', arch: true, lintel: '#efe7d6', lit: lit(B, 0.6), curtains: false, seed: k });
  cornice(B, hall.x0, hall.x1, hall.yE + 1, '#f2ece0', 6);
  // the clock tower rises from the hall, a little forward of centre. So it does not tower far over the square behind
  // (footprint fit), its shaft is shortened (ks) and the clock stage, belfry and cupola slightly compressed (kt)
  const zc = D * 0.6, T1 = H + 17, ks = 0.3, kt = 0.78; const T = (m) => (m <= H + 3 ? m : m <= T1 ? H + 3 + (m - H - 3) * ks : H + 3 + (T1 - H - 3) * ks + (m - T1) * kt); const Yt = (z, m) => Yw(B, z, T(m)); const xc = Math.round((hall.x0 + hall.x1) / 2); const st = ramp('#d6c9ae'), st2 = ramp('#e0d4bb');
  const face = (half, y0, y1, R) => { const x = Math.round(xc - half * 16), w = Math.round(half * 32); const yb = Yt(zc + half, y0), yt = Yt(zc + half, y1); P.rect(x, yt, w, yb - yt, R[2]); for (let y = yb - 6; y > yt; y -= 6) P.hline(x, y, w, R[1]); P.vline(x, yt, yb - yt, R[3]); P.vline(x + w - 1, yt, yb - yt, R[1]); const tt = Yt(zc - half, y1); P.rect(x, tt, w, yt - tt, R[3]); P.hline(x, tt, w, R[4]); return { x, w, yt, yb }; };
  const shaft = face(3.6, H + 3, T1, st);
  const sh = shaft.yb - shaft.yt; for (const sx of [xc - 26, xc + 22]) { P.rect(sx, shaft.yt + Math.round(sh * 0.2), 4, Math.round(sh * 0.45), RAMP.ink[1]); P.rect(sx, shaft.yt + Math.round(sh * 0.2), 4, 3, st[0]); }
  const band = (half, y) => { const x = Math.round(xc - half * 16), w = Math.round(half * 32); const yb = Yt(zc + half, y); const tt = Yt(zc - half, y + 0.5); P.rect(x, tt, w, yb - tt + 4, '#f1ead9'); P.hline(x, yb + 3, w, '#a8987e'); P.hline(x, tt, w, '#fffaf0'); };
  band(4.2, T1 - 0.4);
  const cs = face(3.9, T1, T1 + 6.6, st2);
  const ccy = Math.round((cs.yt + cs.yb) / 2) - 2; paintClockInto(P, xc, ccy, 27, 10, 10); B.out.clock = { x: xc, y: ccy, r: 27 }; B.G.rect(xc - 18, ccy - 18, 37, 37, LIGHT.windowHot);
  for (let a = 0; a < 64; a++) { const t = (a / 64) * Math.PI * 2; const ox = Math.cos(t), oy = Math.sin(t); if (Math.hypot(ox * 27, oy * 27) > 19) B.G.set(Math.round(xc + ox * 21), Math.round(ccy + oy * 21), 0); }
  band(4.3, T1 + 6.6);
  // belfry: corner posts, dark louvred interior with a bell
  const by0 = T1 + 7.2, by1 = T1 + 11.2; const inner = face(2.0, by0, by1, ramp('#2b2e33')); for (let y = inner.yt + 4; y < inner.yb - 2; y += 4) P.hline(inner.x + 2, y, inner.w - 4, '#3d434b');
  dome(P, xc, Yt(zc, by0 + 2.6), 10, 12, RAMP.gold);
  for (const sx of [-1, 1]) { const x = Math.round(xc + sx * 2.9 * 16 - 6); P.rect(x, Yt(zc + 2.9, by1), 13, Yt(zc + 2.9, by0) - Yt(zc + 2.9, by1), st2[3]); P.vline(x, Yt(zc + 2.9, by1), Yt(zc + 2.9, by0) - Yt(zc + 2.9, by1), st2[4]); P.vline(x + 12, Yt(zc + 2.9, by1), Yt(zc + 2.9, by0) - Yt(zc + 2.9, by1), st2[1]); }
  band(3.5, by1);
  dome(P, xc, Yt(zc, by1 + 0.6), 3.1 * 16, Math.round(7.0 * K * kt), ramp('#5e8f84'), (t) => (t < 0.15 ? 1 : t < 0.5 ? 1 - (t - 0.15) * 1.4 : Math.max(0, 0.51 - (t - 0.5) * 1.0)));
  const fy = Yt(zc, by1 + 7.6); P.rect(xc, fy - 26, 1, 26, RAMP.gold[2]); P.rect(xc - 1, fy - 12, 3, 3, RAMP.gold[3]); P.hline(xc - 6, fy - 22, 13, RAMP.gold[1]); P.poly([[xc + 2, fy - 26], [xc + 9, fy - 24], [xc + 2, fy - 22]], '#14181f');
  B.out.anims.push({ name: 'flag', x: hall.x0 + 18, y: hall.top + 10, frames: flagFrames('#2f6f7a', '#e9c98f'), fps: 6 });
  P.rect(hall.x0 + 19, hall.top + 21, 1, 30, '#3a3f52');
}

function police(B, S) {
  const { P, G } = B; const W = Wm(B), D = Dm(B);
  const Bs = section(B, { x0m: 0, x1m: W, z0: 0, z1: D, eaves: 14, roof: { kind: 'flat', mat: 'felt', ac: 1, vents: 2, parapet: '#d9d0bd', seed: 3 }, wall: 'brick', col: S.col });
  quoins(B, Bs.x0, Bs.yE, Bs.yG - 2, '#d9d0bd'); quoins(B, Bs.x1, Bs.yE, Bs.yG - 2, '#d9d0bd', true);
  windowGrid(B, Bs, 0.5, 3.6, 3, 4, { lintel: '#d9d0bd', lit: 0.5, curtains: false });
  stringCourse(B, Bs.x0, Bs.x1, Math.round(Bs.yG - 3.55 * K), '#d9d0bd'); cornice(B, Bs.x0, Bs.x1, Bs.yE + 1, '#d9d0bd', 5);
  ghostSign(B, Bs.x0 + 8, Bs.x1 - 8, Bs.yE + 7, Bs.yE + 19, S.sign, '#f3ede2', S.col, '#1f3a5f');
  const mx = Bs.x1 - 40, my = Math.min(Bs.yE - 6, Math.max(Bs.top + 40, (B.fitTop ?? -1e3) + 100)); P.rect(mx, my - 96, 2, 96, RAMP.metal[3]); P.set(mx, my - 98, '#e85d4a'); G.rect(mx - 1, my - 99, 4, 3, '#ff4a3a'); // radio mast inside the footprint
  // porch on the west front (seen from above) with the blue lamp
  const east = S.facing === 'e'; const ex = east ? Bs.x1 : Bs.x0; const pw = 35; const zc = D / 2;
  const px = east ? ex : ex - pw; const yt = Yw(B, zc - 3.2, 4.2), yb = Yw(B, zc + 3.2, 4.2); const C = ramp('#d9d0bd');
  for (const zz of [zc + 3.2]) { const cx = east ? ex + pw - 8 : ex - pw + 3; P.rect(cx, yb, 5, Yw(B, zz, 0) - yb, C[3]); P.vline(cx + 4, yb, Yw(B, zz, 0) - yb, C[1]); }
  P.rect(px, yt, pw, yb - yt, C[3]); P.hline(px, yt, pw, C[4]); P.rect(px, yb, pw, 7, C[2]); P.hline(px, yb + 6, pw, C[0]);
  text(P, px + Math.round(pw / 2 - textW('POLICE') / 2), yb + 1, 'POLICE', '#1f3a5f');
  const lx = east ? ex + pw - 10 : ex - pw + 6, ly = Math.round((yt + yb) / 2) - 18;
  P.rect(lx + 2, ly + 8, 2, 12, '#14181f'); P.rect(lx, ly, 6, 8, '#4d6890'); P.rect(lx + 1, ly + 1, 4, 6, '#9fb8ff'); P.hline(lx - 1, ly - 1, 8, '#14181f'); G.rect(lx - 1, ly - 1, 8, 10, '#7aa8ff');
}

function hospital(B, S) {
  const { P, G } = B; const W = Wm(B), D = Dm(B);
  const Bs = section(B, { x0m: 0, x1m: W, z0: 0, z1: D, eaves: 26, roof: { kind: 'flat', mat: 'gravel', helipad: true, ac: 3, vents: 3, parapet: '#f3f1ec', seed: 9 }, wall: 'render', col: S.col });
  const fh = 3.6; for (let f = 0; f < 6; f++) {
    const yb = Math.round(Bs.yG - (4.5 + f * fh) * K); const h = Math.round(fh * K * 0.5);
    P.rect(Bs.x0 + 4, yb - h - 6, Bs.x1 - Bs.x0 - 8, h, RAMP.glass[1]); P.hline(Bs.x0 + 4, yb - h - 6, Bs.x1 - Bs.x0 - 8, '#8a939d');
    for (let x = Bs.x0 + 4; x < Bs.x1 - 6; x += 10) { P.vline(x, yb - h - 6, h, '#c3cbd2'); P.set(x + 2, yb - h - 5, RAMP.glass[3]); if (lit(B, 0.6)) G.rect(x + 1, yb - h - 5, 9, h - 1, '#8e8269'); }
  }
  const yb = Math.round(Bs.yG - 4.0 * K); P.rect(Bs.x0, yb - 6, Bs.x1 - Bs.x0, 6, '#3f6fb5'); P.hline(Bs.x0, yb - 6, Bs.x1 - Bs.x0, '#6f9fe0');
  P.rect(Bs.x0 + 8, yb, Bs.x1 - Bs.x0 - 16, Bs.yG - yb, '#3a3f44');
  for (let x = Bs.x0 + 10; x < Bs.x1 - 10; x += 14) { P.rect(x, yb + 2, 12, Bs.yG - yb - 2, RAMP.glass[1]); P.set(x + 1, yb + 3, RAMP.glass[3]); G.rect(x, yb + 2, 12, Bs.yG - yb - 2, '#79644b'); }
  const sx = Xw(B, W / 2 - 8);
  signBoard(B, sx, Math.round(Bs.yG - 23 * K), 200, 14, S.sign, { bg: '#005eb8', fg: '#ffffff', big: true, lit: true, border: false });
  P.rect(sx - 16, Math.round(Bs.yG - 21.4 * K), 32, 12, '#005eb8'); text(P, sx - 10, Math.round(Bs.yG - 21.4 * K) + 3, 'NHS', '#ffffff', { bold: true }); text(G, sx - 10, Math.round(Bs.yG - 21.4 * K) + 3, 'NHS', '#ffffff', { bold: true });
  const entry=S.doorPx??Xw(B,W/2);
  emergencyDoor(B,entry,Bs.yG);
  (B.out.doors ||= []).push({x:entry,y:Bs.yG,w:38,h:40,back:false});
  // The ambulance bay is east of the working pedestrian entrance.
  const ax0 = Xw(B, W / 2 + 9), ax1 = Xw(B, W / 2 + 23), cy = Math.round(Bs.yG - 4.6 * K), dep = 26;
  P.rect(ax0, cy, ax1 - ax0, dep, '#f3f1ec'); P.hline(ax0, cy, ax1 - ax0, '#ffffff'); P.rect(ax0, cy + dep, ax1 - ax0, 8, '#c8102e');
  // The solid ambulance canopy and its lettering cover the glowing glass.
  G.rect(ax0,cy,ax1-ax0,dep+8,0);
  for(const surface of [P,G])text(surface,Math.round((ax0+ax1-textW('AMBULANCES'))/2),cy+dep+2,'AMBULANCES','#ffffff');
  for (const x of [ax0 + 4, ax1 - 8]) { P.rect(x, cy + dep + 8, 4, Bs.yG + dep - cy - dep - 8, '#9aa0a6'); P.vline(x, cy + dep + 8, Bs.yG - cy - 8, '#c3cbd2'); }
}

function library(B, S) {
  const { P } = B; const W = Wm(B), D = Dm(B); const side = S.facing === 'e' || S.facing === 'w';
  const Bs = section(B, { x0m: 0, x1m: W, z0: 0, z1: D, eaves: 10.5, roof: { kind: side ? 'gableNS' : 'gable', mat: 'slate', rise: Math.round(3.5 * K), seed: 4, chimneys: [{ fx: 0.15, fz: 0.2, pots: 2, col: '#8a7f72' }] }, wall: 'stone', col: S.col });
  quoins(B, Bs.x0, Bs.yE, Bs.yG - 2, '#e8dcc2'); quoins(B, Bs.x1, Bs.yE, Bs.yG - 2, '#e8dcc2', true);
  windowGrid(B, Bs, 0.9, 4.8, 2, 4, { w: 20, hf: 0.66, arch: true, lintel: '#e8dcc2', lit: 0.7, curtains: false });
  stringCourse(B, Bs.x0, Bs.x1, Math.round(Bs.yG - 4.6 * K), '#e8dcc2'); cornice(B, Bs.x0, Bs.x1, Bs.yE + 1, '#efe5cf', 4);
  if (side) { const cx = (Bs.x0 + Bs.x1) / 2, cy = Bs.yE - Math.round(1.4 * K); dome(P, cx, cy + 6, 8, 1, ramp('#efe5cf')); P.rect(cx - 5, cy + 2, 11, 8, RAMP.glass[1]); P.vline(cx, cy + 2, 8, '#efe5cf'); P.hline(cx - 5, cy + 6, 11, '#efe5cf'); }
  signBoard(B, (Bs.x0 + Bs.x1) / 2, Math.round(Bs.yG - 5.6 * K), 90, 9, 'PUBLIC LIBRARY', { bg: '#ddd1b8', fg: '#3a3428', border: false, shadow: false });
  if (side) frontMarker({ ...B, x0: Bs.x0, x1: Bs.x1, top: Bs.top, yE: Bs.yE, yG: Bs.yG }, { ...S, eaves: 10.5, g: 4.6, portico: true, awning: null, sign: 'Library', bg: '#2f5d46', fg: '#f0d9a4' });
}

export const CIVIC_PAINTERS = { bank, tower, townhall, police, hospital, library, ...CIVIC3 };
void ghostSign; void windowGrid;
