// Buildings contact sheet: every building type at 1×, detail crops at 3×, landmarks, interiors.
// node test/preview.cjs test/preview/buildings.js buildings 1600 1200   (window.NIGHT = true for the glow pass)
import { paintBuilding, specFromPlace, clearBuildingCache } from '../../src/pixel/art/buildings.js';
import { paintLandmarks } from '../../src/pixel/art/landmarks-town.js';
import { paintClock } from '../../src/pixel/art/landmarks-clock.js';
import { paintInterior } from '../../src/pixel/art/interiors.js';
import { PLACES, RESIDENCES } from '../../src/core/layout.js';

const NIGHT = !!window.NIGHT;
document.body.style.background = '#2f5a3c';
const P = (id) => specFromPlace(PLACES.find((p) => p.id === id));
const head = (t) => { const h = document.createElement('div'); h.textContent = t; h.style.cssText = 'color:#f3ede2;font:bold 13px monospace;padding:8px 6px 2px'; document.body.appendChild(h); };
const row = () => { const w = document.createElement('div'); w.style.cssText = 'display:flex;flex-wrap:wrap;align-items:flex-end;gap:8px;padding:4px 6px'; document.body.appendChild(w); return w; };
const tile = (wrap, s, label, sc = 1, crop = null) => {
  const [cx, cy, cw, ch] = crop || [0, 0, s.w, s.h];
  const c = document.createElement('canvas'); c.width = cw * sc; c.height = (ch + 11) * sc; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.scale(sc, sc);
  g.fillStyle = '#5b9a4c'; g.fillRect(0, 0, cw, ch + 11); if (s.ay != null) { g.fillStyle = '#c2bdb3'; g.fillRect(0, s.ay - cy - 1, cw, ch); }
  g.drawImage(s.canvas, cx, cy, cw, ch, 0, 0, cw, ch);
  for (const a of s.anims || []) g.drawImage(a.frames[0], a.x - cx, a.y - cy);
  if (NIGHT && s.glow) { g.fillStyle = 'rgba(12,16,44,0.72)'; g.fillRect(0, 0, cw, ch); g.globalCompositeOperation = 'lighter'; g.drawImage(s.glow, cx, cy, cw, ch, 0, 0, cw, ch); g.globalCompositeOperation = 'source-over'; }
  g.fillStyle = '#fff'; g.font = '8px monospace'; g.fillText(label, 1, ch + 9); wrap.appendChild(c);
};
clearBuildingCache(); const t0 = performance.now();
const extra = [
  { id: 'newsagent', type: 'newsagent', name: 'Merrowby News', w: 12, d: 13, h: 8.5, facing: 's' },
  { id: 'chippy', type: 'chippy', name: 'The Golden Haddock', w: 12, d: 9, h: 5.2, facing: 's' },
  { id: 'row1', type: 'terrace', w: 34, d: 11, h: 9, facing: 's', seed: 11 },
  { id: 'shopA', type: 'shop', name: 'Marlow Books', w: 8, d: 13, h: 10, facing: 's', seed: 3 },
  { id: 'shopB', type: 'shop', name: 'Bloom Florist', w: 7, d: 13, h: 9, facing: 's', seed: 8 },
  { id: 'shopC', type: 'seashop', name: 'Rock & Candy', w: 7, d: 11, h: 6, facing: 's', seed: 21 },
  { id: 'hotel1', type: 'hotel', name: 'Sea View Hotel', w: 11, d: 14, h: 13, facing: 's', seed: 5 },
  { id: 'off1', type: 'office', name: 'Harbour House', w: 16, d: 16, h: 18, facing: 's', seed: 2 },
  { id: 'shed1', type: 'industrial', w: 30, d: 20, h: 8, facing: 's', seed: 9 },
  { id: 'shopN', type: 'shop', name: 'Penrose Deli', w: 8, d: 13, h: 9, facing: 'n', seed: 4 },
  { id: 'shopE', type: 'shop', name: 'Kemp Barbers', w: 13, d: 8, h: 9, facing: 'e', seed: 6 },
];
const small = ['home', 'cafe', 'bakery', 'cornershop', 'newsagent', 'chippy', 'vet', 'gym', 'pub', 'nell_home'];
const big = ['bank', 'police', 'library', 'market', 'station', 'school', 'church', 'firestation', 'townhall', 'hospital', 'office'];
const specs = [...small.map((id) => extra.find((e) => e.id === id) || P(id)), specFromPlace(RESIDENCES[0]), specFromPlace(RESIDENCES[5]), ...extra.slice(2), ...big.map(P)];
const built = specs.map((s) => ({ s, b: paintBuilding(s) })); const t1 = performance.now();
const lm = paintLandmarks(); const t2 = performance.now();
const ints = [['cafe', 0], ['pub', 0], ['home', 0], ['home', 1], ['bakery', 0]].map(([id, fl]) => [id, fl, paintInterior(P(id), null, { floor: fl })]); const t3 = performance.now();
head(`Buildings 1× (${built.length} in ${(t1 - t0).toFixed(0)} ms; landmarks ${lm.length} sprites ${(t2 - t1).toFixed(0)} ms; 5 interiors ${(t3 - t2).toFixed(0)} ms)${NIGHT ? ' — night glow' : ''}`);
let r = row(); for (const { s, b } of built.filter((x) => !big.includes(x.s.id))) tile(r, b, `${s.id} ${s.facing}`);
head('Civic 1×'); r = row(); for (const { s, b } of built.filter((x) => big.includes(x.s.id))) tile(r, b, `${s.id} ${s.facing}`);
head('3× details: terrace, shopfronts, pub sign, clock'); r = row();
const B = (id) => built.find((x) => x.s.id === id).b;
const tr = B('row1'); tile(r, tr, 'terrace row', 3, [0, tr.h - 120, Math.min(tr.w, 260), 120]);
const nw = B('newsagent'); tile(r, nw, 'shopfront', 3, [0, nw.h - 110, nw.w, 110]);
const pb = B('pub'); tile(r, pb, 'pub (east front)', 3, [pb.w - 110, pb.h - 120, 110, 120]);
const th = B('townhall'); if (th.clock) tile(r, th, 'clock tower', 3, [th.clock.x - 70, th.clock.y - 60, 140, 110]);
head('Landmarks 1×'); r = row(); const seen = new Set();
for (const it of lm) { const k = it.id; if (seen.has(k) && k !== 'beachhut') continue; if (k === 'beachhut' && [...seen].filter((q) => q.startsWith('hut')).length >= 6) continue; seen.add(k === 'beachhut' ? 'hut' + seen.size : k); if (['pier_deck', 'pier_rails', 'seawall', 'prom_rail', 'platform', 'platform_canopy', 'marina_basin'].includes(k)) continue; tile(r, it, k); }
const ck = paintClock(4, 37, 27); tile(r, { ...ck, ay: null }, 'paintClock(4,37)', 2);
head('Interiors (floor + back walls + furniture + front rim), 1× and 3×'); r = row();
const drawInt = (wrap, [id, fl, I], sc = 1, crop = null) => {
  const oy = I.walls.oy; const c0 = document.createElement('canvas'); c0.width = I.floor.w; c0.height = I.floor.h + oy; const g0 = c0.getContext('2d');
  g0.drawImage(I.floor.canvas, 0, oy); g0.drawImage(I.walls.canvas, 0, 0); for (const f of I.furniture) g0.drawImage(f.canvas, Math.round(f.x * 16 - f.ax), Math.round(oy + f.z * 16 - f.ay)); g0.drawImage(I.front.canvas, 0, oy + I.floor.h - I.front.ay);
  tile(wrap, { canvas: c0, w: c0.width, h: c0.height, ay: null }, `${id}${fl ? ' upstairs' : ''}`, sc, crop);
};
for (const it of ints) drawInt(r, it);
r = row(); drawInt(r, ints[0], 3, [0, 0, 180, 150]); drawInt(r, ints[2], 3, [110, 120, 150, 140]);
window.__done = true;
