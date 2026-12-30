// PLAY agent: headless traffic soak harness in plain Node (no browser, no WebGL).
// Builds the real life/traffic + signals with a fake ctx and runs sim time fast.
//   node test/play-traffic.mjs soak 900        (15 sim-minutes, audit overlaps/stuck)
//   node test/play-traffic.mjs abandon         (player car abandoned on the High Street)
globalThis.performance ??= { now: () => Date.now() };
import { pathToFileURL } from 'node:url';
import * as L from '../src/core/layout.js';
import { makeRng } from '../src/core/rng.js';
import * as THREE from 'three';
import { Traffic } from '../src/life/traffic.js';
import { Signals } from '../src/life/signals.js';
import { Solid } from '../src/life/solid.js';

export function makeWorld(seed = 1, opts = {}) {
  const handlers = new Map();
  const bus = { on: (e, f) => { (handlers.get(e) || handlers.set(e, []).get(e)).push(f); return () => {}; }, emit: (e, p) => { for (const f of handlers.get(e) || []) f(p); if (opts.log) opts.log(e, p); }, once() {} };
  const camera = { position: new THREE.Vector3(opts.camX ?? 0, 30, opts.camZ ?? 0) }; // traffic only reads the camera position (spawn distance)
  const ctx = { THREE, layout: L, rng: makeRng(seed), camera, bus, qp: (k, d) => (opts.params?.[k] ?? d), params: opts.params || {},
    time: { simDt: 0.05, worldDt: 1, daylight: 1, driftYears: 0, hour: 12, paused: false }, debug: {}, world: null, npcs: opts.npcs || null, player: opts.player || null,
    audio: { play() {} }, brain: opts.brain || { online: false, decide: () => Promise.resolve(null) } };
  const root = new THREE.Group();
  const traffic = new Traffic(ctx, root, null);
  const signals = new Signals(ctx, traffic.G, ctx.rng.fork(31)); traffic.signals = signals;
  const solid = new Solid(traffic, null); traffic.solid = solid;
  ctx.life = { traffic, solid };
  const step = (dt = 0.05) => { signals.update(dt); traffic.update(dt); solid.update(dt); };
  return { ctx, traffic, signals, solid, step, bus };
}

// overlap: oriented-box intersection (SAT) between two vehicles' footprints, shrunk by `shrink`
export function boxOverlap(a, b, shrink = 0.1) {
  const ax = [Math.cos(a.yaw), -Math.sin(a.yaw)], az = [Math.sin(a.yaw), Math.cos(a.yaw)];
  const bx = [Math.cos(b.yaw), -Math.sin(b.yaw)], bz = [Math.sin(b.yaw), Math.cos(b.yaw)];
  const d = [b.x - a.x, b.z - a.z];
  const ea = [a.wid / 2 - shrink, a.half - shrink], eb = [b.wid / 2 - shrink, b.half - shrink];
  for (const ax0 of [ax, az, bx, bz]) {
    const pa = ea[0] * Math.abs(ax[0] * ax0[0] + ax[1] * ax0[1]) + ea[1] * Math.abs(az[0] * ax0[0] + az[1] * ax0[1]);
    const pb = eb[0] * Math.abs(bx[0] * ax0[0] + bx[1] * ax0[1]) + eb[1] * Math.abs(bz[0] * ax0[0] + bz[1] * ax0[1]);
    if (Math.abs(d[0] * ax0[0] + d[1] * ax0[1]) > pa + pb) return false;
  }
  return true;
}


// Soak: run `secs` of sim; every 0.25 s check pairwise footprint overlaps (moving vs moving and moving vs parked)
// and how long each vehicle has been standing still for a reason other than a red light / bus stop.
export function soak(W, secs, { every = 0.25, onTick } = {}) {
  const T = W.traffic, still = new Map(), out = { overlaps: 0, samples: [], maxStill: 0, stillWho: null, longStills: 0, removedStuck: 0, overtakes: 0 };
  const pairSeen = new Map();
  let acc = 0;
  for (let t = 0; t < secs; t += 0.05) {
    W.step(0.05); acc += 0.05; if (acc < every) continue; acc = 0;
    onTick?.(t);
    const vs = T.vehicles.filter((v) => v.path);
    for (const a of vs) {
      const red = a.reason === 'junction' && a.path.junction?.ctl && a.path.junction.ctl.stateFor(a.path.axis) !== 'green';
      const k = (a.speed < 0.15 && !red && a.dwellT <= 0 && !a.broken) ? (still.get(a.id) || 0) + every : 0; still.set(a.id, k);
      if (k > out.maxStill) { out.maxStill = k; out.stillWho = { id: a.id, model: a.model, path: a.path.id, s: +a.s.toFixed(1), reason: a.reason, x: +a.x.toFixed(0), z: +a.z.toFixed(0), t: +t.toFixed(0) }; }
    }
    const all = vs.concat(T.parked.filter((p) => p.active !== false));
    for (let i = 0; i < vs.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = vs[i], b = all[j]; if (Math.abs(a.x - b.x) > 14 || Math.abs(a.z - b.z) > 14) continue;
      if (boxOverlap(a, b, 0.12)) {
        const key = a.id + '|' + b.id; const last = pairSeen.get(key); pairSeen.set(key, t);
        if (last != null && t - last < 1) continue; // count each contact episode once
        const d = (v) => `${v.id}:${v.model}:${v.path?.id ?? 'parked'}@${v.s?.toFixed?.(1)} lat${(v.lat || 0).toFixed(1)} sp${(v.speed || 0).toFixed(1)} ${v.ov?.phase || ''}${v.broken ? ' BROKEN' : ''}${v.pulledOver ? ' PULLED' : ''}${v.pullOut ? ' PULLOUT' : ''}${v.dwellT > 0 ? ' DWELL' : ''}${v.emergency ? ' SIREN' : ''}`;
        out.overlaps++; if (out.samples.length < 12) out.samples.push({ a: d(a), b: d(b), t: +t.toFixed(1), x: +a.x.toFixed(0), z: +a.z.toFixed(0) });
      }
    }
  }
  for (const k of still.values()) if (k > 60) out.longStills++;
  return out;
}


// The player's car left in the eastbound High Street lane; watch traffic queue, then get round it.
export function abandon(seed, secs) {
  const W = makeWorld(seed); const T = W.traffic, own = T.free.own, L = W.ctx.layout;
  const lane = T.G.lanes.find((l) => /^Rx_2_4\+$/.test(l.id)); // eastbound High Street, west of the town centre
  const s0 = 46; const p = { x: 0, z: 0 }; lane.sample(s0, p);
  own.x = p.x; own.z = p.z; own.yaw = Math.atan2(lane.dx, lane.dz); own.speed = 0; own.vx = own.vz = 0; own.movedAt = T.T; T.solid.staticDirty = true;
  const evs = []; W.bus.on('life:overtake', (e) => evs.push(e));
  const log = []; let minClear = Infinity, minClearAt = null, passed = new Set(), maxQueue = 0;
  for (let t = 0; t < secs; t += 0.05) {
    W.step(0.05);
    const behind = lane.vehicles.filter((u) => !u.isProxy && u.s < s0 && s0 - u.s < 60);
    if (process.env.WHY) for (const u of behind) if (u.ovWhy && u.speed < 0.3 && Math.round(t * 20) % 20 === 0) console.log(t.toFixed(0), u.id, u.ovWhy, (u.blockT||0).toFixed(1), JSON.stringify(u.strategy), T._oncoming(u, 60, 6).gap?.toFixed?.(1), T._oncoming(u, 60, 6).who?.id);
    const queued = behind.filter((u) => u.speed < 0.3 && Math.abs(u.lat || 0) < 0.5).length; maxQueue = Math.max(maxQueue, queued);
    for (const u of lane.vehicles) if (!u.isProxy && u.s > s0 + 3) passed.add(u.id);
    // actual clearance between anything over the centre line and oncoming traffic
    for (const u of lane.vehicles) {
      if (u.isProxy || (u.lat || 0) < 1.5) continue;
      for (const o of lane.opp.vehicles) { if (o.isProxy) continue; const d = Math.hypot(u.x - o.x, u.z - o.z) - u.half - o.half; if (d < minClear) { minClear = d; minClearAt = { t: +t.toFixed(1), who: u.id, lat: +(u.lat).toFixed(2), oncoming: o.id }; } }
    }
    if (Math.round(t * 20) % 40 === 0) log.push({ t: +t.toFixed(0), queued, behind: behind.map((u) => `${u.id}@${u.s.toFixed(0)}:${u.speed.toFixed(1)}${u.ov ? ':' + u.ov.phase : ''}`).join(' '), passed: passed.size });
  }
  const mine = evs.filter((e) => e.lane === lane.id);
  console.log(JSON.stringify({ seed, lane: lane.id, carAt: { x: +own.x.toFixed(1), z: +own.z.toFixed(1) }, maxQueue, passedTheCar: passed.size, overtakes: mine, minClearanceToOncomingWhileOut: Number.isFinite(minClear) ? +minClear.toFixed(2) : null, minClearAt, drivers: T.drivers.stats }, null, 1));
  console.log(log.map((l) => `${l.t}s queued=${l.queued} passed=${l.passed} | ${l.behind}`).join('\n'));
  return { W, evs };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2] || 'soak';
  if (mode === 'abandon') abandon(+(process.env.SEED || 1), +(process.argv[3] || 240));
  if (mode === 'soak') {
    const secs = +(process.argv[3] || 900);
    for (const seed of (process.env.SEEDS || '1').split(',').map(Number)) {
      const W = makeWorld(seed); const t0 = Date.now();
      const r = soak(W, secs);
      const o = W.traffic.ovStats;
      console.log(JSON.stringify({ seed, secs, ms: Date.now() - t0, ...r, ov: { started: o.started, squeezes: o.squeezes, done: o.done, aborted: o.aborted, abortWhy: o.abortWhy, cancelled: o.cancelled, backups: o.backups, uturns: o.uturns, reroutes: o.reroutes, breakdowns: o.breakdowns, removed: o.removed, refused: o.refused }, drivers: W.traffic.drivers.stats }, null, 0));
    }
  }
}
