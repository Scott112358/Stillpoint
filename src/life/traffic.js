// Road traffic simulation: IDM car-following on the lane graph, signal/give-way junction logic, pedestrian
// awareness, buses on a route with stops, emergency runs, parked cars, scripted vehicles. Allocation-free hot loops.
import * as THREE from 'three';
import { Fleet } from './fleet.js';
import { buildGraph, findLane } from './graph.js';
import { FreeCars } from './freecars.js';
import { clamp, damp, dampAngle, angDiff, nightOf, pickWeighted } from './util.js';
import { runningOffset, latAt, latStep, latRebase, latClear, moveLat } from './lateral.js';
import { OvertakeMixin } from './overtake.js';
import { ManoeuvreMixin } from './manoeuvres.js';
import { OpsMixin } from './traffic-ops.js';
import { Drivers } from './drivers.js';
import { SetupMixin } from './traffic-setup.js';

const MAX_BRAKE = 9.5;
const _o = { x: 0, z: 0, hx: 0, hz: 0 }, _o2 = { x: 0, z: 0, hx: 0, hz: 0 };

export class Traffic {
  constructor(ctx, parent, signals) {
    this.ctx = ctx; this.L = ctx.layout; this.signals = signals;
    this.rnd = ctx.rng.fork(4177);
    this.G = buildGraph(ctx.layout);
    this.fleet = new Fleet();
    this.root = new THREE.Group(); this.root.name = 'life-vehicle-nodes'; parent.add(this.root);
    this.vehicles = []; this.parked = []; this.pool = [];
    this.T = 0; this.hz = new Float32Array(192); this.hzN = 0; this.hzMoving = new Uint8Array(96);
    this.nearMissCool = 0; this.popTimer = 0; this.emergT = rnd0(this.rnd, 18, 30); this.emergFlip = 0;
    this.sirens = []; this.holds = []; this.dirty = true; this.busSeq = this._busSeq(); this.bus = null; this.scriptBusV = null;
    this.camPos = ctx.camera.position;
    this.ovStats = { started: 0, squeezes: 0, done: 0, aborted: 0, cancelled: 0, backups: 0, uturns: 0, uturnsDone: 0, reroutes: 0, breakdowns: 0, removed: 0, refused: {}, abortWhy: {}, log: [] };
    this.ovGhosts = []; this.drivers = new Drivers(this); this.jev = null;
    // hook stops onto lanes
    this._stopsOnLanes();
    this._makePool();
    this._parkCars();
    this.free = new FreeCars(this);
    this._badParked();
    this._populate();
  }

  // ───────────────────────────── setup ─────────────────────────────
  _busSeq() {
    const ids = [...this.L.BUS_ROUTE].reverse(); // anticlockwise: eastbound along the High Street, matching the prologue
    const seq = []; const nodeOf = (id) => this.G.nodes.get(id);
    for (let i = 0; i < ids.length; i++) {
      const a = nodeOf(ids[i]), b = nodeOf(ids[(i + 1) % ids.length]);
      const dk = Math.sign(b.k - a.k), dl = Math.sign(b.l - a.l);
      let k = a.k, l = a.l;
      while (k !== b.k || l !== b.l) { seq.push(`I_${k}_${l}`); k += dk; l += dl; }
    }
    return seq;
  }
  _stopsOnLanes() {
    this.stops = [];
    for (const st of this.L.BUS_STOPS) {
      // route lane that passes closest to the stop with the correct travel direction
      let best = null;
      for (let i = 0; i < this.busSeq.length; i++) {
        const a = this.busSeq[i], b = this.busSeq[(i + 1) % this.busSeq.length];
        const lane = this.G.lanes.find((ln) => ln.from === a && ln.to === b); if (!lane) continue;
        const pr = lane.project(st.x, st.z);
        if (!best || pr.d < best.d) best = { lane, s: pr.s, d: pr.d };
      }
      if (!best) continue;
      const stop = { ...st, lane: best.lane, s: best.s, front: best.s + 1.8, farSide: best.d > 7 };
      (best.lane.busStops ||= []).push(stop); this.stops.push(stop);
    }
  }
  _free(model) { for (const v of this.pool) if (v.model === model && !v.active && v!==this.bus) return v; return null; }
  _activate(v, ln, s, speed, script = null) {
    v.active = true; v.object3D.visible = true; this._paintFor(v);
    v.script = script; v.emergency = false; v.dwellT = 0; v.committed = false; v.leaving = null; v.turn = null; v.waitT = 0; v.ind = 0; v.dest = null;
    v.vScale = 0.88 + this.rnd() * 0.22; v.served.clear(); v.moment = null;
    v.activations = (v.activations || 0) + 1; v.broken = false; v.hazard = false; v.yieldUntil = 0; v.pulledOver = false; v.pullIn = null; v.pullOut = false;
    this._place(v, ln, s); v.speed = speed ?? ln.limit * 0.6 * v.vScale;
    if (!this.vehicles.includes(v)) this.vehicles.push(v);
    this.dirty = true; this.listDirty = true;
    return v;
  }
  _place(v, ln, s) {
    if (v.path) this._detach(v);
    v.path = ln; v.s = s; ln.vehicles.push(v);
    v.lat = 0; v.lm = null; v.latGoal = null; v.latSlope = 0; v.ov = null; v.blockT = 0; v.blockKey = null; v.strategy = null; v.jevPending = false; v.jWait = 0; v.exitBlocked = false; v.reversing = false;
    ln.sample(s, _o); const lat=runningOffset(v,ln,s); v.x = _o.x-_o.hz*lat; v.z = _o.z+_o.hx*lat; v.yaw = Math.atan2(_o.hx, _o.hz); v.prevYaw = v.yaw;
    v.n1 = this._pickTurn(v, ln); v.n2 = v.n1 ? v.n1.nexts[0] : null;
    this._sync(v);
  }
  _detach(v) {
    if (v.path) { const a = v.path.vehicles, i = a.indexOf(v); if (i >= 0) { a[i] = a[a.length - 1]; a.pop(); } }
    if (v.turn) v.turn.junction.occupants.delete(v);
    if (v.leaving) v.leaving.occupants.delete(v);
    v.committed = false; v.leaving = null; v.turn = null;
  }
  _deactivate(v) {
    this._detach(v); v.path = null; v.active = false; v.object3D.visible = false; v.speed = 0;
    const i = this.vehicles.indexOf(v); if (i >= 0) this.vehicles.splice(i, 1);
    this.dirty = true; this.listDirty = true;
  }
  // ───────────────────────────── routing ─────────────────────────────
  _pickTurn(v, lane) {
    const ex = lane.nexts; if (!ex.length) return null; if (ex.length === 1) return ex[0];
    if (v.goalLane && this.goalTurn) { const g = this.goalTurn(v, lane, ex); if (g) return g; } // PHONES: dispatched units head for their scene / station
    if (v.script) { return ex.find((t) => t.turn === (v.script.turn || 'straight')) || ex[0]; }
    const G = this.G;
    let dest = v.dest;
    if (v.isBus) {
      const seq = this.busSeq; if (seq[v.routeI] === lane.to) dest = seq[(v.routeI + 1) % seq.length]; else dest = seq[v.routeI];
    }
    if (dest) {
      if (lane.to === dest) { // arrived: new destination for free-roaming emergency vehicles
        if (v.emergency) { v.dest = this._randNode(lane.to); dest = v.dest; } else dest = null;
      }
    }
    if (dest) {
      let best = null, bd = 1e9;
      for (const t of ex) { const d = (G.dist.get(t.outLane.to)?.get(dest) ?? 99) + (t.turn === 'straight' ? 0 : 0.01 + this.rnd() * 0.02); if (d < bd) { bd = d; best = t; } }
      if (best) return best;
    }
    const w = ex.map((t) => (t.turn === 'straight' ? 0.58 : t.turn === 'left' ? 0.21 : t.turn === 'right' ? 0.21 : 0) * (t.outLane.road === 'R_airport' ? (v.model === 'taxi' || v.model === 'van' ? 1.2 : 0.4) : 1));
    return pickWeighted(this.rnd, ex, w);
  }
  _randNode(except) {
    const ids = [...this.G.nodes.keys()].filter((i) => i !== except && i !== 'AIRPORT');
    return ids[Math.floor(this.rnd() * ids.length)];
  }

  // ───────────────────────────── pedestrians ─────────────────────────────
  _addPed(x, z, moving) {
    const n = this.hzN;
    // Include both sides of the actual curved streets and their approach strip.
    if (n >= 78 || !this.L.isOnRoad(x, z, 1.6)) return;
    this.hz[n * 2] = x; this.hz[n * 2 + 1] = z; this.hzMoving[n] = moving ? 1 : 0; this.hzN = n + 1;
  }
  _gatherPeds() {
    this.hzN = 0;
    const P = this.ctx.player, pl = P?.position; if (pl && !P.driving && !P.riding) this._addPed(pl.x, pl.z, 1);
    const list = this.ctx.npcs?.list;
    if (list) for (let i = 0; i < list.length; i++) { const h = list[i]; const p = h.position || h.object3D?.position; if (!p || h.object3D?.visible === false || h.inVehicle || h.onBus || h.driving) continue; this._addPed(p.x, p.z, 1); }
    this.hzPeds = this.hzN; // player-car hazard points follow; they never count as near misses
    this.free.hazards(this._hzAdd || (this._hzAdd = (x, z) => this._addPed(x, z, 0)));
    // Reserve three samples per work vehicle after the usual 78 hazards.
    // Their lanes can curve beyond the straight-road pedestrian filter.
    const fleet = this.ctx.town?.rural?.trafficPoses;
    if (fleet) for (const p of fleet) {
      if (!p.driver || p.x < -196) continue;
      const hx = Math.sin(p.yaw), hz = Math.cos(p.yaw);
      for (let d = -1.5; d <= 1.5 && this.hzN < this.hzMoving.length; d += 1.5) {
        const i = this.hzN++;
        this.hz[i * 2] = p.x + d * hx; this.hz[i * 2 + 1] = p.z + d * hz;
        this.hzMoving[i] = 0;
      }
    }
  }
  _pointAhead(v, dist, out) {
    let p = v.path, s = v.s + dist;
    if (s > p.len && v.n1) { s -= p.len; p = v.n1; if (s > p.len) { const q = v.n2 || (p.kind === 'turn' ? p.nexts[0] : null); if (q) { s -= p.len; p = q; } } }
    p.sample(s, out);
    const l = runningOffset(v,p,s,p===v.path?latAt(v,s):0); if (l) { out.x -= out.hz * l; out.z += out.hx * l; }
    return out;
  }

  // ───────────────────────────── junction gating ─────────────────────────────
  _canEnter(v, dStop) {
    const path = v.path, T = v.n1, J = path.junction; if (!J) return true;
    const spd = v.speed;
    if (J.hold && !v.script && !v.committed) return false;
    if (J.signal && J.ctl) {
      const st = J.ctl.stateFor(path.axis);
      if (st === 'red') {
        const hard = spd * spd / (2 * 7.5);
        if (v.emergency && spd < 9.5 && J.occupants.size === 0) { /* allowed cautiously, checked below */ }
        else if (hard > dStop + 0.5) { /* cannot physically stop */ }
        else return false;
      } else if (st === 'amber') {
        const bd = spd * spd / (2 * 4.2);
        if (dStop > bd - 0.5 && !v.committed) return false;
      }
    }
    if (T) {
      v.exitBlocked = false;
      for (const o of J.occupants) { if (o !== v && o.turn && T.conflicts.includes(o.turn)) return false; }
      if (!v.impatient) for (let i = 0; i < T.yieldTo.length; i++) {
        const T2 = T.yieldTo[i], ln2 = T2.inLane;
        if (J.signal && J.ctl && J.ctl.stateFor(ln2.axis) === 'red' && !v.emergency) continue;
        // only the head of that queue can reach the junction first (cars stuck behind a waiting right-turner cannot)
        let head = null; for (let k = 0; k < ln2.vehicles.length; k++) { const u = ln2.vehicles[k]; if (!u.isProxy && !u.committed && (!head || u.s > head.s)) head = u; }
        if (head && head.n1 === T2 && ln2.len - head.s < 26) return false;
      }
      if (this._exitBlocked(T)) { v.exitBlocked = true; return false; }
      // give way to the player's car bearing down on the junction
      const pc = this.free.driven;
      if (pc && pc.speed > 1.5 && !v.emergency) {
        const dx = J.x - pc.x, dz = J.z - pc.z, d = Math.hypot(dx, dz), hx = Math.sin(pc.yaw), hz = Math.cos(pc.yaw);
        const toward = (dx * hx + dz * hz) / (d || 1), same = hx * path.dx + hz * path.dz > 0.7;
        if (d < 34 && toward > 0.6 && (d - 6) / pc.speed < 2.8 && !same) return false;
      }
      if (v.emergency && J.signal && J.ctl.stateFor(path.axis) === 'red') {
        for (let i = 0; i < T.conflicts.length; i++) { const ln2 = T.conflicts[i].inLane; for (let k = 0; k < ln2.vehicles.length; k++) if (ln2.len - ln2.vehicles[k].s < 32 && ln2.vehicles[k].speed > 1) return false; }
      }
      const out = T.outLane; if (out) for (let k = 0; k < out.vehicles.length; k++) { const u = out.vehicles[k]; if (u.s - u.half < v.len + 2.5 && !(u.ovGhost && latClear(v, u))) return false; }
    }
    return true;
  }
  _commit(v) {
    const J = v.path.junction; v.committed = true; v.turn = v.n1; v.impatient = false; v.jWait = 0; if (J) J.occupants.add(v);
  }

  // ───────────────────────────── per-vehicle step ─────────────────────────────
  _idm(v, gap, vo) {
    if (gap < 0.05) gap = 0.05;
    const sp = v.speed, dv = sp - vo;
    const sStar = v.S0 + Math.max(0, sp * v.Th + (sp * dv) / (2 * Math.sqrt(v.A * v.B)));
    const r = sStar / gap; return -v.A * r * r;
  }
  _step(v, dt) {
    const path = v.path; let spd = v.speed;
    const sc = v.script;
    let vd = (sc ? sc.speed : path.limit * v.vScale * (v.emergency ? 1.35 : 1) * (this.speedMul || 1)); if (v.isBus && vd > 9.5) vd = 9.5;
    if (!sc && path.kind === 'lane' && v.n1) {
      const rem = path.len - v.s - v.half;
      if (rem < 70) { const vt = Math.min(v.n1.limit * v.vScale, vd); const lim = Math.sqrt(vt * vt + 2 * 2.3 * Math.max(0, rem)); if (lim < vd) vd = lim; }
    }
    let aInt = 0; let reason = '';
    if (sc) {
      let a;
      if (sc.halt) a = spd > 0.02 ? -sc.decel : 0; else a = sc.accel * (1 - Math.pow(spd / Math.max(vd, 0.1), 3));
      v.accel = a; spd = Math.max(0, spd + a * dt); if (sc.halt && spd < 0.05) spd = 0; v.speed = spd;
      v.braking = sc.halt && spd > 0.1;
      this._advance(v, spd * dt); return;
    }
    if (v.ov?.phase === 'uturn') { this._uturnRun(v, dt); return; }
    // leader on this path / next paths (vehicles side by side, e.g. one passing the other, are not leaders)
    let gap = 1e9, vl = 0, ld = null;
    const pv = path.vehicles; const front = v.s, ov = v.ov, by = ov && (ov.phase === 'out' || ov.phase === 'pass' || ov.phase === 'signal');
    for (let i = 0; i < pv.length; i++) {
      const u = pv[i]; if (u === v || u.s <= front || latClear(v, u)) continue;
      if (by && (u === ov.ref || (u.speed < 0.6 && u.s - u.half < ov.sF + 0.5 && u.s + u.half > ov.sR - 0.5))) continue; // what we are driving round
      const g = u.s - front - u.half - v.half; if (g < gap) { gap = g; vl = u.speed; ld = u; }
    }
    // vehicles just starting a different turn out of the same lane (paths overlap for the first few metres)
    const sibs = path.kind === 'lane' ? (path.len - front < 12 ? path.nexts : null) : path.inLane?.nexts;
    if (sibs) for (let k = 0; k < sibs.length; k++) {
      const t = sibs[k]; if (t === path || t === v.n1) continue;
      const a1 = t.vehicles; for (let i = 0; i < a1.length; i++) { const u = a1[i]; if (u === v || u.isProxy || u.s > 8) continue; const g = (path.kind === 'lane' ? path.len - front + u.s : u.s - front) - u.half - v.half; if (g > -v.half && g < gap) { gap = g; vl = u.speed; ld = u; } }
    }
    if (gap > 60 && v.n1) {
      const rem = path.len - front;
      const a1 = v.n1.vehicles; for (let i = 0; i < a1.length; i++) { const u = a1[i]; if (latClear(v, u)) continue; const g = rem + u.s - u.half - v.half; if (g < gap) { gap = g; vl = u.speed; ld = u; } }
      const n2 = v.n2 || (v.n1.kind === 'turn' ? v.n1.nexts[0] : null);
      if (gap > 60 && n2) { const a2 = n2.vehicles; for (let i = 0; i < a2.length; i++) { const u = a2[i]; if (u === v || latClear(v, u)) continue; const g = rem + v.n1.len + u.s - u.half - v.half; if (g < gap) { gap = g; vl = u.speed; ld = u; } } }
    }
    // stop a little further back from something you mean to drive round, so there is room to pull out
    const room = !ov && ld && gap < 30 && this._isObstacle(ld) === true ? 2.4 : 0;
    if (gap < 80) { const a = this._idm(v, gap - room, vl); if (a < aInt) { aInt = a; reason = ld?.isProxy && ld.car ? 'player' : 'leader'; } }
    // junction stop line
    if (path.kind === 'lane' && path.junction && !v.committed && v.n1) {
      const dStop = path.stopS - (v.s + v.half);
      if (dStop < 75) {
        if (this._canEnter(v, dStop)) { if (dStop < 0.4) this._commit(v); }
        else { const a = this._idm(v, Math.max(dStop, 0.05) + v.S0 - 1.2, 0); if (a < aInt) { aInt = a; reason = 'junction'; } }
      }
    }
    // PHONES: a dispatched unit stops at its scene / station as if at a stop line
    if (v.stopLane === path) { const a = this._idm(v, Math.max(v.stopAt - v.s - v.half, 0.05) + v.S0 - 0.6, 0); if (a < aInt) { aInt = a; reason = 'scene'; } }
    // bus stops: pull in to the kerb, dwell, pull out (traffic behind gives way)
    if (v.isBus) {
      if (v.dwellT > 0) {
        v.dwellT -= dt; aInt = -MAX_BRAKE; reason = 'dwell';
        if (v.dwellT <= 0 && (this.busHold?.(v, v.dwellStop) || !this._busCanLeave(v))) v.dwellT = 0.3;
        if (v.dwellT <= 0) {
          this.ctx.bus.emit('life:busDeparted', { stopId: v.dwellStop.id, bus: v });
          v.served.add(v.dwellStop.id); v.dwellStop = null;
          if ((v.lat || 0) < -0.2) { v.pullOut = true; moveLat(v, v.s, Math.min(v.s + 15, Math.max(v.s + 7, path.stopS - 3)), 0); }
        }
      } else if (path.busStops && !v.notInService) { // LIVES: no driver on shift = the 7 runs "not in service" past the stops
        for (const st of path.busStops) {
          if (v.served.has(st.id)) continue;
          const g = st.front - (v.s + v.half); if (g < -0.5 || g > 130) continue;
          this._busKerb(v, st, g);
          const a = this._idm(v, g + v.S0 - 0.5, 0); if (a < aInt) { aInt = a; reason = 'busstop'; }
          if (g < 1.2 && spd < 0.25) { v.dwellT = 6.5 + this.rnd() * 4; v.dwellStop = st; spd = 0; this.ctx.bus.emit('life:busArrived', { stop: st, stopId: st.id, name: st.name, bus: v }); }
        }
      }
    }
    // pedestrians (sampled along the path the car will actually take, lateral offset included)
    let pi = -1;
    if (this.hzN) {
      const Lk = 7 + spd * 1.9; let pg = 1e9, pgCar = false; const nP = this.hzPeds ?? this.hzN;
      const skipPed = by && ov.kind === 'ped';
      for (let k = 1; k <= 5; k++) {
        const d = Lk * (k === 1 ? 0.12 : k === 2 ? 0.3 : k === 3 ? 0.55 : k === 4 ? 0.8 : 1);
        this._pointAhead(v, v.half + d, _o2);
        for (let i = 0; i < this.hzN; i++) {
          const hx = this.hz[i * 2], hz = this.hz[i * 2 + 1], dx = hx - _o2.x, dz = hz - _o2.z;
          // Ease off when passing a person close to the lane, before they step into the braking zone.
          if (i < nP && d < 15 && !v.emergency && dx * dx + dz * dz < 10.24) vd = Math.min(vd, 5 + d * 0.26);
          if (dx * dx + dz * dz < 3.0) { if (skipPed && Math.abs(hx - ov.pedX) < 0.8 && Math.abs(hz - ov.pedZ) < 0.8) continue; if (d < pg) { pg = d; pgCar = i >= nP; pi = i; } break; }
        }
        if (pg < 1e8) break;
      }
      if (pg < 1e8) { const a = this._idm(v, pg - 0.6, 0); if (a < aInt) { aInt = a; reason = pgCar ? 'player' : 'ped'; } }
      if (spd > 5.5) this._nearMiss(v);
    }
    if (reason === 'ped' && pi >= 0) {
      const x = this.hz[pi * 2], z = this.hz[pi * 2 + 1];
      if (Math.abs(x - v.pedX) < 0.5 && Math.abs(z - v.pedZ) < 0.5) v.pedStillT += dt; else { v.pedStillT = 0; v.pedX = x; v.pedZ = z; }
      v.pedIdx = pi;
    } else { v.pedStillT = 0; v.pedIdx = null; }
    // getting round things, making way for sirens, breakdowns
    let cap = Math.min(this._ovUpdate(v, dt, ld, gap, reason), this._yieldStep(v));
    if (v.broken || v.driverEmergency) cap = 0;
    if (v.unparking) { if (v.latGoal == null || (v.lat || 0) > -0.35) v.unparking = false; else cap = Math.min(cap, 0.6); }
    if (v.ov?.phase === 'uturn') return;
    if (cap < vd) vd = cap;
    if (vd < 0.05 && spd > 0.02) { const a = -Math.min(MAX_BRAKE * 0.7, spd / dt); if (a < aInt) aInt = a; }
    // free-road term
    const free = vd < 0.05 ? 0 : v.A * (1 - Math.pow(spd / Math.max(vd, 0.5), 4));
    let a = free + aInt; if (a < -MAX_BRAKE) a = -MAX_BRAKE;
    v.accel = damp(v.accel, a, 12, dt);
    spd += v.accel * dt; if (spd < 0) spd = 0; if (spd < 0.03 && (aInt < -1.5 || vd < 0.05)) spd = 0;
    v.speed = spd; v.reason = reason; if (v.ov?.phase !== 'backup') v.reversing = false;
    v.braking = v.accel < -0.9 || (spd < 0.6 && reason !== '');
    if (spd < 0.3 && reason !== 'red' && reason !== '' && reason !== 'dwell') v.waitT += dt; else if (spd > 2) v.waitT = 0;
    if (v.waitT > 12) v.impatient = true; // sticky until it commits: creeping forward no longer resets it
    this._junctionUnblock(v, dt);
    this._advance(v, spd * dt);
    latStep(v, dt); if (v.pullOut && !v.lm) v.pullOut = false;
    // indicators: turning, pulling out / back in, bus leaving its stop, pulled over, hazards
    if (v.dwellT > 0) v.ind = v.dwellT < 1.6 ? -1 : 0;
    else if (v.ov) { /* set by the manoeuvre */ }
    else if (v.pullOut) v.ind = -1;
    else if (v.pulledOver) v.ind = 1;
    else { const tt = path.kind === 'lane' ? (path.len - v.s < 34 ? v.n1 : null) : path; v.ind = tt ? (tt.turn === 'left' ? 1 : tt.turn === 'right' ? -1 : 0) : 0; }
  }
  _advance(v, ds) {
    v.s += ds;
    while (v.path && v.s >= v.path.len && v.n1) {
      const p = v.path, np = v.n1;
      v.s -= p.len; latRebase(v, p.len); { const a = p.vehicles, i = a.indexOf(v); if (i >= 0) { a[i] = a[a.length - 1]; a.pop(); } }
      v.path = np; np.vehicles.push(v);
      if (p.kind === 'lane') {
        if (!v.committed) this._commit(v);
        if (v.isBus && this.busSeq[v.routeI] === p.to) v.routeI = (v.routeI + 1) % this.busSeq.length;
        v.n1 = np.nexts[0]; v.n2 = null;
      } else {
        if(v.goalLane===np&&!v.stopLane)v.stopLane=np;
        v.leaving = p.junction; v.committed = false; v.served.clear();
        v.n1 = this._pickTurn(v, np); v.n2 = v.n1 ? v.n1.nexts[0] : null; v.waitT = 0;
      }
    }
    if (v.leaving && v.path.kind === 'lane' && v.s > v.half + 1.2) { v.leaving.occupants.delete(v); if (v.turn && v.turn.junction === v.leaving) v.turn = null; v.leaving = null; }
    if (v.path.kind === 'lane' && v.s > v.path.len) v.s = v.path.len;
  }
  _nearMiss(v) {
    if (this.nearMissCool > 0) return;
    const hx = Math.sin(v.yaw), hz = Math.cos(v.yaw);
    for (let i = 0; i < (this.hzPeds ?? this.hzN); i++) {
      const dx = this.hz[i * 2] - v.x, dz = this.hz[i * 2 + 1] - v.z;
      const along = dx * hx + dz * hz, lat = Math.abs(dx * hz - dz * hx);
      if (lat < 1.9 && along > -v.half - 0.5 && along < v.half + 2.2) {
        this.nearMissCool = 5; this.ctx.bus.emit('life:nearMiss', { x: this.hz[i * 2], z: this.hz[i * 2 + 1], speed: v.speed, vehicle: v }); return;
      }
    }
  }
  _sync(v) {
    v.object3D.position.set(v.x, 0, v.z); v.object3D.rotation.y = v.yaw;
  }

  // ───────────────────────────── main update ─────────────────────────────
  update(dt) {
    const ctx = this.ctx;
    const night = nightOf(ctx); this.night = night;
    const wk = ctx.world?.weather; const drift = 1 - Math.exp(-(ctx.time.driftYears || 0) / 4);
    this.speedMul = (wk === 'rain' ? 0.9 : wk === 'fog' ? 0.84 : wk === 'storm' ? 0.78 : 1) * (1 + 0.3 * drift);
    if (dt > 0) {
      this.T += dt; this.nearMissCool = Math.max(0, this.nearMissCool - dt);
      const pf = ctx.perf?.on ? ctx.perf : null; let tp = pf ? performance.now() : 0; // perf: tr.* sub-steps
      this._gatherPeds(); if (pf) tp = pf.lap('tr.peds', tp);
      this.free.sync();
      this._ovProxies(); this._sirenYield(); if (pf) tp = pf.lap('tr.proxies', tp);
      for (let i = 0; i < this.vehicles.length; i++) {
        const v = this.vehicles[i]; if (!v.path) continue;
        this._step(v, dt);
        if (v.ov?.phase === 'uturn') { v.yawRate = 0; v.roll = damp(v.roll, 0, 7, dt); v.spin += (v.reversing ? -1 : 1) * v.speed * dt / v.R; v.steer = v.ov.k === 2 ? 0.5 : -0.5; v.object3D.position.set(v.x, 0, v.z); v.object3D.rotation.y = v.yaw; continue; }
        v.path.sample(v.s, _o);
        const lat = runningOffset(v,v.path,v.s,v.lat||0), sl = v.latSlope || 0;
        const yaw = sl ? Math.atan2(_o.hx - _o.hz * sl, _o.hz + _o.hx * sl) : Math.atan2(_o.hx, _o.hz);
        v.x = _o.x - _o.hz * lat; v.z = _o.z + _o.hx * lat;
        v.yaw = dampAngle(v.yaw, yaw, 16, dt);
        const yr = angDiff(v.prevYaw, v.yaw) / dt; v.prevYaw = v.yaw;
        v.yawRate = damp(v.yawRate, yr, 8, dt);
        v.pitch = damp(v.pitch, clamp(-v.accel * 0.011, -0.05, 0.05), 7, dt);
        v.roll = damp(v.roll, clamp(v.yawRate * v.speed * 0.0045, -0.06, 0.06), 7, dt);
        v.spin += (v.reversing ? -0.9 * dt : v.speed * dt) / v.R;
        v.steer = clamp(Math.atan2(v.wb * v.yawRate, Math.max(v.speed, 1.5)), -0.55, 0.55);
        v.object3D.position.set(v.x, 0, v.z); if (v.object3D.rotation.y !== v.yaw) v.object3D.rotation.y = v.yaw; // (Euler setter recomputes the quaternion: only on change)
      }
      if (pf) tp = pf.lap('tr.steps', tp);
      this._emergency(dt);
      this._breakdowns(dt);
      this._population(dt); if (pf) pf.lap('tr.pop', tp);
      for (let i = this.holds.length - 1; i >= 0; i--) if (this.T > this.holds[i].until) { this.holds[i].J.hold = false; this.holds.splice(i, 1); }
    }
    this.dirty = false;
  }

}
function rnd0(r, a, b) { return a + r() * (b - a); }
Object.assign(Traffic.prototype, SetupMixin, OvertakeMixin, ManoeuvreMixin, OpsMixin);
