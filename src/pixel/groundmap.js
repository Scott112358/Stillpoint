import { paintLanes, roadField, GUTTER } from './lanes.js';
// Bakes the ground material map (1 cell = 1 m) over layout.BOUNDS from the world's own ground geometry
// (the 3D ground mesher's horizontal triangles carry a `surf` id + colour), plus water, beach bands,
// rail ballast, village lanes and building floors. Pure CPU.
export const MATS = ['void', 'grass', 'lawn', 'flowerbed', 'pave', 'cobble', 'plaza', 'road', 'tarmac', 'sand', 'wetsand', 'shingle', 'rail', 'boardwalk', 'dirt', 'water_shallow', 'water_deep', 'floor_wood', 'floor_tile', 'floor_carpet'];
export const M = Object.fromEntries(MATS.map((n, i) => [n, i]));
// world SURF ids (world/materials.js): ASPHALT 0, PAVING 1, GRASS 2, LAWN 3, GRAVEL 4, SETTS 5, CONCRETE 6, SAND 7,
// DECK 8, STONE 9, RUNWAY 10, SOIL 11, PROM 12, WOODFLOOR 13, TILEFLOOR 14
const SURF_MAT = [M.road, M.pave, M.grass, M.lawn, M.dirt, M.cobble, M.plaza, M.sand, M.boardwalk, M.plaza, M.tarmac, M.flowerbed, M.plaza, M.floor_wood, M.floor_tile];
const SEA_Y = -1.6;
const toS = (c) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055); // linear → sRGB 0..255

export function bakeGroundMap(ctx, buildings = []) {
  const L = ctx.layout, B = L.BOUNDS;
  const x0 = B.x0, z0 = B.z0, GW = B.x1 - B.x0, GH = B.z1 - B.z0, N = GW * GH;
  const mat = new Uint8Array(N), yb = new Float32Array(N).fill(-1e9);
  const W = ctx.world?.W;
  const gm = W?.gm;
  const t0 = performance.now();
  if (gm && gm.pos && gm.pos.length) {
    const P = gm.pos, Nn = gm.nor, C = gm.col, S = gm.ex?.surf || [];
    const nt = P.length / 9;
    for (let t = 0; t < nt; t++) {
      const v = t * 9; const ny = (Nn[v + 1] + Nn[v + 4] + Nn[v + 7]) / 3; if (ny < 0.6) continue;
      const ax = P[v], ay = P[v + 1], az = P[v + 2], bx = P[v + 3], by = P[v + 4], bz = P[v + 5], cx = P[v + 6], cy = P[v + 7], cz = P[v + 8];
      let m = SURF_MAT[S[t * 3] | 0] ?? M.grass;
      if (m === M.grass && Math.abs(toS(C[v]) - 120) < 4) m = M.lawn; // lawn colour #78a35a vs field/grass
      const cx0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) - x0)), cx1 = Math.min(GW - 1, Math.ceil(Math.max(ax, bx, cx) - x0));
      const cz0 = Math.max(0, Math.floor(Math.min(az, bz, cz) - z0)), cz1 = Math.min(GH - 1, Math.ceil(Math.max(az, bz, cz) - z0));
      if (cx0 > cx1 || cz0 > cz1) continue;
      const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(den) < 1e-9) continue;
      for (let j = cz0; j <= cz1; j++) {
        const pz = z0 + j + 0.5;
        for (let i = cx0; i <= cx1; i++) {
          const px = x0 + i + 0.5;
          const l1 = ((bz - cz) * (px - cx) + (cx - bx) * (pz - cz)) / den, l2 = ((cz - az) * (px - cx) + (ax - cx) * (pz - cz)) / den, l3 = 1 - l1 - l2;
          if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
          const y = l1 * ay + l2 * by + l3 * cy, k = j * GW + i;
          if (y >= yb[k] - 1e-4) { yb[k] = y; mat[k] = m; }
        }
      }
    }
  } else {
    // stub world: paint from the layout alone
    for (let k = 0; k < N; k++) { mat[k] = M.grass; yb[k] = 0; }
    const fill = (rx0, rz0, rx1, rz1, m) => { for (let z = Math.max(0, Math.floor(rz0 - z0)); z < Math.min(GH, Math.ceil(rz1 - z0)); z++) for (let x = Math.max(0, Math.floor(rx0 - x0)); x < Math.min(GW, Math.ceil(rx1 - x0)); x++) mat[z * GW + x] = m; };
    for (let j = 0; j < L.NZ; j++) for (let i = 0; i < L.NX; i++) { const b = L.blockRect(i, j); fill(b.x0, b.z0, b.x1, b.z1, M.pave); const r = L.buildRect(i, j); fill(r.x0, r.z0, r.x1, r.z1, M.lawn); }
    for (const r of L.ROADS) { if (r.axis === 'x') fill(r.x0 - 6, r.z - 6, r.x1 + 6, r.z + 6, M.road); else fill(r.x - 6, r.z0 - 6, r.x + 6, r.z1 + 6, M.road); }
    fill(L.PROMENADE.x0, L.PROMENADE.z0, L.PROMENADE.x1, L.PROMENADE.z1, M.plaza);
    for (let z = Math.ceil(L.SEA_Z - z0); z < GH; z++) for (let x = 0; x < GW; x++) { const k = z * GW + x; yb[k] = -(z + z0 - L.SEA_Z) / 52 * 4.5; mat[k] = M.sand; }
  }
  const at = (x, z) => (x - x0) + (z - z0) * GW;
  // Retire the straight road and pavement strips in the rectangular ground
  // mesh before laying the curved roads. Otherwise old strips show on bends.
  const rz = L.RAIL_Z, outer = L.ROAD_W / 2 + L.SIDEWALK_W;
  for (let j = 0; j < GH; j++) {
    const z = z0 + j + 0.5;
    for (let i = 0; i < GW; i++) {
      const k = j * GW + i, x = x0 + i + 0.5, m = mat[k];
      if (m === M.dirt && z > rz - 9 && z < rz + 3) mat[k] = M.rail;
      if (m !== M.road && m !== M.pave) continue;
      if (x < L.XS[0] - outer || x > L.XS[L.NX] + outer || z < L.ZS[0] - outer || z > L.PROMENADE.z0) continue;
      const dx = Math.abs(x - L.XS[0] - L.PITCH * Math.round((x - L.XS[0]) / L.PITCH));
      const dz = Math.abs(z - L.ZS[0] - L.PITCH * Math.round((z - L.ZS[0]) / L.PITCH));
      if (Math.min(dx, dz) < outer) {
        mat[k] = x < L.XS[0] || x > L.XS[L.NX] || z < L.ZS[0] ? M.grass : M.lawn;
        yb[k] = L.KERB_H;
      }
    }
  }
  // Pale sandstone flags around the fountain. Keep the dark drainage
  // setts at the kerbs and all interior floor materials intact.
  const square=L.buildRect(2,1);
  for(let z=square.z0;z<square.z1;z++)for(let x=square.x0;x<square.x1;x++){
    const k=at(x,z);
    if(mat[k]===M.cobble)mat[k]=M.plaza;
  }
  const verge = new Uint8Array(N);
  // The footway from the station's rear exit meets a curved road. Carry
  // it through the old pavement strip, then paint the real kerb over it.
  const station = W?.stationRooms?.length && L.place('station');
  if (station) {
    const rear = L.buildRect(...station.block).z0;
    const road=L.ROADS.find(r=>r.id==='Rx_1_0');
    for (let x = station.x - 2; x < station.x + 2; x++) for (let z = Math.floor(L.centre(road,x+.5)+L.ROAD_W/2); z < rear; z++) {
      const k = at(x, z);
      if (mat[k] === M.lawn || mat[k] === M.grass) mat[k] = M.pave;
    }
  }
  paintLanes(L, M, (x, z, m) => {
    const k = at(x, z);
    if(m===M.dirt&&z>=L.PROMENADE.z0&&x<=L.PROMENADE.x1&&x>190)m=M.pave;
    if (mat[k] >= M.floor_wood || yb[k] > 0.3) return;
    mat[k] = m; yb[k] = m === M.road || m === M.cobble ? 0 : L.KERB_H;
  }, (x, z, d) => {
    const k = at(x, z); verge[k] = Math.max(verge[k], Math.min(255, Math.round(128 + d * 84)));
  });
  const road = roadField(L, at, N), vergeMat = mat.slice();
  const shoulders=L.INTERSECTIONS.filter(p=>p.radius&&p.l===0).map(p=>({
    sx:p.k===0?-1:1,x:p.x+(p.k===0?1:-1)*p.radius,z:p.z+p.radius,rr:p.radius*p.radius
  }));
  for (let k = 0; k < N; k++) {
    if (!road[k] || mat[k] >= M.floor_wood || yb[k] > 0.3) continue;
    const d = (road[k] - 127.5) / 16;
    // The field-facing side keeps a full walking line but loses the last
    // flagstone to a gravel and turf shoulder. Encode this in spare alpha.
    const x=x0+k%GW+.5,z=z0+Math.floor(k/GW)+.5;
    const rural=z<L.PROMENADE.z0&&(z<L.ZS[0]||x<L.XS[0]||x>L.XS[L.NX]||
      shoulders.some(p=>z<p.z&&(x-p.x)*p.sx>0&&(x-p.x)**2+(z-p.z)**2>p.rr));
    if(rural)vergeMat[k]|=128;
    if (d >= 0) {
      mat[k] = d < GUTTER ? M.cobble : M.road;
      yb[k] = 0;
    } else if (d >= -(rural ? 3.65 : L.SIDEWALK_W) && (mat[k] === M.grass || mat[k] === M.lawn || (mat[k] === M.dirt && verge[k]))) {
      mat[k] = M.pave; yb[k] = L.KERB_H;
    }
  }
  for (const p of W?.parking || []) for (let z = Math.ceil(p.z0); z < p.z1; z++) for (let x = Math.ceil(p.x0); x < p.x1; x++) { const k = at(x, z); if (k >= 0 && k < N && mat[k] === M.road) mat[k] = M.tarmac; }
  // sea and beach bands
  const sz = Math.max(0, Math.ceil(L.SEA_Z - z0));
  for (let j = sz; j < GH; j++) {
    const z = z0 + j + 0.5;
    for (let i = 0; i < GW; i++) {
      const k = j * GW + i, y = yb[k], m = mat[k];
      if (m === M.boardwalk || m === M.pave || m === M.plaza) continue;
      if (y < -1e8 || y < SEA_Y) mat[k] = y > SEA_Y - 1.3 && y > -1e8 ? M.water_shallow : M.water_deep;
      else if (m === M.sand) { if (y < SEA_Y + 0.45) mat[k] = M.wetsand; else if (z < L.SEA_Z + 5) mat[k] = M.shingle; }
    }
  }
  // ponds, fountains, marina basins
  for (const w of W?.water || []) {
    const deep = w.kind === 'rect';
    const minX = w.kind === 'rect' ? w.x0 : w.x - (w.rx || w.r), maxX = w.kind === 'rect' ? w.x1 : w.x + (w.rx || w.r);
    const minZ = w.kind === 'rect' ? w.z0 : w.z - (w.rz || w.r), maxZ = w.kind === 'rect' ? w.z1 : w.z + (w.rz || w.r);
    for (let z = Math.floor(minZ); z < maxZ; z++) for (let x = Math.floor(minX); x < maxX; x++) {
      const k = at(x, z); if (k < 0 || k >= N || x < x0 || x >= x0 + GW) continue;
      const cx = x + 0.5, cz = z + 0.5;
      let inside = w.kind === 'rect' ? (cx > w.x0 && cx < w.x1 && cz > w.z0 && cz < w.z1) : w.kind === 'disc' ? Math.hypot(cx - w.x, cz - w.z) < w.r * 0.92 : ((cx - w.x) / (w.rx * 0.9)) ** 2 + ((cz - w.z) / (w.rz * 0.9)) ** 2 < 1;
      if (inside) mat[k] = deep ? M.water_deep : M.water_shallow;
    }
  }
  // building floors where the ground mesh has a hole (non-enterable buildings: what X-ray shows)
  for (const b of buildings) {
    if (b.site) continue;
    const fm = b.kind === 'house' || b.kind === 'home' ? M.floor_carpet : b.kind === 'shop' || b.kind === 'pub' || b.kind === 'cafe' ? M.floor_wood : M.floor_tile;
    for (let z = Math.ceil(b.minZ); z < b.maxZ; z++) for (let x = Math.ceil(b.minX); x < b.maxX; x++) {
      const k = at(x, z); if (k < 0 || k >= N) continue;
      const m = mat[k]; if (m === M.floor_wood || m === M.floor_tile) continue;
      // A churchyard and a school playground sit outside the rooms but
      // inside their site rectangle. Keep the path and pitch markings.
      if (b.placeId === 'church') {
        if (m !== M.pave && m !== M.dirt) mat[k] = M.lawn;
        continue;
      }
      if (b.placeId === 'school') {
        if (m === M.road) mat[k] = M.tarmac;
        else if (m !== M.tarmac) mat[k] = M.pave;
        continue;
      }
      if (m === M.void || m === M.grass || m === M.lawn || m === M.plaza || m === M.dirt) mat[k] = fm;
    }
  }
  for (let k = 0; k < N; k++) if (mat[k] === M.void) mat[k] = yb[k] < -1e8 ? M.grass : M.grass;
  const ms = Math.round(performance.now() - t0);
  return { x0, z0, GW, GH, mat, yb, verge, road, vergeMat, ms };
}
