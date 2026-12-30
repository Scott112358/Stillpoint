// Furniture registry: one record per piece of furniture the world builds. It is the single source of truth
// for what blocks you indoors (colliders come from it), where you can sit (seat points come from it) and,
// in the pixel view, what each interior draws (art/interiors.js paints these records; its own layouts only
// lend colours and decoration). The 3D helpers (places.js table/chair/counter/shelf, decor.js plant,
// civic-kit pew/pupilDesk) record as they draw, so the 3D view, the colliders and the pixel view agree.
//
// furnish(W, F, kind, lx0, lz0, lx1, lz1, o) -> record. Rect in F's local frame (as F.box takes it).
//   o: { h, solid, rot (local facing for seats: 0 = local +z), seats (count for long seats), seatH, up (floor
//        offset in m), pad (collider inflate), px: { paint hints: col, top, cloth, round, deco, items, h } }
// Record (world space): { id, kind, place, minX, maxX, minZ, maxZ, x, z, w, d, h, y, rotY, solid, seats, px }
//   place: the PLACES / extraPlaces id whose footprint holds it (null = outdoors), set by finishFurniture().
//   seats: [{ x, y, z, rotY, seatH, furn: id }] (rotY = the way the sitter faces).
// After the build, finishFurniture(W) assigns places, attaches interiors[id].furniture and builds the API
// that world/index.js exposes as world.furniture and ctx.furniture (see NOTES-world.md "Furniture").

// kind -> [solid, seat, default height (m)]
const KIND = {
  table: [1, 0, 0.75], desk: [1, 0, 0.75], counter: [1, 0, 1.05], cabinet: [1, 0, 1.4], stall: [1, 0, 0.95],
  shelf: [1, 0, 2.1], books: [1, 0, 2.2], rack: [1, 0, 1.9], fridge: [1, 0, 1.8], wardrobe: [1, 0, 2.1],
  chair: [1, 1, 0.95], stool: [1, 1, 0.7], armchair: [1, 1, 1.0], sofa: [1, 1, 0.95], bench: [1, 1, 0.5], pew: [1, 1, 1.05],
  piano: [1, 0, 1.25], fire: [1, 0, 1.6], vault: [1, 0, 2.4], treadmill: [1, 0, 1.3], weights: [1, 0, 1.4],
  altar: [1, 0, 1.0], font: [1, 0, 1.0], organ: [1, 0, 1.1], pulpit: [1, 0, 1.45], plant: [1, 0, 0.8], crates: [1, 0, 0.45],
  scales: [0, 0, 0.12], dais: [0, 0, 0.12], column: [1, 0, 5.0], core: [1, 0, 5.0], rail: [1, 0, 0.9], cooker: [1, 0, 0.9],
  // interiors round: kinds the pixel view paints in art/interiors-kit2.js (mat lies on the floor: not solid)
  oven: [1, 0, 1.8], prover: [1, 0, 1.9], fryer: [1, 0, 1.0], sacks: [1, 0, 0.6], chiller: [1, 0, 1.9], freezer: [1, 0, 0.9],
  magrack: [1, 0, 1.6], spinner: [1, 0, 1.7], kennel: [1, 0, 1.7], exam: [1, 0, 0.9], atm: [1, 0, 1.8], rope: [1, 0, 0.95],
  lockers: [1, 0, 1.9], mat: [0, 0, 0.04], bike: [1, 0, 1.1], rower: [1, 0, 0.5], squat: [1, 0, 2.2], cooler: [1, 0, 1.0],
  display: [1, 0, 1.0], noticeboard: [1, 0, 1.8], statue: [1, 0, 1.0], arcade: [1, 0, 1.8], barrels: [1, 0, 0.9],
  toilet: [1, 0, 0.8], basin: [1, 0, 0.9], lamp: [1, 0, 1.6],
  // shops round: kinds the pixel view paints in art/interiors-kit3.js
  crail: [1, 0, 1.55], mannequin: [1, 0, 1.8], fitting: [1, 0, 2.2], shoewall: [1, 0, 2.0], checkout: [1, 0, 0.95], trolleys: [1, 0, 1.0],
  baskets: [1, 0, 0.55], produce: [1, 0, 0.9], bric: [1, 0, 1.9], donbin: [1, 0, 1.2], mirror: [1, 0, 1.9], tablefold: [1, 0, 0.85],
};
export const SEAT_KINDS = new Set(Object.keys(KIND).filter((k) => KIND[k][1]));
// places whose pixel interior is painted from these records (every piece of their furniture is recorded)
export const PAINTED = new Set(['pub', 'cafe', 'bakery', 'cornershop', 'bank', 'library', 'market', 'arcade1', 'arcade2', 'gym', 'vet', 'chippy', 'newsagent', 'school', 'church', 'townhall',
  'supermarket', 'boutique', 'outfitters', 'hospiceshop', 'lifeboatshop',
  'station', 'parcels', 'signals', 'mess', 'stores', 'hospital', 'ward', 'physio', 'police', 'firestation', 'office']);

export function furnish(W, F, kind, lx0, lz0, lx1, lz1, o = {}) {
  if (!W.furniture) return null;
  const def = KIND[kind] || [1, 0, 0.8];
  const a = F.aabb(Math.min(lx0, lx1), Math.min(lz0, lz1), Math.max(lx0, lx1), Math.max(lz0, lz1));
  const up = o.up || 0, y = (F.y ?? 0) + up;
  const solid = o.solid ?? !!def[0];
  const rec = { id: W.furniture.length, kind, place: o.place ?? null, minX: a.minX, maxX: a.maxX, minZ: a.minZ, maxZ: a.maxZ, x: (a.minX + a.maxX) / 2, z: (a.minZ + a.maxZ) / 2, w: a.maxX - a.minX, d: a.maxZ - a.minZ, h: o.h ?? def[2], y, rotY: o.rot != null ? F.rot + o.rot : null, solid, seats: [], px: o.px || null };
  if (solid && !W.furnHouse) { // the home keeps its own height-aware colliders (house.js); everything else is 2D
    const p = o.pad || 0; const c = { minX: a.minX - p, maxX: a.maxX + p, minZ: a.minZ - p, maxZ: a.maxZ + p, h: rec.h, furn: rec.id };
    W.colliders.push(c); rec.collider = c;
  }
  if ((o.seat ?? def[1]) && o.seats !== 0) {
    const rot = o.rot ?? 0, alongX = Math.abs(Math.cos(rot)) > 0.7; // a seat facing ±z runs along x
    const cx = (lx0 + lx1) / 2, cz = (lz0 + lz1) / 2, len = alongX ? Math.abs(lx1 - lx0) : Math.abs(lz1 - lz0);
    const n = o.seats ?? (kind === 'bench' || kind === 'pew' || kind === 'sofa' ? Math.max(1, Math.round(len / 0.72)) : 1);
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : -len / 2 + ((i + 0.5) * len) / n;
      const q = F.p(alongX ? cx + t : cx, 0, alongX ? cz : cz + t);
      rec.seats.push({ x: q[0], y, z: q[2], rotY: F.rot + rot, seatH: o.seatH ?? (kind === 'stool' ? 0.7 : 0.45), furn: rec.id, kind });
    }
  }
  W.furniture.push(rec);
  return rec;
}

// After the whole town is built: places, per-interior lists, seats (furniture seats + interior seat spots
// that no record covers + outdoor benches), and the query API.
export function finishFurniture(W) {
  const L = W.L, list = W.furniture || [];
  const places = [...L.PLACES, ...(W.extraPlaces || [])];
  const inFoot = (p, x, z) => Math.abs(x - p.x) <= p.w / 2 + 0.05 && Math.abs(z - p.z) <= p.d / 2 + 0.05;
  const byPlace = {};
  for (const r of list) {
    if (r.place == null) r.place = places.find((p) => inFoot(p, r.x, r.z))?.id ?? null;
    if (r.place) (byPlace[r.place] ||= []).push(r);
  }
  for (const id in byPlace) if (W.interiors[id] && PAINTED.has(id)) W.interiors[id].furniture = byPlace[id];
  // seats
  const seats = [];
  for (const r of list) for (const s of r.seats) seats.push({ ...s, place: r.place });
  const near = (x, z, d) => seats.some((s) => Math.hypot(s.x - x, s.z - z) < d);
  for (const id in W.interiors) for (const sp of W.interiors[id].spots || []) {
    if (sp.kind !== 'seat' || near(sp.x, sp.z, 0.5)) continue;
    if (id === 'home' && sp.tag === 'sofa') continue; // homelife.js owns the sofa (Sit / Relax / TV)
    seats.push({ x: sp.x, y: sp.y ?? L.KERB_H, z: sp.z, rotY: sp.rotY ?? 0, seatH: sp.seatH ?? 0.45, place: id, kind: 'spot' });
  }
  const H = W.house; // Flat 3's armchair (housefurn.js keeps it as an anchor, not a spot)
  if (H?.armchair && H.F) { const q = H.F.p(H.armchair.x, 0, H.armchair.z); seats.push({ x: q[0], y: H.F.y ?? L.KERB_H, z: q[2], rotY: H.F.rot + H.armchair.rotY, seatH: 0.45, place: 'home', kind: 'armchair' }); }
  for (const b of W.benchSeats || []) if (!near(b.x, b.z, 0.5)) seats.push({ x: b.x, y: b.y ?? L.KERB_H, z: b.z, rotY: b.rotY ?? 0, seatH: b.seatH ?? 0.45, place: null, kind: b.busStop ? 'busstop' : 'parkbench', width: b.width ?? 1.8, busStop: b.busStop, radial:b.radial });
  seats.forEach((s, i) => { s.id = i; });
  const api = {
    list, seats, painted: PAINTED,
    inPlace: (id) => byPlace[id] || [],
    near(x, z, r = 2) { return list.filter((f) => x > f.minX - r && x < f.maxX + r && z > f.minZ - r && z < f.maxZ + r); },
    at(x, z) { return list.find((f) => x >= f.minX && x <= f.maxX && z >= f.minZ && z <= f.maxZ) || null; },
    seatsNear(x, z, r = 2) { return seats.filter((s) => Math.hypot(s.x - x, s.z - z) < r); },
  };
  W.furnitureApi = api;
  return api;
}
