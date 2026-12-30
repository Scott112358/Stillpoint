import { crossing, signedCrossing } from '../core/lane-plan.js';
// Ground: roads, raised pavements and kerbs, block interiors, outer ring,
// promenade, land, beach and sea wall. Road markings (UK, left-hand traffic),
// zebra crossings with zig-zags, and Belisha beacon positions.
import * as THREE from 'three';
import { SURF } from './materials.js';
import { subtractRects, hash2 } from './mesher.js';

const C = (h) => new THREE.Color(h);
const COL = {
  asphalt: C('#4a4b4f'), paving: C('#b9b2a6'), kerb: C('#a9a49b'), grass: C('#6f9a55'), lawn: C('#78a35a'), field: C('#86a35f'),
  gravel: C('#c6b593'), setts: C('#8f8b86'), concrete: C('#a7a39c'), sand: C('#e3cf9f'), deck: C('#8c6a4c'), stone: C('#b8b0a2'),
  runway: C('#3a3b3e'), soil: C('#6d5844'), prom: C('#d7b8a3'),
};
export { COL as GROUND_COL };

export function gRect(W, x0, z0, x1, z1, y, surf, color) {
  W.gm.setColor(color).setExtra('surf', surf); W.gm.rectXZ(x0, z0, x1, z1, y);
}
// Vertical skirt (kerb face) along an edge from y0 to y1, facing outward normal n=[nx,0,nz]
export function gSkirt(W, ax, az, bx, bz, y0, y1, n, surf = SURF.STONE, color = COL.kerb) {
  W.gm.setColor(color).setExtra('surf', surf);
  W.gm.quadFacing([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az], n);
}
// Raised slab: top + 4 skirts
export function gSlab(W, x0, z0, x1, z1, y, surf, color, base = 0, skirtCol = COL.kerb) {
  gRect(W, x0, z0, x1, z1, y, surf, color);
  gSkirt(W, x0, z1, x1, z1, base, y, [0, 0, 1], SURF.STONE, skirtCol); gSkirt(W, x1, z0, x0, z0, base, y, [0, 0, -1], SURF.STONE, skirtCol);
  gSkirt(W, x0, z0, x0, z1, base, y, [-1, 0, 0], SURF.STONE, skirtCol); gSkirt(W, x1, z1, x1, z0, base, y, [1, 0, 0], SURF.STONE, skirtCol);
}

export function buildGround(W) {
  const L = W.L, K = L.KERB_H, RW = L.ROAD_W / 2, SW = L.SIDEWALK_W;
  const R = { x0: L.XS[0] - RW, x1: L.XS[L.NX] + RW, z0: L.ZS[0] - RW, z1: L.ZS[L.NZ] + RW };
  const ring = { x0: R.x0 - SW, x1: R.x1 + SW, z0: R.z0 - SW, z1: R.z1 };
  const P = L.PROMENADE, prom = { x0: P.x0, x1: P.x1, z0: R.z1, z1: L.SEA_Z };

  // ── blocks: pavement ring + interior ──
  const blocks = [];
  for (let j = 0; j < L.NZ; j++) for (let i = 0; i < L.NX; i++) {
    const b = L.blockRect(i, j), br = L.buildRect(i, j); blocks.push(b);
    gRect(W, b.x0, b.z0, b.x1, br.z0, K, SURF.PAVING, COL.paving);
    gRect(W, b.x0, br.z1, b.x1, b.z1, K, SURF.PAVING, COL.paving);
    gRect(W, b.x0, br.z0, br.x0, br.z1, K, SURF.PAVING, COL.paving);
    gRect(W, br.x1, br.z0, b.x1, br.z1, K, SURF.PAVING, COL.paving);
    const key = `${i},${j}`;
    const holes = (W.holes[key] || []);
    const surfs = W.surfaces[key] || [];
    const def = W.blockSurf[key] || { surf: SURF.GRASS, color: COL.grass };
    for (const s of surfs) gRect(W, s.x0, s.z0, s.x1, s.z1, s.y ?? K, s.surf, s.color);
    for (const r of subtractRects(br, [...holes, ...surfs])) gRect(W, r.x0, r.z0, r.x1, r.z1, K, def.surf, def.color);
    // kerb faces
    gSkirt(W, b.x0, b.z1, b.x1, b.z1, 0, K, [0, 0, 1]); gSkirt(W, b.x1, b.z0, b.x0, b.z0, 0, K, [0, 0, -1]);
    gSkirt(W, b.x0, b.z0, b.x0, b.z1, 0, K, [-1, 0, 0]); gSkirt(W, b.x1, b.z1, b.x1, b.z0, 0, K, [1, 0, 0]);
  }
  // ── roads (asphalt = town rect minus blocks) ──
  for (const r of subtractRects(R, blocks)) gRect(W, r.x0, r.z0, r.x1, r.z1, 0, SURF.ASPHALT, COL.asphalt);
  // ── outer pavement ring (N, W, E) with kerbs on both sides ──
  for (const r of subtractRects(ring, [R])) gRect(W, r.x0, r.z0, r.x1, r.z1, K, SURF.PAVING, COL.paving);
  gSkirt(W, R.x0, R.z0, R.x0, R.z1, 0, K, [1, 0, 0]); gSkirt(W, R.x1, R.z1, R.x1, R.z0, 0, K, [-1, 0, 0]);
  gSkirt(W, R.x1, R.z0, R.x0, R.z0, 0, K, [0, 0, 1]);
  gSkirt(W, ring.x0, ring.z1, ring.x0, ring.z0, 0, K, [-1, 0, 0]); gSkirt(W, ring.x1, ring.z0, ring.x1, ring.z1, 0, K, [1, 0, 0]);
  gSkirt(W, ring.x0, ring.z0, ring.x1, ring.z0, 0, K, [0, 0, -1]);
  // ── promenade (raised, patterned) with kerb to the seafront road and sea wall ──
  const promHoles = W.holes.prom || [];
  for (const r of subtractRects(prom, promHoles)) gRect(W, r.x0, r.z0, r.x1, r.z1, K, SURF.PROM, COL.prom);
  gSkirt(W, prom.x1, prom.z0, prom.x0, prom.z0, 0, K, [0, 0, -1]);
  gSkirt(W, prom.x0, prom.z0, prom.x0, prom.z1, 0, K, [-1, 0, 0]); gSkirt(W, prom.x1, prom.z1, prom.x1, prom.z0, 0, K, [1, 0, 0]);
  gSkirt(W, prom.x0, prom.z1, prom.x1, prom.z1, -4, K, [0, 0, 1], SURF.STONE, C('#9d978c')); // sea wall
  // ── land (fields) minus everything paved ──
  const landHoles = [ring, prom, ...(W.holes.land || [])];
  const land = { x0: -2600, x1: 2600, z0: -2600, z1: L.SEA_Z };
  for (const r of subtractRects(land, landHoles)) gRect(W, r.x0, r.z0, r.x1, r.z1, 0, SURF.GRASS, COL.field);
  for (const s of W.surfaces.land || []) gRect(W, s.x0, s.z0, s.x1, s.z1, s.y ?? 0, s.surf, s.color);
  // ── beach: sand slopes into the sea either side of the promenade, and a strip under the sea wall ──
  const beachDrop = (x0, x1) => {
    W.gm.setColor(COL.sand).setExtra('surf', SURF.SAND);
    W.gm.quadFacing([x0, 0, L.SEA_Z], [x1, 0, L.SEA_Z], [x1, -4.5, L.SEA_Z + 52], [x0, -4.5, L.SEA_Z + 52], [0, 1, 0]);
    W.gm.quadFacing([x0, -4.5, L.SEA_Z + 52], [x1, -4.5, L.SEA_Z + 52], [x1, -9, L.SEA_Z + 400], [x0, -9, L.SEA_Z + 400], [0, 1, 0]);
  };
  beachDrop(-2600, prom.x0); beachDrop(prom.x1, 2600);
  W.gm.setColor(COL.sand).setExtra('surf', SURF.SAND);
  W.gm.quadFacing([prom.x0, -1.9, L.SEA_Z], [prom.x1, -1.9, L.SEA_Z], [prom.x1, -4.5, L.SEA_Z + 40], [prom.x0, -4.5, L.SEA_Z + 40], [0, 1, 0]);
  W.gm.quadFacing([prom.x0, -4.5, L.SEA_Z + 40], [prom.x1, -4.5, L.SEA_Z + 40], [prom.x1, -9, L.SEA_Z + 400], [prom.x0, -9, L.SEA_Z + 400], [0, 1, 0]);
  // invisible wall at the water's edge on the open beaches, and along the sea wall rail
  W.colliders.push({ minX: -2600, maxX: prom.x0, minZ: L.SEA_Z + 30, maxZ: L.SEA_Z + 32, h: 1 });
  W.colliders.push({ minX: prom.x1, maxX: 2600, minZ: L.SEA_Z + 30, maxZ: L.SEA_Z + 32, h: 1 });
}

// ── Road markings ───────────────────────────────────────────────────────────
export function buildMarkings(W) {
  const L = W.L, D = W.dm, y = 0.012, RW = L.ROAD_W / 2;
  const WHITE = C('#eceae4'), YEL = C('#e6c34a');
  // rect in road-local coords: along axis s (a..b), across t (c..d)
  const R = (axis, fixed, s0, s1, t0, t1, color) => {
    D.setColor(color);
    if (axis === 'x') D.rectXZ(Math.min(s0, s1), fixed + Math.min(t0, t1), Math.max(s0, s1), fixed + Math.max(t0, t1), y);
    else D.rectXZ(fixed + Math.min(t0, t1), Math.min(s0, s1), fixed + Math.max(t0, t1), Math.max(s0, s1), y);
  };
  const line = (axis, fixed, s0, s1, t, w, color) => R(axis, fixed, s0, s1, t - w / 2, t + w / 2, color);
  const zebraW = 3.2;
  // Leave the cobbled drainage strip clear, including where the approach bends.
  const paintEdge = RW - 1;
  for (const r of L.ROADS) {
    const axis = r.axis;
    const a = axis === 'x' ? r.x0 : r.z0, b = axis === 'x' ? r.x1 : r.z1;
    const ia = L.INTERSECTIONS.find((I) => I.id === r.a), ib = L.INTERSECTIONS.find((I) => I.id === r.b);
    // Quiet, unlined village lanes. Retain signed crossings and the marked bus bays.
    // per end: zebra, zig-zags, stop/give-way line, beacons
    for (const [end, I, dir] of [[a, ia, 1], [b, ib, -1]]) {
      // Where there is no side road, sign just one crossing instead of four.
      if (!signedCrossing(I,axis,dir>0)) continue;
      const fixed = L.centre(r,end), c = end + dir * crossing(r,dir>0); // crossing centre along the axis
      // zebra bars across the road (bars run along traffic direction)
      const n = 11; const bw = 2 * paintEdge / (n * 2 - 1);
      for (let k = 0; k < n; k++) { const t = -paintEdge + k * 2 * bw; R(axis, fixed, c - zebraW / 2, c + zebraW / 2, t, t + bw, WHITE); }
      // zig-zags on both kerb edges and centre (approach side)
      const z0 = c + dir * (zebraW / 2 + 1.6);
      const zigEdge = paintEdge - 0.15 - Math.abs(L.centre(r, z0 + dir * 4.5) - fixed);
      for (const t of [-zigEdge, 0, zigEdge]) {
        for (let k = 0; k < 3; k++) {
          const p = z0 + dir * k * 1.5, q = p + dir * 1.5; const t0 = t + (k % 2 ? 0.25 : -0.25), t1 = t + (k % 2 ? -0.25 : 0.25);
          zig(D, axis, fixed, p, q, t0, t1, y, WHITE);
        }
      }
      // stop line (signals) or give-way dashes across the approach lane (left-hand traffic → approach lane)
      const sl = c + dir * (zebraW / 2 + 1.0);
      // travelling toward `end`: direction = -dir along axis. Left of travel: x-axis heading -dir → left normal z = dir; z-axis heading -dir → x = -dir
      const ls = axis === 'x' ? dir : -dir;
      if (I.signal) R(axis, fixed, sl - 0.2, sl + 0.2, ls > 0 ? 0 : -paintEdge, ls > 0 ? paintEdge : 0, WHITE);
      else for (let t = 0.2; t + 0.55 <= paintEdge; t += 0.9) R(axis, fixed, sl - 0.15, sl + 0.15, ls * t, ls * (t + 0.55), WHITE);
      // Belisha beacons on both pavements at the crossing ends
      for (const side of [-1, 1]) {
        const t = side * (RW + 0.55);
        // Plant the post just beyond the zebra, clear of its walking line.
        const pos = L.point(r,c+dir*(zebraW/2+.45),t);
        W.beacons.push(pos);
      }
    }
  }
  // bus stop boxes (yellow) on the road edge
  for (const st of L.BUS_STOPS) {
    const r = L.ROADS.find((q) => q.id === st.road); if (!r) continue;
    const axis = r.axis, along = st[axis], fixed = L.centre(r, along);
    const off = axis === 'x' ? st.z - fixed : st.x - fixed; const side = Math.sign(off) || 1;
    const tIn = side * paintEdge, tOut = side * (RW - 3.0);
    line(axis, fixed, along - 12, along + 12, tOut, 0.15, YEL);
    R(axis, fixed, along - 12, along - 11.85, Math.min(tIn, tOut), Math.max(tIn, tOut), YEL); R(axis, fixed, along + 11.85, along + 12, Math.min(tIn, tOut), Math.max(tIn, tOut), YEL);
  }
}
function zig(D, axis, fixed, p, q, t0, t1, y, color) {
  // thin parallelogram from (p,t0) to (q,t1)
  const w = 0.07; const P = (s, t) => (axis === 'x' ? [s, y, fixed + t] : [fixed + t, y, s]);
  D.setColor(color);
  D.quadFacing(P(p, t0 - w), P(q, t1 - w), P(q, t1 + w), P(p, t0 + w), [0, 1, 0]);
}
export { hash2 };
