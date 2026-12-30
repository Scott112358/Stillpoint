// Lane graph for Merrowby: directed lanes along every road (UK left-hand), smooth turn paths through
// every junction, conflict tables, routing tables and kerb parking slots. Pure data, no THREE.
import { nearLoadingBay } from '../core/loading-bays.js';
const BOX = 6;          // half-width of a junction box (= ROAD_W / 2)
const CAP_R = 6;        // dead-end (airport) turning circle inset
export const STOP_BEFORE_BOX = 5.2; // stop line sits this far before the junction box

export class Path {
  constructor(id, kind, xs, zs) {
    this.id = id; this.kind = kind; this.xs = xs; this.zs = zs; this.n = xs.length;
    this.cum = new Float32Array(this.n);
    for (let i = 1; i < this.n; i++) this.cum[i] = this.cum[i - 1] + Math.hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1]);
    this.len = this.cum[this.n - 1];
    this.vehicles = [];           // vehicles currently on this path
    this.nexts = [];              // lane -> turn paths; turn -> [out lane]
    this.from = null; this.to = null; this.junction = null; this.turn = null; this.rank = 0;
    this.conflicts = []; this.yieldTo = []; this.inLane = null; this.outLane = null;
    this.dx = 0; this.dz = 0; this.axis = 'x'; this.stopS = 0; this.busStops = null; this.road = null; this.limit = 13; this.opp = null;
  }
  // position + heading at distance s (clamped). Writes into out {x,z,hx,hz}.
  sample(s, out) {
    const n = this.n, cum = this.cum;
    if (s <= 0) s = 0; else if (s > this.len) s = this.len;
    let i = 1; while (i < n - 1 && cum[i] < s) i++;
    const seg = cum[i] - cum[i - 1] || 1, t = (s - cum[i - 1]) / seg;
    const x0 = this.xs[i - 1], z0 = this.zs[i - 1], x1 = this.xs[i], z1 = this.zs[i];
    out.x = x0 + (x1 - x0) * t; out.z = z0 + (z1 - z0) * t;
    const l = Math.hypot(x1 - x0, z1 - z0) || 1; out.hx = (x1 - x0) / l; out.hz = (z1 - z0) / l;
    return out;
  }
  // Coordinates in the local tangent frame. Extend beyond a stop line for long vehicles.
  local(x, z) {
    const s = this.project(x, z).s, p = this.sample(s, {});
    const dx = x - p.x, dz = z - p.z;
    return { s: s + dx * p.hx + dz * p.hz, lat: dz * p.hx - dx * p.hz, ...p };
  }
  // nearest distance-along to a world point (for bus stops, spawning)
  project(px, pz) {
    let best = 0, bd = Infinity;
    for (let i = 1; i < this.n; i++) {
      const x0 = this.xs[i - 1], z0 = this.zs[i - 1], ex = this.xs[i] - x0, ez = this.zs[i] - z0;
      const l2 = ex * ex + ez * ez || 1; let t = ((px - x0) * ex + (pz - z0) * ez) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const d = (px - (x0 + ex * t)) ** 2 + (pz - (z0 + ez * t)) ** 2;
      if (d < bd) { bd = d; best = this.cum[i - 1] + Math.sqrt(l2) * t; }
    }
    return { s: best, d: Math.sqrt(bd) };
  }
}

export function buildGraph(L) {
  const G = { nodes: new Map(), lanes: [], laneById: new Map(), turns: [], junctions: [], parking: [], dist: new Map(), L };
  for (const I of L.INTERSECTIONS) {
    if (!I.degree) continue;
    G.nodes.set(I.id, { id: I.id, x: I.x, z: I.z, k: I.k, l: I.l, signal: I.signal, lanesIn: [], lanesOut: [], cap: false, majorAxis: null, radius: I.radius || 0 });
  }
  for (const nd of G.nodes.values()) {
    if (nd.cap) continue;
    const a = L.intersection(nd.k, nd.l).arms;
    if (a.east && a.west) nd.majorAxis = 'x'; else if (a.north && a.south) nd.majorAxis = 'z';
  }

  const mk = (A, B, road) => {
    // The lane mouths stay square to the junction even when its centre
    // moves sideways. Sample the actual centreline between the two mouths.
    const h = road.axis === 'x', start = h ? A.x : A.z;
    const span = (h ? B.x : B.z) - start, direction = Math.sign(span);
    const dx = h ? direction : 0, dz = h ? 0 : direction;
    const o = L.laneOffset(dx, dz);
    const inA = A.cap ? CAP_R : A.radius || BOX, inB = B.cap ? CAP_R : B.radius || BOX;
    const xs = [], zs = [], length = Math.abs(span) - inA - inB;
    const steps = Math.ceil(length / 2);
    for (let j = 0; j <= steps; j++) {
      const along = start + direction * (inA + j * length / steps);
      const across = L.centre(road, along);
      xs.push(h ? along : across + o.x); zs.push(h ? across + o.z : along);
    }
    const p = new Path(`${road.id}${dx + dz > 0 ? '+' : '-'}`, 'lane', new Float32Array(xs), new Float32Array(zs));
    p.from = A.id; p.to = B.id; p.dx = dx; p.dz = dz; p.axis = Math.abs(dx) > 0.5 ? 'x' : 'z'; p.road = road.id;
    p.stopS = B.cap ? p.len : p.len - STOP_BEFORE_BOX;
    p.limit = road.special === 'airport' ? 9 : 13;
    p.junction = null; // filled below (the junction at its end)
    G.lanes.push(p); G.laneById.set(p.id, p);
    A.lanesOut.push(p); B.lanesIn.push(p);
    return p;
  };
  for (const r of L.ROADS) {
    const A = G.nodes.get(r.a), B = G.nodes.get(r.b);
    const p1 = mk(A, B, r), p2 = mk(B, A, r); p1.opp = p2; p2.opp = p1; // the oncoming lane (same length, mirrored s)
  }

  // Junctions + turn paths
  const tmp = { x: 0, z: 0, hx: 0, hz: 0 };
  for (const nd of G.nodes.values()) {
    const J = { id: nd.id, node: nd, x: nd.x, z: nd.z, signal: !!nd.signal, ctl: null, occupants: new Set(), turns: [] };
    nd.junction = J; G.junctions.push(J);
    for (const a of nd.lanesIn) {
      a.junction = J;
      if (nd.cap) {
        const b = nd.lanesOut[0];
        const cx = a.xs[a.n - 1], cz = (a.zs[a.n - 1] + b.zs[0]) / 2, N = 12;
        const xs = new Float32Array(N + 1), zs = new Float32Array(N + 1);
        for (let i = 0; i <= N; i++) { const ph = (i / N) * Math.PI; xs[i] = cx + 3 * Math.sin(ph); zs[i] = cz - 3 * Math.cos(ph); }
        xs[0] = a.xs[a.n - 1]; zs[0] = a.zs[a.n - 1]; xs[N] = b.xs[0]; zs[N] = b.zs[0];
        const t = new Path(`T:${a.id}>${b.id}`, 'turn', xs, zs);
        t.turn = 'uturn'; t.rank = 1; t.limit = 4; link(a, t, b, J); continue;
      }
      for (const b of nd.lanesOut) {
        if (b.to === a.from) continue;
        const cross = a.dx * b.dz - a.dz * b.dx;
        const turn = Math.abs(cross) < 0.3 ? 'straight' : cross > 0 ? 'right' : 'left';
        const x0 = a.xs[a.n - 1], z0 = a.zs[a.n - 1], x1 = b.xs[0], z1 = b.zs[0];
        let xs, zs;
        if (turn === 'straight') { xs = new Float32Array([x0, x1]); zs = new Float32Array([z0, z1]); }
        else if (nd.radius) {
          // Both directions share the arc centre. Rotate the actual lane
          // ends about it so the inside and outside tracks stay 6 m apart.
          const cx = nd.x + (b.dx - a.dx) * nd.radius, cz = nd.z + (b.dz - a.dz) * nd.radius;
          const n = Math.ceil(Math.PI * (nd.radius + L.LANE_OFF) / 2);
          xs = new Float32Array(n+1); zs = new Float32Array(n+1);
          for (let i=0;i<=n;i++) {
            const theta = i*Math.PI/(2*n), c = Math.cos(theta), s = Math.sin(theta);
            xs[i] = cx + c*(x0-cx) + s*(x1-cx);
            zs[i] = cz + c*(z0-cz) + s*(z1-cz);
          }
        }
        else {
          const k = (x1 - x0) * a.dx + (z1 - z0) * a.dz, cx = x0 + a.dx * k, cz = z0 + a.dz * k, N = 10;
          xs = new Float32Array(N + 1); zs = new Float32Array(N + 1);
          for (let i = 0; i <= N; i++) { const t = i / N, u = 1 - t; xs[i] = u * u * x0 + 2 * u * t * cx + t * t * x1; zs[i] = u * u * z0 + 2 * u * t * cz + t * t * z1; }
        }
        const t = new Path(`T:${a.id}>${b.id}`, 'turn', xs, zs);
        t.turn = turn; t.rank = turn === 'right' ? 1 : 0;
        // minor-road approaches at unsignalised T-junctions give way to everything on the major road
        if (!nd.signal && nd.majorAxis && a.axis !== nd.majorAxis) t.rank += 2;
        t.limit = turn === 'straight' ? a.limit : turn === 'left' ? 6 : 7;
        link(a, t, b, J);
      }
    }
  }
  function link(a, t, b, J) {
    t.from = a.from; t.to = b.to; t.junction = J; t.inLane = a; t.outLane = b; t.axis = a.axis; t.dx = a.dx; t.dz = a.dz;
    a.nexts.push(t); t.nexts.push(b); J.turns.push(t); G.turns.push(t);
  }
  // Conflict tables (geometry based)
  for (const J of G.junctions) {
    if (J.turns.length < 2) continue;
    const samples = J.turns.map((t) => { const pts = []; const n = 14; for (let i = 0; i <= n; i++) { t.sample((i / n) * t.len, tmp); pts.push(tmp.x, tmp.z); } return pts; });
    for (let i = 0; i < J.turns.length; i++) for (let j = i + 1; j < J.turns.length; j++) {
      const A = J.turns[i], B = J.turns[j];
      if (A.inLane === B.inLane) continue;
      let min = Infinity; const pa = samples[i], pb = samples[j];
      for (let p = 0; p < pa.length; p += 2) for (let q = 0; q < pb.length; q += 2) { const d = Math.hypot(pa[p] - pb[q], pa[p + 1] - pb[q + 1]); if (d < min) min = d; }
      if (min < 2.6) { A.conflicts.push(B); B.conflicts.push(A); if (A.rank > B.rank) A.yieldTo.push(B); else if (B.rank > A.rank) B.yieldTo.push(A); }
    }
  }

  // Routing: hop distance between nodes (BFS)
  for (const src of G.nodes.keys()) {
    const d = new Map([[src, 0]]); const q = [src];
    while (q.length) { const c = q.shift(); for (const ln of G.nodes.get(c).lanesOut) if (!d.has(ln.to)) { d.set(ln.to, d.get(c) + 1); q.push(ln.to); } }
    G.dist.set(src, d);
  }

  // Kerb parking slots (left kerb of each directed lane, away from junctions and bus stops)
  for (const lane of G.lanes) {
    if (lane.road === 'R_airport') continue;
    const pos = {};
    // A new bend may shorten the available tangent. Where the usual run
    // does not fit, try one bay centred on the remaining usable length.
    const short=lane.len>=40&&lane.len<44;
    const first=short?(lane.len-3)/2:20;
    for (let s = first; s <= (short?first:lane.len-24); s += 6.4) {
      lane.sample(s, pos);
      const px = pos.x + pos.hz * 1.95, pz = pos.z - pos.hx * 1.95;
      if (nearLoadingBay(lane,px,pz)) continue;
      if (L.BUS_STOPS.some((b) => Math.hypot(b.x - px, b.z - pz) < 15)) continue;
      // A van is 4.5 x 1.82 m. Allow for slight parking variation and check
      // the full kerb-side edge, as the road can bend under either bumper.
      let fits = true;
      for (let d = -2.4; d <= 2.4; d += 0.4) {
        if (!L.isOnRoad(px + d * pos.hx + 1.03 * pos.hz, pz + d * pos.hz - 1.03 * pos.hx)) { fits = false; break; }
      }
      if (!fits) continue;
      G.parking.push({ x: px, z: pz, yaw: Math.atan2(pos.hx, pos.hz), lane: lane.id });
    }
  }
  return G;
}

// Nearest lane whose direction matches and whose centre-line passes close to (x,z).
export function findLane(G, x, z, dx, dz, maxD = 4) {
  let best = null, bd = maxD;
  for (const ln of G.lanes) {
    if (ln.dx * dx + ln.dz * dz < 0.7) continue;
    const pr = ln.project(x, z);
    if (pr.d < bd) { bd = pr.d; best = { lane: ln, s: pr.s }; }
  }
  return best;
}
