// Fire geometry for one burning building: where its flames, smoke, soot and light go, in world pixels.
// The building painter publishes no window list, so the façade's windows are found once per fire from the
// building's own painted pixels (firescan.js), in the paint worker ('fireWin' job: paint + scan, only the small
// result comes back) or, with no worker, synchronously here. Never read back from the atlas, never per frame.
import { paintBuilding, clearBuildingCache } from './art/buildings.js';
import { analyse } from './firescan.js';
import { buildingSpec } from './artlink.js';

const PPM = 16;
// Kick off (or finish) the analysis for a building record: returns the result once ready, else null.
export function windowsFor(ctx, skin, r, job) {
  if (job.done) return job.res;
  const b = r.b, pool = skin?.pool;
  try {
    if (b.landmark) { const it = b.landmark; job.done = true; job.res = it.canvas ? analyse(it) : null; return job.res; }
    const key = `firewin:${b.id}`;
    if (pool) {
      const res = pool.take(key);
      if (res) { job.done = true; job.res = res.wins ? res : null; return job.res; }
      if (!job.asked) { job.asked = true; pool.request(key, 'fireWin', { spec: buildingSpec(ctx, b) }, 0); }
      if (pool.has(key) || ++job.waits < 30) return null; // the worker paints + scans it (the fire starts at the door anyway)
    }
    const out = paintBuilding(buildingSpec(ctx, b)); clearBuildingCache();
    job.done = true; job.res = analyse(out); return job.res;
  } catch (e) { console.warn('[pixel] fire windows', b.id, e.message); job.done = true; job.res = null; return null; }
}

// Emitters for a fire at (fx, fz) on record r (or a free-standing fire when r is null). World pixels: X east,
// Y = ground row (south down); dz = depth key (metres). Front = where the fire breaks out: the door side.
export function layout(r, G, fx, fz, seed) {
  const h = (k) => { let n = (seed * 2654435761 + k * 40503) >>> 0; n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n = Math.imul(n ^ (n >>> 12), 0x297a2d39); return ((n ^ (n >>> 15)) >>> 0) / 4294967296; };
  const E = { side: 'free', front: [], wins: [], roof: [], scorch: [], smoke: [], seats: [], pools: [], box: null };
  if (!r) {
    const X = fx * PPM, Y = fz * PPM;
    E.front.push({ X, Y, dz: fz + 0.02, kind: 'blaze', v: 0, thr: 0, ph: h(1), fps: 10, flip: false }, { X: X - 14, Y: Y + 2, dz: fz + 0.03, kind: 'tongue', v: 1, thr: 0.35, ph: h(2), fps: 11, flip: true }, { X: X + 13, Y: Y + 1, dz: fz + 0.03, kind: 'lick', v: 1, thr: 0.5, ph: h(3), fps: 9, flip: false });
    E.smoke.push({ X, Y: Y - 34, dz: fz + 0.05, spread: 14, w: 1 }); E.pools.push({ x: fx, z: fz, r: 1.2 }); E.box = { x0: X - 60, x1: X + 260, y0: Y - 330, y1: Y + 20 };
    return E;
  }
  const b = r.b, m = G || r.meta, bx = r.x * PPM - (m?.ax ?? 0), by = r.z * PPM - (m?.ay ?? 0), Z = r.z;
  const side = fz <= b.minZ + 1.3 ? 'n' : fz >= b.maxZ - 1.3 ? 's' : fx <= b.minX + 1.3 ? 'w' : fx >= b.maxX - 1.3 ? 'e' : 'in';
  E.side = side;
  const cx = Math.max(b.minX + 0.8, Math.min(b.maxX - 0.8, fx));
  // the front: a blaze at the door with tongues and licks either side, spreading with intensity
  const along = [[0, 'crown', 0], [-2.2, 'blaze', 0.2], [2.4, 'blaze', 0.28], [-4.4, 'tongue', 0.45], [4.6, 'tongue', 0.52], [-6.4, 'lick', 0.7], [6.6, 'lick', 0.78]];
  let fy0, fdz;
  if (side === 'n') { fy0 = b.minZ * PPM + 1; fdz = Math.min(fz, b.minZ) - 0.03; }
  else if (side === 's') { fy0 = b.maxZ * PPM - 6; fdz = Z + 0.006; }
  else { fy0 = Math.round(fz * PPM); fdz = Z + 0.006; }
  const reach = b.w > 16 ? 4.6 : b.w / 2 + 0.6; // a long terrace row: only the house on fire and its neighbours' near windows
  along.forEach(([o, kind, thr], i) => {
    if (Math.abs(o) > reach + 0.5) return;
    let X = cx * PPM + o * PPM, Y = fy0;
    if (side === 'e' || side === 'w') { X = (side === 'e' ? b.maxX : b.minX) * PPM - (side === 'e' ? 4 : -4); Y = fy0 + o * PPM * 0.55; if (Y < b.minZ * PPM || Y > b.maxZ * PPM) return; }
    else if (X < b.minX * PPM + 6 || X > b.maxX * PPM - 6) return;
    E.front.push({ X: Math.round(X), Y: Math.round(Y), dz: fdz + i * 0.001, kind, v: i & 1, thr, ph: h(10 + i), fps: 9 + h(20 + i) * 4, flip: h(30 + i) > 0.5 });
  });
  // façade windows (south face): orange rooms, flames licking out of the ground floor (and upstairs when it is
  // well alight), soot above each one; the drawn doors burn too
  if (G) {
    let k = 0;
    for (const w of G.wins) {
      const wx = bx + w.x, wy = by + w.y, dx = Math.abs(wx + w.w / 2 - cx * PPM) / PPM; if (dx > reach + 1) continue;
      const thr = (w.ground ? 0.12 + h(40 + k) * 0.18 : 0.45 + h(40 + k) * 0.3) + (dx / Math.max(3, reach)) * 0.3;
      E.wins.push({ X: wx, Y: wy, w: w.w, h: w.h, thr, ground: w.ground, ph: h(60 + k), fps: 8 + h(70 + k) * 5, kind: w.w >= 14 ? 'tongue' : 'lick', flame: w.ground ? 0.3 + h(80 + k) * 0.25 : 0.68 + h(80 + k) * 0.2, v: k & 1, flip: h(90 + k) > 0.5 });
      E.scorch.push({ X: wx + Math.floor(w.w / 2), Y: wy - 1, w: w.w, thr: w.ground ? 0.2 : 0.55, v: k & 1 });
      k++;
    }
    for (const d of G.doors) { if (Math.abs(bx + d.x - cx * PPM) > (reach + 1) * PPM) continue; const X = bx + d.x, Y = by + d.y - Math.round(d.h * 0.35); E.front.push({ X, Y, dz: Z + 0.006, kind: d.w >= 14 ? 'tongue' : 'lick', v: 1, thr: 0.4, ph: h(120 + X), fps: 10, flip: false }); }
  }
  if (side === 'n') for (const f of E.front) if (f.kind !== 'lick') E.scorch.push({ X: f.X, Y: b.minZ * PPM + 12, w: 8, thr: 0.2, v: 0 });
  // roof: the ridge above the fire, where the plume rises (and crowns of flame when it is fully alight)
  const col = (X) => { if (!G) return by + 4; const i = Math.max(0, Math.min(G.top.length - 1, Math.round((X - bx) / 8))); return by + G.top[i]; };
  const fyR = G ? by + G.facadeY : b.maxZ * PPM - b.h * 9;
  for (const o of [0, -3.2, 3.2]) {
    const X = Math.round(cx * PPM + o * PPM); if (X < b.minX * PPM + 8 || X > b.maxX * PPM - 8) continue;
    const t = col(X), Y = Math.round(t + Math.max(6, (fyR - t) * (o ? 0.42 : 0.5)));
    E.roof.push({ X, Y, dz: Z + 0.007, kind: o ? 'blaze' : 'crown', v: o > 0 ? 1 : 0, thr: o ? 0.85 : 0.72, ph: h(140 + X), fps: 9 + h(150 + X) * 3, flip: o < 0 });
  }
  const rt = col(Math.round(cx * PPM));
  E.smoke.push({ X: Math.round(cx * PPM), Y: rt + 3, dz: Z + 0.012, spread: Math.min(40, b.w * 5), w: 1 });
  if (side === 'n') E.smoke.push({ X: Math.round(cx * PPM), Y: b.minZ * PPM - 20, dz: fdz + 0.02, spread: 24, w: 0.6 });
  else if (E.front.length) E.smoke.push({ X: E.front[0].X, Y: E.front[0].Y - 26, dz: Z + 0.012, spread: 18, w: 0.55 });
  // inside (cut-open / X-ray): seats of fire on the floor, world metres
  // A terrace shares a facade and floor texture. Keep the fire in its own unit.
  const unit = b.units?.find(u => fx >= b.minX + u.x0 && fx < b.minX + u.x1);
  E.left = unit ? b.minX + unit.x0 : b.minX;
  E.right = unit ? b.minX + unit.x1 : b.maxX;
  const sx = Math.max(E.left + 1.2, Math.min(E.right - 1.2, fx)), sz = Math.max(b.minZ + 1.2, Math.min(b.maxZ - 1.2, fz));
  E.seats.push({ x: sx, z: sz, thr: 0, kind: 'blaze', v: 0, ph: h(200), fps: 10 });
  for (let i = 0; i < 4; i++) E.seats.push({ x: E.left + 1 + h(210 + i) * (E.right - E.left - 2), z: b.minZ + 1 + h(220 + i) * (b.d - 2), thr: 0.3 + i * 0.15, kind: i & 1 ? 'seat' : 'tongue', v: i & 1, ph: h(230 + i), fps: 9 + i });
  E.pools.push({ x: cx, z: side === 'n' ? b.minZ - 0.6 : side === 's' ? b.maxZ + 0.6 : fz, r: 1.2 });
  if (G && E.wins.length && side !== 's') E.pools.push({ x: (b.minX + b.maxX) / 2, z: b.maxZ + 0.4, r: 0.8 });
  E.box = { x0: b.minX * PPM - 60, x1: b.maxX * PPM + 260, y0: b.minZ * PPM - 330, y1: b.maxZ * PPM + 20 };
  return E;
}
