// Merrowby Airport: ground surfaces and markings (runway, taxiway, apron, forecourt, car park),
// colliders for the terminal, control tower and hangars, and the W.airport plan (stands, runway).
import { SURF } from './materials.js';
import { Frame } from './mesher.js';
import { addCollider } from './buildings.js';
import { GROUND_COL } from './ground.js';

export function buildAirport(W) {
  const L = W.L, A = L.AIRPORT, land = (W.surfaces.land ||= []), holes = (W.holes.land ||= []);
  const S = (r, surf, color, y = 0.0) => { land.push({ ...r, y, surf, color }); holes.push(r); };
  const rw = A.runway, rx0 = rw.x - rw.width / 2, rx1 = rw.x + rw.width / 2;
  // surfaces
  S({ x0: rx0, x1: rx1, z0: rw.z0, z1: rw.z1 }, SURF.RUNWAY, GROUND_COL.runway, 0.02);
  const tw = { x0: 678, x1: 700, z0: rw.z0 + 20, z1: rw.z1 - 20 }; S(tw, SURF.ASPHALT, '#55565a', 0.015);
  for (const z of [rw.z0 + 30, -150, -20, 60, rw.z1 - 30]) S({ x0: tw.x1, x1: rx0, z0: z - 11, z1: z + 11 }, SURF.ASPHALT, '#55565a', 0.015);
  S({ x0: A.apron.x0, x1: tw.x0, z0: A.apron.z0, z1: A.apron.z1 }, SURF.CONCRETE, GROUND_COL.concrete, 0.01);
  const fore = { x0: 330, x1: 372, z0: -74, z1: -16 }; S(fore, SURF.ASPHALT, GROUND_COL.asphalt, 0.0);
  const pave = { x0: 372, x1: 381, z0: -74, z1: -16 }; S(pave, SURF.PAVING, GROUND_COL.paving, L.KERB_H);
  W.gm.setColor(GROUND_COL.kerb).setExtra('surf', SURF.STONE); W.gm.quadFacing([372, 0, -74], [372, 0, -16], [372, L.KERB_H, -16], [372, L.KERB_H, -74], [-1, 0, 0]);
  W.heights.push({ ...pave, y: L.KERB_H });
  const park = { x0: 336, x1: 420, z0: -150, z1: -82 }; S(park, SURF.ASPHALT, GROUND_COL.asphalt, 0.0);
  S({ x0: 352, x1: 366, z0: -82, z1: -74 }, SURF.ASPHALT, GROUND_COL.asphalt, 0.0);
  // markings
  const D = W.dm, Y = '#e6c34a', Wh = '#eceae4', y = 0.035;
  D.setColor(Wh);
  for (let z = rw.z0 + 70; z < rw.z1 - 70; z += 50) D.rectXZ(rw.x - 0.45, z, rw.x + 0.45, z + 30, y);
  D.rectXZ(rx0 + 1, rw.z0, rx0 + 1.9, rw.z1, y); D.rectXZ(rx1 - 1.9, rw.z0, rx1 - 1, rw.z1, y);
  for (const [z0, dir] of [[rw.z0 + 6, 1], [rw.z1 - 6, -1]]) {
    for (let k = 0; k < 8; k++) for (const s of [-1, 1]) { const x = rw.x + s * (4 + k * 2.3); D.rectXZ(x - 0.9, Math.min(z0, z0 + dir * 30), x + 0.9, Math.max(z0, z0 + dir * 30), y); }
    const az = z0 + dir * 300; for (const s of [-1, 1]) D.rectXZ(rw.x + s * 6 - 5, Math.min(az, az + dir * 45), rw.x + s * 6 + 5, Math.max(az, az + dir * 45), y);
    for (let k = 1; k < 4; k++) { const tz = z0 + dir * (120 + k * 150); for (const s of [-1, 1]) for (let q = 0; q < 3; q++) { const x = rw.x + s * (6 + q * 2.2); D.rectXZ(x - 0.75, Math.min(tz, tz + dir * 22), x + 0.75, Math.max(tz, tz + dir * 22), y); } }
  }
  D.setColor(Y);
  D.rectXZ((tw.x0 + tw.x1) / 2 - 0.2, tw.z0, (tw.x0 + tw.x1) / 2 + 0.2, tw.z1, y);
  for (const z of [rw.z0 + 30, -150, -20, 60, rw.z1 - 30]) D.rectXZ(tw.x0, z - 0.2, rx0, z + 0.2, y);
  for (let k = 0; k < 6; k++) { const z = A.apron.z0 + 18 + k * 32; D.rectXZ(A.apron.x0 + 20, z - 0.2, tw.x0, z + 0.2, y); D.rectXZ(A.apron.x0 + 20, z - 6, A.apron.x0 + 20.4, z + 6, y); }
  D.setColor(Wh); for (let x = park.x0 + 3; x < park.x1 - 3; x += 2.6) for (const z of [park.z0 + 4, park.z0 + 22, park.z0 + 40]) D.rectXZ(x, z, x + 0.1, z + 5, 0.012);
  // terminal
  W.colliders.push({ minX: 381, maxX: 475, minZ: -69, maxZ: -21, h: 16 });
  // control tower
  W.colliders.push({ minX: 516, maxX: 524, minZ: -189, maxZ: -181, h: 36 });
  // hangars with barrel roofs
  for (const [hx, hz] of [[530, 112], [600, 112]]) {
    const H = new Frame(hx, hz, 0, 0); const w2 = 30, d2 = 22;
    addCollider(W, H, -w2, -d2, w2, d2, 20);
  }
  W.airport = { runway: { x: rw.x, z0: rw.z0, z1: rw.z1, width: rw.width }, taxiway: { x: (tw.x0 + tw.x1) / 2, z0: tw.z0, z1: tw.z1 }, apron: A.apron, terminalFront: { x: 376, z: -45 }, forecourt: fore, stands: [0, 1, 2, 3, 4, 5].map((k) => ({ x: A.apron.x0 + 40, z: A.apron.z0 + 18 + k * 32 })) };
}
