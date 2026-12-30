// Set dressing outside the shops: colliders for the chalk A-boards (W.aBoards, painted by the pixel
// view) and the café / pub tables with their bistro chairs (furniture seats).
import { Frame } from './mesher.js';
import { furnish } from './furniture.js';

export function buildDressing(W) {
  const L = W.L, K = L.KERB_H;
  // chalk A-boards outside some shops
  for (const a of W.aBoards || []) { const z = 1.25, x = a.x; const q = a.F.aabb(x - 0.36, z - 0.25, x + 0.36, z + 0.1); q.h = 1; W.colliders.push(q); }
  // café tables with parasols (Kettle & Crumb, the pub)
  const tables = [];
  // The two tables at Kettle & Crumb already have their seats and colliders in places.js.
  const pub = L.place('pub'); if (pub) for (const dz of [-6, 6]) tables.push([pub.x + pub.w / 2 + 2.6, pub.z + dz, 0]); // chairs east/west, as the pixel cafe_table prop draws them
  for (const [x, z, rot] of tables) {
    const F = new Frame(x, z, rot, K);
    for (const s of [-1, 1]) furnish(W, F, 'chair', s * 0.62 - 0.2, -0.2, s * 0.62 + 0.2, 0.2, { rot: -s * Math.PI / 2, solid: false, px: { prop: 'cafe_table' } }); // bistro chairs either side (the pixel view draws them with the cafe_table prop)
    const c = F.aabb(-0.45, -0.45, 0.45, 0.45); c.h = 0.8; W.colliders.push(c);
  }
}
