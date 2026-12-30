// Outdoor places: Mill Pond Park, the Promenade (railings, shelters, festoon lights, beach huts),
// Merrowby Pier with its pavilion, the Marina, hills: ground, water, colliders and plan data.
import * as THREE from 'three';
import { SURF } from './materials.js';
import { Frame } from './mesher.js';
import { GROUND_COL } from './ground.js';
import { addCollider } from './buildings.js';
import { nearWalk } from '../core/green.js';

export const SEA_Y = -1.6;

// Iron railing along a→b (world xz), base y: a run for the pixel view (W.railRuns) and its collider.
export function railing(W, ax, az, bx, bz, y, color = '#2c4a46', h = 1.05, gap = 0.2, collide = true) {
  const len = Math.hypot(bx - ax, bz - az); const dx = (bx - ax) / len, dz = (bz - az) / len;
  const F = new Frame(ax, az, Math.atan2(dx, dz) - Math.PI / 2, y); // local +x along the run
  W.railRuns?.push({ ax, az, bx, bz, y, color });
  if (collide) { const a = F.aabb(0, -0.12, len, 0.12); a.h = h; W.colliders.push(a); }
}
// Flat decal strip (paths) along a polyline at height y
export function pathStrip(W, pts, w, y, color) {
  W.dm.setColor(color);
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1]; const len = Math.hypot(bx - ax, bz - az); const nx = -(bz - az) / len * w / 2, nz = (bx - ax) / len * w / 2;
    W.dm.quadFacing([ax + nx, y, az + nz], [bx + nx, y, bz + nz], [bx - nx, y, bz - nz], [ax - nx, y, az - nz], [0, 1, 0]);
    W.dm.geo(new THREE.CircleGeometry(w / 2, 10).rotateX(-Math.PI / 2), new THREE.Matrix4().makeTranslation(bx, y + 0.001, bz));
  }
}

export function buildOutdoor(W) {
  park(W); promenade(W); pier(W); marina(W); hills(W);
  // The small street lamps mark the two mouths of the mews.
  W.lampAt.push({x:-42.2,z:60},{x:-50.9,z:119});
}

function park(W) {
  const L = W.L, K = L.KERB_H, block = L.place('park').block, b = L.buildRect(...block), key = block.join(',');
  W.blockSurf[key] = { surf: SURF.LAWN, color: GROUND_COL.lawn };
  const pc = { x: -55, z: 15, rx: 12.5, rz: 8.5 }; // pond (park centre at -45,0 stays a dry path hub)
  const box = { x0: pc.x - pc.rx - 4, x1: pc.x + pc.rx + 4, z0: pc.z - pc.rz - 4, z1: pc.z + pc.rz + 4 };
  (W.holes[key] ||= []).push(box);
  // bowl-shaped pond basin as a little heightfield
  const nx = 36, nz = 26; const hf = (x, z) => { const d = Math.hypot((x - pc.x) / pc.rx, (z - pc.z) / pc.rz) + 0.08 * Math.sin(Math.atan2(z - pc.z, x - pc.x) * 3); return d < 1 ? K - 1.3 * (1 - d * d) - 0.25 : d < 1.12 ? K - 0.25 * (1.12 - d) / 0.12 : K; };
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x0 = box.x0 + (i * (box.x1 - box.x0)) / nx, x1 = box.x0 + ((i + 1) * (box.x1 - box.x0)) / nx, z0 = box.z0 + (j * (box.z1 - box.z0)) / nz, z1 = box.z0 + ((j + 1) * (box.z1 - box.z0)) / nz;
    const ys = [hf(x0, z1), hf(x1, z1), hf(x1, z0), hf(x0, z0)]; const low = Math.min(...ys) < K - 0.05;
    W.gm.setColor(low ? GROUND_COL.soil : GROUND_COL.lawn).setExtra('surf', low ? SURF.SOIL : SURF.LAWN);
    W.gm.quad([x0, ys[0], z1], [x1, ys[1], z1], [x1, ys[2], z0], [x0, ys[3], z0]);
  }
  W.water.push({ kind: 'ellipse', x: pc.x, z: pc.z, rx: pc.rx * 1.13, rz: pc.rz * 1.13, y: K - 0.1 });
  W.pond = { x: pc.x, z: pc.z, rx: pc.rx * 1.1, rz: pc.rz * 1.1, y: K - 0.1 };
  // keep walkers out of the water (ring of colliders approximating the ellipse)
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 10) { const x = pc.x + Math.cos(a) * pc.rx * 0.9, z = pc.z + Math.sin(a) * pc.rz * 0.9; W.colliders.push({ minX: x - 2.2, maxX: x + 2.2, minZ: z - 2.2, maxZ: z + 2.2, h: 0.3, water: true }); }
  W.colliders.push({ minX: pc.x - pc.rx * 0.75, maxX: pc.x + pc.rx * 0.75, minZ: pc.z - pc.rz * 0.6, maxZ: pc.z + pc.rz * 0.6, h: 0.3, water: true });
  // The warm gravel uses the same softly edged terrain as the gate paths.
  const gates = [...L.PARK_GATES.map(p => [p.x, p.z]), [b.x0 + 2, b.z0 + 2], [b.x1 - 2, b.z1 - 2]];
  // railings round the park with gate gaps
  const gapAt = (p, q, along) => gates.filter(([gx, gz]) => (along === 'x' ? Math.abs(gz - p[1]) < 3 : Math.abs(gx - p[0]) < 3)).map(([gx, gz]) => (along === 'x' ? gx : gz));
  const edge = (p, q, along) => {
    const gs = gapAt(p, q, along).sort((m, n) => m - n); let s = along === 'x' ? p[0] : p[1]; const e = along === 'x' ? q[0] : q[1];
    for (const g of gs) { if (g - 2 > s) seg(s, g - 2); s = g + 2; } if (e > s) seg(s, e);
    function seg(a, c) { if (along === 'x') railing(W, a, p[1], c, p[1], K, '#25332e', 1.1, 0.18); else railing(W, p[0], a, p[0], c, K, '#25332e', 1.1, 0.18); }
  };
  edge([b.x0, b.z0], [b.x1, b.z0], 'x'); edge([b.x0, b.z1], [b.x1, b.z1], 'x'); edge([b.x0, b.z0], [b.x0, b.z1], 'z'); edge([b.x1, b.z0], [b.x1, b.z1], 'z');
  // bandstand
  W.heights.push({ x0: -28.5, x1: -19.5, z0: -22.5, z1: -13.5, y: (x, z) => (Math.hypot(x + 24, z + 18) < 4.6 ? K + 0.9 : K) });
  // flower beds
  for (const [fx, fz, r] of [[-24, 18, 3.5], [-65, -24, 3], [-18, 24, 2.6], [-69, 29, 2.6]]) {
    W.gm.setColor(GROUND_COL.soil).setExtra('surf', SURF.SOIL); W.gm.geo(new THREE.CylinderGeometry(r, r + 0.2, 0.3, 18), new THREE.Matrix4().makeTranslation(fx, K + 0.15, fz));
    for (let k = 0; k < (W.low ? 0 : r * r * 7); k++) { W.rng(); W.rng(); W.rng(); } // (the 3D flowers: keep the random sequence)
  }
  // trees: perimeter avenue + clumps
  for (let x = b.x0 + 4; x < b.x1 - 2; x += 9.5) for (const z of [b.z0 + 4, b.z1 - 4]) if (!gates.some(([gx, gz]) => Math.abs(gx - x) < 4 && Math.abs(gz - z) < 6)) W.trees.push({ x, z, y: K, s: 1.15, kind: 2 });
  for (let z = b.z0 + 13; z < b.z1 - 10; z += 10) for (const x of [b.x0 + 4, b.x1 - 4]) if (!gates.some(([gx, gz]) => Math.abs(gx - x) < 6 && Math.abs(gz - z) < 4)) W.trees.push({ x, z, y: K, s: 1.1, kind: 0 });
  for (const [x, z, k] of [[-63, -14, 1], [-58, -13, 1], [-30, 6, 0], [-26, 10, 3], [-34, -28, 0], [-64, 31, 1], [-32, 24, 0], [-75, 3, 3]]) W.trees.push({ x, z, y: K, s: 1.2, kind: k });
  W.trees=W.trees.filter(p=>!nearWalk(L.greenPaths,p.x,p.z,3.55));
  // benches around the pond ring
  for(const [x,z] of [[-34,19],[-48,31],[-60,31],[-74,23],[-76,10],[-65,-1],[-50,-1.5],[-35,7]]){
    W.benchSpots.push({x,z,rot:Math.atan2(pc.x-x,pc.z-z)});
  }
  for (let a = 0.7; a < Math.PI * 2; a += Math.PI / 2) W.lampAt.push({ x: pc.x + Math.cos(a) * (pc.rx + 7.6), z: pc.z + Math.sin(a) * (pc.rz + 7.6), style: 'park' });
}

function promenade(W) {
  const L = W.L, K = L.KERB_H, P = L.PROMENADE, z = L.SEA_Z - 0.35, pierX0 = -51.5, pierX1 = -38.5;
  railing(W, P.x0, z, pierX0, z, K, '#2a6f75', 1.1, 0.2); railing(W, pierX1, z, P.x1, z, K, '#2a6f75', 1.1, 0.2);
  railing(W, P.x0 + 0.3, L.PROMENADE.z0 + 1, P.x0 + 0.3, z, K, '#2a6f75', 1.1, 0.2);
  railing(W, P.x1 - 0.3, L.PROMENADE.z0 + 1, P.x1 - 0.3, z, K, '#2a6f75', 1.1, 0.2);
  // lamps with festoon lights between them
  const lamps = []; for (let x = P.x0 + 8; x < P.x1 - 4; x += 22) if (x < pierX0 - 3 || x > pierX1 + 3) lamps.push(x);
  for (const x of lamps) W.lampAt.push({ x, z: z - 0.7, style: 'prom', rot: 0 });
  for (let i = 0; i < lamps.length - 1; i++) if (lamps[i + 1] - lamps[i] < 30) W.festoons.push({ a: [lamps[i], 4.9, z - 0.7], b: [lamps[i + 1], 4.9, z - 0.7], sag: 0.9 });
  // shelters (Victorian, cream + teal) and benches facing the sea
  for (const x of L.SHELTERS) shelter(W, x, (P.z0 + L.SEA_Z) / 2 + 2);
  for (let x = P.x0 + 19; x < P.x1 - 10; x += 22) if (x < pierX0 - 4 || x > pierX1 + 4) W.benchSpots.push({ x, z: z - 2.3, rot: 0 });
  // cabbage palms in planters along the inner edge
  for (let x = P.x0 + 12; x < P.x1 - 8; x += 33) if (Math.abs(x + 45) > 10) {
    const lane = L.ROADS.find(r=>r.axis==='x' && r.fixed===L.ZS[L.NZ] && x>=r.start && x<=r.end);
    const z = Math.max(P.z0 + 9, lane ? L.centre(lane,x) + 11 : 0);
    W.trees.push({ x, z, y: K, s: 1.0, kind: 4, planter: true });
  }
  // ice cream kiosk by the pier
  const Kk = new Frame(-62, L.SEA_Z - 8, 0, K);
  addCollider(W, Kk, -2, -1.6, 2, 1.6, 2.9);
  // beach huts on the sand either side of the promenade
  for (const [x0, dir] of [[P.x0 - 14, -1], [P.x1 + 14, 1]]) for (let k = 0; k < 4; k++) {
    const x = x0 + dir * k * 4.2; const F = new Frame(x, L.SEA_Z - 6, 0, 0.0);
    addCollider(W, F, -1.8, -1.6, 1.8, 1.6, 3.4);
  }
}

function shelter(W, x, z) {
  const L = W.L, K = L.KERB_H, F = new Frame(x, z, 0, K);
  for (const s of [-1, 1]) { W.benchSeats.push({ x, z: z + s * 0.55, y: K, rotY: s > 0 ? 0 : Math.PI, seatH: 0.48 }); }
  addCollider(W, F, -3.6, -0.3, 3.6, 0.3, 3); for (const [px, pz] of [[-3.5, -2], [3.5, -2], [-3.5, 2], [3.5, 2]]) addCollider(W, F, px - 0.15, pz - 0.15, px + 0.15, pz + 0.15, 3);
}

function pier(W) {
  const L = W.L, K = L.KERB_H, x0 = -51, x1 = -39, z0 = L.SEA_Z, deckY = 1.6, ramp = 10, z1 = z0 + L.PIER_LENGTH;
  const hx0 = -66, hx1 = -24, hz0 = z1, hz1 = z1 + 34;
  W.pier = { x0, x1, z0, z1: hz1, deckY, head: { x0: hx0, x1: hx1, z0: hz0, z1: hz1 } };
  W.heights.push({ x0, x1, z0, z1, y: (x, z) => (z < z0 + ramp ? K + (deckY - K) * (z - z0) / ramp : deckY) }, { x0: hx0, x1: hx1, z0: hz0, z1: hz1, y: deckY });
  // deck (as ground: wood decking surf) with sides
  W.gm.setColor(GROUND_COL.deck).setExtra('surf', SURF.DECK); W.gm.quadFacing([x0, K, z0], [x1, K, z0], [x1, deckY, z0 + ramp], [x0, deckY, z0 + ramp], [0, 1, 0]);
  W.gm.quadFacing([x0, -2, z0], [x0, -2, z0 + ramp], [x0, deckY, z0 + ramp], [x0, K, z0], [-1, 0, 0]); W.gm.quadFacing([x1, -2, z0], [x1, -2, z0 + ramp], [x1, deckY, z0 + ramp], [x1, K, z0], [1, 0, 0]);
  W.gm.setColor(GROUND_COL.deck).setExtra('surf', SURF.DECK); W.gm.aabb(x0, deckY - 0.5, z0 + ramp, x1, deckY, z1, 'tew'); W.gm.aabb(hx0, deckY - 0.5, hz0, hx1, deckY, hz1, 'tnsew');
  // railings
  railing(W, x0 + 0.1, z0 + 0.5, x0 + 0.1, z1, deckY, '#e9e4d6', 1.1, 0.25); railing(W, x1 - 0.1, z0 + 0.5, x1 - 0.1, z1, deckY, '#e9e4d6', 1.1, 0.25);
  W.colliders.push({ minX: x0 - 0.2, maxX: x0 + 0.25, minZ: z0, maxZ: z1, h: 1.2 }, { minX: x1 - 0.25, maxX: x1 + 0.2, minZ: z0, maxZ: z1, h: 1.2 });
  railing(W, hx0 + 0.1, hz0, hx0 + 0.1, hz1, deckY, '#e9e4d6'); railing(W, hx1 - 0.1, hz0, hx1 - 0.1, hz1, deckY, '#e9e4d6'); railing(W, hx0, hz1 - 0.1, hx1, hz1 - 0.1, deckY, '#e9e4d6');
  railing(W, hx0, hz0 + 0.1, x0, hz0 + 0.1, deckY, '#e9e4d6'); railing(W, x1, hz0 + 0.1, hx1, hz0 + 0.1, deckY, '#e9e4d6');
  // entrance arch (posts) with festoon bulbs
  const A = new Frame((x0 + x1) / 2, z0 + 1.5, Math.PI, K);
  for (const s of [-1, 1]) W.colliders.push({ ...A.aabb(s * 6 - 0.5, -0.5, s * 6 + 0.5, 0.5), h: 6 });
  for (let k = 0; k < 11; k++) W.bulbs.push(A.p(-5.5 + k * 1.1, 6.1, 0.25));
  // lamps and festoons down the pier
  let prev = null;
  for (let z = z0 + 16; z < z1; z += 18) for (const x of [x0 + 0.4, x1 - 0.4]) { W.lampAt.push({ x, z, y: deckY, style: 'prom' }); if (x === x0 + 0.4) { if (prev) W.festoons.push({ a: [x0 + 0.4, deckY + 4.75, prev], b: [x0 + 0.4, deckY + 4.75, z], sag: 0.7 }, { a: [x1 - 0.4, deckY + 4.75, prev], b: [x1 - 0.4, deckY + 4.75, z], sag: 0.7 }); prev = z; } }
  for (let z = z0 + 24; z < z1; z += 36) W.benchSpots.push({ x: x0 + 1.4, z, rot: Math.PI / 2, y: deckY }, { x: x1 - 1.4, z, rot: -Math.PI / 2, y: deckY });
  // kiosks halfway
  for (const kz of [z0 + 35, z0 + 62]) { const Kf = new Frame(x0 + 3, kz, Math.PI / 2, deckY); addCollider(W, Kf, -1.6, -1.4, 1.6, 1.4, 2.8); }
  // pavilion with a dome at the pier head
  const V = new Frame((hx0 + hx1) / 2, hz0 + 19, Math.PI, deckY);
  for (let k = 0; k < 24; k++) W.bulbs.push(V.p(-12 + k * (24 / 23), 7.4, 8.55));
  addCollider(W, V, -12, -8, 12, 8, 12);
}

function marina(W) {
  const L = W.L, K = L.KERB_H, block = L.place('marina').block, b = L.buildRect(...block), key = block.join(',');
  W.blockSurf[key] = { surf: SURF.PAVING, color: GROUND_COL.paving };
  const cx = (b.x0 + b.x1) / 2, top = b.z0 + 19;
  const basins = [{ x0: b.x0 + 2, x1: cx - 7, z0: top, z1: b.z1 - 2 }, { x0: cx + 7, x1: b.x1 - 2, z0: top, z1: b.z1 - 2 }];
  W.marina = { basins, quay: { x0: cx - 7, x1: cx + 7, z0: top - 5, z1: b.z1 }, waterY: SEA_Y + 0.4 };
  for (const r of basins) {
    (W.holes[key] ||= []).push(r);
    W.gm.setColor('#8d877c').setExtra('surf', SURF.STONE);
    W.gm.quadFacing([r.x0, -3.5, r.z0], [r.x1, -3.5, r.z0], [r.x1, K, r.z0], [r.x0, K, r.z0], [0, 0, 1]); W.gm.quadFacing([r.x0, -3.5, r.z1], [r.x1, -3.5, r.z1], [r.x1, K, r.z1], [r.x0, K, r.z1], [0, 0, -1]);
    W.gm.quadFacing([r.x0, -3.5, r.z0], [r.x0, -3.5, r.z1], [r.x0, K, r.z1], [r.x0, K, r.z0], [1, 0, 0]); W.gm.quadFacing([r.x1, -3.5, r.z0], [r.x1, -3.5, r.z1], [r.x1, K, r.z1], [r.x1, K, r.z0], [-1, 0, 0]);
    W.gm.setColor('#3a3a34').setExtra('surf', SURF.SOIL); W.gm.rectXZ(r.x0, r.z0, r.x1, r.z1, -3.5);
    W.water.push({ kind: 'rect', ...r, y: SEA_Y + 0.4 });
    // edge bollards + chain colliders
    W.colliders.push({ minX: r.x0 - 0.3, maxX: r.x1 + 0.3, minZ: r.z0 - 0.3, maxZ: r.z0 + 0.1, h: 0.6 }, { minX: r.x0 - 0.3, maxX: r.x0 + 0.1, minZ: r.z0, maxZ: r.z1, h: 0.6 }, { minX: r.x1 - 0.1, maxX: r.x1 + 0.3, minZ: r.z0, maxZ: r.z1, h: 0.6 }, { minX: r.x0, maxX: r.x1, minZ: r.z1 - 0.1, maxZ: r.z1 + 0.3, h: 0.6 }, { minX: r.x0 + 0.5, maxX: r.x1 - 0.5, minZ: r.z0 + 0.5, maxZ: r.z1 - 0.5, h: 0.1, water: true });
    for (let x = r.x0 + 2; x < r.x1; x += 4) W.bollards.push({ x, z: r.z0 - 0.4 });
    for (let z = r.z0 + 2; z < r.z1; z += 4) W.bollards.push({ x: r.x0 - 0.4, z }, { x: r.x1 + 0.4, z });
  }
  // harbourmaster's hut on the quay + a little lighthouse at the end
  addCollider(W, new Frame(cx, top - 2, 0, K), -3, -2.5, 3, 2.5, 4.6);
  addCollider(W, new Frame(cx, b.z1 - 3, 0, K), -1.5, -1.5, 1.5, 1.5, 8);
}

function hills(W) {
  // low rolling downs to the north and west, beyond the fields
  const g = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  const rng = W.rng.fork(77);
  for (let k = 0; k < 14; k++) {
    const a = -Math.PI * 0.95 + (k / 13) * Math.PI * 0.75; const r = 900 + rng() * 400;
    const x = Math.cos(a) * r * 0.9 - 100, z = Math.sin(a) * r * 0.7 - 250; if (z > 50) continue;
    W.gm.setColor(rng.chance(0.5) ? '#7f9d5c' : '#8aa565').setExtra('surf', SURF.GRASS);
    W.gm.geo(g, new THREE.Matrix4().compose(new THREE.Vector3(x, -8, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rng() * 3, 0)), new THREE.Vector3(260 + rng() * 200, 45 + rng() * 55, 180 + rng() * 120)));
  }
  // hedgerows splitting the fields north of the railway
  for (let x = -700; x < 320; x += 120 + (Math.floor(x) % 3) * 20) { W.hedges?.push({ minX: x, minZ: -600, maxX: x + 1.6, maxZ: -290, tall: true }); }
  for (let z = -330; z > -620; z -= 90) { W.hedges?.push({ minX: -700, minZ: z, maxX: 320, maxZ: z + 1.6, tall: true }); }
  for (let k = 0; k < 90; k++) { const x = -700 + rng() * 1000, z = -300 - rng() * 320; W.trees.push({ x, z, y: 0, s: 1.0 + rng() * 0.6, kind: rng.chance(0.2) ? 3 : 0 }); }
  for (let k = 0; k < 40; k++) { const x = -420 - rng() * 300, z = -250 + rng() * 480; W.trees.push({ x, z, y: 0, s: 1.0 + rng() * 0.6, kind: rng.chance(0.3) ? 3 : 0 }); }
}
