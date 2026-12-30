// tiles-edges.js: autotile mask maths + edge-tile shaping.
//
// Scheme (see the header of tiles.js for the engine recipe): every ground cell draws its own material.
// Where a neighbour is a LOWER-priority material, the cell uses an EDGE tile for its own material whose
// border towards that neighbour is dressed (kerb, ragged turf, tide line ...). Edge tiles are the
// 47-tile blob set keyed by an 8-bit neighbour mask:
//   N=1 E=2 S=4 W=8 NE=16 SE=32 SW=64 NW=128   (bit set = that neighbour is lower priority)
// Corner bits only matter when both adjacent edge bits are clear; reduceMask() drops the rest.
import { Img, shadeP, h2, pack } from './tiles-img.js';

export const N = 1, E = 2, S = 4, W = 8, NE = 16, SE = 32, SW = 64, NW = 128;

export function reduceMask(m) {
  if (m & (N | E)) m &= ~NE; if (m & (S | E)) m &= ~SE; if (m & (S | W)) m &= ~SW; if (m & (N | W)) m &= ~NW;
  return m;
}
// canonical order: ascending reduced mask value. index 0 = no edge (plain tile), 1..46 = edge tiles
export const MASKS = []; export const MASK_INDEX = new Int8Array(256);
{ const seen = new Set(); for (let m = 0; m < 256; m++) seen.add(reduceMask(m)); [...seen].sort((a, b) => a - b).forEach((m, i) => MASKS.push(m)); for (let m = 0; m < 256; m++) MASK_INDEX[m] = MASKS.indexOf(reduceMask(m)); }
export const maskIndex = (m) => MASK_INDEX[m & 255];

// style per material (which look the dressed edge has)
export const EDGE_STYLE = {
  grass: { kind: 'organic', depth: 2.6, amp: 1.7, rim: -0.34, hi: 0.2 },
  lawn: { kind: 'organic', depth: 2, amp: 1.0, rim: -0.2, hi: 0.1 },
  flowerbed: { kind: 'organic', depth: 2, amp: 1.0, rim: -0.2, hi: 0.1, rimColor: '#3a2418' },
  dirt: { kind: 'organic', depth: 2, amp: 1.3, rim: -0.28, hi: 0.1 },
  sand: { kind: 'organic', depth: 3, amp: 1.5, rim: -0.2, hi: 0.1, rimColor: '#b8955f' },
  shingle: { kind: 'organic', depth: 2, amp: 1.8, rim: -0.3, hi: 0.1 },
  wetsand: { kind: 'shore', depth: 5.2, amp: 1.6 },
  water_shallow: { kind: 'soft', depth: 3, amp: 1.4 },
  pave: { kind: 'kerb', face: 2 }, plaza: { kind: 'kerb', face: 2 }, cobble: { kind: 'kerb', face: 2 },
  boardwalk: { kind: 'kerb', face: 3, wood: true },
  road: { kind: 'crumb', depth: 1.1, amp: 1.0 }, tarmac: { kind: 'crumb', depth: 1.1, amp: 1.0 },
};

// periodic edge wobble: smooth, repeats every 16 px so edge tiles line up end to end
function wob(i, seed, amp) {
  const a = h2(seed, 1, 3) * 6.283, b = h2(seed, 2, 3) * 6.283, c = h2(seed, 3, 3) * 6.283;
  return amp * (0.55 * Math.sin(6.283 * i / 16 + a) + 0.3 * Math.sin(6.283 * 2 * i / 16 + b) + 0.2 * Math.sin(6.283 * 3 * i / 16 + c));
}
const FOAM = pack('#d9f2ea'), FOAM2 = pack('#9fd6cb');

// base: plain 16x16 Img of the material; returns a new Img (edge-dressed)
export function edgeTile(base, mat, mask, ev) {
  const st = EDGE_STYLE[mat]; const m = reduceMask(mask); const out = base.clone(); const seed = ev * 7 + mat.length * 3;
  if (!st || !m) return out;
  const dEdge = (x, y) => [m & N ? y : 99, m & E ? 15 - x : 99, m & S ? 15 - y : 99, m & W ? x : 99];
  const cornerD = (x, y) => {
    const c = []; if (m & NE) c.push(Math.hypot(15 - x, y)); if (m & SE) c.push(Math.hypot(15 - x, 15 - y)); if (m & SW) c.push(Math.hypot(x, 15 - y)); if (m & NW) c.push(Math.hypot(x, y)); return c;
  };
  if (st.kind === 'kerb') return kerb(out, m, st);
  // signed distance t (<0 = outside the material's boundary) = min over edges of (dist - wobbling depth)
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    let t = 99, edgeN = false, edgeW = false; const ds = dEdge(x, y);
    const pos = [x, y, x, y];
    for (let k = 0; k < 4; k++) if (ds[k] < 99) { const tk = ds[k] - (st.depth + wob(pos[k] + ev * 5, seed + k, st.amp)); if (tk < t) { t = tk; edgeN = k === 0; edgeW = k === 3; } }
    for (const d of cornerD(x, y)) { const tk = d - (st.depth + 1.3 + wob(x + y + ev * 3, seed + 9, st.amp * 0.6)); if (tk < t) { t = tk; edgeN = y < 8; edgeW = x < 8; } }
    const p = base.get(x, y), i = y * 16 + x;
    if (st.kind === 'organic') {
      if (t < 0) out.d[i] = 0;
      else if (t < 1) out.d[i] = st.rimColor ? pack(st.rimColor) : shadeP(p, st.rim);
      else if (t < 2 && (edgeN || edgeW) && h2(x, y, 4) > 0.35) out.d[i] = shadeP(p, st.hi);
    } else if (st.kind === 'soft') { // shallow water dithering into deep
      const dth = (((x & 1) ^ (y & 1)) ? 0.9 : -0.9) + (h2(x, y, 2) - 0.5);
      if (t + dth * 0.9 < 0) out.d[i] = 0; else if (t < 1) out.d[i] = shadeP(p, 0.12);
    } else if (st.kind === 'shore') { // wet sand into water: tide line + foam on the water side
      if (t < 0) {
        const f = -t; const hv = h2(x, y, 6);
        if (f <= 1.3 && hv < 0.82) out.d[i] = FOAM; else if (f <= 2.6 && hv < 0.3) out.d[i] = FOAM2; else if (f <= 4 && hv < 0.06) out.d[i] = FOAM2; else out.d[i] = 0;
      } else if (t < 1.1) out.d[i] = shadeP(p, -0.3);
      else if (t < 2.2 && h2(x, y, 8) > 0.5) out.d[i] = shadeP(p, -0.12);
    } else if (st.kind === 'crumb') {
      if (t < 0 && h2(x, y, 9) > 0.15) out.d[i] = 0; else if (t < 1) out.d[i] = shadeP(p, -0.25);
    }
  }
  return out;
}

// Raised surfaces (pavement over road): N edge lit top, S edge shows the kerb face, W lit, E shaded.
function kerb(out, m, st) {
  const wood = !!st.wood, face = st.face;
  const C = wood ? { top: '#b89870', mid: '#8c6a4a', face: '#5a3d2a', base: '#3a281c', jt: '#4a3222' } : { top: '#e6e1d6', mid: '#c4bfb4', face: '#9a968f', base: '#5a5650', jt: '#8d8a86' };
  const put = (x, y, c) => { if (out.get(x, y)) out.setP(x, y, pack(c)); };
  if (m & N) for (let x = 0; x < 16; x++) { put(x, 0, C.top); put(x, 1, C.mid); put(x, 2, C.jt); if (!wood && x % 8 === 0) put(x, 0, C.jt); }
  if (m & W) for (let y = 0; y < 16; y++) { put(0, y, C.top); put(1, y, C.mid); put(2, y, C.jt); if (!wood && y % 8 === 0) put(0, y, C.jt); }
  if (m & E) for (let y = 0; y < 16; y++) { put(15, y, C.base); put(14, y, C.face); put(13, y, C.top); }
  if (m & S) for (let x = 0; x < 16; x++) {
    const top = 16 - face - 2; put(x, top - 1, C.jt); put(x, top, C.top); put(x, top + 1, C.mid);
    for (let f = 0; f < face; f++) put(x, 16 - face + f, f === face - 1 ? C.base : C.face);
    if (!wood && x % 8 === 0) for (let f = 0; f < face; f++) put(x, 16 - face + f, C.base);
  }
  // rounded outer corners for diagonal-only lower neighbours
  const rc = (cx, cy, dx, dy) => { for (const [a, b] of [[0, 0], [1, 0], [0, 1]]) { const x = cx + a * dx, y = cy + b * dy; if (a + b < 2) out.setP(x, y, 0); } };
  if (m & NE) rc(15, 0, -1, 1); if (m & SE) rc(15, 15, -1, -1); if (m & SW) rc(0, 15, 1, -1); if (m & NW) rc(0, 0, 1, 1);
  return out;
}
export { Img };
