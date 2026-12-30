// buildings-civic.js — hand-designed looks for Merrowby's named places (colours, signs and features mined
// from src/world/places*.js, landmarks.js, civic4*.js, firestation.js) + the shop-family extras (pub sign, baskets, lanterns, crates).
//
// PRESETS[id](spec, R) -> partial style S merged by buildings.resolve(). Keys a preset may set:
//   fam 'terrace'|'shop'|'civic', painter (CIVIC key), wall, col, frame, bg, fg, gold, awning, goods, g (ground
//   floor m), roof {kind, mat, riseM, chimneys, ...}, eaves, extraTop (px), units/unitsM, after(B,S,spec)
import { RAMP, LIGHT } from './palette.js';
import { K, ramp, cint } from './buildings-kit.js';
import { flowerBox } from './buildings-facade.js';
import { hangingSign } from './buildings-shop.js';
import { CIVIC_PAINTERS } from './buildings-civic2.js';
import { PRESETS4, CIVIC4 } from './buildings-civic4.js';

export const CIVIC = { ...CIVIC_PAINTERS, ...CIVIC4 };

// pub: hanging sign at the front corner, flower baskets and lanterns on the front
function pubAfter(B, S) {
  const hs = hangingSign({ bg: '#1f4a33', emblem: 'clock' }); const east = S.facing === 'e';
  const vy = (m) => (B.vy ? B.vy(m) : m * K); const y = Math.round(B.yG - vy(S.g + 1.6));
  if (S.facing === 's') B.out.anims.push({ name: 'sign', x: B.x1 - 4, y, frames: hs.frames, fps: 2 });
  else if (S.facing === 'e' || S.facing === 'w') {
    const x = east ? B.x1 + 2 : B.x0 - hs.w - 2; B.P.hline(east ? B.x1 : x + 10, y, 12, '#14181f');
    B.out.anims.push({ name: 'sign', x, y, frames: hs.frames, fps: 2 });
    // lanterns + baskets along the visible front edge (seen from above at fascia height)
    const ex = east ? B.x1 + 3 : B.x0 - 7; const yA = Math.round(B.top + vy(S.eaves) - vy(S.g));
    for (let k = 0; k < 3; k++) { const yy = yA + 24 + k * Math.round((B.yE - B.top - 40) / 2); basket(B, ex + 2, yy); }
  }
  if (S.facing === 's') for (const x of [B.x0 + 10, B.x1 - 14]) basket(B, x, Math.round(B.yG - S.g * K) - 4);
}
function basket(B, x, y) {
  const F = RAMP.flower, L = RAMP.foliage; B.P.vline(x + 2, y - 4, 4, '#14181f');
  for (let j = 0; j < 5; j++) for (let i = 0; i < 6; i++) { const r = Math.hypot(i - 2.5, j - 2) ; if (r > 2.9) continue; B.P.set(x + i - 1, y + j, (i * 7 + j * 3) % 5 === 0 ? F[(i + j) % 3] : L[2 + ((i + j) & 1)]); }
  B.P.rect(x, y + 4, 4, 2, '#4a2f22');
}
function lantern(B, x, y) { B.P.rect(x, y, 3, 5, '#14181f'); B.P.rect(x + 1, y + 1, 1, 3, LIGHT.window); B.G.rect(x, y, 3, 5, LIGHT.sodium); }

function crates(B, S) { // corner shop / greengrocer: fruit & veg crates on the pavement under the window
  if (S.facing !== 's') return; const C = ['#e85d4a', '#f2b632', '#7fbf5a', '#f2d040'];
  for (let k = 0; k < 4; k++) { const x = B.x0 + 8 + k * 14, y = B.yG - 6; B.P.rect(x, y, 12, 7, '#8c6040'); B.P.hline(x, y + 3, 12, '#6b4530'); B.P.rect(x + 1, y - 2, 10, 3, C[k]); for (let i = 1; i < 11; i += 2) B.P.set(x + i, y - 2, ramp(C[k])[3]); }
}

const slateGable = (riseM, ch) => ({ kind: 'gable', mat: 'slate', riseM, chimneys: ch });
export const PRESETS = {
  home: () => ({ fam: 'terrace', kind: 'house', storeys: 2, roof: { kind: 'range', mat: 'slate', col: '#5d6878', frac: 0.6, riseM: 2.4 }, wall: 'brick', col: '#7b3f2e',
    unitsM: [[0, 4.5, '#f0d9cf', 'render', '#2f5d46', 1.1], [4.5, 11.5, '#7b3f2e', 'brick', '#1f3a5f', 10.7], [11.5, 16, '#bfd8d6', 'render', '#b3322a', 14.9]] }),
  nell_home: () => ({ fam: 'terrace', kind: 'house', storeys: 3, roof: { kind: 'range', mat: 'slate', col: '#686175', frac: 0.6, riseM: 3 }, wall: 'render', col: '#bfd8e2', unitsM: [[0, 16, '#bfd8e2', 'render', '#2a7f86', 10.5]] }),
  pub: () => ({ fam: 'shop', wall: 'render', col: '#f1ece0', frame: '#1f4a33', bg: '#1f4a33', fg: '#e3c27c', gold: true, goods: 'pub', g: 4.2, boxes: true, commercial: true, awning: null, trim: '#f8f6f0', cornice: '#f8f6f0', noBlade: true,
    roof: slateGable(3.4, [{ fx: 0.5, fz: 0.06, pots: 3, col: '#8a4a36' }, { fx: 0.5, fz: 0.94, pots: 3, col: '#8a4a36' }]), after: pubAfter }),
  cafe: () => ({ fam: 'shop', wall: 'brick', col: '#9a5a3f', frame: '#2a7f86', bg: '#2a7f86', fg: '#fbf3e0', awning: '#2a7f86', goods: 'cafe', g: 4.2, boxes: true, commercial: true, cornice: '#e8e0d0',
    roof: { kind: 'range', mat: 'slate', col: '#5f6b62', frac: 0.55, chimneys: [{ fx: 0.95, fz: 0.5, pots: 2, col: '#9a5a3f' }] }, after: (B) => lantern(B, B.x0 + 6, B.yE + 20) }),
  bakery: () => ({ fam: 'shop', wall: 'render', col: '#f3e4b0', frame: '#c2593b', bg: '#c2593b', fg: '#fff3dc', awning: '#c2593b', goods: 'bakery', g: 4.2, boxes: true, commercial: true,
    roof: { kind: 'gable', mat: 'tile', riseM: 3.0, chimneys: [{ fx: 0.86, fz: 0.5, pots: 2, col: '#94462f' }] } }),
  cornershop: () => ({ fam: 'shop', wall: 'brick', col: '#8a4a36', frame: '#1f3a5f', bg: '#1f3a5f', fg: '#ffffff', awning: '#2f6d4f', goods: 'shop', g: 4.2, commercial: true,
    roof: { kind: 'range', mat: 'tile', col: '#b8613f', frac: 0.55, chimneys: [{ fx: 0.05, fz: 0.5, pots: 2, col: '#8a4a36' }] }, after: crates }),
  newsagent: () => ({ fam: 'shop', wall: 'brick', col: '#9a5a3f', frame: '#7a2430', bg: '#7a2430', fg: '#f3ede2', awning: '#7a2430', goods: 'news', g: 3.8, commercial: true, boxes: true,
    roof: { kind: 'range', mat: 'tile', col: '#c06a45', frac: 0.55, dormers: 1, chimneys: [{ fx: 0.05, fz: 0.5, pots: 2, col: '#9a5a3f' }] } }),
  chippy: () => ({ fam: 'shop', wall: 'render', col: '#e8f0f2', frame: '#1f5f8f', bg: '#1f5f8f', fg: '#f6e3a0', awning: '#1f5f8f', goods: 'chippy', g: 3.6, commercial: true, cornice: '#1f5f8f',
    roof: { kind: 'flat', mat: 'felt', felt: '#c2b49b', vents: 3, terrace: false, chimneys: [] }, after: (B) => { for (const x of [B.x0 + 4, B.x1 - 7]) lantern(B, x, Math.round(B.yG - 3.4 * K)); } }),
  gym: () => ({ fam: 'shop', wall: 'brick', col: '#7b3f2e', frame: '#1d1d1f', bg: '#1d1d1f', fg: '#e3b23c', goods: 'plain', g: 4.5, commercial: true, sign: 'Ironworks Gym', roof: { kind: 'gable', mat: 'slate', riseM: 4 } }),
  vet: () => ({ fam: 'shop', wall: 'render', col: '#d9e4d2', frame: '#2f6d4f', bg: '#2f6d4f', fg: '#f3ede2', awning: '#2f6d4f', goods: 'plain', g: 3.9, commercial: true, roof: { kind: 'gable', mat: 'slate', riseM: 2.8 } }),
  ...PRESETS4,
  // civic: composite painters in buildings-civic2.js
  bank: () => ({ fam: 'civic', painter: 'bank', wall: 'stone', col: '#ddd2bd', roof: { kind: 'flat', mat: 'gravel', ac: 1, vents: 2, hatch: true }, g: 5.0, sign: 'Merrowby Savings Bank', litFrac: 0.3, eaves: 22, padB: 10 }),
  office: () => ({ fam: 'civic', painter: 'tower', wall: 'glass', col: '#8fa3ad', roof: { kind: 'flat', mat: 'gravel' }, sign: 'Calder & Finch', eaves: 64, extraTop: 12, litFrac: 0.4 }),
  townhall: () => ({ fam: 'civic', painter: 'townhall', wall: 'stone', col: '#dccfb6', roof: { kind: 'hip', mat: 'slate', riseM: 5 }, eaves: 18, extraTop: 200, sign: 'Merrowby Town Hall' }),
  police: () => ({ fam: 'civic', painter: 'police', wall: 'brick', col: '#6e3a2c', roof: { kind: 'flat', mat: 'felt', vents: 2, ac: 1 }, sign: 'Merrowby Police Station', g: 3.6, eaves: 14 }),
  hospital: () => ({ fam: 'civic', painter: 'hospital', wall: 'render', col: '#e9e6de', roof: { kind: 'flat', mat: 'gravel', helipad: true, ac: 3, vents: 3 }, sign: 'St Agnes Hospital', litFrac: 0.6, padB: 32, eaves: 26 }),
  library: () => ({ fam: 'civic', painter: 'library', wall: 'stone', col: '#d5c8ae', roof: { kind: 'gable', mat: 'slate', riseM: 3.5 }, eaves: 10.5, sign: 'Public Library', g: 4.6, portico: true }),
  station: () => ({ fam: 'civic', painter: 'station', wall: 'brick', col: '#8a4a36', roof: { kind: 'hip', mat: 'slate', riseM: 4.5 }, eaves: 16, extraTop: 40, sign: 'Merrowby Central', padB: 40 }),
  market: () => ({ fam: 'civic', painter: 'market', wall: 'brick', col: '#9a5a3f', roof: { kind: 'barrel', mat: 'glass', iron: '#2f5d46', riseM: 6 }, eaves: 12, extraTop: 84, sign: 'Covered Market' }),
  school: () => ({ fam: 'civic', painter: 'school', wall: 'brick', col: '#8c3e2c', roof: { kind: 'gable', mat: 'slate' }, eaves: 12, sign: 'Merrowby Academy' }),
  church: () => ({ fam: 'civic', painter: 'church', wall: 'stone', col: '#cfc3a6', roof: { kind: 'gable', mat: 'slate' }, eaves: 14, extraTop: 12, sign: "St Brendan's" }),
  firestation: () => ({ fam: 'civic', painter: 'fire', wall: 'brick', col: '#8a3f30', roof: { kind: 'flat', mat: 'felt' }, eaves: 10, sign: 'Merrowby Fire Station' }),
};
export { flowerBox, cint };
