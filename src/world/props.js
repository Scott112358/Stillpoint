// Street furniture (lamps, benches, pillar boxes, phone boxes, bins, bus shelters, Belisha beacons,
// festoon bulbs): lamp records (W.lamps), bench seats, colliders and bulbs. The pixel view paints them.
import { Frame, hash2 } from './mesher.js';
import { addCollider } from './buildings.js';

function lampPost(W, x, z, y, style, rot = 0) {
  if (style === 'modern') {
    const p = new Frame(x, z, rot, y).p(0, 0, 1.7);
    W.lamps.push({ x: p[0], z: p[2], baseX:x, baseZ:z, y, h: 7.7, r: 9, style, rot });
  } else W.lamps.push({ x, z, y, h: style === 'prom' ? 4.2 : 5.0, r: 8, style, rot });
  W.colliders.push({ minX: x - 0.2, maxX: x + 0.2, minZ: z - 0.2, maxZ: z + 0.2, h: 4 });
}

function bench(W, s) {
  const y = s.y ?? W.L.KERB_H; const F = new Frame(s.x, s.z, s.rot || 0, y);
  W.benchSeats.push({ x: s.x, z: s.z, y, rotY: s.rot || 0, seatH: 0.45, width: 1.8, radial:s.radial });
  // Collision uses axis-aligned rectangles. Short sections keep the
  // approach in front of each oblique seat and both ends clear.
  const n=s.radial?5:1;
  for(let i=0;i<n;i++)addCollider(W,F,-.9+i*1.8/n,-.35,-.9+(i+1)*1.8/n,.2,.5).walkable=false;
}

const post = (W, x, z, r, h) => W.colliders.push({ minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r, h });
const pillarBox = (W, x, z) => post(W, x, z, 0.32, 1.7);
const phoneBox = (W, x, z) => post(W, x, z, 0.55, 2.8);
const bin = (W, x, z) => post(W, x, z, 0.3, 1);
function busShelter(W, st) {
  const L = W.L; const r = L.ROADS.find((q) => q.id === st.road); if (!r) return;
  let x = st.x, z = st.z, rot;
  if (st.id === 'stop_millane') z -= 5; // the gym door opens beside the boarding point
  if (st.id === 'stop_highst') x += 6; // leave both the newsagent and upstairs entrances open
  // Keep the public path (2.5 m in from the kerb) in front of the shelter.
  // The queue stays on the open kerb, including at the airport coach.
  const centre = L.centre(r, st[r.axis]), inset = L.ROAD_W / 2 + 3.9;
  if (r.axis === "x") { const s = Math.sign(z - centre); z = centre + s * inset; rot = s > 0 ? Math.PI : 0; }
  else { const s = Math.sign(x - centre); x = centre + s * inset; rot = s > 0 ? -Math.PI / 2 : Math.PI / 2; }
  const F = new Frame(x, z, rot, L.KERB_H);
  W.benchSeats.push({ x: F.p(0, 0, -0.5)[0], z: F.p(0, 0, -0.5)[2], y: L.KERB_H, rotY: rot, seatH: 0.5, width: 3, busStop: st.id, shelter: { x, z, rot } });
  addCollider(W, F, -2.1, -0.8, 2.1, -0.6, 2.6); addCollider(W, F, -2.1, -0.8, -1.9, 0.7, 2.6);
}

export function buildStreet(W) {
  const L = W.L, K = L.KERB_H, RW = L.ROAD_W / 2, rng = W.rng.fork(41);
  // lamps along every road, staggered on both sides
  for (const r of L.ROADS) {
    if (r.special) { for (let x = r.x0 + 12; x < r.x1 - 4; x += 28) for (const s of [-1, 1]) lampPost(W, x, r.z + s * (RW + 1.5), 0, 'modern', s > 0 ? Math.PI : 0); continue; }
    const a = r.axis === 'x' ? r.x0 : r.z0, b = r.axis === 'x' ? r.x1 : r.z1;
    const busy = r.axis === 'x' ? r.z === L.ZS[L.NZ] : false;
    for (const side of [-1, 1]) {
      const clearA = (r.radiusA || 0) + 9, clearB = Math.max(14, (r.radiusB || 0) + 9);
      for (let s = a + 17 + (side > 0 ? 13 : 0); s < b - clearB; s += 26) {
        if (s < a + clearA) continue;
        if (L.BUS_STOPS.some((st) => Math.hypot((r.axis === 'x' ? st.x : st.z) - s, 0) < 7 && st.road === r.id)) continue;
        const t = L.centre(r, s) + side * (RW + 0.55);
        if (r.axis === 'x') lampPost(W, s, t, K, busy && side > 0 && r.z === L.ZS[L.NZ] ? 'prom' : 'heritage');
        else lampPost(W, t, s, K, 'heritage');
        // street trees between lamps on residential and High Street pavements
        const ts = s + 13, tree = L.centre(r, ts) + side * (RW + 0.7); if (ts < b - clearB && !L.PLACES.some(p => Math.hypot(p.entrance.x - (r.axis === 'x' ? ts : tree), p.entrance.z - (r.axis === 'x' ? tree : ts)) < 4) && (hash2(Math.round(s), Math.round(t)) > 0.35) && !L.BUS_STOPS.some((st) => st.road === r.id && Math.abs((r.axis === 'x' ? st.x : st.z) - ts) < 8)) {
          const tx = r.axis === 'x' ? ts : tree, tz = r.axis === 'x' ? tree : ts;
          if (!W.coll.blocked(tx, tz, 0.8)) W.trees.push({ x: tx, z: tz, y: K, s: 0.85, kind: 2, pit: true });
        }
      }
    }
  }
  for (const l of W.lampAt) lampPost(W, l.x, l.z, l.y ?? K, l.style || 'heritage', l.rot || 0);
  for (const s of W.lampSpots) { const p = s.F.p(s.x, s.y, s.z); W.lamps.push({ x: p[0], z: p[2], y: K, h: p[1] - K, r: 4 }); }
  for (const s of W.benchSpots) bench(W, s);
  for (const s of W.benchSpots) if (rng.chance(0.35)) bin(W, s.x + Math.cos(s.rot || 0) * 1.4, s.z - Math.sin(s.rot || 0) * 1.4);
  // pillar boxes and phone boxes on selected corners, the High Street, the square
  for (const I of L.INTERSECTIONS) if (hash2(I.k * 7, I.l * 13) > 0.62) pillarBox(W, I.x + 8.7, I.z - 9.6);
  const ps = L.PROLOGUE.playerStart;
  phoneBox(W, ps.x - 12, ps.z - 1.2); pillarBox(W, ps.x - 9.5, ps.z - 1.4);
  phoneBox(W, L.XS[2] + 7.5, -10); phoneBox(W, 20, L.PROMENADE.z0 + 4.5); phoneBox(W, -30, L.ZS[1] - 9.4);
  for (const st of [...L.BUS_STOPS, L.COACH]) busShelter(W, st);
  for (const b of W.beacons) post(W, b.x, b.z, 0.12, 3); // Belisha beacons
  // festoon bulbs on the catenaries (W.bulbs: fx/bulbs.js draws them)
  for (const f of W.festoons) {
    const n = Math.round(Math.hypot(f.b[0] - f.a[0], f.b[2] - f.a[2]) / 1.4); const P = (t) => [f.a[0] + (f.b[0] - f.a[0]) * t, f.a[1] + (f.b[1] - f.a[1]) * t - f.sag * 4 * t * (1 - t), f.a[2] + (f.b[2] - f.a[2]) * t];
    for (let k = 1; k < n; k++) { const p = P(k / n); W.bulbs.push([p[0], p[1] - 0.12, p[2]]); }
  }
}
