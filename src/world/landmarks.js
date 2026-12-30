// Named landmarks: Town Hall & clock tower (enterable: its interior is townhall.js), Merrowby Central + platforms + rail, police
// station, St Agnes Hospital, Calder & Finch tower, Nell's flat: colliders, surfaces, heights, platform
// and rail plans (W.rail, W.sleepers), Clock Square. (The gym and vets are enterable: see places2.js.)
import * as THREE from 'three';
import { SURF } from './materials.js';
import { Frame } from './mesher.js';
import { chimney, addCollider } from './buildings.js';
import { placeFrame } from './places.js';
import { furnish } from './furniture.js';
import { GROUND_COL } from './ground.js';
import { townHallInterior } from './townhall.js';
import { fitPublic } from './fit-public.js';
import { annexes } from './annexes.js';
import { hospitalWings } from '../core/hospital-plan.js';

const P = (L, id) => L.PLACES.find((p) => p.id === id);
function reserve(W, F, hw, hd) { W.reserved.push(F.aabb(-hw, -hd, hw, hd)); }

export function buildLandmarks(W) {
  W.annexes = annexes(W.ctx);
  const L = W.L;
  townHall(W, P(L, 'townhall'));
  station(W, P(L, 'station'));
  police(W, P(L, 'police'));
  hospital(W, P(L, 'hospital'));
  office(W, P(L, 'office'));
  nell(W, P(L, 'nell_home'));
}

// ── Town Hall: columned hall (interior in townhall.js), clock tower ────
function townHall(W, p) {
  const L = W.L; const { F, lw, ld } = placeFrame(L, p); const hw = lw / 2, hd = ld / 2;
  reserve(W, F, hw, hd);
  const g = 5.2, H = p.h;
  // arcade columns, now pilasters inside the walls (townhall.js): the middle one on the front makes way for the
  // front door, flanked by a pair of door columns
  const nx = 6, nz = 5; const col = (x, z) => furnish(W, F, 'column', x - 0.5, z - 0.5, x + 0.5, z + 0.5, { h: g, place: 'townhall', px: { col: '#e6dcc6', h: 2.6 } });
  for (let i = 0; i <= nx; i++) for (let k = 0; k <= nz; k++) {
    if (i > 0 && i < nx && k > 0 && k < nz) continue;
    const x = -hw + 0.6 + (i * (lw - 1.2)) / nx, z = -hd + 0.6 + (k * (ld - 1.2)) / nz;
    if (k === nz && Math.abs(x) < 0.5) { col(-2.2, z); col(2.2, z); continue; }
    col(x, z);
  }
  // tower: rises from the hall centre (solid core at ground = stair), clock faces near the top
  const T1 = H + 17, clockY = T1 + 3.2;
  furnish(W, F, 'core', -2.4, -2.4, 2.4, 2.4, { h: T1 + 12, place: 'townhall', px: { col: '#d2c4a8', h: 2.6, door: true } });
  W.landmarks.clocktower = { x: p.x, z: p.z, y: clockY, door: F.p(0, 0, 2.6) };
  townHallInterior(W, p, F, hw, hd, g); // walls, rooms, furniture, spots: W.interiors.townhall
  // Clock Square: setts over the civic block, a fountain and a war memorial
  const b = L.buildRect(...p.block); W.blockSurf[p.block.join(',')] = { surf: SURF.SETTS, color: GROUND_COL.setts };
  const Q = new Frame(b.x1 - 16, (b.z0 + b.z1) / 2, 0, L.KERB_H);
  W.water.push({ kind: 'disc', x: Q.x, z: Q.z, r: 3.9, y: L.KERB_H + 0.62 });
  W.colliders.push({ ...Q.aabb(-4.3, -4.3, 4.3, 4.3), h: 0.7 });
  const M = new Frame(b.x1 - 16, b.z0 + 9, 0, L.KERB_H);
  addCollider(W, M, -2, -2, 2, 2, 6.5);
  W.landmarks.memorial={x:M.x,z:M.z,y:L.KERB_H};
  for (const dz of [-8,8]) for (const dx of [-7,7]) {
    W.benchSpots.push({x:Q.x+dx, z:Q.z+dz, rot:Math.atan2(-dx,-dz), radial:true});
  }
  for (const [x, z] of [[b.x1 - 4, b.z0 + 4], [b.x1 - 4, b.z1 - 4], [b.x1 - 28, b.z0 + 4], [b.x1 - 28, b.z1 - 4]]) W.trees.push({ x, z, y: L.KERB_H, s: 1.0, kind: 2, planter: true });
}

// ── Station building + platforms + the line ────────────────────────────────
function station(W, p) {
  const L = W.L; const { F, lw, ld } = placeFrame(L, p); const hw = lw / 2, hd = ld / 2; reserve(W, F, hw, hd);
  for (const x of [-hw + 3, -12, 12, hw - 3]) chimney(W, F, x, 0, 12.2, 1.8);
  // glass canopy posts
  for (let x = -12; x <= 12; x += 4) addCollider(W, F, x - 0.15, hd + 5.15, x + 0.15, hd + 5.55, 4.2);
  fitPublic(W, p);
  // taxi rank & car park in the block, walkway north to the platforms
  const b = L.buildRect(...p.block);
  (W.surfaces[p.block.join(',')] ||= []).push({ x0: p.x - 3, z0: b.z0, x1: p.x + 3, z1: p.z - hd, surf: SURF.PAVING, color: GROUND_COL.paving });
  // forecourt and platforms north of the road
  const RZ = L.RAIL_Z, ringZ = L.ZS[0] - L.ROAD_W / 2 - L.SIDEWALK_W;
  const fc = { x0: p.x - 14, x1: p.x + 14, z0: RZ + 9, z1: ringZ };
  (W.surfaces.land ||= []).push({ ...fc, y: L.KERB_H, surf: SURF.PAVING, color: GROUND_COL.paving }); (W.holes.land ||= []).push(fc);
  const platY = 0.95;
  const plats = [{ x0: p.x - 70, x1: p.x + 60, z0: RZ + 1.9, z1: RZ + 9 }, { x0: p.x - 70, x1: p.x + 60, z0: RZ - 4.5 - 9, z1: RZ - 4.5 - 1.9 }];
  W.heights.push({ x0: fc.x0, x1: fc.x1, z0: fc.z0, z1: fc.z0 + 6, y: (x, z) => L.KERB_H + (platY - L.KERB_H) * THREE.MathUtils.clamp((fc.z0 + 6 - z) / 6, 0, 1) });
  for (const pl of plats) {
    W.heights.push({ ...pl, y: platY });
    W.gm.setColor(GROUND_COL.paving).setExtra('surf', SURF.PAVING); W.gm.aabb(pl.x0, 0, pl.z0, pl.x1, platY, pl.z1, 'tnsew');
    const edgeZ = pl.z0 > RZ ? pl.z0 : pl.z1; W.dm.setColor('#e6c34a'); W.dm.rectXZ(pl.x0, edgeZ + (pl.z0 > RZ ? 0.3 : -0.9), pl.x1, edgeZ + (pl.z0 > RZ ? 0.9 : -0.3), platY + 0.012);
    const zc = (pl.z0 + pl.z1) / 2;
    for (let x = pl.x0 + 8; x < pl.x1 - 6; x += 9) W.colliders.push({ minX: x - 0.2, maxX: x + 0.2, minZ: zc - 0.2, maxZ: zc + 0.2, h: 4 }); // canopy posts
    for (let x = pl.x0 + 12; x < pl.x1 - 6; x += 18) W.benchSpots.push({ x, z: zc + (pl.z0 > RZ ? 1.5 : -1.5), rot: pl.z0 > RZ ? Math.PI : 0, y: platY });
    // platform edge collider (keeps people off the track)
    const ez = pl.z0 > RZ ? pl.z0 : pl.z1; W.colliders.push({ minX: pl.x0, maxX: pl.x1, minZ: ez - 0.1, maxZ: ez + 0.1, h: 1.0, edge: true });
  }
  // the line: ballast, sleepers and rails; tunnel portals at each end
  const X0 = L.BOUNDS.x0, X1 = L.BOUNDS.x1;
  const bal = { x0: X0, x1: X1, z0: RZ - 4.5 - 2.6, z1: RZ + 2.6 };
  (W.surfaces.land ||= []).push({ ...bal, y: 0.25, surf: SURF.GRAVEL, color: '#8f8578' }); (W.holes.land ||= []).push(bal);
  W.gm.setColor('#8f8578').setExtra('surf', SURF.GRAVEL); W.gm.quadFacing([X0, 0, bal.z1 + 0.6], [X1, 0, bal.z1 + 0.6], [X1, 0.25, bal.z1], [X0, 0.25, bal.z1], [0, 1, 0.3]); W.gm.quadFacing([X1, 0, bal.z0 - 0.6], [X0, 0, bal.z0 - 0.6], [X0, 0.25, bal.z0], [X1, 0.25, bal.z0], [0, 1, -0.3]);
  for (const tz of [RZ, RZ - 4.5]) {
    for (let x = X0; x < X1; x += 0.75) W.sleepers.push({ x, z: tz });
  }
  W.rail = { z: RZ, z2: RZ - 4.5, x0: X0, x1: X1, topY: 0.48, platformY: platY, platforms: plats };
  for (const [x, dir] of [[X0, 1], [X1, -1]]) {
    const C = new Frame(x, RZ - 2.25, dir > 0 ? Math.PI / 2 : -Math.PI / 2, 0);
    W.gm.setColor(GROUND_COL.field).setExtra('surf', SURF.GRASS); W.gm.geo(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), C.matrix(0, 0, -16, 0, 26, 11, 20));
  }
}

function police(W, p) {
  const L = W.L; const { F, lw, ld } = placeFrame(L, p); const hw = lw / 2, hd = ld / 2; reserve(W, F, hw, hd);
  fitPublic(W, p); for (const x of [-2.9, 2.9]) addCollider(W, F, x - 0.3, hd + 1.6, x + 0.3, hd + 2.2, 4.2);
}

function hospital(W, p) {
  const L = W.L; const { F, lw, ld } = placeFrame(L, p); const hw = lw / 2, hd = ld / 2; reserve(W, F, hw, hd);
  // helipad
  W.dm.setColor('#3a3d42'); { const q = F.p(0, p.h + 0.02, 0); W.dm.rectXZ(q[0] - 8, q[2] - 8, q[0] + 8, q[2] + 8, p.h + L.KERB_H + 0.02); W.dm.setColor('#eceae4'); W.dm.rectXZ(q[0] - 2.5, q[2] - 3, q[0] - 1.5, q[2] + 3, p.h + L.KERB_H + 0.03); W.dm.rectXZ(q[0] + 1.5, q[2] - 3, q[0] + 2.5, q[2] + 3, p.h + L.KERB_H + 0.03); W.dm.rectXZ(q[0] - 1.5, q[2] - 0.5, q[0] + 1.5, q[2] + 0.5, p.h + L.KERB_H + 0.03); }
  // The painted A&E canopy projects 26 px (1.625 m). Its two posts sit
  // just inside its ends, on the forecourt rather than in the traffic lane.
  for (const x of [9.375, 22.625]) addCollider(W, F, x - 0.2, hd + 1.425, x + 0.2, hd + 1.825, 4);
  fitPublic(W, p);
  // The north wings are internal rooms with solid external walls.
  W.hospitalWings=hospitalWings.map(q=>({...q,type:'civic',side:'S',facing:0,
    entrance:{x:q.x,z:q.z+q.d/2},block:p.block}));
  for(const wing of W.hospitalWings){
    fitPublic(W,wing);
    const room=W.interiors[wing.id];
    room.internal=true;
    room.bounds.maxZ+=.1;
  }
  W.interiors.hospital.bounds.minZ-=.3;
  W.reserved.push(F.aabb(-hw, -hd - 26, hw, hd));
}

function office(W, p) {
  fitPublic(W, p);
}

function nell(W, p) {
  const L = W.L; const { F, lw, ld } = placeFrame(L, p); const hw = lw / 2, hd = ld / 2; reserve(W, F, hw, hd);
  const H = p.h;
  chimney(W, F, -hw + 0.7, (hd - hd + 1.5) / 2, H + 2.1, 1.6);
  addCollider(W, F, -hw, -hd + 1.5, hw, hd, H);
}
