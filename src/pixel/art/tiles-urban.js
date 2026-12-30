// tiles-urban.js: painters for built ground materials (16x16, seamless, 8 variants each):
// pave, cobble, plaza, road, tarmac, rail, boardwalk, floor_wood, floor_tile, floor_carpet.
import { RAMP, rng } from './palette.js';
import { Img, pnoise, h2, shadeHex } from './tiles-img.js';

const P = RAMP.pave, CB = RAMP.cobble, RD = RAMP.road, WD = RAMP.wood, MT = RAMP.metal;
const T = 16;
const mk = () => new Img(T, T);

// British flagstones: 8x8 px slabs (450 mm), running bond, per-slab tone, bevel + joints.
export function pave(v) {
  const im = mk(), r = rng(8000 + v * 31);
  const a = (v * 3) % 8 === 0 ? 0 : r.int(0, 7), tones = ['#b6b1a7', '#bdb8ad', '#aaa59c', '#c0bbb0', '#b2ada3'];
  const joint = '#8f8b85';
  const slabs = [];
  for (let row = 0; row < 2; row++) for (let k = 0; k < 2; k++) slabs.push({ x: (a + k * 8 + row * 4) % 16, y: row * 8, c: r.pick(tones) });
  for (const s of slabs) for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
    let c = s.c; const q = h2(s.x + i, s.y + j, v + 3);
    if (j === 0 || i === 0) c = joint;
    else if (j === 1 || i === 1) c = '#cdc8bd'; // lit bevel top/left
    else if (q < 0.06) c = P[1]; else if (q > 0.96) c = P[3];
    
    im.wset(s.x + i, s.y + j, c);
  }
  // mortar dirt at joint crossings
  if (v === 2 || v === 5) { const s = slabs[v & 1], x = s.x + 2, y = s.y + 2; im.wset(x, y, P[0]); im.wset(x + 1, y + 1, P[0]); im.wset(x + 2, y + 1, P[0]); im.wset(x + 3, y + 2, P[0]); im.wset(x + 4, y + 3, P[0]); }
  if (v === 3) { for (let i = 0; i < 3; i++) im.wset(r.int(2, 13), r.int(2, 13), '#8a867f'); }
  if (v === 4) { for (const s of slabs) { if (h2(s.x, s.y, 9) > 0.5) { im.wset(s.x, s.y + 3, '#55794a'); im.wset(s.x, s.y + 4, '#6d9456'); } } }
  return im;
}

// Granite setts in running bond, dark grout.
export function cobble(v) {
  const im = mk().fill(CB[0]), r = rng(9000 + v * 19);
  for (let row = 0; row < 4; row++) {
    const ws = []; let sum = 0; while (sum < 16) { const w = Math.min(16 - sum, r.pick([4, 5, 5, 6, 4, 3])); ws.push(w); sum += w; }
    if (ws[ws.length - 1] < 3 && ws.length > 1) { ws[ws.length - 2] += ws.pop(); }
    let x = (row * 3 + v) % 16;
    for (const w of ws) {
      const base = r.pick([CB[1], CB[2], CB[2], CB[1], CB[3]]);
      for (let j = 0; j < 3; j++) for (let i = 0; i < w - 1; i++) {
        if ((i === 0 || i === w - 2) && (j === 0 || j === 2) && w > 3) continue;
        let c = base; if (j === 0) c = shadeHex(base, 0.22); else if (j === 2 || i === w - 2) c = shadeHex(base, -0.18);
        if (h2(x + i, row * 4 + j, v) > 0.9) c = CB[3];
        im.wset(x + i, row * 4 + j + 1, c);
      }
      x += w;
    }
  }
  if (v === 5) im.wset(r.int(1, 14), r.int(1, 14), '#6d9456');
  return im;
}

// Plaza / promenade: large pale sandstone flags, soft joints, gentle tonal drift. All variants are calm;
// drains and inlays are decals (drain, manhole) so they stay rare.
export function plaza(v) {
  const im = mk(), r = rng(10000 + v * 23);
  const bases = ['#d9cfbf', '#dcd2c3', '#d6ccbb', '#dbd1c0', '#d8cebd', '#ddd3c4', '#d7cdbd', '#dad0c0'];
  const base = bases[v], joint = '#c7bbaa', soft = '#cfc4b3', lit = '#e3dacc';
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const n = pnoise(x, y, 40 + v, 8), q = h2(x, y, 5 + v);
    im.set(x, y, n < 0.3 && q < 0.5 ? soft : n > 0.7 && q < 0.4 ? lit : q < 0.03 ? soft : q > 0.985 ? lit : base);
  }
  for (let i = 0; i < T; i++) { im.wset(i, 0, joint); im.wset(0, i, joint); }
  if (v === 2 || v === 5) { const x = r.int(4, 10), y = r.int(4, 11); for (let i = 0; i < 4; i++) im.wset(x + i, y + (i >> 1), soft); }
  return im;
}

// Asphalt with aggregate speckle, mottling, repairs and cracks.
function asphalt(v, tone) {
  const im = mk(), r = rng(11000 + v * 47 + tone * 7);
  const b = tone ? '#656975' : '#575b67', lo = tone ? '#5c606b' : '#4f535e', hi = tone ? '#6f7380' : '#5f6370';
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const n = pnoise(x, y, 21 + v + tone, 8), j = h2(x, y, 13 + v + tone * 5);
    let c = b; if (n < 0.34 && j > 0.45) c = lo; else if (n > 0.68 && j < 0.5) c = hi;
    if (j < 0.04) c = lo; else if (j > 0.96) c = hi; else if (j > 0.993) c = tone ? '#7b7f8a' : '#6b6f7b';
    im.set(x, y, c);
  }
  if (v === 1) { // hairline crack, branching
    let x = r.int(1, 5), y = r.int(2, 12); for (let i = 0; i < 12; i++) { im.wset(x, y, '#474b56'); if (h2(i, v, 3) > 0.55) y += h2(i, v, 4) > 0.5 ? 1 : -1; x++; if (i === 6) { im.wset(x, y + 1, '#474b56'); } }
    for (let i = 0; i < 6; i++) { const p = im.wget(x - 6 + i, y); void p; }
  }
  if (v === 2) { // patch repair: slightly smoother, edged with sealant
    const px = r.int(1, 4), py = r.int(2, 5), w = r.int(8, 10), h = r.int(6, 8);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const e = i === 0 || j === 0; im.set(px + i, py + j, e ? '#4d515c' : '#535763'); }
  }
  if (v === 3) { const y = 7; for (let x = 0; x < T; x++) { im.set(x, y, '#4a4e59'); } } // tar seam
  if (v === 4) { const cx = r.int(5, 10), cy = r.int(5, 10); for (let y = -3; y <= 3; y++) for (let x = -4; x <= 4; x++) { const d = Math.hypot(x / 4, y / 3); if (d < 1 && (d < 0.6 || (x + y) & 1)) im.wset(cx + x, cy + y, '#4c505b'); } } // oil
  if (v === 6) { for (let i = 0; i < 8; i++) im.wset(r.int(0, 15), r.int(0, 15), tone ? '#7b7f8a' : RD[3]); } // loose chippings
  return im;
}
export const road = (v) => asphalt(v, 0);
export const tarmac = (v) => asphalt(v, 1);

// Rail: ballast, timber sleepers and two steel rails. v 0-3 run east-west, 4-7 north-south.
export function rail(v) {
  const ew = v < 4, k = v & 3, r = rng(12000 + k * 11), im = mk();
  const BL = ['#4f4b4a', '#6b6560', '#8a8379', '#a69e92'];
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const q = h2(x, y, 4 + k); im.set(x, y, q < 0.25 ? BL[0] : q < 0.62 ? BL[1] : q < 0.92 ? BL[2] : BL[3]); }
  for (let i = 0; i < 7; i++) { const x = r.int(0, 15), y = r.int(0, 15); im.wset(x, y, BL[3]); im.wset(x + 1, y, BL[2]); im.wset(x, y + 1, BL[0]); }
  // sleepers run N-S (3 px wide, every 8 px), spanning y 1..14
  const off = [1, 2, 0, 3][k];
  for (const sx of [off, off + 8]) for (let y = 1; y < 15; y++) for (let i = 0; i < 4; i++) {
    const c = i === 0 ? WD[2] : i === 3 ? WD[0] : WD[1]; im.wset(sx + i, y, h2(sx + i, y, 6 + k) > 0.88 ? WD[2] : c);
  }
  for (const sx of [off, off + 8]) { im.wset(sx + 1, 1, WD[0]); im.wset(sx + 2, 14, WD[0]); }
  // rails: lit head, web, shadow
  for (const ry of [3, 10]) for (let x = 0; x < T; x++) {
    im.set(x, ry, MT[4]); im.set(x, ry + 1, MT[3]); im.set(x, ry + 2, MT[1]);
    if (h2(x, ry, 8) > 0.9) im.set(x, ry, MT[3]);
  }
  for (const ry of [3, 10]) for (const sx of [off, off + 8]) { im.wset(sx + 1, ry + 1, MT[1]); im.wset(sx + 2, ry + 1, MT[2]); } // chairs/clips
  if (k === 2) { const jx = (off + 5) % 16; for (const ry of [3, 10]) { im.wset(jx, ry, MT[2]); im.wset(jx, ry + 1, MT[0]); } } // fishplate joint
  return ew ? im : im.transpose();
}

// Boardwalk: weathered silver-brown planks, 4 px high, butt joints staggered. v 0-3 east-west, 4-7 north-south.
export function boardwalk(v) {
  const ew = v < 4, k = v & 3, r = rng(13000 + k * 17), im = mk();
  const tone = [['#a07c58', '#a98763'], ['#94724f', '#9c7a58'], ['#ab8964', '#b49270'], ['#8c6b4a', '#967453']];
  for (let row = 0; row < 4; row++) {
    const y0 = row * 4, c = r.pick(tone[(k + row) % 4]), jx = r.int(2, 13);
    for (let j = 0; j < 4; j++) for (let x = 0; x < T; x++) {
      let col = c; if (j === 0) col = WD[1]; else if (j === 1) col = shadeHex(c, 0.16); else if (j === 3) col = shadeHex(c, -0.1);
      if (j > 0 && h2(x, y0 + j, 3 + k) > 0.9) col = shadeHex(c, j === 2 ? -0.14 : 0.1);
      im.set(x, y0 + j, col);
    }
    for (let j = 0; j < 4; j++) im.set(jx, y0 + j, WD[0]);
    im.set((jx + 1) % T, y0 + 1, shadeHex(c, 0.2));
    im.set((jx + 2) % T, y0 + 2, WD[0]); im.set((jx + 9) % T, y0 + 2, WD[0]); // nail heads
  }
  if (k === 3) { const x = r.int(2, 12), y = r.int(1, 14); im.set(x, y, '#5a4636'); im.set(x + 1, y, '#5a4636'); }
  return ew ? im : im.transpose();
}

// Interior floors.
export function floorWood(v) {
  const im = mk(), r = rng(14000 + v * 13);
  const sets = [['#c28a54', '#cf9a62', '#b87e4a'], ['#c28a54', '#cf9a62', '#b87e4a'], ['#7a4c30', '#86573a', '#6d4228'], ['#d9b98a', '#e2c496', '#cfae7c'], ['#c28a54', '#cf9a62', '#b87e4a'], ['#7a4c30', '#86573a', '#6d4228'], ['#c28a54', '#cf9a62', '#b87e4a'], ['#a8794c', '#b4855a', '#9c6d42']];
  const set = sets[v];
  if (v === 6) { // parquet: 4x4 blocks alternating direction
    for (let by = 0; by < 4; by++) for (let bx = 0; bx < 4; bx++) {
      const c = set[(bx + by) % 3], horiz = (bx + by) % 2 === 0;
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
        const line = horiz ? j % 2 === 1 : i % 2 === 1; im.set(bx * 4 + i, by * 4 + j, line ? shadeHex(c, -0.14) : j === 0 && horiz || i === 0 && !horiz ? shadeHex(c, 0.12) : c);
      }
    }
    return im;
  }
  for (let row = 0; row < 4; row++) {
    const y0 = row * 4, c = set[(row + v) % 3], jx = r.int(1, 14);
    for (let j = 0; j < 4; j++) for (let x = 0; x < T; x++) {
      let col = c; if (j === 0) col = shadeHex(c, 0.16); else if (j === 3) col = shadeHex(c, -0.2);
      if (j > 0 && j < 3 && h2(x, y0 + j, 5 + v) > 0.88) col = shadeHex(c, -0.08);
      im.set(x, y0 + j, col);
    }
    for (let j = 0; j < 4; j++) im.set(jx, y0 + j, shadeHex(c, -0.3));
  }
  if (v === 7) { for (let i = 0; i < 4; i++) im.wset(r.int(0, 15), r.int(0, 15), '#8a5a34'); }
  return im;
}

export function floorTile(v) {
  const im = mk(), r = rng(15000 + v * 7);
  const spec = [
    { a: '#e6dcc8', b: '#e6dcc8', n: 8, g: '#b9ad96' }, { a: '#b8613f', b: '#a8553a', n: 8, g: '#7d3a2e' }, { a: '#f0ece2', b: '#2a2f3a', n: 4, g: '#8a8a8a', chk: 1 }, { a: '#e6dcc8', b: '#3f8f94', n: 4, g: '#b9ad96', chk: 1 },
    { a: '#a8bfa0', b: '#9bb292', n: 8, g: '#6b7f66' }, { a: '#8e9aac', b: '#8590a3', n: 16, g: '#5b6678' }, { a: '#eee3cc', b: '#6b4530', n: 8, g: '#b9ad96', border: 1 }, { a: '#e8f0f2', b: '#7ab3c8', n: 2, g: '#c3d6dc', chk: 1 },
  ][v];
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const tx = Math.floor(x / spec.n), ty = Math.floor(y / spec.n), odd = (tx + ty) & 1;
    const base = spec.chk ? (odd ? spec.b : spec.a) : ((tx + ty * 2 + v) % 3 === 0 ? spec.b : spec.a);
    const lx = x % spec.n, ly = y % spec.n; let c = base;
    if (spec.n >= 4 && (lx === spec.n - 1 || ly === spec.n - 1)) c = spec.g;
    else if (spec.n >= 4 && (lx === 0 || ly === 0)) c = shadeHex(base, 0.14);
    else if (h2(x, y, 4 + v) > 0.93) c = shadeHex(base, -0.07);
    im.set(x, y, c);
  }
  if (spec.border) { for (let i = 0; i < T; i++) { im.set(i, 3, spec.b); im.set(3, i, spec.b); im.set(i, 12, spec.b); im.set(12, i, spec.b); } }
  void r;
  return im;
}

export function floorCarpet(v) {
  const im = mk();
  const cols = [['#7d3a4a', '#6e2f3e', '#8a4656'], ['#2f6f7a', '#265c66', '#38808b'], ['#34486a', '#2b3c5a', '#3d5578'], ['#6b7f66', '#5d7059', '#7a8f74'], ['#d6c8a8', '#c9bb99', '#e2d6b8'], ['#a24e38', '#8f4330', '#b25c44'], ['#5b4a6e', '#4d3e5e', '#6a587e'], ['#7d8089', '#6d707a', '#8c8f98']][v];
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const j = h2(x, y, 3 + v);
    let c = cols[0]; if (j < 0.2) c = cols[1]; else if (j > 0.82) c = cols[2]; else if (((x >> 1) + (y >> 1)) & 1 && j < 0.4) c = cols[1];
    im.set(x, y, c);
  }
  if (v === 5 || v === 6) { for (let x = 0; x < T; x++) { im.set(x, 2, cols[2]); im.set(x, 3, cols[2]); im.set(x, 10, cols[1]); im.set(x, 11, cols[1]); } }
  if (v === 6) { for (let i = 0; i < 8; i++) { im.set(4 + i, 7 + (i < 4 ? -i : i - 7) + 0, cols[2]); } }
  return im;
}
