// buildings-civic4.js — seaside + airport structures painted through paintBuilding (so they share anchors,
// glow, outline and caching): pier pavilion, airport terminal, hangar, control tower, harbourmaster's hut,
// beach hut, promenade shelter, kiosks (ices / doughnuts / fortune teller), marina lighthouse.
// Use them with paintBuilding({ id: <key below> | type: <key>, w, d, h, facing, name?, style? { col } }).
// PRESETS4 merge into PRESETS (buildings-civic.js); painters into CIVIC.
import { RAMP, LIGHT } from './palette.js';
import { lighthouse } from './lighthouse.js';
import { K, ramp, text, textW } from './buildings-kit.js';
import { win, door, cornice, wallFill } from './buildings-facade.js';
import { signBoard } from './buildings-shop.js';
import { section, Yw, Xw, dome, flagFrames } from './buildings-parts.js';

const Dm = (B) => B.Dpx / 16, Wm = (B) => B.Wpx / 16;
const cone = (t) => Math.max(0, 1 - t);

function pavilion(B, S) {
  const { P, G } = B; const W = Wm(B), D = Dm(B);
  const Bs = section(B, { x0m: 0, x1m: W, z0: 0, z1: D, eaves: 7, roof: { kind: 'flat', mat: 'lead', parapet: '#f4f0e6' }, wall: 'render', col: '#f4f0e6' });
  for (let y = Bs.top + 3; y < Bs.yE - 3; y++) for (let x = Bs.x0 + 3; x < Bs.x1 - 3; x++) P.set(x, y, (x - Bs.x0) % 9 === 0 ? '#c3cbd0' : (x - Bs.x0) % 9 === 1 ? '#8a9aa0' : '#aebcc0');
  const n = 9; for (let k = 0; k < n; k++) { const cx = Bs.x0 + ((k + 0.5) * (Bs.x1 - Bs.x0)) / n; win(B, cx, Bs.yE + 18, 22, 46, { arch: true, frame: '#4e8f8f', curtains: false, lit: true, office: true, sill: false }); }
  cornice(B, Bs.x0, Bs.x1, Bs.yE + 1, '#fbf7ec', 6); P.rect(Bs.x0, Bs.yE + 7, Bs.x1 - Bs.x0, 8, '#4e8f8f'); P.hline(Bs.x0, Bs.yE + 7, Bs.x1 - Bs.x0, '#6fb3b0');
  text(P, Math.round((Bs.x0 + Bs.x1) / 2 - textW('PIER PAVILION') / 2), Bs.yE + 9, 'PIER PAVILION', '#fbf3dc');
  for (let x = Bs.x0 + 3; x < Bs.x1 - 2; x += 6) { P.set(x, Bs.yE + 16, '#f2b632'); G.set(x, Bs.yE + 16, LIGHT.windowHot); G.set(x, Bs.yE + 17, LIGHT.window); }
  const cx = Math.round((Bs.x0 + Bs.x1) / 2), cy = Yw(B, D / 2, 7.8); const Tl = ramp('#4e8f8f');
  for (const s of [-1, 1]) dome(P, cx + s * 160, Yw(B, D / 2, 7.8), 2.2 * 16, Math.round(2.6 * K), Tl);
  const dh = Math.min(Math.round(4.9 * K), cy - B.fitTop - 26), fp = Math.max(6, Math.min(34, cy - dh - 2 - B.fitTop - 4)); // dome + finial within the footprint
  dome(P, cx, cy, 6.5 * 16, dh, Tl);
  const ty = cy - dh - 2; P.rect(cx, ty - fp, 1, fp, RAMP.gold[2]); P.rect(cx - 1, ty - Math.min(8, fp), 3, 3, RAMP.gold[3]); P.rect(cx - 1, ty - fp - 3, 3, 3, '#e85d4a'); G.rect(cx - 2, ty - fp - 4, 5, 5, '#ff4a3a');
  B.out.anims.push({ name: 'flag', x: cx + 160, y: Yw(B, D / 2, 7.8) - Math.round(2.6 * K) - 22, frames: flagFrames('#4e8f8f', '#f2b632'), fps: 6 });
}

function terminal(B, S) {
  const { P, G } = B; const W = Wm(B), D = Dm(B); const eav = 15;
  const Bs = section(B, { x0m: 0, x1m: W, z0: 0, z1: D, eaves: eav - 1, wall: 'glass', col: '#9fb3bf' });
  // the wave roof: panels along x, shaded by the slope of the wave
  const top = Bs.top, yE = Bs.yE; const x0 = Bs.x0 - 32, x1 = Bs.x1 + 48;
  for (let x = x0; x < x1; x++) {
    const k = ((x - x0) / (x1 - x0)) * 24; const lift = Math.round(Math.sin(k * 0.45) * 1.6 * K + 12); const slope = Math.cos(k * 0.45);
    const tone = slope > 0.4 ? 4 : slope > -0.2 ? 3 : slope > -0.7 ? 2 : 1; const R = ramp('#c9cccc');
    for (let y = top - lift - 16; y < yE - lift + 6; y++) { const v = y - (top - lift - 16); P.set(x, y, v % 20 === 0 ? R[Math.max(0, tone - 2)] : (x - x0) % 40 === 0 ? R[tone - 1] : R[tone]); }
    P.set(x, yE - lift + 6, R[0]); P.set(x, yE - lift + 7, R[0]);
  }
  for (let x = Bs.x0 + 8; x < Bs.x1; x += 8 * 16) { const C = ramp('#c9cccc'); P.rect(x, Bs.yE - 6, 4, Bs.yG - Bs.yE + 6, C[3]); P.vline(x + 3, Bs.yE - 6, Bs.yG - Bs.yE + 6, C[1]); }
  for (let x = Bs.x0 + 2; x < Bs.x1 - 12; x += 12) G.rect(x + 1, Bs.yG - 54, 11, 50, LIGHT.window);
  signBoard(B, (Bs.x0 + Bs.x1) / 2, Bs.yE + 22, 260, 18, 'MERROWBY AIRPORT', { bg: '#1f3a5f', fg: '#ffffff', big: true, border: false, lit: true });
  signBoard(B, Bs.x0 + 120, Bs.yG - 66, 70, 10, 'DEPARTURES', { bg: '#1d2328', fg: '#e9c98f', border: false, lit: true });
  signBoard(B, Bs.x1 - 120, Bs.yG - 66, 70, 10, 'ARRIVALS', { bg: '#1d2328', fg: '#e9c98f', border: false, lit: true });
}

function hangar(B, S) {
  const { P } = B; const W = Wm(B), D = Dm(B);
  const Bs = section(B, { x0m: 0, x1m: W, z0: 0, z1: D, eaves: 11, roof: { kind: 'barrel', mat: 'lead', iron: '#8a949a', rise: Math.round(9 * K), wall: '#8a949a', metal: true }, wall: 'clad', col: '#8a949a' });
  const dw = Bs.x1 - Bs.x0 - 40, dx = Bs.x0 + 20, dy = Bs.yG - Math.round(9 * K);
  for (let k = 0; k < 8; k++) { const px = dx + Math.round((k * dw) / 8); P.rect(px, dy, Math.round(dw / 8), Bs.yG - dy, k & 1 ? '#7d878d' : '#8a949a'); P.vline(px, dy, Bs.yG - dy, '#5d656f'); for (let y = dy + 6; y < Bs.yG; y += 12) P.hline(px + 2, y, Math.round(dw / 8) - 4, '#6d777d'); }
  P.hline(dx, dy, dw, '#3d434b');
  signBoard(B, (Bs.x0 + Bs.x1) / 2, Bs.yE - 30, 200, 16, S.sign || 'Merrowby Air', { bg: '#8a949a', fg: '#1f3a5f', big: true, border: false });
}

function ctower(B, S) {
  const { P, G } = B; const W = Wm(B), D = Dm(B);
  const sh = section(B, { x0m: W / 2 - 2.5, x1m: W / 2 + 2.5, z0: D / 2 - 2.5, z1: D / 2 + 2.5, eaves: 22, wall: 'render', col: '#e6e2da' });
  for (let y = sh.yE + 20; y < sh.yG - 20; y += 36) { P.rect(Math.round((sh.x0 + sh.x1) / 2) - 3, y, 6, 14, RAMP.glass[1]); if (B.R() < 0.6) G.rect(Math.round((sh.x0 + sh.x1) / 2) - 3, y, 6, 14, LIGHT.window); }
  door(B, (sh.x0 + sh.x1) / 2, 14, 26, '#3d434b', { fan: false, surround: '#c3cbd2' });
  const off = Math.round(22 * K); const Bc = { ...B, yG: B.yG - off };
  const cab = section(Bc, { x0m: W / 2 - 4.5, x1m: W / 2 + 4.5, z0: D / 2 - 4.5, z1: D / 2 + 4.5, eaves: 4, roof: { kind: 'flat', mat: 'lead', parapet: '#3d434b', vents: 2 }, face: false });
  for (let x = cab.x0; x < cab.x1; x++) for (let y = cab.yE; y < cab.yG; y++) P.set(x, y, (x - cab.x0) % 18 < 2 ? '#3d434b' : (x - y) % 23 < 3 ? RAMP.glass[3] : RAMP.glass[2]);
  G.rect(cab.x0 + 2, cab.yE + 2, cab.x1 - cab.x0 - 4, cab.yG - cab.yE - 4, '#bfe6dc'); P.rect(cab.x0 - 3, cab.yG, cab.x1 - cab.x0 + 6, 4, '#5d656f'); P.hline(cab.x0 - 3, cab.yG + 3, cab.x1 - cab.x0 + 6, '#262a30');
  const rt = cab.top;
  const mx = Math.round((cab.x0 + cab.x1) / 2); P.rect(mx, rt - 40, 2, 40, RAMP.metal[3]); /* tower: rises above its footprint by design (S.tower) */ P.rect(mx - 6, rt - 30, 14, 3, RAMP.metal[2]); G.rect(mx - 1, rt - 43, 4, 4, '#ff4a3a'); P.rect(mx, rt - 42, 2, 2, '#e85d4a');
}

function harbour(B, S) {
  const Bs = section(B, { x0m: 0, x1m: Wm(B), z0: 0, z1: Dm(B), eaves: 3.2, roof: { kind: 'gable', mat: 'tile', rise: Math.round(1.4 * K), seed: 7, chimneys: [{ fx: 0.8, fz: 0.5, pots: 1, col: '#f4f1ea', w: 0.6, h: 0.8 }] }, wall: 'timber', col: '#f4f1ea' });
  door(B, Bs.x0 + 22, 13, 26, '#1f3a5f', { fan: false, surround: '#f4f1ea' });
  win(B, Bs.x1 - 26, Bs.yE + 8, 18, 14, { frame: '#1f3a5f', lit: true, curtains: false });
  signBoard(B, (Bs.x0 + Bs.x1) / 2 + 8, Bs.yE + 2, 62, 8, 'HARBOURMASTER', { bg: '#1f3a5f', fg: '#ffffff', border: false, shadow: false, lit: true });
  for (let k = 0; k < 3; k++) { const x = Bs.x0 + 4 + k * 7, y = Bs.yG - 4; B.P.rect(x, y, 6, 4, ['#e85d4a', '#f2b632', '#f3ede2'][k]); B.P.hline(x, y, 6, '#fffaf0'); }
}

function beachhut(B, S) {
  const { P } = B; const c = S.col; const C = ramp(c);
  const Bs = section(B, { x0m: 0.2, x1m: Wm(B) - 0.2, z0: 0.2, z1: Dm(B) - 0.6, eaves: 2.5, roof: { kind: 'gableNS', mat: 'lead', rise: Math.round(0.9 * K), over: 2, wall: c }, wall: 'clad', col: c });
  const rr = Math.min(11, Bs.top - (B.fitTop ?? -99)); // ridge rise above the roof plan, kept inside the footprint (preset northPx)
  const R = ramp(S.roofCol || c); { for (let y = Bs.top - 12; y < Bs.yE; y++) for (let x = Bs.x0 - 2; x < Bs.x1 + 2; x++) { const v = P.get(x, y); if (v && v !== 0) { const xm = (Bs.x0 + Bs.x1) / 2; P.set(x, y, x < xm ? R[3] : R[2]); } } P.vline(Math.round((Bs.x0 + Bs.x1) / 2), Bs.top - rr, Bs.yE - Bs.top + rr, R[4]); }
  // the gable end (wall colour) with white bargeboards and a striped door
  const cx = Math.round((Bs.x0 + Bs.x1) / 2), rise = Math.round(0.9 * K);
  P.poly([[Bs.x0, Bs.yE], [cx, Bs.yE - rise], [Bs.x1, Bs.yE]], C[3]);
  for (let i = 0; i <= Bs.x1 - Bs.x0; i++) { const t = Math.abs(i - (cx - Bs.x0)) / (cx - Bs.x0); P.set(Bs.x0 + i, Math.round(Bs.yE - rise * (1 - t)), '#fffaf0'); }
  const dw = 22; P.rect(cx - dw / 2, Bs.yE + 3, dw, Bs.yG - Bs.yE - 3, '#f4f1ea'); for (let x = cx - dw / 2 + 2; x < cx + dw / 2; x += 4) P.vline(x, Bs.yE + 3, Bs.yG - Bs.yE - 3, C[2]); P.vline(cx, Bs.yE + 3, Bs.yG - Bs.yE - 3, C[0]);
  const Wd = RAMP.wood; P.rect(Xw(B, 0), Bs.yG, Xw(B, Wm(B)) - Xw(B, 0), 5, Wd[3]); P.hline(Xw(B, 0), Bs.yG, Xw(B, Wm(B)) - Xw(B, 0), Wd[4]); P.hline(Xw(B, 0), Bs.yG + 4, Xw(B, Wm(B)) - Xw(B, 0), Wd[1]);
}

function shelter(B, S) {
  const { P } = B; const W = Wm(B), D = Dm(B); const T = ramp('#2a6f75'), Cr = ramp('#f2ede2');
  const Bs = section(B, { x0m: 0, x1m: W, z0: 0, z1: D, eaves: 3.0, roof: { kind: 'pyramid', mat: 'lead', rise: Math.round(1.6 * K), over: 4 }, face: false });
  // recolour the lead roof teal (copper-green Victorian shelter)
  for (let y = Bs.top - 24; y < Bs.yE; y++) for (let x = Bs.x0 - 4; x < Bs.x1 + 4; x++) { const v = P.get(x, y); if (v) { const l = (v & 255) + ((v >> 8) & 255); P.set(x, y, l > 300 ? T[4] : l > 250 ? T[3] : l > 200 ? T[2] : T[1]); } }
  P.rect(Bs.x0 - 4, Bs.yE, Bs.x1 - Bs.x0 + 8, 4, Cr[3]); P.hline(Bs.x0 - 4, Bs.yE + 3, Bs.x1 - Bs.x0 + 8, Cr[1]); for (let x = Bs.x0 - 3; x < Bs.x1 + 3; x += 3) P.set(x, Bs.yE + 4, Cr[2]);
  const xm = Math.round((Bs.x0 + Bs.x1) / 2); P.rect(xm - 1, Bs.ridgeY - 6, 3, 4, RAMP.gold[3]);
  const midY = Yw(B, D / 2, 0); P.rect(Bs.x0 + 4, midY - Math.round(2.2 * K), Bs.x1 - Bs.x0 - 8, Math.round(2.2 * K), Cr[2]); for (let x = Bs.x0 + 8; x < Bs.x1 - 8; x += 14) P.rect(x, midY - Math.round(2.0 * K), 12, 12, RAMP.glass[2]);
  const Wd = RAMP.wood; P.rect(Bs.x0 + 6, Bs.yG - 9, Bs.x1 - Bs.x0 - 12, 3, Wd[3]); P.rect(Bs.x0 + 6, Bs.yG - 6, Bs.x1 - Bs.x0 - 12, 2, Wd[1]); for (const x of [Bs.x0 + 8, Bs.x1 - 10]) P.rect(x, Bs.yG - 4, 2, 4, Wd[0]);
  for (const x of [Bs.x0, Bs.x1 - 4]) { P.rect(x, Bs.yE + 4, 4, Bs.yG - Bs.yE - 4, T[2]); P.vline(x, Bs.yE + 4, Bs.yG - Bs.yE - 4, T[3]); }
}

function kiosk(B, S) {
  const { P } = B; const c = S.col || '#f4c6d4'; const W = Wm(B), D = Dm(B);
  const Bs = section(B, { x0m: 0.15, x1m: W - 0.15, z0: 0.15, z1: D - 0.15, eaves: 2.6, wall: 'timber', col: c });
  // footprint fit: the dome sits on the façade top and rises inside the roof plan (squashed disc so it never reaches past
  // the north edge); the window and sign are painted over its skirt so the counter stays readable
  const cx = Math.round((Bs.x0 + Bs.x1) / 2), roofC = ramp(S.roofCol || '#e46a8a');
  const dr = Math.round((Bs.x1 - Bs.x0) / 2) + 6, ft = B.fitTop ?? -99, dy = Bs.yE + 2, dh = Math.max(8, Math.min(Math.round(1.8 * K), dy - ft - 6));
  dome(P, cx, dy, dr, dh, roofC, cone, { sq: Math.min(0.55, (dh - 1) / dr) });
  P.rect(Bs.x0 + 4, Bs.yE + 6, Bs.x1 - Bs.x0 - 8, 12, RAMP.glass[1]); P.rect(Bs.x0 + 2, Bs.yE + 18, Bs.x1 - Bs.x0 - 4, 3, '#f6f3ec'); B.G.rect(Bs.x0 + 4, Bs.yE + 6, Bs.x1 - Bs.x0 - 8, 12, LIGHT.window);
  signBoard(B, cx, Bs.yG - 12, Math.min(Bs.x1 - Bs.x0 - 4, textW((S.sign || 'Ices').toUpperCase()) + 6), 9, S.sign || 'Ices', { bg: '#f6f3ec', fg: roofC[1], border: false, shadow: false, lit: true });
  for (let i = -3; i <= 3; i++) { const x = cx + i * Math.round((Bs.x1 - Bs.x0 + 12) / 7); P.set(x, Bs.yE + 2, '#fffaf0'); }
  P.rect(cx - 1, dy - dh - 4, 3, 4, RAMP.gold[3]);
}



const C4 = (painter, o = {}) => () => ({ fam: 'civic', painter, ...o });
export const PRESETS4 = {
  pavilion: C4('pavilion', { col: '#f4f0e6', roof: { kind: 'flat' }, eaves: 7, extraTop: 60, sign: 'Pier Pavilion' }),
  terminal: C4('terminal', { col: '#9fb3bf', roof: { kind: 'flat' }, eaves: 16, extraTop: 40, northPx: 48, sign: 'Merrowby Airport' }), // northPx: the wave roof's crest
  hangar: C4('hangar', { col: '#8a949a', roof: { kind: 'flat' }, eaves: 11, extraTop: 120, sign: 'Merrowby Air' }),
  ctower: C4('ctower', { col: '#e6e2da', roof: { kind: 'flat' }, eaves: 26, extraTop: 60, tower: true }), // slender: rises above its footprint
  harbour: C4('harbour', { col: '#f4f1ea', roof: { kind: 'flat' }, eaves: 3.2, extraTop: 30 }),
  beachhut: (spec, R) => ({ fam: 'civic', painter: 'beachhut', col: spec.style?.col || R.pick(['#e0503a', '#f0c040', '#3f7f8c', '#8fa58a', '#5b8fd0', '#e88a5a', '#d070b0']), roofCol: spec.style?.roofCol, roof: { kind: 'flat' }, eaves: 2.5, extraTop: 24, padB: 10, northPx: 11 }),
  shelter: C4('shelter', { col: '#f2ede2', roof: { kind: 'flat' }, eaves: 3, extraTop: 30 }),
  kiosk: (spec) => ({ fam: 'civic', painter: 'kiosk', col: spec.style?.col, roofCol: spec.style?.roofCol, sign: spec.name || 'Ices', roof: { kind: 'flat' }, eaves: 2.6, extraTop: 34 }),
  lighthouse: C4('lighthouse', { col: '#f4f1ea', roof: { kind: 'flat' }, eaves: 9, extraTop: 20, tower: true }), // slender: rises above its footprint
};
export const CIVIC4 = { pavilion, terminal, hangar, ctower, harbour, beachhut, shelter, kiosk, lighthouse };
void wallFill;
