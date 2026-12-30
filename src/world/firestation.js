// Merrowby Fire Station (PHONES, round 4): a red-brick two-storey station set back behind a concrete
// forecourt with yellow keep-clear hatching, three appliance-bay doors (red frames, glazed panels), the
// "MERROWBY FIRE STATION" sign, a side door and offices, and a five-storey drill tower. Here: the forecourt
// surface and markings, colliders and W.landmarks.firestation (the pixel view paints the building).
// Local frame (placeFrame): front = +z faces the street; the building is set 7 m back from the lot front.
import { SURF } from './materials.js';
import { addCollider } from './buildings.js';
import { placeFrame } from './places.js';
import { fitPublic } from './fit-public.js';

export function buildFireStation(W) {
  const L = W.L, p = L.PLACES.find((q) => q.id === 'firestation'); if (!p || W.ctx.qp('firestation', '1') === '0') return; // ?firestation=0: measure its cost
  const { F, lw, ld } = placeFrame(L, p); const hw = lw / 2, hd = ld / 2;
  W.reserved.push(F.aabb(-hw, -hd, hw, hd));
  const zf = hd - 7, zb = -hd, H = 8.8; // front face, back face, roof
  // ── forecourt: concrete apron, keep-clear hatching, bay lead-in lines, bollards ──
  const fc = F.aabb(-hw, zf, hw, hd); const key = `${p.block[0]},${p.block[1]}`;
  (W.surfaces[key] ||= []).push({ x0: fc.minX, x1: fc.maxX, z0: fc.minZ, z1: fc.maxZ, y: L.KERB_H, surf: SURF.CONCRETE, color: '#b9b5ac' });
  const y = L.KERB_H + 0.012, bays = [-9.2, -3.4, 2.4], bw = 4.4;
  const rect = (x0, z0, x1, z1) => { const a = F.aabb(x0, z0, x1, z1); W.dm.rectXZ(a.minX, a.minZ, a.maxX, a.maxZ, y); };
  W.dm.setColor('#e8c22e');
  for (const bx of bays) { rect(bx - bw / 2, zf + 0.2, bx - bw / 2 + 0.12, hd - 0.4); rect(bx + bw / 2 - 0.12, zf + 0.2, bx + bw / 2, hd - 0.4); }
  rect(-hw + 0.6, hd - 1.6, bays[2] + bw / 2 + 0.6, hd - 1.45); rect(-hw + 0.6, hd - 0.45, bays[2] + bw / 2 + 0.6, hd - 0.3);
  for (let x = -hw + 1.2; x < bays[2] + bw / 2; x += 1.1) { const a = F.p(x, y, hd - 1.45), b = F.p(x + 0.5, y, hd - 1.45), c = F.p(x + 1.05, y, hd - 0.45), d = F.p(x + 0.55, y, hd - 0.45); W.dm.quadFacing([a[0], y, a[2]], [b[0], y, b[2]], [c[0], y, c[2]], [d[0], y, d[2]], [0, 1, 0]); }
  for (const x of [bays[2] + bw / 2 + 1.2, hw - 0.6]) addCollider(W, F, x - 0.12, hd - 0.8, x + 0.12, hd - 0.56, 0.9); // bollards
  // ── the station (bays at the front, offices on the right) ──
  W.lampSpots.push({ F, x: hw - 3.2, y: 2.9, z: zf + 0.3 });
  fitPublic(W, p);
  // ── drill tower (back right): five floors, open drill bays, roof rail, hose hoist ──
  const tx0 = hw - 5.2, tx1 = hw - 0.4, tz0 = zb + 0.4, tz1 = zb + 5.2, TH = 18.5;
  addCollider(W, F, tx0, tz0, tx1, tz1, TH + 1.5);
  W.landmarks.firestation = { x: p.x, z: p.z, door: F.p(hw - 3.2, 0, zf + 0.8), bays: bays.map((b) => F.p(b, 0, zf + 3)) };
}
