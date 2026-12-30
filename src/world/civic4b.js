// St Brendan's Church: a stone parish church with a battlemented tower, a lychgate and a churchyard with
// gravestones: colliders, surfaces, furniture and interior spots (pew (30), vicar, organ).
import { SURF } from './materials.js';
import { addCollider } from './buildings.js';
import { placeFrame } from './places.js';
import { furnish } from './furniture.js';
import { hash2 } from './mesher.js';
import { pew, gravestone } from './civic-kit.js';

const OAK = '#4a3322';

export function buildChurch(W, p) {
  const L = W.L, K = L.KERB_H; const { F, lw, ld } = placeFrame(L, p);
  const hw = lw / 2, hd = ld / 2; // 12, 17
  const t = 0.4, NH = 6.4, CH = 5.0, TH = 15.2;
  const NZ0 = -8, NZ1 = 3.8, TZ1 = 11, CZ0 = -hd, NX = 6.2, CX = 3.9, TX = 3.6;
  const key = `${p.block[0]},${p.block[1]}`;
  const surf = (x0, z0, x1, z1, s, c, y = K + 0.005) => { const a = F.aabb(x0, z0, x1, z1); (W.surfaces[key] ||= []).push({ x0: a.minX, z0: a.minZ, x1: a.maxX, z1: a.maxZ, y, surf: s, color: c }); };
  const spots = []; const spot = (x, z, rot, kind, extra = {}) => { const q = F.p(x, 0, z); spots.push({ x: q[0], y: K, z: q[2], rotY: F.rot + rot, kind, ...extra }); };
  // buttresses on the nave and chancel, parapet coping
  for (const x of [-NX, NX]) for (const z of [0.4, -2.4, -5.1, -7.9]) { const s = Math.sign(x); addCollider(W, F, Math.min(x, x + s * 0.55), z - 0.25, Math.max(x, x + s * 0.55), z + 0.25, NH); }
  // ── interior ──
  surf(-NX + t, NZ0, NX - t, NZ1 - t, SURF.STONE, '#8d867a'); surf(-CX + t, CZ0 + t, CX - t, NZ0, SURF.STONE, '#8a8377'); surf(-TX + t, NZ1, TX - t, TZ1 - 0.25, SURF.STONE, '#8d867a');
  // Leave 90 cm clear between pews, enough to reach the far seats from the centre aisle.
  for (let row = 0; row < 6; row++) for (const side of [-1, 1]) {
    const z = 1.9 - row * 1.52;
    const x = side * 3.3; pew(W, F, x, z, 4.6, OAK);
    for (const dx of row % 2 ? [-1.15, 1.15] : [-1.53, 0, 1.53])
      spot(x + dx, z, Math.PI, 'seat', { seatH: 0.45, tag: 'pew' });
    // (the pew's collider comes from its furniture record, civic-kit.js pew())
  }
  // chancel: altar rail, altar, vicar's chair, pulpit, lectern, font, organ
  furnish(W, F, 'rail', -2.4, NZ0 - 1.65, -0.5, NZ0 - 1.35, { h: 0.9, px: { col: OAK } }); furnish(W, F, 'rail', 0.5, NZ0 - 1.65, 2.4, NZ0 - 1.35, { h: 0.9, px: { col: OAK } });
  furnish(W, F, 'altar', -1.3, CZ0 + 0.6, 1.3, CZ0 + 1.8, { h: 1.0 });
  furnish(W, F, 'bench', 2.2, CZ0 + 3.0, 3.4, CZ0 + 3.85, { rot: 0, h: 0.5, seats: 1, px: { col: OAK } }); // sedilia
  furnish(W, F, 'pulpit', -5.4, NZ0 + 0.5, -4.0, NZ0 + 1.9, { h: 1.5 }); // pulpit
  furnish(W, F, 'pulpit', 4.1, NZ0 + 0.85, 4.9, NZ0 + 1.5, { h: 1.3, px: { col: OAK } });
  spot(-3.65, NZ0 + 1.2, 0, 'stand', { tag: 'vicar', place: 'pulpit' }); // (the pulpit spot stands beside it: the last pews leave no room in front)
  spot(0, NZ0 - 2.4, Math.PI, 'stand', { tag: 'vicar', place: 'altar' }); spot(0.0, TZ1 - 1.6, Math.PI, 'stand', { tag: 'vicar', place: 'door' });
  // font by the tower arch, organ on the north chancel wall and its bench
  furnish(W, F, 'font', 3.7, NZ1 - 1.5, 4.9, NZ1 - 0.3, { h: 1.0 });
  furnish(W, F, 'organ', -CX + t, CZ0 + 3.0, -CX + 1.5, CZ0 + 5.8, { h: 1.1 });
  furnish(W, F, 'bench', -CX + t + 1.1, CZ0 + 4.1, -CX + t + 1.55, CZ0 + 4.7, { rot: -Math.PI / 2, h: 0.46, seats: 1, px: { col: '#2a2020' } });
  spot(-CX + t + 1.325, CZ0 + 4.4, -Math.PI / 2, 'seat', { seatH: 0.45, tag: 'organ' });
  // candle stands in the nave, flowers either side of the altar, hymn books and a noticeboard under the tower
  for (const x of [-5.6, 5.6]) furnish(W, F, 'lamp', x - 0.18, 2.82, x + 0.18, 3.18, { h: 1.5 });
  for (const x of [-2.6, 2.6]) furnish(W, F, 'plant', x - 0.25, CZ0 + 0.75, x + 0.25, CZ0 + 1.25, { h: 1.0, px: { col: '#c9a646' } });
  furnish(W, F, 'table', -3.0, 6.0, -1.8, 6.8, { h: 0.8, px: { col: OAK, deco: 'books' } });
  furnish(W, F, 'noticeboard', 1.9, 7.9, 3.1, 8.2, { h: 1.7 });

  // ── colliders ──
  addCollider(W, F, -NX, NZ0, -NX + t, NZ1, NH); addCollider(W, F, NX - t, NZ0, NX, NZ1, NH);
  addCollider(W, F, -NX, NZ1 - t, -1.7, NZ1, NH); addCollider(W, F, 1.7, NZ1 - t, NX, NZ1, NH);
  addCollider(W, F, -NX, NZ0, -2.5, NZ0 + t, NH); addCollider(W, F, 2.5, NZ0, NX, NZ0 + t, NH);
  addCollider(W, F, -CX, CZ0, -CX + t, NZ0, CH); addCollider(W, F, CX - t, CZ0, CX, NZ0, CH); addCollider(W, F, -CX, CZ0, CX, CZ0 + t, CH);
  addCollider(W, F, -TX, NZ1, -TX + t, TZ1, TH); addCollider(W, F, TX - t, NZ1, TX, TZ1, TH); addCollider(W, F, -TX, TZ1 - t, -1.3, TZ1, TH); addCollider(W, F, 1.3, TZ1 - t, TX, TZ1, TH);
  W.colliders.push({ ...F.aabb(-1.3, TZ1 - 0.3, 1.3, TZ1), h: 3.2, walkable: true });

  // ── churchyard: wall, lychgate, path, gravestones, yews, benches ──
  const wallBox = (x0, z0, x1, z1) => { addCollider(W, F, x0, z0, x1, z1, 1.15); };
  const zg = hd - 0.4;
  wallBox(-hw + 0.1, zg, -2.4, zg + 0.4); wallBox(2.4, zg, hw - 0.1, zg + 0.4); wallBox(-hw + 0.1, CZ0 - 0.0, -hw + 0.5, zg + 0.4); wallBox(hw - 0.5, CZ0, hw - 0.1, zg + 0.4); wallBox(-hw + 0.5, CZ0, hw - 0.5, CZ0 + 0.4);
  surf(-1.3, TZ1, 1.3, hd - 0.1, SURF.PAVING, '#aaa190', K + 0.007); surf(-hw + 0.5, TZ1 + 0.1, hw - 0.5, zg, SURF.GRAVEL, '#9d9280', K + 0.004);
  const LZ0 = zg - 0.9, LZ1 = zg + 1.7; // lychgate posts
  for (const x of [-2.1, 2.1]) for (const z of [LZ0, LZ1]) addCollider(W, F, x - 0.12, z - 0.12, x + 0.12, z + 0.12, 2.7);
  // gravestones + a few table tombs, deterministic scatter outside the path
  const graves=[];
  let gi = 0;
  for (const [x0, x1, z0, z1, n] of [[-hw + 1.2, -2.0, 12.0, 15.0, 5], [2.0, hw - 1.2, 12.0, 15.0, 5], [-hw + 1.0, -NX - 1.0, -13, 10, 6], [NX + 1.0, hw - 1.0, -13, 10, 6]]) {
    for (let k = 0; k < n; k++) {
      const u = hash2(gi * 3 + 1, 11), v = hash2(gi * 5 + 2, 7); gi++;
      const wide = x1 - x0 > 5; // forecourt strips run along x, side strips along z
      const x = wide ? x0 + (x1 - x0) * ((k + u * 0.8) / n) : x0 + (x1 - x0) * u, z = wide ? z0 + (z1 - z0) * v : z0 + (z1 - z0) * ((k + v * 0.8) / n);
      const scale=0.85 + hash2(gi, 3) * 0.4;
      gravestone(W, F, x, z, scale);
      const q=F.p(x,0,z);
      graves.push({x:q[0],y:K,z:q[2],height:.8*scale});
    }
  }
  for (const [x, z] of [[-7.6, 6.0], [8.6, -3.0]]) addCollider(W, F, x - 0.6, z - 1.0, x + 0.6, z + 1.0, 0.68); // table tombs
  for (const [x, z] of [[-9.6, 14.2], [9.8, 14.4], [-10.2, -3], [10.4, 6]]) addCollider(W, F, x - 0.3, z - 0.3, x + 0.3, z + 0.3, 4); // yews
  for (const [x, z, rot] of [[-5.6, 13.2, 0], [5.6, 13.2, 0]]) { const q = F.p(x, 0, z); W.benchSeats.push({ x: q[0], z: q[2], y: K, rotY: F.rot + rot, seatH: 0.45, width: 1.8 }); addCollider(W, F, x - 0.9, z - 0.25, x + 0.9, z + 0.28, 0.5); }
  W.interiors.church = { spots, bounds: F.aabb(-NX, CZ0, NX, TZ1), floorY: K, center: { x: p.x, z: p.z }, door: { x: p.entrance.x, z: p.entrance.z } };
  W.interiors.church.graves=graves;
  W.interiors.church.footprint = [F.aabb(-NX,NZ0,NX,NZ1), F.aabb(-CX,CZ0,CX,NZ0), F.aabb(-TX,NZ1,TX,TZ1)];
}
