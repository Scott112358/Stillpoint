// Block interiors: car parks with painted bays, hotel gardens, the Winter
// Gardens glasshouse behind the pier approach, downtown plazas, trees.
import { SURF } from './materials.js';
import { Frame } from './mesher.js';
import { GROUND_COL } from './ground.js';
import { pathStrip } from './outdoor.js';
import { addCollider } from './buildings.js';

// Inner free rect of a block: buildRect shrunk by the depth of the perimeter rows.
function inner(L, i, j, d) { const b = L.buildRect(i, j); return { x0: b.x0 + d, x1: b.x1 - d, z0: b.z0 + d, z1: b.z1 - d }; }
function freeOf(W, r) { return !W.colliders.some((c) => c.maxX > r.x0 && c.minX < r.x1 && c.maxZ > r.z0 && c.minZ < r.z1); }

function carPark(W, key, r, y) {
  (W.surfaces[key] ||= []).push({ ...r, y, surf: SURF.ASPHALT, color: '#55565a' });
  W.dm.setColor('#e8e6df');
  for (const [z0, dir] of [[r.z0 + 0.5, 1], [r.z1 - 0.5, -1]]) for (let x = r.x0 + 1; x < r.x1 - 2.4; x += 2.5) W.dm.rectXZ(x, Math.min(z0, z0 + dir * 4.8), x + 0.1, Math.max(z0, z0 + dir * 4.8), y + 0.012);
  W.parking.push({ ...r, y });
}

export function buildYards(W) {
  const L = W.L, K = L.KERB_H, rng = W.rng.fork(67);
  for (let j = 0; j < L.NZ; j++) for (let i = 0; i < L.NX; i++) {
    const t = L.blockType(i, j), key = `${i},${j}`;
    if (t === 'highstreet' || t === 'pubrow' || t === 'commercial') {
      const r = inner(L, i, j, t === 'commercial' ? 17 : 14);
      if (r.x1 - r.x0 < 12 || r.z1 - r.z0 < 12) continue;
      const cp = { x0: r.x0 + 2, x1: r.x1 - 2, z0: r.z0 + 2, z1: r.z1 - 2 };
      if (freeOf(W, cp)) carPark(W, key, cp, K);
      for (const [x, z] of [[r.x0 + 1, r.z0 + 1], [r.x1 - 1, r.z1 - 1], [r.x0 + 1, r.z1 - 1], [r.x1 - 1, r.z0 + 1]]) if (!W.coll?.blocked?.(x, z, 1)) W.trees.push({ x, z, y: K, s: 0.9, kind: rng.chance(0.3) ? 1 : 0 });
    } else if (t === 'waterfront') {
      const r = inner(L, i, j, 14);
      // hotel gardens: lawns, a gravel path, trees and a couple of benches
      const zc = (r.z0 + r.z1) / 2;
      pathStrip(W, [[r.x0 + 2, zc], [r.x1 - 2, zc]], 2.4, K + 0.006, '#cbb995');
      for (let x = r.x0 + 5; x < r.x1 - 3; x += 9) { W.trees.push({ x, z: zc - 6 - rng() * 4, y: K, s: 0.8 + rng() * 0.4, kind: rng.chance(0.25) ? 4 : rng.chance(0.3) ? 1 : 0 }); W.trees.push({ x: x + 4, z: zc + 6 + rng() * 4, y: K, s: 0.8 + rng() * 0.4, kind: rng.chance(0.25) ? 4 : 0 }); }
      W.benchSpots.push({ x: (r.x0 + r.x1) / 2, z: zc - 1.8, rot: 0 }, { x: (r.x0 + r.x1) / 2 + 10, z: zc + 1.8, rot: Math.PI });
    } else if (t === 'downtown' || t === 'library' || t === 'police') {
      const r = inner(L, i, j, t === 'downtown' ? 23 : 17);
      if (r.x1 - r.x0 < 10 || r.z1 - r.z0 < 10) continue;
      (W.surfaces[key] ||= []).push({ ...r, y: K, surf: t === 'police' ? SURF.ASPHALT : SURF.PAVING, color: t === 'police' ? '#55565a' : GROUND_COL.paving });
      if (t !== 'police') for (let x = r.x0 + 4; x < r.x1 - 2; x += 8) for (let z = r.z0 + 4; z < r.z1 - 2; z += 8) if (!W.coll?.blocked?.(x, z, 1.2)) { const rr = W.reserved.find((q) => x > q.minX - 0.5 && x < q.maxX + 0.5 && z > q.minZ - 0.5 && z < q.maxZ + 0.5); let tx = x, tz = z; if (rr) { const d = [x - rr.minX, rr.maxX - x, z - rr.minZ, rr.maxZ - z], k = d.indexOf(Math.min(...d)); if (k === 0) tx = rr.minX - 1.8; else if (k === 1) tx = rr.maxX + 1.8; else if (k === 2) tz = rr.minZ - 1.8; else tz = rr.maxZ + 1.8; } W.trees.push({ x: tx, z: tz, y: K, s: 0.9, kind: 2, planter: true }); } // round 4: planters that fell inside a reserved building (the library) move just outside it
      else carPark(W, key, { x0: r.x0 + 1, x1: r.x1 - 1, z0: r.z0 + 1, z1: r.z1 - 1 }, K);
    } else if (t === 'hospital') {
      const b = L.buildRect(i, j); const cp = { x0: b.x0 + 2, x1: b.x0 + 24, z0: b.z0 + 2, z1: b.z0 + 40 };
      if (freeOf(W, cp)) carPark(W, key, cp, K);
    } else if (t === 'station') {
      const b = L.buildRect(i, j); const p = L.PLACES.find((q) => q.id === 'station');
      const z0 = W.stationRooms[0].entrance.z + 2.2, z1 = p.z - p.d / 2 - 2;
      for (const cp of [{ x0: b.x0 + 2, x1: p.x - 5, z0, z1 }, { x0: p.x + 5, x1: b.x1 - 2, z0, z1 }])
        if (cp.x1 - cp.x0 > 8 && cp.z1 - cp.z0 > 8 && freeOf(W, cp)) carPark(W, key, cp, K);
    } else if (t === 'pier') winterGardens(W, i, j, rng);
  }
}

function winterGardens(W, i, j, rng) {
  const L = W.L, K = L.KERB_H, b = L.buildRect(i, j), cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2 + 6;
  // glasshouse (barrel vault and a central dome)
  const F = new Frame(cx, cz, 0, K); const hw = 16, hd = 7, h = 5;
  // palms and ferns inside
  for (let k = 0; k < 7; k++) W.trees.push({ x: cx - 12 + k * 4, z: cz + (k % 2 ? 2 : -2), y: K + 0.6, s: 0.8 + rng() * 0.3, kind: k % 2 ? 4 : 1 });
  addCollider(W, F, -hw, -hd, hw, hd, h + 9);
  // formal gardens around it: cross paths, flower beds, clipped hedges
  const y = K + 0.006, g = '#cbb995';
  pathStrip(W, [[b.x0, cz], [cx - hw - 1, cz]], 3, y, g); pathStrip(W, [[cx + hw + 1, cz], [b.x1, cz]], 3, y, g);
  pathStrip(W, [[cx, cz + hd + 1], [cx, b.z1]], 3, y, g); pathStrip(W, [[cx, b.z0 + 12], [cx, cz - hd - 1]], 3, y, g);
  pathStrip(W, [[b.x0 + 4, cz + hd + 3], [b.x1 - 4, cz + hd + 3]], 2.2, y, g);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x0 = cx + sx * (hw + 3), z0 = cz + sz * (hd + 6); W.hedges?.push({ minX: Math.min(x0, x0 + sx * 10), minZ: Math.min(z0, z0 + sz * 6), maxX: Math.max(x0, x0 + sx * 10), maxZ: Math.max(z0, z0 + sz * 6), y: K }); }
  for (const [x, z] of [[b.x0 + 6, b.z1 - 6], [b.x1 - 6, b.z1 - 6], [b.x0 + 6, b.z0 + 16], [b.x1 - 6, b.z0 + 16]]) W.trees.push({ x, z, y: K, s: 1.1, kind: 4 });
  W.benchSpots.push({ x: cx - 6, z: cz + hd + 4.6, rot: Math.PI }, { x: cx + 6, z: cz + hd + 4.6, rot: Math.PI });
}
