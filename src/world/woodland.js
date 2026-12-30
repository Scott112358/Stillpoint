import { parcels, wooded } from '../core/woodland.js';
import { tramSigns } from '../core/rail-line.js';

// Keep the spatial index stable. The very next collision query after a cut,
// regrowth, handover or reload reads the current land record.
export function buildWoodland(W) {
  for (const {x,z,span} of tramSigns) for (const post of [x-span/2,x+span/2]) {
    W.colliders.push({minX:post-.12,maxX:post+.12,minZ:z-.12,maxZ:z+.12,h:2});
  }
  for (const p of parcels) {
    for (const {x,z,index,size} of p.trees) {
      const r = 0.25*size;
      W.colliders.push({
        minX:x-r,maxX:x+r,minZ:z-r,maxZ:z+r,h:4,woodland:p.id,
        get walkable() {
          const land=W.ctx.town?.land?.get(p.id);
          return !wooded(land) || !!land?.cuts?.[index];
        },
      });
    }
  }
}
