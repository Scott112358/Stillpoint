// Traffic operations split out of traffic.js: population manager, emergency runs, spawning, vehicleAt and the
// story's scripted bus. Installed as a mixin on Traffic (this = the Traffic instance).
import { findLane } from './graph.js';
import { pickWeighted, dist2 } from './util.js';

const _o = { x: 0, z: 0, hx: 0, hz: 0 };
export const OpsMixin = {
  // ───────────────────────────── population + emergencies ─────────────────────────────
  _population(dt) {
    this.popTimer -= dt; if (this.popTimer > 0) return; this.popTimer = 2.0;
    const night = this.night ?? 0, target = Math.round(6 + 5 * (1 - night));
    let ordinary = 0; for (const v of this.vehicles) if (!v.isBus && v.model !== 'police' && v.model !== 'ambulance' && !v.script && !v.keep) ordinary++;
    const want = target - 3;
    const cam = this.camPos;
    if (ordinary < want) {
      const model = pickWeighted(this.rnd, ['hatch', 'estate', 'van', 'taxi'], [0.45, 0.25, 0.15, 0.15]);
      const v = this._free(model); if (!v) return;
      for (let t = 0; t < 8; t++) {
        const sl = this._randLaneSlot(26); if (!sl) return;
        sl.ln.sample(sl.s, _o); const d2 = dist2(_o.x, _o.z, cam.x, cam.z);
        if (d2 < 110 * 110) continue;
        this._activate(v, sl.ln, sl.s); return;
      }
    } else if (ordinary > want + 1) {
      let far = null, fd = 130 * 130;
      for (const v of this.vehicles) { if (v.isBus || v.model === 'police' || v.model === 'ambulance' || v.script || v.keep) continue; const d2 = dist2(v.x, v.z, cam.x, cam.z); if (d2 > fd) { fd = d2; far = v; } }
      if (far) this._deactivate(far);
    }
    // last resort: something has been stuck for ages (blocked both ways, gridlock) and nobody is looking
    for (const v of this.vehicles) if ((v.blockT > 45 || v.jWait > 60) && !v.isBus && !v.keep && !v.script && v.model !== 'police' && v.model !== 'ambulance' && !v.ov && dist2(v.x, v.z, cam.x, cam.z) > 60 * 60) { this._deactivate(v); this.ovStats.removed++; break; }
  },
  _emergency(dt) {
    for (let i = this.sirens.length - 1; i >= 0; i--) {
      const v = this.sirens[i]; v.emergencyT -= dt;
      if (v.emergencyT <= 0) this.endEmergency(v);
    }
    this.emergT -= dt; if (this.emergT > 0) return;
    this.emergT = 70 + this.rnd() * 80;
    const v = (this.emergFlip++ & 1) ? this.ambulance : this.police; if (v && v.active) this.startEmergency(v);
  },
  startEmergency(v, secs = 40 + this.rnd() * 25) {
    if (!v || v.emergency) return;
    v.emergency = true; v.emergencyT = secs; v.dest = this._randNode(v.path?.to); this.sirens.push(v);
    this.ctx.bus.emit('life:siren', { on: true, kind: v.kind, id: v.id, x: v.x, z: v.z, vehicle: v });
    this.dirty = true;
  },
  endEmergency(v) {
    v.emergency = false; v.dest = null; const i = this.sirens.indexOf(v); if (i >= 0) this.sirens.splice(i, 1);
    this.ctx.bus.emit('life:siren', { on: false, kind: v.kind, id: v.id, x: v.x, z: v.z, vehicle: v });
  },

  // ───────────────────────────── public helpers ─────────────────────────────
  spawn(kind, o = {}) {
    const model = o.model || (kind === 'car' ? (this.rnd() < 0.7 ? 'hatch' : 'estate') : kind);
    if (!this.fleet.spec[model]) return null;
    const v = this._free(model); if (!v) return null;
    let lane = null, s = 20;
    if (o.laneId) { lane = this.G.laneById.get(o.laneId); s = o.s ?? s; }
    else if (o.x != null) { const f = findLane(this.G, o.x, o.z, o.dx ?? o.dir?.x ?? 1, o.dz ?? o.dir?.z ?? 0, 9); if (f) { lane = f.lane; s = f.s; } }
    if (!lane) { const sl = this._randLaneSlot(20); if (!sl) return null; lane = sl.ln; s = sl.s; }
    this._activate(v, lane, s, o.speed);
    if (o.color != null) { v.tint = o.color; }
    return v;
  },
  vehicleAt(x, z, r = 2) {
    let best = null, bd = r;
    const test = (v) => {
      const dx = x - v.x, dz = z - v.z;
      // Whichever way the body turns, neither projection exceeds the sum of its half extents.
      const reach = bd + v.half + v.wid / 2;
      if (Math.abs(dx) > reach || Math.abs(dz) > reach) return;
      const c = Math.cos(v.yaw), s = Math.sin(v.yaw);
      const lz = dx * s + dz * c, lx = dx * c - dz * s;
      const ex = Math.max(0, Math.abs(lx) - v.wid / 2), ez = Math.max(0, Math.abs(lz) - v.half);
      const d = Math.hypot(ex, ez); if (d < bd) { bd = d; best = v; }
    };
    for (const v of this.vehicles) if (v.path) test(v);
    for (const v of this.parked) if(v.active!==false)test(v);
    return best;
  },
  // Story control of a bus on a straight run (prologue). Returns a handle {object3D, stop(), resume(), ...}.
  scriptBus(o = {}) {
    const PRO = this.L.PROLOGUE, from = o.from || PRO.busFrom, dir = o.dir || from.dir || { x: 1, z: 0 };
    const f = findLane(this.G, from.x, from.z, dir.x, dir.z, 6); if (!f) return null;
    let v = this._free('bus'); if (!v) return null;
    // hold + clear the junctions along the straight run so the bus has the road to itself
    const held = []; let ln = f.lane;
    for (let k = 0; k < 4 && ln; k++) {
      const J = ln.junction; if (!J) break; J.hold = true; held.push(J); this.holds.push({ J, until: this.T + 60 });
      const st = ln.nexts.find((t) => t.turn === 'straight'); ln = st ? st.outLane : null;
    }
    for (const u of [...this.vehicles]) {
      const lane = u.path?.kind === 'lane' ? u.path : u.path?.inLane;
      if (u.path && (u.path.road === f.lane.road || held.some((J) => u.path.junction === J || J.occupants.has(u)) || (lane && held.some((J) => lane.junction === J && lane.len - u.s < 70)))) {
        const sl = this._randLaneSlot(30); if (sl && !held.some((J) => sl.ln.junction === J) && sl.ln.road !== f.lane.road) this._place(u, sl.ln, sl.s); else this._deactivate(u);
      }
    }
    v.isBus = false; v.keep = true;
    const script = { speed: o.cruise ?? o.speed ?? 15, accel: 4.5, decel: 12, halt: false, turn: o.turn || 'straight' };
    this._activate(v, f.lane, f.s, o.speed ?? 14, script);
    const self = this;
    const unhold = () => { for (const J of held) J.hold = false; };
    const handle = {
      id: v.id, vehicle: v, object3D: v.object3D,
      get speed() { return v.speed; }, get position() { return v.object3D.position; },
      stop(hard = true) { v.script.halt = true; v.script.decel = hard ? 14 : 6; },
      resume() { v.script.halt = false; },
      setSpeed(s) { v.script.speed = s; },
      distanceTo(x, z) { return Math.hypot(v.x - x, v.z - z); },
      release() { v.script = null; v.keep = false; v.dest = null; unhold(); },
      remove() { unhold(); self._deactivate(v); },
    };
    this.scriptBusV = handle; this.dirty = true; return handle;
  },
};
