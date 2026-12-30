// Preview: a sample town patch built from the ground atlas. node test/preview.cjs test/preview/tiles.js tiles 1600 1200
import { paintTiles } from '../../src/pixel/art/tiles.js';
import { h2 } from '../../src/pixel/art/tiles-img.js';

const t0 = performance.now();
const A = paintTiles();
const paintMs = Math.round(performance.now() - t0);
const WN = 100, HN = 75;
const mat = Array.from({ length: HN }, () => Array(WN).fill('grass'));
const dec = []; // [x,z,name]
const fill = (x0, z0, x1, z1, m) => { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (mat[z]?.[x] !== undefined) mat[z][x] = m; };

// --- A: crossroads (12 m roads, 5 m pavements) ---
fill(0, 0, 49, 37, 'lawn');
fill(0, 7, 49, 28, 'pave'); fill(15, 0, 36, 37, 'pave');
fill(0, 12, 49, 23, 'road'); fill(20, 0, 31, 37, 'road');
fill(0, 0, 14, 6, 'grass'); fill(37, 0, 49, 6, 'grass'); fill(0, 29, 14, 37, 'lawn'); fill(37, 29, 49, 37, 'grass');
fill(2, 31, 8, 34, 'flowerbed'); fill(40, 2, 44, 4, 'flowerbed'); fill(38, 31, 46, 31, 'dirt');
for (let x = 0; x < 50; x++) { if (x < 15 || x > 36) { const zc = 17; if (x % 12 < 7) dec.push([x, zc, 'mark_dash_h']); } }
for (let z = 0; z < 38; z++) if (z < 7 || z > 28) if (z % 12 < 7) dec.push([25, z, 'mark_dash_v']);
for (let x = 0; x < 50; x++) if ((x < 14 || x > 37)) { dec.push([x, 12, 'dyl_n']); dec.push([x, 23, 'dyl_s']); }
for (let z = 0; z < 38; z++) if (z < 6 || z > 29) { dec.push([20, z, 'dyl_w']); dec.push([31, z, 'dyl_e']); }
for (let z = 12; z <= 23; z++) { dec.push([12, z, z % 2 ? 'zebra_v' : 'zebra_v2']); dec.push([13, z, z % 2 ? 'zebra_v' : 'zebra_v2']); }
for (let x = 20; x <= 31; x++) { dec.push([x, 5, 'zebra_h']); dec.push([x, 6, 'zebra_h']); }
dec.push([11, 12, 'stop_v'], [11, 13, 'stop_v'], [11, 14, 'stop_v'], [11, 15, 'stop_v'], [11, 16, 'stop_v']);
for (let x = 20; x <= 25; x++) dec.push([x, 8, 'giveway_line_h']);
dec.push([22, 9, 'giveway_tri_s'], [23, 9, 'giveway_tri_s']);
dec.push([4, 12, 'busbox_l'], [5, 12, 'busbox_m'], [6, 12, 'busbox_m'], [7, 12, 'busbox_m'], [8, 12, 'busbox_r']);
dec.push([9, 20, 'manhole'], [38, 15, 'manhole2'], [23, 27, 'drain'], [10, 20, 'puddle0'], [40, 20, 'puddle2'], [26, 30, 'puddle1']);
for (let i = 0; i < 40; i++) dec.push([Math.floor(h2(i, 1, 2) * 49), Math.floor(h2(i, 2, 2) * 37), 'leaves' + (i % 6)]);
dec.push([14, 31, 'crack0'], [28, 18, 'stain0'], [30, 16, 'crack1']);

// --- B: park with dirt paths, plaza, cobbles ---
fill(50, 0, 99, 37, 'grass'); fill(55, 4, 94, 33, 'lawn');
fill(72, 4, 77, 33, 'dirt'); fill(55, 17, 94, 20, 'dirt');
fill(66, 11, 83, 26, 'plaza'); fill(70, 14, 79, 23, 'cobble'); fill(73, 17, 76, 20, 'flowerbed');
fill(56, 5, 62, 9, 'flowerbed'); fill(88, 28, 92, 32, 'flowerbed'); fill(58, 26, 63, 29, 'grass');
fill(50, 35, 99, 37, 'pave'); fill(50, 0, 99, 1, 'pave');

// --- C: beach ---
fill(0, 38, 49, 74, 'sand');
fill(0, 38, 49, 42, 'grass'); fill(0, 43, 49, 47, 'pave'); fill(0, 48, 49, 49, 'boardwalk');
fill(0, 54, 49, 56, 'wetsand'); fill(0, 57, 49, 63, 'water_shallow'); fill(0, 64, 49, 74, 'water_deep');
for (let x = 0; x < 50; x++) { const k = Math.round(1.5 * Math.sin(x / 4) + Math.sin(x / 9)); fill(x, 53 + k, x, 53 + k, 'wetsand'); fill(x, 62 + k, x, 63 + k, 'water_deep'); if (x % 3 === 0) fill(x, 56 + k, x, 57, 'water_shallow'); }
fill(10, 50, 14, 52, 'shingle'); fill(30, 50, 37, 52, 'shingle');
fill(0, 40, 12, 41, 'lawn'); fill(20, 39, 26, 41, 'flowerbed');
fill(39, 44, 49, 46, 'cobble');

// --- D: rail, boardwalk and interiors ---
fill(50, 38, 99, 74, 'dirt');
fill(50, 41, 99, 41, 'rail'); fill(50, 45, 99, 45, 'rail'); fill(60, 38, 60, 56, 'rail');
fill(50, 38, 99, 40, 'shingle'); fill(52, 47, 74, 49, 'boardwalk'); fill(70, 50, 72, 70, 'boardwalk');
fill(76, 48, 88, 55, 'floor_wood'); fill(76, 56, 88, 62, 'floor_tile'); fill(89, 48, 98, 62, 'floor_carpet'); fill(76, 63, 98, 72, 'tarmac');
fill(52, 58, 66, 72, 'tarmac'); fill(52, 52, 66, 57, 'road');
fill(61, 38, 99, 40, 'grass');

const cv = document.createElement('canvas'); cv.width = WN * 16; cv.height = HN * 16; const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
const hv = (x, z) => 0;
const at = (x, z) => (mat[z] && mat[z][x]) || null;
const t1 = performance.now();
for (let z = 0; z < HN; z++) for (let x = 0; x < WN; x++) {
  const m = mat[z][x], n8 = [at(x, z - 1), at(x + 1, z), at(x, z + 1), at(x - 1, z), at(x + 1, z - 1), at(x + 1, z + 1), at(x - 1, z + 1), at(x - 1, z - 1)];
  let v = A.pickVariant(m, h2(x, z, 77), h2(x, z, 78));
  if (m === 'rail') v = (at(x - 1, z) === 'rail' || at(x + 1, z) === 'rail') ? v & 3 : 4 + (v & 3);
  if (m === 'boardwalk') v = (at(x, z - 1) === 'boardwalk' && at(x, z + 1) === 'boardwalk' && at(x - 1, z) !== 'boardwalk') || (x >= 70 && x <= 72) ? 4 + (v & 3) : v & 3;
  if (m.startsWith('water')) v = 0; if (m.startsWith('floor')) v = ({ floor_wood: 0, floor_tile: 3, floor_carpet: 1 })[m];
  const r = A.resolve(m, n8, v);
  if (r.under) g.drawImage(A.canvas, r.under.x, r.under.y, 16, 16, x * 16, z * 16, 16, 16);
  g.drawImage(A.canvas, r.tile.x, r.tile.y, 16, 16, x * 16, z * 16, 16, 16);
}
for (const [x, z, n] of dec) { const d = A.decals[n]; if (d) g.drawImage(A.canvas, d.x, d.y, 16, 16, x * 16, z * 16, 16, 16); }
const drawMs = Math.round(performance.now() - t1);

const info = document.createElement('div'); info.textContent = `paintTiles ${paintMs} ms; atlas ${A.width}x${A.height}; drew ${WN * HN} cells ${drawMs} ms. 1x:`; document.body.appendChild(info);
document.body.appendChild(cv);
const crop = (x0, z0, w, h, label) => { const c = document.createElement('canvas'); c.width = w * 16; c.height = h * 16; c.getContext('2d').drawImage(cv, x0 * 16, z0 * 16, w * 16, h * 16, 0, 0, w * 16, h * 16); c.style.width = w * 48 + 'px'; const d = document.createElement('div'); d.textContent = label; document.body.appendChild(d); document.body.appendChild(c); };
crop(0, 0, 36, 26, '3x crossroads');
crop(0, 40, 34, 24, '3x beach');
crop(56, 2, 34, 28, '3x park');
crop(50, 36, 48, 24, '3x rail / boardwalk / interiors');
// edge atlas dump
const ec = document.createElement('canvas'); ec.width = 256; ec.height = A.height; ec.getContext('2d').drawImage(A.canvas, 0, 0); ec.style.width = '512px'; const d2 = document.createElement('div'); d2.textContent = 'atlas (2x)'; document.body.appendChild(d2); document.body.appendChild(ec);
window.__done = true;
