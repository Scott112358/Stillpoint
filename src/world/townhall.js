// The Town Hall's ground floor as an enterable interior (landmarks.js builds the shell: arcade columns, which now
// stand as pilasters inside the walls, and the clock tower's core in the middle). Local frame (W-facing, 34 × 30):
// x along the front (hw 17), +z toward the front door (hd 15). Rooms (keep in sync with LAYOUTS.townhall in
// src/pixel/art/interiors-layouts.js, which draws the same partitions):
//   foyer + central hall   x −7..7, z −4..15 (enquiries desk, benches, display cases, noticeboards, the founder's
//                          statue, the tower core with the Watchmaker's door on its front face)
//   council offices        x −17..−7, z −4..15 (six desks, meeting table, filing, copier)   door z 9..10.6
//   mayor's parlour        x −17..−8, z −15..−4                                             door x −12.6..−11.2
//   council chamber        x −8..17, z −15..−4 (horseshoe, public gallery, back door x 12..15.2 onto the square)
//                          doors from the hall x −5.6..−3.6 and 3.6..5.6
//   register office        x 7..17, z 4..15 (ceremony room)                                 door z 9..10.6
//   toilets                x 7..17, z −4..4 (ladies z < 0, gents z > 0)                     doors z −2.8..−1.6, 1.6..2.8
// Staff spots: kind 'counter', tag 'clerk' (enquiries, offices, chamber), 'mayor', 'registrar'.
import { SURF } from './materials.js';
import { addCollider } from './buildings.js';
import { seat } from './places.js';
import { furnish } from './furniture.js';
import { plant } from './decor.js';

const R = Math.PI, RH = Math.PI / 2;
export const TH = { FRONT_DOOR: [-1.7, 1.7], BACK_DOOR: [12.0, 15.2] };

export function townHallInterior(W, p, F, hw, hd, g) {
  const L = W.L, K = L.KERB_H, t = 0.4; const f = (k, a, b, c, d, o) => furnish(W, F, k, a, b, c, d, o);
  const spots = []; const spot = (x, z, rot, kind, extra = {}) => { const q = F.p(x, 0, z); spots.push({ x: q[0], y: K, z: q[2], rotY: F.rot + rot, kind, ...extra }); };
  const wall = (a, b, c, d, h = g) => addCollider(W, F, a, b, c, d, h);
  // outer walls (door gaps front and back) + camera-only door blockers
  wall(-hw, -hd, TH.BACK_DOOR[0], -hd + t); wall(TH.BACK_DOOR[1], -hd, hw, -hd + t);
  wall(-hw, -hd, -hw + t, hd); wall(hw - t, -hd, hw, hd);
  wall(-hw, hd - t, TH.FRONT_DOOR[0], hd); wall(TH.FRONT_DOOR[1], hd - t, hw, hd);
  W.colliders.push({ ...F.aabb(TH.FRONT_DOOR[0], hd - t, TH.FRONT_DOOR[1], hd), h: g - 0.2, walkable: true }, { ...F.aabb(TH.BACK_DOOR[0], -hd, TH.BACK_DOOR[1], -hd + t), h: g - 0.2, walkable: true });
  const a = F.aabb(-hw + t, -hd + t, hw - t, hd - t); const key = p.block ? `${p.block[0]},${p.block[1]}` : 'land';
  (W.surfaces[key] ||= []).push({ x0: a.minX, z0: a.minZ, x1: a.maxX, z1: a.maxZ, y: K + 0.005, surf: SURF.TILEFLOOR, color: '#cfc4aa' });
  // partitions (0.2 m)
  wall(-7.1, -4, -6.9, 9.0); wall(-7.1, 10.6, -6.9, hd - t);                                    // offices | foyer
  wall(-hw + t, -4.1, -12.6, -3.9); wall(-11.2, -4.1, -5.6, -3.9); wall(-3.6, -4.1, 3.6, -3.9); wall(5.6, -4.1, hw - t, -3.9); // back rooms
  wall(-8.1, -hd + t, -7.9, -4.1);                                                              // parlour | chamber
  wall(6.9, -3.9, 7.1, -2.8); wall(6.9, -1.6, 7.1, 1.6); wall(6.9, 2.8, 7.1, 9.0); wall(6.9, 10.6, 7.1, hd - t); // right wing | hall
  wall(7.1, -0.08, hw - t, 0.08); wall(7.1, 3.9, hw - t, 4.1);                                  // ladies | gents | register office
  wall(13.8, -1.95, hw - t, -1.85, 2.0); wall(13.8, 1.85, hw - t, 1.95, 2.0);                   // cubicle walls

  // ── foyer: enquiries desk, benches, display cases, noticeboards, the founder, plants, leaflets ──
  f('counter', 2.8, 8.4, 6.4, 9.2, { h: 1.05, px: { col: '#5a3b28', top: '#d9ccb0', deco: ['monitor', 'till'] } });
  f('cabinet', 5.6, 5.4, 6.8, 6.0, { h: 1.3, px: { col: '#8a939d' } });
  spot(3.7, 7.6, 0, 'counter', { tag: 'clerk' }); spot(5.5, 7.6, 0, 'counter', { tag: 'clerk' });
  spot(3.7, 9.9, R, 'stand', { tag: 'queue' }); spot(5.5, 9.9, R, 'stand', { tag: 'queue' });
  for (const [z0, z1] of [[5.6, 8.4], [11.2, 13.4]]) { f('bench', -6.8, z0, -6.3, z1, { rot: RH, h: 0.47, px: { col: '#6b4530' } }); spot(-6.45, (z0 + z1) / 2 - 0.5, RH, 'seat', { seatH: 0.45, tag: 'foyer' }); spot(-6.45, (z0 + z1) / 2 + 0.5, RH, 'seat', { seatH: 0.45, tag: 'foyer' }); }
  f('display', -5.0, 6.8, -3.4, 7.6, { h: 1.0, px: { items: ['#d2a656', '#c3cbd2', '#7a2430', '#f3ede2'] } }); spot(-4.2, 8.1, R, 'stand', { tag: 'browse' });
  f('display', -5.0, 9.4, -3.4, 10.2, { h: 1.0, px: { items: ['#e6d8b8', '#8c6040', '#2f6f7a', '#d2a656'] } }); spot(-4.2, 10.7, R, 'stand', { tag: 'browse' });
  f('statue', -4.8, 11.4, -3.6, 12.6, { h: 1.0 });
  f('noticeboard', -3.4, 13.0, -2.0, 13.3, { h: 1.8 }); f('noticeboard', 2.0, 13.0, 3.4, 13.3, { h: 1.8, px: { col: '#9fb3bf' } });
  spot(-2.7, 12.5, 0, 'stand', { tag: 'browse' }); spot(2.7, 12.5, 0, 'stand', { tag: 'browse' });
  f('rack', 6.3, 11.4, 6.8, 13.0, { h: 1.5, px: { col: '#5a3b28', items: ['#f3ede2', '#6fa8dc', '#e85d4a', '#f2b632'] } });
  plant(W, F, -6.3, 13.9, 1.4, '#2f5d46'); plant(W, F, 6.3, 13.9, 1.4, '#2f5d46');
  // ── the central hall round the tower: benches, two more cases ──
  f('bench', -6.8, -3.2, -6.3, -0.6, { rot: RH, h: 0.47, px: { col: '#6b4530' } }); spot(-6.45, -1.9, RH, 'seat', { seatH: 0.45 });
  f('bench', 6.3, -1.2, 6.8, 1.2, { rot: -RH, h: 0.47, px: { col: '#6b4530' } }); spot(6.45, 0, -RH, 'seat', { seatH: 0.45 });
  f('display', -5.4, 0.6, -3.8, 1.4, { h: 1.0 }); f('display', 3.8, -0.4, 5.4, 0.4, { h: 1.0, px: { items: ['#c9a646', '#5d656f', '#8c6040'] } });
  spot(-4.6, 1.9, R, 'stand', { tag: 'browse' }); spot(4.6, 0.9, R, 'stand', { tag: 'browse' });

  // ── council offices: six desks in three rows, a meeting table, filing, copier, water ──
  for (const z of [1.0, 5.6, 8.4]) for (const x of [-14.0, -10.4]) {
    f('desk', x - 0.75, z - 0.35, x + 0.75, z + 0.35, { px: { col: '#7a5a3a', deco: 'computer' } }); f('chair', x - 0.24, z - 0.99, x + 0.24, z - 0.51, { rot: 0, px: { col: '#262a30' } });
    spot(x + 1.8, z, -RH, 'counter', { tag: 'clerk', desk: true });
  }
  f('table', -15.4, 11.4, -12.6, 12.6, { h: 0.76, px: { col: '#6b4530' } });
  for (const x of [-14.8, -13.2]) { seat(W, F, spot, x, 10.85, 0, '#262a30', 'meeting'); seat(W, F, spot, x, 13.15, R, '#262a30', 'meeting'); }
  f('cabinet', -15.8, -3.8, -14.6, -3.3, { h: 1.4, px: { col: '#8a939d' } }); f('cabinet', -14.6, -3.8, -13.4, -3.3, { h: 1.4, px: { col: '#8a939d' } });
  f('cabinet', -10.6, -3.8, -9.4, -3.3, { h: 1.4, px: { col: '#8a939d' } }); f('cabinet', -9.4, -3.8, -8.2, -3.3, { h: 1.4, px: { col: '#8a939d' } });
  f('cabinet', -9.4, 12.6, -7.6, 13.4, { h: 1.1, px: { col: '#d8d8d2', top: '#8a939d' } }); // copier
  f('cooler', -16.2, 5.6, -15.7, 6.1); plant(W, F, -8.0, 11.6, 1.2);

  // ── the mayor's parlour ──
  f('desk', -13.6, -11.0, -11.0, -10.0, { h: 0.78, px: { col: '#5a3b28', deco: 'books' } });
  f('armchair', -12.7, -12.0, -11.9, -11.3, { rot: 0, px: { col: '#7a2430' } });
  for (const x of [-12.9, -11.7]) seat(W, F, spot, x, -9.3, R, '#7a2430', 'visitor');
  f('books', -15.7, -14.6, -11.6, -14.1, { h: 2.2, px: { col: '#5a3b28' } });
  f('sofa', -8.9, -9.5, -8.1, -7.3, { rot: -RH, px: { col: '#2f5d46' } }); f('table', -10.6, -8.9, -9.9, -7.9, { h: 0.45, px: { col: '#5a3b28' } });
  f('cabinet', -9.8, -14.6, -8.2, -14.1, { h: 1.2, px: { col: '#5a3b28' } });
  f('lamp', -15.8, -5.6, -15.4, -5.2, { h: 1.6 }); plant(W, F, -15.6, -6.6, 1.2);
  spot(-12.3, -12.6, 0, 'counter', { tag: 'mayor' });

  // ── the council chamber: dais and top table, the horseshoe, clerk's desk, lectern, public gallery ──
  // A continuous aisle behind the top table, including beside the pilasters.
  f('dais', -2.5, -13.7, 9.5, -11.4, { px: { col: '#7a5a3a' } });
  f('table', -1.5, -12.3, 8.5, -11.5, { h: 0.76, px: { col: '#5a3b28', cloth: '#2f5d46' } });
  for (let k = 0; k < 8; k++) { const x = -0.6 + k * 1.2; if (k === 4) continue; f('chair', x - 0.24, -12.94, x + 0.24, -12.46, { rot: 0, px: { col: '#5a3b28' } }); }
  f('armchair', 3.6 - 0.35, -13.05, 3.6 + 0.35, -12.4, { rot: 0, px: { col: '#7a2430' } }); // the mayor's chair
  f('table', -1.5, -11.3, -0.7, -6.3, { h: 0.76, px: { col: '#5a3b28', cloth: '#2f5d46' } }); f('table', 7.7, -11.3, 8.5, -6.3, { h: 0.76, px: { col: '#5a3b28', cloth: '#2f5d46' } });
  for (const z of [-10.6, -9.4, -8.2, -7.0]) { f('chair', -2.24, z - 0.24, -1.76, z + 0.24, { rot: RH, px: { col: '#5a3b28' } }); f('chair', 8.76, z - 0.24, 9.24, z + 0.24, { rot: -RH, px: { col: '#5a3b28' } }); }
  f('desk', 2.6, -9.8, 4.6, -9.0, { px: { col: '#6b4530', deco: 'books' } }); f('chair', 3.36, -10.64, 3.84, -10.16, { rot: 0, px: { col: '#262a30' } });
  f('pulpit', 3.2, -7.4, 4.0, -6.8, { h: 1.2, px: { col: '#5a3b28' } });
  spot(5.2, -9.4, -RH, 'counter', { tag: 'clerk' }); spot(13.6, -13.6, 0, 'counter', { tag: 'clerk', usher: true });
  for (const x of [10.6, 12.2, 13.8]) { f('bench', x, -12.2, x + 0.5, -7.2, { rot: -RH, h: 0.47, px: { col: '#6b4530' } }); for (const z of [-11.2, -9.7, -8.2]) spot(x + 0.25, z, -RH, 'seat', { seatH: 0.45, tag: 'gallery' }); }
  f('bench', -3.0, -5.3, 3.0, -4.8, { rot: R, h: 0.47, px: { col: '#6b4530' } }); for (const x of [-2.2, -0.7, 0.7, 2.2]) spot(x, -5.05, R, 'seat', { seatH: 0.45, tag: 'gallery' });
  f('display', -6.8, -13.4, -5.6, -12.2, { h: 1.0, px: { items: ['#c9a646', '#d2a656', '#7a2430'] } }); // the civic mace
  plant(W, F, -7.3, -5.0, 1.3, '#2f5d46'); plant(W, F, 15.4, -5.0, 1.3, '#2f5d46');

  // ── the register office: registrar's table, the couple's chairs, guests in rows, flowers ──
  f('table', 13.6, 7.6, 14.6, 10.6, { h: 0.76, px: { col: '#6b4530', cloth: '#f3ede2' } });
  f('chair', 14.96, 8.86, 15.44, 9.34, { rot: -RH, px: { col: '#7a2430' } }); spot(15.3, 10.9, -RH, 'counter', { tag: 'registrar' });
  for (const z of [8.6, 9.6]) seat(W, F, spot, 12.9, z, RH, '#f3ede2', 'ceremony');
  // 87 cm clear between rows and a way around the front row to the registrar.
  for (const zs of [[5.4, 6.2, 7.0, 7.8], [10.8, 11.6, 12.4, 13.2]]) for (const x of [7.8, 9.15, 10.5, 11.85]) for (const z of zs) {
    const front = x === 11.85; if (front) seat(W, F, spot, x, z, RH, '#c9a646', 'ceremony'); else f('chair', x - 0.24, z - 0.24, x + 0.24, z + 0.24, { rot: RH, px: { col: '#c9a646' } });
  }
  plant(W, F, 13.6, 5.2, 1.3, '#c96b7c'); plant(W, F, 13.6, 12.9, 1.3, '#c96b7c');

  // ── toilets: two cubicles and two basins each side ──
  for (const s of [1, -1]) {
    for (const z of [1.0, 2.95]) f('toilet', 15.1, s * z - 0.3, 15.6, s * z + 0.3, { h: 0.8 });
    for (const x of [9.4, 10.6]) f('basin', x, s > 0 ? 0.1 : -0.55, x + 0.6, s > 0 ? 0.55 : -0.1, { h: 0.9 });
  }

  W.interiors.townhall = { spots, bounds: F.aabb(-hw + t, -hd + t, hw - t, hd - t), floorY: K, center: { x: p.x, z: p.z }, door: { x: p.entrance.x, z: p.entrance.z } };
}
