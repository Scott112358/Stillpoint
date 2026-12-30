// ─────────────────────────────────────────────────────────────────────────────
// MERROWBY — the shared town plan. Pure data + helpers, no THREE, no rendering.
// Every module reads this so the world, traffic, NPCs and story all agree.
//
// Coordinates: metres. Y is up. Ground plane y=0. North = -Z, South = +Z,
// East = +X, West = -X. The sea is to the south and the railway along the north edge.
// UK rules: vehicles drive on the LEFT.
// ─────────────────────────────────────────────────────────────────────────────

import { BLOCK_TYPES, plots, shops, stops, BUS_ROUTE } from './village.js';
import { pavementCorner } from './lane-plan.js';
import { makeLanes, walkNetwork, centre, point, roadInset } from './lanes.js';
import { housingSites, homeAlterations, linkHousing } from './housing-sites.js';
import { country, linkCountry } from './countryside.js';
import { railZ } from './rail-line.js';
import { parcels, linkWoodland } from './woodland.js';
import { frontagePaths } from './frontages.js';
import { finishWalks } from './walk-links.js';
import { cutThroughs,greenPaths } from './green.js';
export { greenPaths };
export { BLOCK_TYPES, BUS_ROUTE, centre, point };

export const PITCH = 90;          // distance between road centrelines
export const ROAD_W = 12;         // carriageway width (2 lanes, 1 each way)
export const LANE_OFF = 3;        // lane centre offset from road centreline
export const SIDEWALK_W = 5;      // pavement width (from kerb to building line)
export const KERB_H = 0.15;       // pavement height above road
export const NX = 4;              // blocks west→east
export const NZ = 3;              // blocks north→south

export const XS = Array.from({ length: NX + 1 }, (_, k) => (k - NX / 2) * PITCH); // -180..180
export const ZS = Array.from({ length: NZ + 1 }, (_, k) => (k - NZ / 2) * PITCH); // -135..135

export const SEA_Z = 172;         // sea wall line (water beyond, +Z)
export const PROMENADE = { x0: XS[0] - 40, x1: XS[NX] + 40, z0: ZS[NZ] + ROAD_W / 2, z1: SEA_Z };
export const RAIL_Z = railZ;       // railway line runs east–west along here
export const SHELTERS = [-140, 60, 170];
export const PIER_LENGTH = 84;

export function blockRect(i, j) {
  // full block between kerbs (includes the pavement ring)
  return { x0: XS[i] + ROAD_W / 2, x1: XS[i + 1] - ROAD_W / 2, z0: ZS[j] + ROAD_W / 2, z1: ZS[j + 1] - ROAD_W / 2 };
}
export function buildRect(i, j) {
  // buildable area inside the pavement ring
  const r = blockRect(i, j);
  return { x0: r.x0 + SIDEWALK_W, x1: r.x1 - SIDEWALK_W, z0: r.z0 + SIDEWALK_W, z1: r.z1 - SIDEWALK_W };
}
export function blockType(i, j) { return BLOCK_TYPES[j]?.[i] ?? null; }

export const PARK_GATES = [
  { x: -45, z: -34 }, { x: -45, z: 34 }, { x: -11, z: 0 }, { x: -79, z: -14 },
];

// Place a building footprint flush against one street side of a block.
// side: 'N' | 'S' | 'E' | 'W' = the street the front door faces.
// t: 0..1 position along that side. w = width along the street, d = depth into the block.
export function lot(i, j, side, t, w, d) {
  const b = buildRect(i, j);
  let cx, cz, fw, fd, entrance, facing;
  if (side === 'N' || side === 'S') {
    cx = b.x0 + w / 2 + t * (b.x1 - b.x0 - w);
    cz = side === 'N' ? b.z0 + d / 2 : b.z1 - d / 2;
    fw = w; fd = d;
    entrance = { x: cx, z: side === 'N' ? b.z0 - 1.2 : b.z1 + 1.2 };
    facing = side === 'N' ? Math.PI : 0; // rotation.y so the front faces the street (+Z is 0)
  } else {
    cz = b.z0 + w / 2 + t * (b.z1 - b.z0 - w);
    cx = side === 'W' ? b.x0 + d / 2 : b.x1 - d / 2;
    fw = d; fd = w;
    entrance = { x: side === 'W' ? b.x0 - 1.2 : b.x1 + 1.2, z: cz };
    facing = side === 'W' ? -Math.PI / 2 : Math.PI / 2;
  }
  return { x: cx, z: cz, w: fw, d: fd, entrance, facing, side, block: [i, j] };
}

// ── Named places. Story, NPC schedules and the world all key off these ids. ──
// h = suggested building height. `enterable` = has a visible ground-floor interior
// (open shopfront / big windows) with `spots` where NPCs/players can sit or stand.
function P(id, type, name, i, j, side, t, w, d, h, extra = {}) {
  return { id, type, name, h, ...lot(i, j, side, t, w, d), ...extra };
}
export const PLACES = plots(P);
export const EXTRA_PLACES = shops(P, SEA_Z);
const west = Object.entries(country).map(([id, { name,x,z }]) =>
  ({ id, name, type:'countryside', block:null, center:{x,z} }));
export const OUTDOOR_PLACES = [
  { id: 'park', type: 'park', name: 'Mill Pond Park', block: [1, 1], center: { x: -45, z: 0 } },
  { id: 'square', type: 'square', name: 'Clock Square', block: [2, 1], center: { x: 52, z: 0 } },
  { id: 'pier', type: 'pier', name: 'Merrowby Pier', block: null, center: { x: -45, z: SEA_Z + 40 } },
  { id: 'promenade', type: 'promenade', name: 'The Promenade', block: null, center: { x: 0, z: SEA_Z - 15 } },
  // The former airport meeting point is now the airport coach at the station forecourt.
  { id: 'airport', type: 'transport', name: 'Airport coach', block: null, center: { x: -66, z: -51.8 } },
  { id: 'marina', type: 'marina', name: 'Merrowby Marina', block: [3, 2], center: { x: 135, z: 90 } },
  ...west,
  ...parcels.map(({id,name,gate}) => ({id,name,type:'woodland',block:null,center:gate,entrance:gate})),
];

export const STREET_NAMES = ['Alma Terrace', 'Rope Walk', 'Chandlers Row', 'Gull Lane', 'Mercer Street', 'Lantern Way', 'Kiln Road', 'Saltash Street', 'Weaver Close', 'Tide Lane', 'Quarry Street'];

// Residences for ordinary townsfolk: terraced houses along N and S sides of
// residential blocks. NPC homes are assigned from this list.
export const RESIDENCES = (() => {
  const out = [];
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const t = blockType(i, j);
    if (t !== 'residential') continue;
    for (const side of ['N', 'S']) {
      for (let k = 0; k < 4; k++) {
        const L = lot(i, j, side, k / 3, 15, 13);
        // skip lots that collide with a named place on the same block side
        if ([...PLACES, ...EXTRA_PLACES].some((p) => p.block?.[0] === i && p.block[1] === j && Math.abs(p.x - L.x) < (p.w + L.w) / 2 && Math.abs(p.z - L.z) < (p.d + L.d) / 2)) continue;
        out.push({ id: `res_${i}_${j}_${side}${k}`, type: 'residence', name: `${10 + k * 2 + (side === 'S' ? 1 : 0)} ${STREET_NAMES[(i + j * 7) % STREET_NAMES.length]}`, h: 9, ...L });
      }
    }
  }
  return out;
})();

// Flats above shops (and the other flats in the player's building): extra homes for townsfolk, used by
// npc/population.js once the terraces are full. They reuse the building that is already there (no new
// footprint); each has its own street door a few metres along the frontage from the shop door.
// Not part of RESIDENCES, so nothing draws them as houses.
export const FLATS = (() => {
  const out = [];
  const add = (over, id, name, along) => {
    const p = [...PLACES, ...EXTRA_PLACES].find((q) => q.id === over); if (!p) return;
    const nx = Math.sin(p.facing), nz = Math.cos(p.facing), tx = nz, tz = -nx; // tangent along the frontage
    const len = p.side === 'N' || p.side === 'S' ? p.w : p.d;
    const o = Math.max(-len / 2 + 1.5, Math.min(len / 2 - 1.5, along * (len / 2 - 2)));
    out.push({ id, type: 'residence', flat: true, over, name, h: p.h, x: p.x, z: p.z, w: 4, d: 4, facing: p.facing, side: p.side, block: p.block,
      entrance: { x: p.entrance.x + tx * o, z: p.entrance.z + tz * o } });
  };
  add('home', 'flat_alma_1', 'Flat 1, Alma Terrace', -1); add('home', 'flat_alma_2', 'Flat 2, Alma Terrace', -0.5); add('home', 'flat_alma_4', 'Flat 4, Alma Terrace', 1);
  add('cafe', 'flat_cafe', 'the flat over Kettle & Crumb', 0.63); add('bakery', 'flat_bakery', 'the flat over Rise Bakery', -1);
  add('cornershop', 'flat_cornershop', "the flat over Patel's", -1); add('pub', 'flat_pub', 'the flat over The Stopped Clock', 0.65);
  add('vet', 'flat_vet', 'the flat over Harbour Vets', 1); add('gym', 'flat_gym', 'the flat over Ironworks Gym', 1);
  for (const over of ['office', 'outfitters', 'newsagent', 'boutique', 'lifeboatshop', 'hospiceshop']) {
    const p = [...PLACES, ...EXTRA_PLACES].find((q) => q.id === over);
    add(over, 'flat_' + over, 'the flat over ' + p.name, 1);
  }
  add('bank', 'flat_bank_1', 'Flat 1, Bank Chambers', -1); add('bank', 'flat_bank_2', 'Flat 2, Bank Chambers', 1);
  return out;
})();

export const HOUSING_SITES = housingSites([...PLACES, ...EXTRA_PLACES]);
export const HOME_ALTERATIONS = homeAlterations(RESIDENCES);
const splits = HOME_ALTERATIONS.filter(s=>s.kind==='split');
export const ALL_PLACES = [...PLACES, ...OUTDOOR_PLACES];
// The roster of buildings is fixed. Keep the original first match and object
// identity, including nav nodes attached later during graph construction.
const placeIndex = new Map();
for (const group of [ALL_PLACES, RESIDENCES, FLATS, [...HOUSING_SITES,...splits].map(s => s.address)]) {
  for (const p of group) if (!placeIndex.has(p.id)) placeIndex.set(p.id, p);
}
export function place(id) { return placeIndex.get(id) ?? null; }
export function placePos(id) { const p = place(id); if (!p) return null; return p.entrance || p.center; }

// ── Roads ────────────────────────────────────────────────────────────────────
// Intersections at every grid crossing. id = `I_k_l`.
export const INTERSECTIONS = [];
for (let l = 0; l <= NZ; l++) for (let k = 0; k <= NX; k++) {
  INTERSECTIONS.push({ id: `I_${k}_${l}`, k, l, x: XS[k], z: ZS[l], signal: false });
}
export function intersection(k, l) { return INTERSECTIONS[l * (NX + 1) + k]; }

// Road segments between neighbouring intersections. axis 'x' = runs east–west.
export const { ROADS, FOOTPATHS } = makeLanes(XS, ZS, INTERSECTIONS);

// Left-hand driving: lane centre for travel direction (dx,dz) on a road centreline.
// Facing +X, the driver's left is -Z. leftNormal(dx,dz) = (dz, -dx).
export function laneOffset(dx, dz) { return { x: dz * LANE_OFF, z: -dx * LANE_OFF }; }

export const BUS_STOPS = stops(XS, ZS, ROAD_W / 2 + 1.5).map(st => {
  const r = ROADS.find(q => q.id === st.road);
  const across = r.axis === 'x' ? 'z' : 'x';
  st[across] += centre(r, st[r.axis]) - r.fixed;
  return st;
});
export const COACH = { id: 'airport', road: 'Rx_1_1', x: -66, z: -52.5 };

// ── Pedestrian navigation graph ──────────────────────────────────────────────
// Nodes run along the middle of every pavement. Crossing edges (crossing:true)
// cross the road at zebra/pelican crossings next to each intersection.
const SW_MID = ROAD_W / 2 + SIDEWALK_W / 2; // distance from road centreline to pavement centre
export const NAV = (() => {
  const nodes = []; const edges = [];
  const key = new Map();
  const add = (x, z, tag) => {
    const k = `${x.toFixed(1)},${z.toFixed(1)}`;
    if (key.has(k)) return key.get(k);
    const id = nodes.length; nodes.push({ id, x, z, tag: tag || null, adj: [] }); key.set(k, id); return id;
  };
  const link = (a, b, extra = {}) => {
    if (a === b) return;
    const dx = nodes[a].x - nodes[b].x, dz = nodes[a].z - nodes[b].z;
    const e = { a, b, len: Math.hypot(dx, dz), ...extra }; const ei = edges.length; edges.push(e);
    nodes[a].adj.push(ei); nodes[b].adj.push(ei);
  };
  // Pavement corner nodes around every intersection (4 corners each)
  const corner = (k, l, sx, sz) => {
    // Four old kerb IDs now sit on the four approaching walks. Reuse
    // them for the last bend instead of routing across unmarked lawn.
    const j=intersection(k,l);
    if(!j.degree){
      const axis=sx===sz?'z':'x',direction=axis==='x'?sx:sz;
      const lane=FOOTPATHS.find(r=>r.axis===axis&&(direction>0?r.a:r.b)===j.id);
      const p=point(lane,j[axis]+direction*SW_MID/2);
      return add(p.x,p.z,'corner');
    }
    const p=pavementCorner(XS[k]+sx*SW_MID,ZS[l]+sz*SW_MID);
    return add(p.x,p.z,'corner');
  };
  for (let l = 0; l <= NZ; l++) for (let k = 0; k <= NX; k++) {
    const c = { nw: corner(k, l, -1, -1), ne: corner(k, l, 1, -1), sw: corner(k, l, -1, 1), se: corner(k, l, 1, 1) };
    const I = intersection(k, l);
    if(I.radius)continue;
    // crossings: north arm (between nw-ne), south arm, west arm, east arm
    function arm(a, b, dir, axis) {
      if (I.arms[dir]) link(a, b, { crossing: true, intersection: I.id, crossesAxis: axis });
      else if (I.degree) link(a, b);
    }
    arm(c.nw, c.ne, 'north', 'z'); arm(c.sw, c.se, 'south', 'z');
    arm(c.nw, c.sw, 'west', 'x'); arm(c.ne, c.se, 'east', 'x');
  }
  const finishBends=walkNetwork([...ROADS, ...FOOTPATHS], INTERSECTIONS, add, link, SW_MID);
  return { nodes, edges, add, link, finishBends };
})();

function nearestNode(x, z, filter) {
  let best = -1, bd = Infinity;
  for (const n of NAV.nodes) { if (filter && !filter(n)) continue; const d = (n.x - x) ** 2 + (n.z - z) ** 2; if (d < bd) { bd = d; best = n.id; } }
  return best;
}
// Attach every entrance / outdoor centre to the graph so A* can reach it.
export const FRONTAGES=frontagePaths([...ROADS,...FOOTPATHS],[...PLACES,...EXTRA_PLACES,...RESIDENCES,
  ...FLATS.filter(p=>p.over==='home')],FLATS,[...HOUSING_SITES,...splits],PARK_GATES,SW_MID);
for (const p of [...PLACES, ...RESIDENCES]) {
  if (p.arcade) continue; // append new doors after all original save IDs
  const near = nearestNode(p.entrance.x, p.entrance.z);
  const id = NAV.add(p.entrance.x, p.entrance.z, `door:${p.id}`); NAV.link(id, near); p.navNode = id;
}
for (const p of OUTDOOR_PLACES) {
  if (p.type === 'countryside' || p.type === 'woodland') continue; // append after existing save-stable node IDs
  if (p.id === 'park') {
    // Four gates and a route round the east bank of the pond. A straight
    // shortcut to the south gate would cross the water and its railings.
    const gates = PARK_GATES.map(({x, z}) => {
      const near = nearestNode(x, z, n => (n.tag === 'footpath' || !n.tag) &&
        (Math.abs(z) === 34 ? Math.abs(n.x - x) < 3 : Math.abs(n.z - z) < 3));
      const gate = NAV.add(x, z, 'gate'); NAV.link(gate, near); return gate;
    });
    const hub = p.navNode = NAV.add(p.center.x, p.center.z, 'place:park');
    for (const index of [0, 2, 3]) NAV.link(hub, gates[index], { offPavement: true });
    let last = hub;
    for (const next of [NAV.add(-38, 6), NAV.add(-37, 18), NAV.add(-41, 27), gates[1]]) {
      NAV.link(last, next, { offPavement: true }); last = next;
    }
    continue;
  }
  const near = nearestNode(p.center.x, p.center.z);
  const id = NAV.add(p.center.x, p.center.z, `place:${p.id}`); NAV.link(id, near, { offPavement: true }); p.navNode = id;
}
// Bus stops
for (const s of BUS_STOPS) { const near = nearestNode(s.x, s.z); const id = NAV.add(s.x, s.z, `bus:${s.id}`); NAV.link(id, near); s.navNode = id; }
// Flat doors (appended last so every earlier node keeps its id)
for (const p of FLATS) { const near = nearestNode(p.entrance.x, p.entrance.z); const id = NAV.add(p.entrance.x, p.entrance.z, `door:${p.id}`); NAV.link(id, near); p.navNode = id; }

linkCountry(NAV, west);
linkHousing(HOUSING_SITES, NAV, nearestNode);
linkHousing(splits, NAV, nearestNode);
linkWoodland(NAV, place);
for (const p of PLACES.filter(p=>p.arcade)) {
  const {x,z}=p.entrance, near=nearestNode(x,z);
  p.navNode=NAV.add(x,z,'door:'+p.id);
  NAV.link(p.navNode,near);
}
NAV.finishBends();
export const MEWS=cutThroughs(FOOTPATHS,ROADS);
finishWalks(NAV,FRONTAGES,EXTRA_PLACES,HOME_ALTERATIONS,nearestNode,ROADS,MEWS);
export function nearestNavNode(x, z) { return nearestNode(x, z); }

// The graph has dense integer IDs. Reuse search state between synchronous calls,
// keeping the returned path and its waypoints independent for each walker.
let route;
function routeBuffers(n) {
  if (!route || route.open.length < n) route = {
    open: new Int32Array(n), queued: new Uint8Array(n),
    from: new Int32Array(n), edge: new Int32Array(n),
    cost: new Float64Array(n), score: new Float64Array(n),
  };
  route.queued.fill(0);
  route.cost.fill(Infinity);
  return route;
}

// A* over NAV. Returns [{x,z,edge?}] waypoints (edge = the edge used to reach it,
// so walkers can see crossing:true and wait at the kerb).
export function findPath(fx, fz, tx, tz) {
  const s = nearestNode(fx, fz), g = nearestNode(tx, tz);
  if (s < 0 || g < 0) return [];
  const N = NAV.nodes, goal = N[g];
  const { open, queued, from, edge, cost, score } = routeBuffers(N.length);
  open[0] = s; queued[s] = 1; cost[s] = score[s] = 0;
  let count = 1, guard = 0;
  while (count && guard++ < 20000) {
    // The frontier is small. Keep insertion order on removal so equal scores
    // and improvements to an already queued node choose exactly the same route.
    let best = 0;
    for (let i = 1; i < count; i++) if (score[open[i]] < score[open[best]]) best = i;
    const cur = open[best];
    if (cur === g) break;
    queued[cur] = 0;
    count--;
    for (let i = best; i < count; i++) open[i] = open[i + 1];
    for (const ei of N[cur].adj) {
      const e = NAV.edges[ei], nb = e.a === cur ? e.b : e.a;
      const tg = cost[cur] + e.len + (e.crossing ? 6 : 0);
      if (tg < cost[nb]) {
        from[nb] = cur; edge[nb] = ei; cost[nb] = tg;
        score[nb] = tg + Math.hypot(N[nb].x - goal.x, N[nb].z - goal.z);
        if (!queued[nb]) { queued[nb] = 1; open[count++] = nb; }
      }
    }
  }
  if (cost[g] === Infinity) return [{ x: tx, z: tz }];
  const path = [];
  for (let c = g; c !== s; c = from[c]) path.push({ x: N[c].x, z: N[c].z, edge: NAV.edges[edge[c]] });
  path.push({ x: N[s].x, z: N[s].z }); path.reverse();
  path.push({ x: tx, z: tz });
  return path;
}

// Is this point on a road carriageway (not pavement)?
export function isOnRoad(x, z, margin = 0) {
  const half = ROAD_W / 2;
  for (const r of ROADS) {
    const h = r.axis === 'x', s = h ? x : z;
    if (s >= r.start - half - margin && s <= r.end + half + margin && roadInset(r, s, h ? z : x, half) > -margin) return true;
  }
  return false;
}

// The town's opening scene (story prologue). The bus comes east along the
// High Street (road Rx_*_3, z = ZS[3] = 135) and Nell steps off the kerb here.
export const PROLOGUE = {
  playerStart: { x: XS[1] + 18, z: ZS[3] - SW_MID, facing: Math.PI / 2 }, // facing east along the pavement, toward Nell
  nellStart: { x: XS[1] + 26, z: ZS[3] - SW_MID },
  crossingPoint: { x: XS[1] + 26, z: ZS[3] },
  // Eastbound traffic uses the north lane (z = road - LANE_OFF) under left-hand driving,
  // i.e. the lane nearest the pavement where the player and Nell stand.
  busFrom: { x: XS[0] + 20, z: ZS[3] - LANE_OFF, dir: { x: 1, z: 0 } },
};

export const BOUNDS = { x0: -252, x1: 252, z0: -216, z1: 330 };
