// Same plan as the pixel painter. Layout partitions become colliders with real gaps.
import { shell, placeFrame } from './places.js';
import { furnish } from './furniture.js';
import { addCollider } from './buildings.js';
import { publicRoom } from '../core/public-rooms.js';
import { SURF } from './materials.js';
import { hospitalAisles, hospitalStations } from '../core/hospital-plan.js';

export function fitPublic(W, p) {
  const { F, lw, ld } = placeFrame(W.L, p);
  const inset = p.id === 'firestation' ? 7 : 0;
  const site = inset ? { ...p, z: p.z + inset / 2, d: p.d - inset } : p;
  shell(W, site, { doorW: 3, floor: SURF.CONCRETE, floorCol: '#c0c6c6',
    rear:p.id==='hospital'?hospitalAisles:p.id==='station'?[0]:[] });
  const room = W.interiors[p.id];
  if (p.id === 'hospital') room.till = { ...hospitalStations.reception, y: 1 };
  room.beds = [];
  room.cells = [];
  const spot = (x, z, rot, kind, tag) => {
    const [wx, y, wz] = F.p(x, 0, z);
    room.spots.push({ x: wx, y, z: wz, rotY: F.rot + rot, kind, tag });
  };
  const I = {
    hw: lw / 2, hd: ld / 2, style: {}, floor() {}, wall() {}, rug() {},
    at(kind, x, z, w, d, px) {
      const rec = furnish(W, F, kind, x - w / 2, z - d / 2, x + w / 2, z + d / 2,
        { place: p.id, rot: px.rot, h: px.h, px });
      if (!rec) return;
      if(p.id==='signals'&&kind==='grille'&&rec.collider){
        room.staffGate={x:rec.x+px.gateX,z:rec.z,barrier:rec.collider};
      }
      if (kind === 'clinic') {
        const tag='visit:'+room.beds.length;
        room.beds.push({ x: rec.x, z: rec.z, y: rec.y + rec.h, place: p.id });
        for(const side of [-1,1])spot(x+side*0.63,z+1.61,Math.PI+side*0.38,'stand',tag);
      }
      for (const seat of rec.seats) room.spots.push({ ...seat, kind: 'seat', tag: px.tag });
    },
    part(x0, z0, x1, z1, gaps = []) {
      if (!gaps.length) { addCollider(W, F, x0, z0, x1, z1, 2.4); return; }
      const [a, b, c, d] = gaps[0];
      if (x1 - x0 > z1 - z0) {
        addCollider(W, F, x0, z0, a, z1, 2.4); addCollider(W, F, c, z0, x1, z1, 2.4);
      } else {
        addCollider(W, F, x0, z0, x1, b, 2.4); addCollider(W, F, x0, d, x1, z1, 2.4);
      }
    },
    work(x, z, rot, tag) { spot(x, z, rot, 'counter', tag); },
    cell(x, z) {
      const [wx, y, wz] = F.p(x, 0, z);
      room.cells.push({ x: wx, y, z: wz });
    },
  };
  publicRoom(p.id, I);
}
