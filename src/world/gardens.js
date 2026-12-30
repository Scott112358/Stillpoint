import { laneGardens } from './lane-gardens.js';
import { nearWalk } from '../core/green.js';
// Giant houseplants establish scale. Save the tall silhouettes for the back of plots,
// with small flower beds by the shop fronts. Leave sight lines to doors and crossings.
export function plantVillage(W) {
  const L = W.L, r = W.rng.fork(428);
  W.gardens = [];
  const paths=[...L.MEWS,...L.greenPaths,...L.FRONTAGES.map(p=>[p.start,...(p.via||[]),p.end])];
  const onWalk=(x,z,reach)=>nearWalk(paths,x,z,reach);
  const doors = [...L.PLACES, ...L.EXTRA_PLACES, ...L.FLATS, ...L.RESIDENCES].map(p => p.entrance).concat(L.PARK_GATES, (L.HOUSING_SITES || []).map(s => s.address.entrance));
  function grow(x, z, kind, seed = r.int(1, 4)) {
    if (x < -191 && z >= -175 && z < 139) return; // West Lane and the wooded bank.
    if (x > 191 && z < 153) return; // East wood and its public trails are managed separately.
    if (L.HOUSING_SITES?.some(({address:p,kind}) => kind==='cottage' ?
      x>188 && x<p.x+6 && Math.abs(z-p.entrance.z)<4 :
      Math.hypot(x-p.entrance.x,z-p.entrance.z)<4)) return;
    // A canopy can project nearly forty metres up-screen from its roots.
    // Keep the meadow planted, with low flowers in front of cottage doors.
    if(kind==='canopy'&&L.HOUSING_SITES?.some(({kind:k,address:p})=>k==='cottage'&&
      Math.abs(p.x-x)<17&&z>=p.entrance.z&&z-p.entrance.z<41))kind='daisies';
    if(kind==='canopy'){
      for(let d=0;d<=34;d+=5)if(onWalk(x,z-d,14)){kind='daisies';break;}
    }
    const tall = kind === 'canopy', rad = tall ? 2.4 : 0.85;
    if(onWalk(x,z,kind==='daisies'?2.7:5)||kind!=='daisies'&&onWalk(x,z-4,5))return;
    if (W.coll.blocked(x, z, rad) || doors.some(d => Math.hypot(d.x - x, d.z - z) < rad + 2)) return;
    if (W.gardens.some(d => Math.hypot(d.x - x, d.z - z) < rad + 1.5)) return;
    W.gardens.push({ x, z, kind, seed });
    if (tall) W.colliders.push({ minX: x - 1, maxX: x + 1, minZ: z - 0.6, maxZ: z + 0.6, h: 3 });
  }
  for (const x of [-77, -54, -24]) grow(x, 102, 'canopy');
  for (const [x, z] of [[-75, 122], [-74, 116], [-68, 97], [-40, 96], [-30, 120], [-76, 108], [-61, 104], [-42, 105], [-68, 146], [-36, 146], [-80, 150], [-116, 120], [-132, 122]]) {
    grow(x, z, 'bells'); grow(x + 3.1, z - 1, 'fern');
  }
  for (const [x, z] of [[-37, -27], [-64, -16], [-20, 12], [52, -28], [70, -21], [146, 24], [48, 96], [-126, 10], [-140, 90]]) grow(x, z, 'canopy');
  for (let x = -224; x <= 224; x += 12) grow(x, -197 + r.int(-3, 3), 'canopy');
  for (const side of [-1, 1]) for (let z = -174; z < 138; z += 12) {
    grow(side * r.int(201, 210), z, 'canopy');
    grow(side * r.int(194, 198), z + 6, 'bells');
    grow(side * r.int(215, 225), z + 5, 'canopy');
  }
  for (const x of [-166, -105, -87, -22, 14, 46, 81, 105, 144, 193]) {
    grow(x, 159, 'canopy'); grow(x - 6, 161, 'bells');
  }
  // Damson trees and drifts of wildflowers along the footpaths. Keep the middle open.
  for (const path of L.FOOTPATHS) {
    for (let s = path.start + 13; s < path.end - 10; s += r.int(4, 7)) {
      const offset = L.centre(path, s) - path.fixed;
      const side = offset > 0 ? -1 : 1;
      const {x, z} = L.point(path, s, side * r.range(4.8, 6.3));
      if (doors.some(d => Math.abs(d[path.axis] - s) < 3 && Math.abs((path.axis === 'x' ? d.z : d.x) - path.fixed) <= 11)) continue;
      if (r.chance(0.32) && doors.every(d => Math.hypot(d.x - x, d.z - z) > 6)) {
        const s=r.range(.7,1.05);
        if(!onWalk(x,z,3)&&!onWalk(x,z-3,3))W.trees.push({x,z,y:L.KERB_H,s,kind:2});
      }
      else grow(x, z, (side > 0 && path.axis === 'x') || r.chance(0.48) ? 'daisies' : r.chance(0.5) ? 'bells' : 'fern');
      const p = L.point(path, s + 1, -side * 4);
      if (Math.abs(offset) < 4) grow(p.x, p.z, 'daisies');
    }
  }
  // Only plant open turf. Furniture, terraces and the park paths are reserved by their own builders.
  for (let j = 0; j < L.NZ; j++) for (let i = 0; i < L.NX; i++) {
    if (!['residential', 'green'].includes(L.blockType(i, j))) continue;
    const b = L.buildRect(i, j);
    for (let a = 0; a < 12; a++) {
      const x = r.range(b.x0 + 4, b.x1 - 4), z = r.range(b.z0 + 5, b.z1 - 3);
      if (W.reserved.some(p => x > p.minX - 1 && x < p.maxX + 1 && z > p.minZ - 1 && z < p.maxZ + 4)) continue;
      grow(x, z, r.chance(0.65) ? 'fern' : 'bells');
    }
  }
  furnishBackGardens(W,onWalk);
  laneGardens(W);
}

function furnishBackGardens(W,onWalk) {
  W.patios = [];
  const kinds = ['line', 'table', 'bed', 'table', 'line', 'bed'];
  for (const [i, home] of W.L.RESIDENCES.entries()) {
    const sign = home.side === 'N' ? 1 : -1;
    const seed = (i * 5 + home.block[0] + home.block[1]) % 6;
    // Rear extensions vary. Try a few sites inside this plot, clear of doors, paths and trees.
    for (const [u, v] of [[-3, 15], [3, 16], [0, 19], [-3, 20], [3, 21]]) {
      const x = home.x + u, z = home.z + sign * v;
      if (W.coll.blocked(x, z, 2.7) || onWalk(x,z,4)) continue;
      if (W.reserved.some(p => x > p.minX - 3 && x < p.maxX + 3 && z > p.minZ - 3 && z < p.maxZ + 3)) continue;
      const close = p => Math.abs(x - p.x) < 4 && Math.abs(z - p.z) < 3;
      if (W.gardens.some(close) || W.trees.some(close) || W.patios.some(close)) continue;
      const kind = kinds[i % kinds.length];
      W.patios.push({ x, z, kind, seed, home:home.id });
      if (kind === 'line') {
        for (const post of [x - 1.85, x + 1.85]) W.colliders.push({ minX: post - 0.08, maxX: post + 0.08, minZ: z - 0.08, maxZ: z + 0.08, h: 1.95 });
      } else {
        W.colliders.push({ minX: x - 1.8, maxX: x + 1.8, minZ: z - (kind === 'table' ? 1 : 0.68), maxZ: z, h: kind === 'table' ? 0.8 : 0.45 });
      }
      break;
    }
  }
}
