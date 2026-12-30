// Solid vehicles: oriented footprints of every road vehicle (moving, parked, the bus, the player's car, the
// tram throughout its run) in a uniform spatial hash. The hash stores references and reads live
// poses at query time, so it can be rebuilt at a low rate (8 Hz) with a speed margin and still be exact.
const CELL = 8, PAD = 0.06;
const _out = { x: 0, z: 0, nx: 0, nz: 0, v: null, depth: 0 };

export class Solid {
  constructor(traffic, train) {
    this.traffic = traffic; this.train = train;
    this.stat = new Map(); this.dyn = new Map(); this.freeBuckets = []; this.maps = [this.stat, this.dyn]; this.stamp = 1;
    this.staticDirty = true; this.dynT = 0;
  }
  key(i, j) { return i * 65536 + j; }
  _insert(map, v, margin) {
    const R = Math.hypot(v.half, v.wid / 2) + margin;
    const i0 = Math.floor((v.x - R) / CELL), i1 = Math.floor((v.x + R) / CELL), j0 = Math.floor((v.z - R) / CELL), j1 = Math.floor((v.z + R) / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = this.key(i, j); let a = map.get(k); if (!a) map.set(k, a = this.freeBuckets.pop() || []); a.push(v); }
  }
  // The driven car (and anything else flagged .dynamic) lives in the dynamic grid even though it is in traffic.parked.
  rebuildStatic() {
    this._clear(this.stat);
    for (const v of this.traffic.parked) if (v.active !== false && !v.dynamic) this._insert(this.stat, v, 0.5);
    this.staticDirty = false;
  }
  // Recycle only the occupied cells. Keeping every empty cell a vehicle ever
  // crossed made the 8 Hz rebuild progressively more expensive.
  _clear(map) {
    for (const bucket of map.values()) { bucket.length = 0; this.freeBuckets.push(bucket); }
    map.clear();
  }
  rebuildDynamic() {
    const d = this.dyn;
    this._clear(d);
    for (const v of this.traffic.vehicles) if (v.path && v.active) this._insert(d, v, 1.2 + Math.abs(v.speed) * 0.2);
    for (const v of this.traffic.parked) if (v.dynamic) this._insert(d, v, 1.2 + Math.abs(v.speed || 0) * 0.2);
  }
  update(sdt, force = false) {
    if (this.staticDirty) this.rebuildStatic();
    this.dynT -= sdt;
    if (this.dynT <= 0 || force) { this.dynT = 0.125; this.rebuildDynamic(); }
  }
  // visit every footprint whose cell overlaps the square (x±r, z±r)
  each(x, z, r, fn) {
    // One live carriage. Always test its actual pose, even between grid rebuilds.
    const tram = this.train?.vehicle;
    if (tram && Math.abs(tram.x-x) <= tram.half+2+r && Math.abs(tram.z-z) <= tram.half+2+r && fn(tram) === false) return;
    const st = ++this.stamp;
    const i0 = Math.floor((x - r) / CELL), i1 = Math.floor((x + r) / CELL), j0 = Math.floor((z - r) / CELL), j1 = Math.floor((z + r) / CELL);
    for (let m = 0; m < 2; m++) { const map = this.maps[m];
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const a = map.get(this.key(i, j)); if (!a) continue;
        for (let n = 0; n < a.length; n++) { const v = a[n]; if (v._solidStamp === st) continue; v._solidStamp = st; if (fn(v) === false) return; }
      }
    }
  }
  // Push circle (x,z,r) out of every footprint (except `skip`). Returns a shared {x,z,nx,nz,v,depth} or null.
  // tx,tz (optional): where the walker is heading; if a footprint blocks the way, it slides around the shorter side.
  push(x, z, r, skip = null, tx, tz) {
    let hit = false, best = null, bestDepth = 0, nxs = 0, nzs = 0;
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      this.each(x, z, r + 0.5, (v) => {
        if (v === skip || v.ghost) return;
        const c = Math.cos(v.yaw), s = Math.sin(v.yaw);
        const dx = x - v.x, dz = z - v.z;
        let lx = dx * c - dz * s, lz = dx * s + dz * c;               // lx: across (left +), lz: along heading
        const hw = v.wid / 2 + PAD, hl = v.half + PAD;
        const ex = Math.abs(lx) - hw, ez = Math.abs(lz) - hl;
        if (ex >= r || ez >= r) return;
        const qx = lx < -hw ? -hw : lx > hw ? hw : lx, qz = lz < -hl ? -hl : lz > hl ? hl : lz;
        let ddx = lx - qx, ddz = lz - qz; const d2 = ddx * ddx + ddz * ddz;
        let nlx, nlz, depth;
        if (d2 > 1e-10) {
          if (d2 >= r * r) return;
          const d = Math.sqrt(d2); nlx = ddx / d; nlz = ddz / d; depth = r - d; lx = qx + nlx * r; lz = qz + nlz * r;
        } else if (-ex < -ez) { nlx = Math.sign(lx) || 1; nlz = 0; depth = r - ex; lx = nlx * (hw + r); }
        else { nlx = 0; nlz = Math.sign(lz) || 1; depth = r - ez; lz = nlz * (hl + r); }
        x = v.x + c * lx + s * lz; z = v.z - s * lx + c * lz;
        const wnx = c * nlx + s * nlz, wnz = -s * nlx + c * nlz;
        nxs += wnx * depth; nzs += wnz * depth;
        if (depth > bestDepth) { bestDepth = depth; best = v; }
        // slide around the footprint toward the goal so walkers do not pin themselves on its face
        // Pick the shorter way round (via the nearer end for a side face, the nearer side for an end face) using the
        // walker's and the goal's positions in the vehicle frame; that choice stays stable as the walker moves.
        if (tx != null && depth > 0.002 && (tx - x) * wnx + (tz - z) * wnz < 0) {
          const gdx = tx - v.x, gdz = tz - v.z, glx = gdx * c - gdz * s, glz = gdx * s + gdz * c;
          let dlx = 0, dlz = 0;
          if (Math.abs(nlx) >= Math.abs(nlz)) { const e = hl + r, a = Math.abs(lz - e) + Math.abs(glz - e), b = Math.abs(lz + e) + Math.abs(glz + e); dlz = a <= b ? 1 : -1; }
          else { const e = hw + r, a = Math.abs(lx - e) + Math.abs(glx - e), b = Math.abs(lx + e) + Math.abs(glx + e); dlx = a <= b ? 1 : -1; }
          const k = Math.min(Math.max(depth, 0.02), 0.12); x += (c * dlx + s * dlz) * k; z += (-s * dlx + c * dlz) * k;
        }
        hit = true; moved = true;
      });
      if (!moved) break;
    }
    if (!hit) return null;
    const nl = Math.hypot(nxs, nzs) || 1;
    _out.x = x; _out.z = z; _out.nx = nxs / nl; _out.nz = nzs / nl; _out.v = best; _out.depth = bestDepth;
    return _out;
  }
  // Is the circle overlapping any footprint (except skip)?
  overlaps(x, z, r, skip = null) {
    let hit = null;
    this.each(x, z, r + 0.5, (v) => {
      if (v === skip || v.ghost) return;
      const c = Math.cos(v.yaw), s = Math.sin(v.yaw), dx = x - v.x, dz = z - v.z;
      const ex = Math.max(0, Math.abs(dx * c - dz * s) - v.wid / 2), ez = Math.max(0, Math.abs(dx * s + dz * c) - v.half);
      if (ex * ex + ez * ez < r * r) { hit = v; return false; }
    });
    return hit;
  }
}
