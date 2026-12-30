// Flat 3, Alma Terrace: the player's two-up two-down terraced house, flanked by two (solid) neighbours.
// A hallway with a straight staircase, living room + kitchen downstairs, bedroom + bathroom upstairs.
// Collision is height-aware (house.collide) and the floor height is continuous on the stairs; the pixel
// view paints the rooms (art/interiors-home.js) from the same plan (houseplan.js).
import { SURF } from './materials.js';
import { chimney, addCollider } from './buildings.js';
import { placeFrame } from './places.js';
import { furnishHouse } from './housefurn.js';
import { HS, stairH, homePartitions, homeRoom } from './houseplan.js';

const { T, X0, X1, ZF, ZB, G1, C0, C1, EAVE, RISE, HX, SZ0, SZ1, LZ, DX0, DX1 } = HS;
const xi0 = X0 + T, xi1 = X1 - T, zf = ZF - T, zb = ZB + T;

export function buildHouse(W, p) {
  const L = W.L, K = L.KERB_H; const { F } = placeFrame(L, p);
  const Wh = Object.assign(Object.create(W), { furnHouse: true }); // furniture records here keep no 2D collider (house collide is height-aware)
  const cols = []; // height-aware colliders {minX,maxX,minZ,maxZ,y0,y1}
  const C = (x0, z0, x1, z1, y0, y1) => { const a = F.aabb(x0, z0, x1, z1); a.y0 = K + y0; a.y1 = K + y1; cols.push(a); return a; };
  const ALL = [-1, 20], GR = [-1, C0], UP = [G1 - 0.25, C1];
  const H = { F, Wh, cols, C, ALL, GR, UP, K, p, spots: [], homeSpots: {} };
  W.house = H;
  W.reserved.push(F.aabb(HS.NX0, -7, HS.NX1, ZF));
  // camera-only box over the whole terrace (walkable: collide() ignores it)
  const box = F.aabb(HS.NX0, -7, HS.NX1, ZF); box.h = EAVE + RISE; box.walkable = true; W.colliders.push(box);
  // outer walls (front door gap DX0..DX1 on the ground floor)
  C(X0, zf, DX0, ZF, ...ALL); C(DX1, zf, X1, ZF, ...ALL); C(DX0, zf, DX1, ZF, G1 - 0.25, 20);
  C(X0, ZB, X1, zb, ...ALL); C(X0, ZB, xi0, ZF, ...ALL); C(xi1, ZB, X1, ZF, ...ALL);
  floors(H, W);
  H.C(HX, SZ1 - 0.08, xi1, SZ1 + 0.02, -1, C0 - 0.2); // under-stairs cupboard face (kitchen side)
  partitions(H);
  neighbours(W, F);
  furnishHouse(H);

  // interiors entry (spots for anything that wants them) + door
  const d = F.p((DX0 + DX1) / 2, 0, ZF + 1.2);
  W.interiors[p.id] = { spots: H.spots, bounds: F.aabb(xi0, zb, xi1, zf), floorY: K, upperY: K + G1, center: { x: F.p(0, 0, 1)[0], z: F.p(0, 0, 1)[2] }, door: { x: d[0], z: d[2] }, floors: 2 };
  H.inner = F.aabb(xi0, zb, xi1, zf + 0.1);
  H.lot = F.aabb(HS.NX0 - 0.5, -7.5, HS.NX1 + 0.5, ZF + 0.6);
  H.local = (x, z) => F.toLocal(x, z);
  // ── floor height (continuous on the stairs) ──
  H.ground = (x, z, y) => {
    const [lx, lz] = F.toLocal(x, z);
    if (lx < xi0 || lx > xi1 || lz < zb || lz > zf) return undefined;
    const ly = y == null ? 0 : y - K;
    if (lx > HX - 0.06 && lz > SZ1 && lz < SZ0) { const h = stairH(lz); return K + (ly > h - 0.65 ? h : 0); }
    return K + (ly > G1 - 0.9 ? G1 : 0);
  };
  H.level = (y) => (y - K > 1.6 ? 1 : 0);
  H.roomAt = (point) => {
    const [x,z]=F.toLocal(point.x,point.z);
    if (x<xi0 || x>xi1 || z<zb || z>zf) return null;
    return homeRoom(x,z,H.level(point.y));
  };
  // ── height-aware collision ──
  const L0 = H.lot;
  H.collide = (x, z, r, y) => {
    if (x < L0.minX - r || x > L0.maxX + r || z < L0.minZ - r || z > L0.maxZ + r) return null;
    const yy = y == null ? K : y; let moved = false;
    for (let pass = 0; pass < 3; pass++) {
      let any = false;
      for (const c of cols) {
        if (yy + 1.5 < c.y0 || yy + 0.3 > c.y1) continue;
        if (x <= c.minX - r || x >= c.maxX + r || z <= c.minZ - r || z >= c.maxZ + r) continue;
        const px = Math.max(c.minX, Math.min(x, c.maxX)), pz = Math.max(c.minZ, Math.min(z, c.maxZ));
        const dx = x - px, dz = z - pz, d2 = dx * dx + dz * dz;
        if (d2 > 1e-8) { if (d2 >= r * r) continue; const dd = Math.sqrt(d2); x = px + dx / dd * r; z = pz + dz / dd * r; }
        else { const dl = x - c.minX, dr = c.maxX - x, dt = z - c.minZ, db = c.maxZ - z, m = Math.min(dl, dr, dt, db); if (m === dl) x = c.minX - r; else if (m === dr) x = c.maxX + r; else if (m === dt) z = c.minZ - r; else z = c.maxZ + r; }
        any = moved = true;
      }
      if (!any) break;
    }
    return moved ? { x, z } : null;
  };
  H.blocked = (x, z, r = 0) => cols.some((c) => c.y0 < K + 1 && x > c.minX - r && x < c.maxX + r && z > c.minZ - r && z < c.maxZ + r);
  return H;
}

function floors(H, W) {
  const { F } = H; const K = H.K;
  const key = `${H.p.block[0]},${H.p.block[1]}`;
  const surf = (x0, z0, x1, z1, s, c) => { const a = F.aabb(x0, z0, x1, z1); (W.surfaces[key] ||= []).push({ x0: a.minX, z0: a.minZ, x1: a.maxX, z1: a.maxZ, y: K + 0.005, surf: s, color: c }); };
  surf(xi0, LZ, HX, zf, SURF.WOODFLOOR, '#9a6e48'); surf(HX, SZ1, xi1, zf, SURF.WOODFLOOR, '#a87d55');
  surf(xi0, zb, HX, LZ, SURF.TILEFLOOR, '#cdbfa8'); surf(HX, zb, xi1, SZ1, SURF.TILEFLOOR, '#cdbfa8');
  surf(X0, -7, X1, ZB, SURF.SETTS, '#8f8b86'); surf(HS.NX0, -7, X0, ZB, SURF.SETTS, '#8f8b86'); surf(X1, -7, HS.NX1, ZB, SURF.SETTS, '#8f8b86');
}
function partitions(H) {
  const { C, GR, UP } = H;
  for (const heights of [GR,UP]) {
    for (const {rect,gap,horizontal} of homePartitions(heights===UP)) {
      const [x0,z0,x1,z1]=rect;
      if (!gap) C(...rect,...heights);
      else if (horizontal) {
        C(x0,z0,gap[0],z1,...heights);
        C(gap[2],z0,x1,z1,...heights);
      } else {
        C(x0,z0,x1,gap[1],...heights);
        C(x0,gap[3],x1,z1,...heights);
      }
    }
  }
}
// Two neighbouring terraced houses (solid) and the back-yard walls.
function neighbours(W, F) {
  const H = W.house;
  for (const [xa, xb, doorX] of [[HS.NX0, X0, X0 - 0.85], [X1, HS.NX1, X1 + 0.85]]) {
    const bx = xa === HS.NX0 ? (xa + doorX - 0.6) / 2 : (doorX + 0.6 + xb) / 2;
    addCollider(W, F, xa, ZB, xb, ZF, EAVE + RISE); // in the town list (2D collision)
    H.C(bx - 1.2, ZF, bx + 1.2, ZF + 0.62, -1, 3); // their bay windows
  }
  chimney(W, F, X0, (ZF + ZB) / 2, EAVE + RISE - 0.9, 1.6); chimney(W, F, X1, (ZF + ZB) / 2, EAVE + RISE - 0.9, 1.6);
  // back yards: wall along the back, dividers
  H.C(HS.NX0, -7, HS.NX1, -6.75, -1, 20); for (const x of [X0, X1]) H.C(x - 0.12, -6.75, x + 0.12, ZB, -1, 20);
}
