// Ground tile atlas in the shape the ground shader consumes:
//   { canvas, tile: 16, cols, lut: Uint16Array(NMAT * 47 * NV) → tile index, prio: Float32Array(NMAT), nv }
// lut[(mat * 47 + maskIndex) * NV + variant]. maskIndex is the 47-blob index of the reduced 8-bit mask
// (N=1 E=2 S=4 W=8 NE=16 SE=32 SW=64 NW=128, bit set = that neighbour has LOWER priority), canonical
// ascending order (same scheme as art/tiles-edges.js). Pixels with alpha < .5 in an edge tile show the
// lower neighbour's plain tile underneath.
// buildPlaceholder() makes flat palette tiles with simple dressed borders; fromTerrain(mod) adapts the
// terrain agent's art/tiles.js when it exists.
import { RAMP } from './art/palette.js';
import { MATS } from './groundmap.js';

export const NV = 16;
export function reduceMask(m) { if (m & 3) m &= ~16; if (m & 6) m &= ~32; if (m & 12) m &= ~64; if (m & 9) m &= ~128; return m; }
export const MASKS = []; export const MASK_INDEX = new Int8Array(256);
{ const s = new Set(); for (let m = 0; m < 256; m++) s.add(reduceMask(m)); [...s].sort((a, b) => a - b).forEach((m) => MASKS.push(m)); for (let m = 0; m < 256; m++) MASK_INDEX[m] = MASKS.indexOf(reduceMask(m)); }

// default priorities (higher dresses its edge over lower neighbours)
export const DEFAULT_PRIO = {
  void: 0, water_deep: 1, water_shallow: 2, wetsand: 3, sand: 4, shingle: 5, road: 6, tarmac: 6, rail: 7, dirt: 8, grass: 9, lawn: 10,
  flowerbed: 11, cobble: 12, plaza: 13, pave: 14, boardwalk: 15, floor_wood: 16, floor_tile: 16, floor_carpet: 16,
};
const BASE = {
  void: RAMP.grass[2], grass: RAMP.grass[2], lawn: RAMP.lawn[2], flowerbed: RAMP.wood[1], pave: RAMP.pave[2], cobble: RAMP.cobble[2], plaza: RAMP.cream[1],
  road: RAMP.road[1], tarmac: RAMP.road[2], sand: RAMP.sand[2], wetsand: RAMP.sand[1], shingle: RAMP.shingle[2], rail: RAMP.stone[1], boardwalk: RAMP.wood[3],
  dirt: RAMP.wood[2], water_shallow: RAMP.water[3], water_deep: RAMP.water[1], floor_wood: RAMP.wood[3], floor_tile: RAMP.paper[1], floor_carpet: RAMP.rose[2],
};
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const hsh = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export function buildPlaceholder() {
  const nm = MATS.length, T = 16;
  const tiles = []; // ImageData-like Uint8ClampedArray per tile
  const lut = new Uint16Array(nm * 47 * NV);
  const prio = new Float32Array(nm);
  MATS.forEach((n, m) => { prio[m] = DEFAULT_PRIO[n] ?? 5; });
  const mk = (fn) => { const d = new Uint8ClampedArray(T * T * 4); for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const c = fn(x, y); const k = (y * T + x) * 4; if (!c) continue; d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255; } tiles.push(d); return tiles.length - 1; };
  for (let m = 0; m < nm; m++) {
    const name = MATS[m], b = hex(BASE[name] || '#808080');
    const plain = (v) => (x, y) => {
      let k = 1 + (hsh(x, y, m * 31 + v) - 0.5) * 0.12;
      if (name === 'pave' && (x === 0 || y === 0)) k *= 0.88;                         // flag joints
      if (name === 'plaza' && ((x + (y >> 2) * 2) % 8 === 0 || y % 4 === 0)) k *= 0.9; // setts
      if (name === 'cobble' && ((x + (y >> 1)) % 3 === 0 || y % 3 === 0)) k *= 0.86;
      if ((name === 'boardwalk' || name === 'floor_wood') && x % 4 === 0) k *= 0.82;
      if (name === 'floor_tile' && (x % 8 === 0 || y % 8 === 0)) k *= 0.9;
      if (name === 'rail' && (hsh(x, y, 7) < 0.25)) k *= 0.8;
      if ((name === 'grass' || name === 'lawn') && hsh(x, y, v + 99) < 0.06) k *= 1.18;
      return [b[0] * k, b[1] * k, b[2] * k];
    };
    const variants = []; for (let v = 0; v < 4; v++) variants.push(mk(plain(v)));
    for (let v = 0; v < NV; v++) lut[(m * 47) * NV + v] = variants[v % 4];
    // edge tiles: a dressed border on every side/corner that touches a lower-priority material
    const kerb = name === 'pave' || name === 'plaza' || name === 'cobble' || name === 'boardwalk';
    for (let k = 1; k < 47; k++) {
      const mask = MASKS[k];
      const id = mk((x, y) => {
        const base = plain(0)(x, y);
        const dN = mask & 1 ? y : 99, dE = mask & 2 ? 15 - x : 99, dS = mask & 4 ? 15 - y : 99, dW = mask & 8 ? x : 99;
        let d = Math.min(dN, dE, dS, dW);
        if (mask & 16) d = Math.min(d, Math.max(15 - x, y)); if (mask & 32) d = Math.min(d, Math.max(15 - x, 15 - y));
        if (mask & 64) d = Math.min(d, Math.max(x, 15 - y)); if (mask & 128) d = Math.min(d, Math.max(x, y));
        if (kerb) { if (d === 0) return base.map((c) => c * 1.12); if (d === 1) return dS === 1 ? base.map((c) => c * 0.62) : base.map((c) => c * 1.05); return base; }
        if (name.startsWith('water')) return base;
        if (d === 0 && hsh(x, y, m) < 0.45) return null; // ragged edge shows the neighbour underneath
        if (d <= 1) return base.map((c) => c * 0.8);
        return base;
      });
      for (let v = 0; v < NV; v++) lut[(m * 47 + k) * NV + v] = id;
    }
  }
  const cols = 32, rows = Math.ceil(tiles.length / cols);
  const cv = document.createElement('canvas'); cv.width = cols * T; cv.height = rows * T;
  const g = cv.getContext('2d'); const img = g.createImageData(cv.width, cv.height);
  tiles.forEach((d, i) => { const tx = (i % cols) * T, ty = Math.floor(i / cols) * T; for (let y = 0; y < T; y++) img.data.set(d.subarray(y * T * 4, (y + 1) * T * 4), ((ty + y) * cv.width + tx) * 4); });
  g.putImageData(img, 0, 0);
  return { canvas: cv, tile: T, cols, lut, prio, nv: NV, source: 'placeholder' };
}

// Adapter for the terrain agent's atlas (art/tiles.js paintTiles(): { canvas, tileSize, priority, get(mat, v, mask),
// pickVariant(mat, h1, h2) }). The 16 LUT slots per (material, mask) are filled through pickVariant so feature
// variants stay rare; rail/boardwalk use their east-west variants (0-3); water slots 0-7 are its animation frames.
export function fromTerrain(at) {
  if (!at || !at.canvas || typeof at.get !== 'function') return null;
  const T = at.tileSize || 16, cols = Math.floor(at.canvas.width / T);
  const nm = MATS.length, lut = new Uint16Array(nm * 47 * NV), prio = new Float32Array(nm);
  const idx = (p) => Math.floor(p.y / T) * cols + Math.floor(p.x / T);
  MATS.forEach((n0, m) => {
    const n = n0 === 'void' ? 'grass' : n0;
    prio[m] = at.priority?.[n] ?? DEFAULT_PRIO[n] ?? 5;
    for (let s = 0; s < NV; s++) {
      let v = n.startsWith('water') ? s & 7 : at.pickVariant ? at.pickVariant(n, (s + 0.5) / NV, ((s * 7 + 3) % NV + 0.5) / NV) : s & 7;
      if (n === 'rail' || n === 'boardwalk') v &= 3;
      for (let k = 0; k < 47; k++) lut[(m * 47 + k) * NV + s] = idx(at.get(n, v, k ? MASKS[k] : 0));
    }
  });
  return { canvas: at.canvas, tile: T, cols, lut, prio, nv: NV, source: 'terrain' };
}
