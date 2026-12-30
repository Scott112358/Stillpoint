// Traffic setup split out of traffic.js: the vehicle pool, paint, initial population, lane slots and the
// parked cars (one in sixteen badly parked, nosing into the lane). Mixin on Traffic (this = the Traffic instance).
import * as THREE from 'three';
import { pickWeighted } from './util.js';
import { LAMPS_PER } from './fleet.js';

export const KIND_OF = { hatch: 'car', estate: 'car', van: 'van', taxi: 'taxi', police: 'police', ambulance: 'ambulance', bus: 'bus', fire: 'fire' };
const PAINTS = [0x2f5d46, 0x1f3552, 0xb9bec6, 0xf1efe8, 0xe5d9bd, 0xa8423a, 0xd6a53a, 0x3f7f8c, 0x7d8590, 0x25282e, 0x6b2a36, 0x8fb3cf, 0x8fa58a, 0xc2593b, 0xd9c7a8];
const PAINT_W = [1.2, 1.3, 1.6, 1.6, 0.8, 1, 0.7, 1, 1.2, 1.2, 0.7, 0.7, 0.8, 0.7, 0.6];
const VAN_PAINTS = [0xf4f4f1, 0xf4f4f1, 0xf4f4f1, 0xc8322b, 0x3f7f8c, 0xe5c25a, 0x7d8590];
const PARAMS = { // A max accel, B comfy decel, T headway, S0 min gap, vs speed scale
  hatch: [2.6, 3.2, 1.25, 2.0], estate: [2.4, 3.0, 1.3, 2.1], van: [2.0, 2.8, 1.35, 2.2], taxi: [2.8, 3.4, 1.15, 1.9],
  police: [3.2, 3.6, 1.1, 2.0], ambulance: [2.8, 3.4, 1.15, 2.2], bus: [1.5, 2.4, 1.5, 2.6], fire: [1.9, 3.0, 1.3, 2.4],
};

export const SetupMixin = {
  _makePool() {
    const counts = [['hatch', 18], ['estate', 10], ['van', 8], ['taxi', 8], ['bus', 3], ['police', 2], ['ambulance', 2], ['fire', 2]];
    let n = 0;
    for (const [model, c] of counts) for (let i = 0; i < c; i++) this.pool.push(this._makeVehicle(model, n++));
  },
  _makeVehicle(model, n) {
    const F = this.fleet, sp = F.spec[model], P = PARAMS[model];
    const o = new THREE.Object3D(); o.name = `${model}_${n}`; o.visible = false; this.root.add(o);
    const v = {
      id: `veh_${n}`, kind: KIND_OF[model], model, object3D: o, speed: 0, active: false, parked: false,
      len: sp.len, half: sp.len / 2, wid: sp.wid, R: sp.R, wb: sp.zf - sp.zr, inst: F.allocBody(model), wheelBase: F.allocWheels(4), lampBase: F.allocLamps(LAMPS_PER), glowBase: F.allocGlow(2),
      A: P[0], B: P[1], Th: P[2], S0: P[3], vScale: 1, x: 0, z: 0, yaw: 0, pitch: 0, roll: 0, spin: 0, steer: 0, yawRate: 0,
      path: null, s: 0, n1: null, n2: null, committed: false, turn: null, leaving: null, waitT: 0, braking: false, ind: 0, accel: 0,
      emergency: false, script: null, dwellT: 0, served: new Set(), routeI: 0, dest: null, color: 0xffffff, tint: 0,
      reason: '', moment: null,
    };
    return v;
  },
  _randLaneSlot(minGap = 22) {
    const G = this.G;
    for (let tries = 0; tries < 40; tries++) {
      const ln = G.lanes[Math.floor(this.rnd() * G.lanes.length)];
      if (ln.road === 'R_airport' && this.rnd() < 0.7) continue;
      const s = 8 + this.rnd() * (ln.len - 16);
      let ok = true; for (const u of ln.vehicles) if (Math.abs(u.s - s) < minGap) { ok = false; break; }
      if (ok && this.badParked) for (const c of this.badParked) if (c.obsLane === ln && Math.abs(c.obsProxy.s - s) < minGap) { ok = false; break; }
      if (ok) return { ln, s };
    }
    return null;
  },
  _paintFor(v) {
    let hex;
    if (v.model === 'van') hex = this.rnd.pick ? this.rnd.pick(VAN_PAINTS) : VAN_PAINTS[0];
    else if (v.model === 'taxi') hex = this.rnd() < 0.8 ? 0x1c1e23 : 0x2b2e44;
    else if (v.model === 'bus') hex = 0xc4312b;
    else if (v.model === 'police' || v.model === 'ambulance') hex = 0xffffff;
    else hex = pickWeighted(this.rnd, PAINTS, PAINT_W);
    v.tint = hex;
  },
  _populate() {
    const spawn = (model, n) => { for (let i = 0; i < n; i++) { const v = this._free(model); const sl = this._randLaneSlot(); if (v && sl) this._activate(v, sl.ln, sl.s); } };
    // specials first: the route bus starts right on its loop
    const bus = this._free('bus'); if (bus) {
      bus.isBus = true; bus.routeI = 2; bus.route = this.busSeq;
      const lane = this.G.lanes.find((l) => l.from === this.busSeq[1] && l.to === this.busSeq[2]);
      this._activate(bus, lane, 18, 8); this.bus = bus;
    }
    spawn('police', 1); spawn('ambulance', 1); spawn('taxi', 1); spawn('hatch', 3); spawn('estate', 2); spawn('van', 1);
    for (const v of this.vehicles) if (v.model === 'police') this.police = v; else if (v.model === 'ambulance') this.ambulance = v;
  },
  _parkCars() {
    const F = this.fleet, G = this.G, rnd = this.ctx.rng.fork(991);
    const slots = G.parking.slice();
    // bias towards the middle of town but keep coverage everywhere
    const picks = []; let guard = 0;
    while (picks.length < 18 && guard++ < 4000) {
      const sl = slots[Math.floor(rnd() * slots.length)];
      if (sl.lane.startsWith('Rx_') && sl.lane.endsWith('_' + this.L.NZ + '+')) continue; // keep the prologue kerb clear
      const centre = Math.hypot(sl.x, sl.z); if (rnd() > 1.15 - centre / 420) continue;
      if (picks.some((p) => Math.hypot(p.x - sl.x, p.z - sl.z) < 6.2)) continue;
      picks.push(sl);
    }
    let n = 0;
    for (const sl of picks) {
      const r = rnd(); const model = r < 0.58 ? 'hatch' : r < 0.84 ? 'estate' : r < 0.97 ? 'van' : 'taxi';
      const inst = F.allocBody(model); if (inst < 0) continue;
      const sp = F.spec[model];
      const v = { id: `parked_${n++}`, kind: KIND_OF[model], model, parked: true, active: true, speed: 0, object3D: new THREE.Object3D(), inst, wheelBase: F.allocWheels(4),
        lampBase: -1, glowBase: -1, len: sp.len, half: sp.len / 2, wid: sp.wid, x: sl.x + (rnd() - 0.5) * 0.08, z: sl.z + (rnd() - 0.5) * 0.08, yaw: sl.yaw + (rnd() - 0.5) * 0.02, pitch: 0, roll: 0, spin: rnd() * 6, steer: 0, moment: null };
      if (v.wheelBase < 0) continue;
      // one in sixteen is badly parked: nose out into the lane at an angle (AI drivers steer round it)
      const lane = G.laneById.get(sl.lane);
      if (lane && rnd() < 0.065 && model !== 'van') { const out = 0.55 + rnd() * 0.35; v.x -= lane.dz * out; v.z += lane.dx * out; v.yaw -= 0.11 + rnd() * 0.06; v.badlyParked = lane; }
      v.object3D.position.set(v.x, 0, v.z); v.object3D.rotation.y = v.yaw; this.root.add(v.object3D);
      const hex = model === 'van' ? VAN_PAINTS[Math.floor(rnd() * VAN_PAINTS.length)] : model === 'taxi' ? 0x1c1e23 : pickWeighted(rnd, PAINTS, PAINT_W);
      v.tint = hex; this.parked.push(v);
    }
  },
  _badParked() { for (const v of this.parked) if (v.badlyParked) { this.free.addBadParked(v, v.badlyParked); delete v.badlyParked; } },
};
