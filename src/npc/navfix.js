// Collider-aware routing. The pedestrian graph (layout.NAV) only knows pavement centre lines, crossings and
// doors; the world's colliders (ctx.world.colliders: railings, walls, Belisha beacons, lamp posts, benches,
// bins, pond edges, furniture) are what actually stop a walker. This file makes routes respect the same
// colliders the collision uses (one source of truth): any path leg that would run through a collider is
// replaced by a detour found with A* on a small occupancy grid rasterised from those colliders, then
// string-pulled. Also: nearest free spot (for the unstick nudge). See NOTES-npc.md "Stuck walkers".

import {roomGeometry} from './room-route.js';
export const WALK_R = 0.28;  // the in-game walker collision radius (npc/index.js, walker.js)
const PAD = 0.36;            // planning clearance (a little more than WALK_R so detours do not graze)
const MAXC = 150;            // max grid cells per side (cell size grows for big windows)

// First non-walkable collider the segment a→b (inflated by r) runs through, or null.
// A box the segment merely starts inside still counts (we are leaving through it).
export function segmentHit(W, ax, az, bx, bz, r = WALK_R) {
  if (!W?.nearColliders) return null;
  const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz); if (len < 1e-3) return null;
  const list = W.nearColliders((ax + bx) / 2, (az + bz) / 2, len / 2 + r + 1, []);
  let best = null, bt = Infinity;
  for (const c of list) {
    if (c.walkable) continue;
    let t0 = 0, t1 = 1, ok = true;
    for (let k = 0; k < 2; k++) {
      const lo = (k ? c.minZ : c.minX) - r, hi = (k ? c.maxZ : c.maxX) + r;
      const p = k ? az : ax, d = k ? dz : dx;
      if (Math.abs(d) < 1e-9) { if (p <= lo || p >= hi) { ok = false; break; } continue; }
      let ta = (lo - p) / d, tb = (hi - p) / d; if (ta > tb) { const s = ta; ta = tb; tb = s; }
      if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 >= t1) { ok = false; break; }
    }
    if (ok && t0 < bt) { bt = t0; best = c; }
  }
  return best;
}

// Detours are synchronous. Scratch arrays grow with the largest window seen
// (bounded by MAXC) and never become part of the returned waypoints.
let blocked = new Uint8Array(0), closed = new Uint8Array(0);
let gs = new Float32Array(0), came = new Int32Array(0);
const heap = [], hf = [];

// Occupancy grid over a window; blocked = cell centre inside a collider inflated by PAD.
function makeGrid(W, x0, z0, x1, z1, pad=PAD, size=.5) {
  const span = Math.max(x1 - x0, z1 - z0);
  const cell = Math.max(size, span / MAXC);
  const nx = Math.max(2, Math.ceil((x1 - x0) / cell)), nz = Math.max(2, Math.ceil((z1 - z0) / cell));
  const n = nx * nz;
  if (blocked.length < n) blocked = new Uint8Array(Math.ceil(n / 1024) * 1024);
  const b = blocked.fill(0, 0, n);
  const cols = W.nearColliders((x0 + x1) / 2, (z0 + z1) / 2, span / 2 + PAD + 1, []);
  for (const c of cols) {
    if (c.walkable) continue;
    const i0 = Math.max(0, Math.ceil((c.minX - pad - x0) / cell - 0.5)), i1 = Math.min(nx - 1, Math.floor((c.maxX + pad - x0) / cell - 0.5));
    const j0 = Math.max(0, Math.ceil((c.minZ - pad - z0) / cell - 0.5)), j1 = Math.min(nz - 1, Math.floor((c.maxZ + pad - z0) / cell - 0.5));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) b[j * nx + i] = 1;
  }
  return { x0, z0, cell, nx, nz, b, cx: (i) => x0 + (i + 0.5) * cell, cz: (j) => z0 + (j + 0.5) * cell };
}
// nearest free cell to (x,z) within `rad` cells (ring search)
function nearestFree(G, x, z, rad) {
  const i = Math.max(0, Math.min(G.nx - 1, Math.floor((x - G.x0) / G.cell))), j = Math.max(0, Math.min(G.nz - 1, Math.floor((z - G.z0) / G.cell)));
  if (!G.b[j * G.nx + i]) return j * G.nx + i;
  let best = -1, bd = Infinity;
  for (let r = 1; r <= rad; r++) {
    for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= G.nx || jj >= G.nz || G.b[jj * G.nx + ii]) continue;
      const d = Math.hypot(G.cx(ii) - x, G.cz(jj) - z); if (d < bd) { bd = d; best = jj * G.nx + ii; }
    }
    if (best >= 0) return best;
  }
  return -1;
}
// straight line between two cells over free cells only (sampled at a third of a cell)
function gridLOS(G, a, b) {
  const ax = G.cx(a % G.nx), az = G.cz((a / G.nx) | 0), bx = G.cx(b % G.nx), bz = G.cz((b / G.nx) | 0);
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / (G.cell / 3));
  for (let k = 1; k < n; k++) {
    const t = k / n, i = Math.floor((ax + (bx - ax) * t - G.x0) / G.cell), j = Math.floor((az + (bz - az) * t - G.z0) / G.cell);
    if (G.b[j * G.nx + i]) return false;
  }
  return true;
}
function astar(G, s, g) {
  const N = G.nx * G.nz;
  if (gs.length < N) {
    gs = new Float32Array(G.b.length);
    came = new Int32Array(G.b.length);
    closed = new Uint8Array(G.b.length);
  }
  gs.fill(Infinity, 0, N); came.fill(-1, 0, N); closed.fill(0, 0, N);
  // Move the hole through the heap instead of swapping pairs at each level.
  // Keep strict comparisons and left-child priority for tied routes.
  let size = 0;
  const push = (i, f) => {
    let k = size++;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (hf[p] <= f) break;
      heap[k] = heap[p]; hf[k] = hf[p]; k = p;
    }
    heap[k] = i; hf[k] = f;
  };
  const pop = () => {
    const top = heap[0], li = heap[--size], lf = hf[size];
    let k = 0;
    while (2 * k + 1 < size) {
      let m = 2 * k + 1;
      if (m + 1 < size && hf[m + 1] < hf[m]) m++;
      if (hf[m] >= lf) break;
      heap[k] = heap[m]; hf[k] = hf[m]; k = m;
    }
    heap[k] = li; hf[k] = lf;
    return top;
  };
  const gi = g % G.nx, gj = (g / G.nx) | 0;
  const h = (i) => { const dx = Math.abs(i % G.nx - gi), dz = Math.abs(((i / G.nx) | 0) - gj); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
  gs[s] = 0; push(s, h(s));
  while (size) {
    const cur = pop(); if (closed[cur]) continue; closed[cur] = 1;
    if (cur === g) break;
    const ci = cur % G.nx, cj = (cur / G.nx) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ii = ci + di, jj = cj + dj; if (ii < 0 || jj < 0 || ii >= G.nx || jj >= G.nz) continue;
      const ni = jj * G.nx + ii; if (G.b[ni] || closed[ni]) continue;
      if (di && dj && (G.b[cj * G.nx + ii] || G.b[jj * G.nx + ci])) continue; // no corner cutting
      const ng = gs[cur] + (di && dj ? 1.414 : 1);
      if (ng < gs[ni]) { gs[ni] = ng; came[ni] = cur; push(ni, ng + h(ni)); }
    }
  }
  if (came[g] < 0 && g !== s) return null;
  const cells = []; for (let c = g; c !== -1 && cells.length <= N; c = came[c]) cells.push(c);
  return cells.reverse();
}

const plen = (x, z, pts) => { let l = 0; for (const p of pts) { l += Math.hypot(p.x - x, p.z - z); x = p.x; z = p.z; } return l; };

export class NavFix {
  constructor(ctx) { this.ctx = ctx; this.stats = { refined: 0, detours: 0, failed: 0, replans: 0, skips: 0, nudges: 0, slides: 0, laneOff: 0 }; }
  get W() { return this.ctx.world; }
  ok() { return !!this.W?.nearColliders; }
  clear(ax, az, bx, bz, r = WALK_R) { return !segmentHit(this.W, ax, az, bx, bz, r); }
  // Detour points (excluding a, ending near b) around colliders, or null. margin = window pad (m).
  detour(ax, az, bx, bz, margin = 8, pad=PAD, size=.5, world=this.W) {
    if (!this.ok() || !Number.isFinite(ax + az + bx + bz)) return null; // a NaN window would loop forever in astar
    const G = makeGrid(world, Math.min(ax, bx) - margin, Math.min(az, bz) - margin, Math.max(ax, bx) + margin, Math.max(az, bz) + margin,pad,size);
    const s = nearestFree(G, ax, az, Math.ceil(2.5 / G.cell)), g = nearestFree(G, bx, bz, Math.ceil(3 / G.cell));
    if (s < 0 || g < 0) return null;
    const cells = astar(G, s, g); if (!cells) return null;
    // string-pull over the grid
    const out = []; let k = 0;
    while (k < cells.length - 1) {
      let j = k + 1; while (j + 1 < cells.length && gridLOS(G, cells[k], cells[j + 1])) j++;
      out.push({ x: G.cx(cells[j] % G.nx), z: G.cz((cells[j] / G.nx) | 0) }); k = j;
    }
    // the start cell may be off our true position (we were pressed into something): go to it first
    const sx = G.cx(s % G.nx), sz = G.cz((s / G.nx) | 0);
    if (Math.hypot(sx - ax, sz - az) > 0.3) out.unshift({ x: sx, z: sz });
    return out;
  }
  // The street grid smooths away narrow aisles between pews and tables.
  // Keep the last free cell as a stepping point before sitting on a chair.
  indoor(start,end,id,staff){
    const {x,z}=start;
    if(!this.ok())return [];
    const world=roomGeometry(this.W,id,staff);
    if(!segmentHit(world,x,z,end.x,end.z))return [];
    const points=this.detour(x,z,end.x,end.z,6,.29,.25,world)||
      this.detour(x,z,end.x,end.z,15,.32,.25,world)||
      this.detour(x,z,end.x,end.z,15,.22,.25,world)||[];
    return points.map(p=>({...p,via:true,aisle:true}));
  }
  // Rewrite a path (from the walker's position) so no leg runs through a collider. Waypoints added inside a
  // crossing keep its edge (and are flagged `cont` so the walker does not wait at the kerb again mid-road).
  refine(sx, sz, path, from = 0) {
    if (!this.ok() || !path) return path;
    this.stats.refined++;
    const out = path.slice(0, from); let px = sx, pz = sz;
    for (let i = from; i < path.length; i++) {
      let wp = path[i];
      // A fallen leaf can cover an existing waypoint. Don't detour straight back into it.
      const box = this.ctx.glass?.box;
      if (box && wp.x > box.minX - WALK_R && wp.x < box.maxX + WALK_R &&
          wp.z > box.minZ - WALK_R && wp.z < box.maxZ + WALK_R) {
        if (i + 1 < path.length && !wp.edge?.crossing && !path[i + 1].edge?.crossing) continue;
        const clear = this.freeSpot(wp.x, wp.z);
        if (clear) wp = { ...wp, ...clear };
      }
      if (!this.clear(px, pz, wp.x, wp.z)) {
        let det = this.detour(px, pz, wp.x, wp.z, 8) || this.detour(px, pz, wp.x, wp.z, 26);
        // a long way round to this waypoint often comes out past the next ones (the marina's west gap, then back east
        // along the pavement), and a window round one leg can miss the only gap: try the next waypoints too and keep
        // whichever detour + remaining pavement is shortest; then a wide window as the last try
        if ((!det || plen(px, pz, det) > Math.hypot(wp.x - px, wp.z - pz) * 1.5 + 5) && !wp.edge?.crossing) {
          const cand = det ? [[i, det]] : [];
          for (let k = i + 1; k <= Math.min(path.length - 1, i + 2); k++) { if (path[k].edge?.crossing) break; const d2 = this.detour(px, pz, path[k].x, path[k].z, 26); if (d2) cand.push([k, d2]); }
          if (!cand.length) { const d3 = this.detour(px, pz, wp.x, wp.z, 50); if (d3) cand.push([i, d3]); }
          if (cand.length) {
            const kMax = Math.max(...cand.map((c) => c[0])); let best = Infinity, pickC = null;
            for (const c of cand) { let l = plen(px, pz, c[1]); for (let k = c[0] + 1; k <= kMax; k++) l += Math.hypot(path[k].x - path[k - 1].x, path[k].z - path[k - 1].z); if (l < best - 1e-6) { best = l; pickC = c; } }
            if (pickC[0] > i) { i = pickC[0]; wp = path[i]; this.stats.skipAhead = (this.stats.skipAhead || 0) + 1; }
            det = pickC[1];
          }
        }
        if (det) {
          const last = det[det.length - 1]; if (det.length > 1 && Math.hypot(last.x - wp.x, last.z - wp.z) < 0.9) det.pop();
          const cross = !!wp.edge?.crossing;
          det.forEach((d, k) => out.push({ x: d.x, z: d.z, via: true, edge: cross ? wp.edge : undefined, cont: cross && k > 0 }));
          out.push(cross ? { ...wp, cont: true } : wp); this.stats.detours++;
          px = wp.x; pz = wp.z; continue;
        }
        this.stats.failed++;
      }
      out.push(wp); px = wp.x; pz = wp.z;
    }
    return out;
  }
  // Nearest spot (within ~2.5 m) where a walker fits, or null.
  freeSpot(x, z) {
    if (!this.ok() || !Number.isFinite(x + z)) return null;
    const G = makeGrid(this.W, x - 3, z - 3, x + 3, z + 3); const c = nearestFree(G, x, z, Math.ceil(2.6 / G.cell));
    return c < 0 ? null : { x: G.cx(c % G.nx), z: G.cz((c / G.nx) | 0) };
  }
}
