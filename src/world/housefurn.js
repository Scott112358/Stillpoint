// Furniture for Flat 3: living room, hall, kitchen, bedroom, landing, bathroom: height-aware colliders
// (H.C), the spots and the anchor points that homelife.js (interactions), cat.js and the activities use.
// The pixel view paints the rooms from the house plan (art/interiors*.js).
import { HS } from './houseplan.js';
import { chair } from './places.js';
import { plant } from './decor.js';

const { G1, LZ, BZ } = HS;
const xi0 = HS.X0 + HS.T, xi1 = HS.X1 - HS.T, zb = HS.ZB + HS.T;

export function furnishHouse(H) {
  const { F, Wh, C, GR, UP } = H;
  const world = (x, y, z) => { const q = F.p(x, y, z); return { x: q[0], y: q[1], z: q[2] }; };

  // ── LIVING ROOM ──
  // chimney breast, fireplace, mantel, mirror
  C(xi0, 3.0, -2.3, 4.6, ...GR);
  // TV unit + TV
  H.tv = { x: -2.995, y0: 0.66, y1: 1.26, z0: 5.1, z1: 6.2 };
  C(xi0, 4.85, -2.75, 6.45, ...GR);
  // sofa (faces -x), seats for player and cat
  C(0.55, 3.0, 1.84, 5.2, ...GR);
  H.sofa = { x: 0.95, z: 4.55, rotY: -Math.PI / 2 }; H.sofaCat = { x: 0.98, y: 0.5, z: 3.62 };
  // armchair by the window, angled toward the sofa
  C(-2.0, 5.5, -1.1, 6.45, ...GR);
  H.armchair = { x: -1.55, z: 5.95, rotY: 2.25 };
  // coffee table, rug, lamp, bookshelf, radiator, deep sill
  C(-1.15, 3.8, -0.15, 4.4, ...GR);
  C(0.45, LZ, 1.75, LZ + 0.45, ...GR);
  H.sill = { x: -1.0, y: 0.76, z: 6.6 };
  plant(Wh, F, 1.25, 6.35, 1.3, '#c2593b');
  // ── KITCHEN ──
  H.hob = { x0: 0.24, x1: 0.86, z0: zb + 0.12, z1: zb + 0.5, y: 0.938 };
  C(xi0, zb, 1.38, zb + 0.64, ...GR);
  // fridge (retro cream) + left run of units with bread bin
  C(xi0, -4.1, -2.58, -3.45, ...GR);
  C(xi0, -3.4, -2.62, -2.0, ...GR);
  // larder (the cupboard that restocks daily)
  C(2.6, -2.6, xi1, -1.0, ...GR);
  // table + chairs
  chair(Wh, F, 0.4, -2.65, 0, '#2f6d6a'); chair(Wh, F, 0.4, -0.75, Math.PI, '#2f6d6a');
  C(-0.15, -2.1, 0.95, -1.3, ...GR);
  // cat bowls by the back door
  H.bowl = { x: 2.05, z: -4.05 };
  // ── BEDROOM (upstairs) ──
  const U = G1;
  C(xi0, 1.4, -1.15, 3.0, ...UP);
  H.bed = { x: -2.1, z: 2.2 }; H.bedCat = { x: -1.45, y: 0.62, z: 2.6 };
  for (const z of [1.05, 3.35]) C(xi0, z - 0.22, -2.75, z + 0.22, U - 0.25, U + 0.6); // bedside tables
  C(2.6, 4.3, xi1, 6.3, ...UP); H.wardrobe = { x: 2.1, z: 5.3 };
  C(-2.5, BZ, -1.2, BZ + 0.5, ...UP);
  // ── BATHROOM ──
  C(-3.25, -4.75, -1.45, -3.97, ...UP); H.bath = { x: -2.3, z: -3.5 };
  C(-0.05, zb, 0.45, -4.1, ...UP);
  C(1.1, zb, 1.6, zb + 0.42, ...UP);
  // ── spots + anchors (world) ──
  const sp = (x, z, rotY, kind, up, extra = {}) => { const q = world(x, up ? G1 : 0, z); H.spots.push({ x: q.x, y: q.y, z: q.z, rotY: F.rot + rotY, kind, ...extra }); };
  sp(0.95, 4.55, -Math.PI / 2, 'seat', 0, { seatH: 0.45, tag: 'sofa' }); sp(0.95, 3.65, -Math.PI / 2, 'seat', 0, { seatH: 0.45, tag: 'sofa' });
  sp(-2.1, 2.2, -Math.PI / 2, 'bed', 1, { tag: 'bed', lieH: 0.6 });
  sp(-1.0, -3.9, Math.PI, 'stand', 0, { tag: 'kitchen' }); sp(0.4, -2.65, 0, 'seat', 0, { seatH: 0.45, table: true, tag: 'table' });
  const hs = H.homeSpots;
  hs.bed = world(-2.1, G1 + 0.6, 2.2); hs.sofa = world(0.95, 0.45, 4.55); hs.tv = world(-2.99, 0.96, 5.65); hs.wardrobe = world(2.6, G1 + 1.0, 5.3);
  hs.fridge = world(-2.6, 0.9, -3.8); hs.bookshelf = world(1.1, 1.0, LZ + 0.4); hs.bath = world(-2.3, G1 + 0.5, -4.3); hs.kitchen = world(0.55, 0.93, zb + 0.3);
  hs.table = world(0.4, 0.78, -1.7); hs.bowl = world(2.05, 0, -4.38); hs.door = world((HS.DX0 + HS.DX1) / 2, 0, HS.ZF); hs.stairsBottom = world(2.6, 0, 3.3); hs.stairsTop = world(2.6, G1, -0.8);
}
