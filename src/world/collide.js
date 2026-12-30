// Collision footprints (uniform grid) and ground height queries.
export function makeCollision(L, colliders, heights) {
  const CELL = 16, X0 = L.BOUNDS.x0 - 100, Z0 = L.BOUNDS.z0 - 100;
  const NXc = Math.ceil((L.BOUNDS.x1 - X0 + 200) / CELL), NZc = Math.ceil((L.BOUNDS.z1 - Z0 + 200) / CELL);
  let grid = null;
  const cx = (x) => Math.max(0, Math.min(NXc - 1, Math.floor((x - X0) / CELL)));
  const cz = (z) => Math.max(0, Math.min(NZc - 1, Math.floor((z - Z0) / CELL)));
  function rebuild() {
    grid = new Array(NXc * NZc);
    colliders.forEach((c, i) => {
      for (let j = cz(c.minZ); j <= cz(c.maxZ); j++) for (let k = cx(c.minX); k <= cx(c.maxX); k++) {
        const id = j * NXc + k; (grid[id] || (grid[id] = [])).push(i);
      }
    });
  }
  // perf: "seen" is a per-query stamp per collider (was a Set cleared and filled on every query), and collide()
  // walks the cells itself instead of allocating a closure per pass. Same cells, same order, same results.
  let stamp = new Uint32Array(0), qid = 0;
  const begin = () => { if (stamp.length < colliders.length) stamp = new Uint32Array(colliders.length + 256); if (++qid > 0xfffffff0) { stamp.fill(0); qid = 1; } };
  rebuild();
  function query(x0, z0, x1, z1, fn) {
    begin(); const q = qid;
    for (let j = cz(z0); j <= cz(z1); j++) for (let k = cx(x0); k <= cx(x1); k++) {
      const cell = grid[j * NXc + k]; if (!cell) continue;
      for (const i of cell) { if (stamp[i] === q) continue; stamp[i] = q; fn(colliders[i]); }
    }
  }
  // Push a circle (x,z,r) out of every overlapping box. Two passes resolve corners.
  function collide(x, z, r = 0.35, out) {
    for (let pass = 0; pass < 4; pass++) {
      let moved = false;
      begin(); const q = qid;
      const j0 = cz(z - r), j1 = cz(z + r), k0 = cx(x - r), k1 = cx(x + r); // (the query box is fixed at the pass start, as before)
      for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) {
        const cell = grid[j * NXc + k]; if (!cell) continue;
        for (let ci = 0; ci < cell.length; ci++) {
        const i = cell[ci]; if (stamp[i] === q) continue; stamp[i] = q;
        const c = colliders[i];
        if (c.walkable) continue;
        if (x > c.minX - r && x < c.maxX + r && z > c.minZ - r && z < c.maxZ + r) {
          // closest point on box
          const px = Math.max(c.minX, Math.min(x, c.maxX)), pz = Math.max(c.minZ, Math.min(z, c.maxZ));
          let dx = x - px, dz = z - pz; const d2 = dx * dx + dz * dz;
          if (d2 > 1e-8) {
            if (d2 >= r * r) continue;
            const d = Math.sqrt(d2); x = px + dx / d * r; z = pz + dz / d * r; moved = true;
          } else { // centre inside box: push out via shortest axis
            const dl = x - c.minX, dr = c.maxX - x, dt = z - c.minZ, db = c.maxZ - z; const m = Math.min(dl, dr, dt, db);
            if (m === dl) x = c.minX - r; else if (m === dr) x = c.maxX + r; else if (m === dt) z = c.minZ - r; else z = c.maxZ + r;
            moved = true;
          }
        }
        }
      }
      if (!moved) break;
    }
    if (out) { out.x = x; out.z = z; return out; }
    return { x, z };
  }
  // Is the point inside any collider (for spawners)?
  function blocked(x, z, r = 0) { let hit = false; query(x - r, z - r, x + r, z + r, (c) => { if (!c.walkable && x > c.minX - r && x < c.maxX + r && z > c.minZ - r && z < c.maxZ + r) hit = true; }); return hit; }
  // Colliders near a point (camera collision etc.)
  function near(x, z, r, arr = []) { arr.length = 0; query(x - r, z - r, x + r, z + r, (c) => arr.push(c)); return arr; }

  const townX0 = L.XS[0] - L.ROAD_W / 2 - L.SIDEWALK_W, townX1 = L.XS[L.NX] + L.ROAD_W / 2 + L.SIDEWALK_W;
  const townZ0 = L.ZS[0] - L.ROAD_W / 2 - L.SIDEWALK_W, townZ1 = L.ZS[L.NZ] + L.ROAD_W / 2;
  const P = L.PROMENADE;
  function groundHeight(x, z) {
    for (let i = heights.length - 1; i >= 0; i--) {
      const h = heights[i];
      if (x >= h.x0 && x <= h.x1 && z >= h.z0 && z <= h.z1) return typeof h.y === 'function' ? h.y(x, z) : h.y;
    }
    if (L.isOnRoad(x, z)) return 0;
    if (x >= townX0 && x <= townX1 && z >= townZ0 && z <= townZ1) return L.KERB_H;
    if (z >= P.z0 - 0.01 && z <= P.z1 && x >= P.x0 && x <= P.x1) return L.KERB_H;
    if (z > L.SEA_Z) return Math.max(-3.5, -(z - L.SEA_Z) / 38 * 3.5);
    return 0;
  }
  return { collide, blocked, near, groundHeight, rebuild };
}
