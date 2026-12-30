// Enterable named places (the pub, café and library here; bakery, corner shop, bank and market in fit-*.js): open ground floors, furnished interiors with spots (seats, counters, beds)
// for NPCs and the player, colliders and floor surfaces. The pixel view paints them (art/interiors*.js).
import { SURF } from './materials.js';
import { Frame } from './mesher.js';
import { chimney, addCollider } from './buildings.js';
import { buildHouse } from './house.js';
import { plant } from './decor.js';
import { buildExtraPlaces } from './places2.js';
import { buildCivic } from './civic4.js'; // round 4: school + church
import { fitLibrary } from './libfit.js'; // round 4: library computers, noticeboard, category plaques
import { furnish } from './furniture.js'; // furniture registry: colliders, seats and the pixel interiors read it
import { bakery } from './fit-food.js'; // fitted-out interiors (interiors round)
import { corner } from './fit-shops.js';
import { bank } from './fit-services.js';
import { market, arcade } from './fit-market.js';
import { cafeExtras, pubExtras, libraryExtras } from './fit-extras.js';

export function placeFrame(L, p) {
  const ns = p.side === 'N' || p.side === 'S';
  return { F: new Frame(p.x, p.z, p.facing, L.KERB_H), lw: ns ? p.w : p.d, ld: ns ? p.d : p.w };
}

export function table(W, F, x, z, r = 0.45, h = 0.75, c = '#6b4a32', o = {}) { furnish(W, F, 'table', x - r, z - r, x + r, z + r, { h, ...o, px: { col: c, round: true, ...o.px } }); }
export function chair(W, F, x, z, rot, c = '#4a3426', o = {}) {
  furnish(W, F, 'chair', x - 0.24, z - 0.24, x + 0.24, z + 0.24, { rot, ...o, px: { col: c, ...o.px } });
}
// bar stool (seat 0.7 m), rot = the way a sitter faces
export function stool(W, F, x, z, rot, c = '#3a2216') {
  furnish(W, F, 'stool', x - 0.2, z - 0.2, x + 0.2, z + 0.2, { rot, seatH: 0.7, px: { col: c } });
}
// a picnic set: table (x ± 1, z ± 0.4) with a bench either side
export function picnic(W, F, x, z, c = '#6b4a32') {
  furnish(W, F, 'table', x - 1, z - 0.4, x + 1, z + 0.4, { h: 0.76, px: { col: c } });
  furnish(W, F, 'bench', x - 1, z - 0.85, x + 1, z - 0.6, { rot: 0, h: 0.47, px: { col: c } });
  furnish(W, F, 'bench', x - 1, z + 0.6, x + 1, z + 0.85, { rot: Math.PI, h: 0.47, px: { col: c } });
}
export function counter(W, F, x0, z0, x1, z1, h = 1.05, c = '#5a3b28', top = '#2c2a28', o = {}) {
  furnish(W, F, o.kind || 'counter', x0, z0, x1, z1, { h, px: { col: c, top, h, ...o.px } });
}
export function shelf(W, F, x0, z0, x1, z1, h = 2.1, c = '#7a5a3a', rng) {
  // (the 3D town drew a book or jar per 25 cm per shelf from rng: the draws are kept so the random sequence,
  // and with it the rest of the town, stays the same; W.low had no shelf contents)
  const along = Math.abs(x1 - x0) > Math.abs(z1 - z0);
  for (let y = 0.4; y < (W.low ? 0 : h - 0.2); y += 0.45) { const n = Math.floor((along ? x1 - x0 : z1 - z0) / 0.25); for (let k = 0; k < n; k++) { rng(); rng(); } }
  furnish(W, F, 'shelf', x0, z0, x1, z1, { h, pad: 0.1, px: { col: c, h } });
}

// The rng draws shelf() makes (the 3D town's books and jars), without the shelf: rebuilt interiors call it where
// the old build had a shelf() so every later draw from the same fork stays the same.
export function burnShelf(W, x0, z0, x1, z1, h, rng) {
  const along = Math.abs(x1 - x0) > Math.abs(z1 - z0);
  for (let y = 0.4; y < (W.low ? 0 : h - 0.2); y += 0.45) { const n = Math.floor((along ? x1 - x0 : z1 - z0) / 0.25); for (let k = 0; k < n; k++) { rng(); rng(); } }
}
// one chair with the NPC seat spot on it (spot from shell())
export function seat(W, F, spot, x, z, rot, col, tag, o = {}) { chair(W, F, x, z, rot, col, o); spot(x, z, rot, 'seat', { seatH: 0.45, ...(tag ? { tag } : {}) }); }

// Shell: ground floor open to the street (door gap), floors above. o: { g (ground floor height), doorW, floor, floorCol }
export function shell(W, p, o) {
  const L = W.L; const { F, lw, ld } = placeFrame(L, p);
  const hw = lw / 2, hd = ld / 2, g = o.g ?? 4.2, H = p.h, t = 0.3, dw = o.doorW ?? 1.8;
  // interior floor
  const ia = F.aabb(-hw + t, -hd + t, hw - t, hd - 0.1);
  (W.surfaces[p.block ? `${p.block[0]},${p.block[1]}` : 'land'] ||= []).push({ x0: ia.minX, z0: ia.minZ, x1: ia.maxX, z1: ia.maxZ, y: L.KERB_H + 0.005, surf: o.floor ?? SURF.WOODFLOOR, color: o.floorCol || '#a07850' });
  // colliders: back, sides, front either side of the door
  let left=-hw;
  for(const x of o.rear||[]){
    addCollider(W,F,left,-hd,x-dw/2,-hd+t,H);
    left=x+dw/2;
  }
  addCollider(W, F, left, -hd, hw, -hd + t, H); addCollider(W, F, -hw, -hd, -hw + t, hd, H); addCollider(W, F, hw - t, -hd, hw, hd, H);
  addCollider(W, F, -hw, hd - 0.3, -dw / 2, hd + 0.1, g); addCollider(W, F, dw / 2, hd - 0.3, hw, hd + 0.1, g);
  W.colliders.push({ ...F.aabb(-dw / 2, hd - 0.3, dw / 2, hd + 0.1), h: g - 0.2, walkable: true }); // camera-only: keeps the follow camera inside while you shop
  const spots = []; const spot = (x, z, rot, kind, extra = {}) => { const q = F.p(x, 0, z); spots.push({ x: q[0], y: L.KERB_H, z: q[2], rotY: F.rot + rot, kind, ...extra }); };
  W.interiors[p.id] = { spots, bounds: ia, floorY: L.KERB_H, center: { x: p.x, z: p.z }, door: { x: p.entrance.x, z: p.entrance.z }, doorW:dw };
  W.reserved.push({ ...F.aabb(-hw, -hd, hw, hd) });
  const till = (x, z) => { const q = F.p(x, 0, z); W.interiors[p.id].till = { x: q[0], y: L.KERB_H, z: q[2] }; };
  return { F, hw, hd, g, H, spot, t, till };
}

export function buildPlaces(W) {
  const L = W.L, rng = W.rng.fork(23), K = L.KERB_H;
  for (const p of L.PLACES) {
    if (!p.enterable) continue;
    if (p.id === 'pub') pub(W, p, rng);
    else if (p.id === 'cafe') cafe(W, p, rng);
    else if (p.id === 'bakery') bakery(W, p, rng);
    else if (p.id === 'cornershop') corner(W, p, rng);
    else if (p.id === 'bank') bank(W, p, rng);
    else if (p.id === 'library') library(W, p, rng);
    else if (p.id === 'market') market(W, p, rng);
    else if (p.arcade) arcade(W,p);
    else if (p.id === 'home') buildHouse(W, p);
  }
  buildExtraPlaces(W);
  buildCivic(W);
  void K;
}

function pub(W, p, rng) {
  const s = shell(W, p, { floorCol: '#6b4a32' });
  const { F, hw, hd, g, H, spot } = s;
  chimney(W, F, -hw + 1.2, 0, H + 2.2, 1.8); chimney(W, F, hw - 1.2, 0, H + 2.2, 1.8);
  W.lampSpots.push({ F, x: -hw + 0.6, y: g - 0.2, z: hd + 0.35 }, { F, x: hw - 1.0, y: g - 0.2, z: hd + 0.35 });
  // bar along the back, shelves of bottles, tables
  counter(W, F, -hw + 2, -hd + 3.0, hw - 4, -hd + 3.9, 1.1, '#4a2a1c', '#2a1a12');
  furnish(W, F, 'shelf', -hw + 1.5, -hd + 0.3, hw - 3, -hd + 0.75, { h: 2.6, px: { col: '#3a2216' } });
  for (let x = -hw + 1.8; x < hw - 3.2; x += 0.3) { rng(); rng(); } // (bottle colours and heights: keep the random sequence)
  for (let x = -hw + 2.5; x < hw - 4.5; x += 1.8) { spot(x, -hd + 4.6, Math.PI, 'stand', { tag: 'bar' }); stool(W, F, x + 0.9, -hd + 4.45, Math.PI, '#3a2216'); } // bar stools between the drinkers' places
  spot(0, -hd + 2.0, 0, 'counter', { tag: 'barstaff' }); spot(-3, -hd + 2.0, 0, 'counter', { tag: 'barstaff' });
  s.till(-1, -hd + 4.6);
  // fireplace
  furnish(W, F, 'fire', hw - 2.2, -hd + 0.3, hw - 0.4, -hd + 1.0, { h: 1.6 });
  for (const [x, z] of [[-hw + 2.5, 1], [-hw + 6, 1.5], [-2, 3.5], [2.5, 2.5], [hw - 3, 2], [hw - 3.5, 5.5], [-hw + 3, 5.5], [3.4, 6.5]]) {
    if (z > hd - 2.5) continue;
    table(W, F, x, z, 0.5); chair(W, F, x - 0.8, z, Math.PI / 2); chair(W, F, x + 0.8, z, -Math.PI / 2);
    spot(x - 0.8, z, Math.PI / 2, 'seat', { seatH: 0.45, table: true }); spot(x + 0.8, z, -Math.PI / 2, 'seat', { seatH: 0.45, table: true });
  }
  // benches outside
  for (const x of [-hw + 2.5, hw - 2.5]) { picnic(W, F, x, hd + 1.6, '#6b4a32'); spot(x, hd + 0.85, Math.PI, 'seat', { seatH: 0.45, outdoor: true }); }
  pubExtras(W, s);
}

function cafe(W, p, rng) {
  const s = shell(W, p, { floorCol: '#b08a5e' });
  const { F, hw, hd, g, H, spot } = s;
  counter(W, F, -hw + 1.5, -hd + 2.2, hw - 6, -hd + 3.0, 1.05, '#e9e2d4', '#7a5a3a');
  spot(-hw + 3.5, -hd + 1.4, 0, 'counter', { tag: 'staff' }); spot(-hw + 3.5, -hd + 3.8, Math.PI, 'stand', { tag: 'queue' });
  s.till(-hw + 3.5, -hd + 3.8);
  plant(W, F, hw - 1.0, -hd + 1.0, 1.4, '#2a7f86'); plant(W, F, -hw + 1.0, hd - 2.2, 1.1);
  shelf(W, F, -hw + 1, -hd + 0.35, hw - 7, -hd + 0.8, 1.9, '#7a5a3a', rng); // crockery shelf behind the counter
  for (const [x, z] of [[-4, 0.5], [0, 0.5], [4.5, 0.5], [-4, 3.5], [0.5, 3.6], [5, -3], [5, 3.6]]) {
    if (z > hd - 2) continue;
    table(W, F, x, z, 0.45, 0.75, '#f0ece4'); chair(W, F, x, z - 0.75, 0, '#2a7f86'); chair(W, F, x, z + 0.75, Math.PI, '#2a7f86');
    spot(x, z - 0.75, 0, 'seat', { seatH: 0.45, table: true }); spot(x, z + 0.75, Math.PI, 'seat', { seatH: 0.45, table: true });
  }
  for (const x of [-hw + 1.5, hw - 1.5]) { table(W, F, x, hd + 1.4, 0.4, 0.75, '#e9e2d4'); chair(W, F, x + 0.7, hd + 1.4, -Math.PI / 2, '#2a7f86'); spot(x + 0.7, hd + 1.4, -Math.PI / 2, 'seat', { seatH: 0.45, outdoor: true }); }
  cafeExtras(W, s);
}




function library(W, p, rng) {
  const s = shell(W, p, { floorCol: '#8a6a4a', g: 4.6 });
  const { F, hw, hd, g, H, spot } = s;
  for (let z = -hd + 1; z < hd - 5; z += 2.6) { shelf(W, F, -hw + 1, z, -2.5, z + 0.5, 2.2, '#6b4a32', rng); }
  for (const z of [-4, 0, 4]) { if (z > hd - 3) continue; furnish(W, F, 'table', 1, z - 0.6, 7, z + 0.6, { h: 0.78, px: { col: '#7a5a3a' } }); for (const x of [2, 4, 6]) { chair(W, F, x, z - 1.0, 0, '#3f5a3a'); chair(W, F, x, z + 1.0, Math.PI, '#3f5a3a'); spot(x, z - 1.0, 0, 'seat', { seatH: 0.45, table: true, tag:'reading' }); spot(x, z + 1.0, Math.PI, 'seat', { seatH: 0.45, table: true, tag:'reading' }); } }
  counter(W, F, hw - 4, hd - 6, hw - 1.2, hd - 5.2, 1.05, '#5a3b28', '#2c2a28', { px: { deco: ['till', 'monitor'] } }); spot(hw - 2.6, hd - 6.8, Math.PI, 'counter', { tag: 'librarian' }); plant(W, F, hw - 0.8, -hd + 1.0, 1.1); // past the last public computer (libfit.js)
  fitLibrary(W, s); libraryExtras(W, s);
}

