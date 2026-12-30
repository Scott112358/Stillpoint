// Airport: parked, taxiing, taking off and landing jets at Merrowby Airport. Climb-outs head south over the sea.
// State only: each plane is {x, z, alt, yaw, pitch, roll, state} plus a plain object3D node; pixel/planes.js draws them.
import * as THREE from 'three';
import { Path } from './graph.js';
import { clamp, damp, dampAngle, angDiff } from './util.js';

const _o = { x: 0, z: 0, hx: 0, hz: 0 };
const SC = 1.22;     // planes are drawn a touch oversized so they read from town
const GEAR_Y = 3.3 * SC; // fuselage-centre height above the runway when rolling

export class Airport {
  constructor(ctx, parent) {
    this.ctx = ctx; this.L = ctx.layout; this.A = this.L.AIRPORT; this.rnd = ctx.rng.fork(8088);
    this.planes = []; this.T = 0;
    const wa = ctx.world?.airport; this.tx = wa?.taxiway?.x ?? 689; this.cz = this.A.runway.z0 + 30;
    const stands = wa?.stands?.length >= 5 ? [wa.stands[2], wa.stands[3], wa.stands[4]] : [{ x: 520, z: -58 }, { x: 520, z: -26 }, { x: 520, z: 6 }];
    const rx = this.A.runway.x;
    stands.forEach((st, i) => {
      const group = new THREE.Object3D(); group.name = `plane_${i}`; parent.add(group);
      const p = { id: `plane_${i}`, kind: 'plane', object3D: group, gear: true, speed: 0, alt: 0, x: st.x, z: st.z, yaw: -Math.PI / 2, pitch: 0, roll: 0, stand: st, state: 'parked', t: 6 + i * 22 + this.rnd() * 6, path: null, s: 0, phase: i, lastWheelSpin: 0 };
      // plane 1 starts mid-approach so something is always happening; planes 0/2 depart/stay
      this.planes.push(p); this._pose(p);
    });
    this.rx = rx; this.vehicles = this.planes;
  }
  _pose(p) {
    p.object3D.position.set(p.x, p.alt + GEAR_Y, p.z); p.object3D.rotation.order = 'YXZ'; p.object3D.rotation.set(p.pitch, p.yaw, p.roll); p.object3D.scale.setScalar(SC);
    p.gear = p.alt < 22 || p.state === 'parked'; // landing gear down
  }
  _route(p, pts) { const xs = new Float32Array(pts.length), zs = new Float32Array(pts.length); pts.forEach((q, i) => { xs[i] = q[0]; zs[i] = q[1]; }); p.path = new Path('taxi', 'taxi', xs, zs); p.s = 0; }
  trigger(i, what) {
    const p = this.planes[i] ?? this.planes[0]; const A = this.A;
    p.object3D.visible = true;
    if (what === 'takeoff') { p.state = 'takeoff'; p.x = this.rx; p.z = this.cz; p.yaw = 0; p.alt = 0; p.speed = 0; p.pitch = 0; p.roll = 0; p.rollT = 0; }
    else if (what === 'climb') { p.state = 'takeoff'; p.x = this.rx; p.z = A.runway.z1 + 40; p.yaw = 0; p.alt = 28; p.speed = 72; p.pitch = -0.22; p.roll = 0; }
    else if (what === 'landing') this._beginApproach(p);
    else if (what === 'taxi') this._beginTaxiOut(p);
    this._pose(p);
  }
  _beginTaxiOut(p) {
    p.state = 'taxi_out'; const st = p.stand, tx = this.tx, cz = this.cz, rx = this.rx;
    this._route(p, [[st.x, st.z], [tx - 22, st.z], [tx, st.z - 14], [tx, cz + 18], [tx + 12, cz], [rx - 22, cz], [rx, cz]]);
  }
  _beginApproach(p) { p.state = 'approach'; p.x = this.rx - 3; p.z = this.A.runway.z1 + 1700; p.alt = (p.z - 70) * Math.tan(0.056); p.speed = 62; p.yaw = Math.PI; p.pitch = 0.0; p.roll = 0; p.gear = true; p.object3D.visible = true; }
  update(dt) {
    if (dt <= 0) return; this.T += dt; const bus = this.ctx.bus;
    for (const p of this.planes) {
      const rz0 = this.A.runway.z0, rz1 = this.A.runway.z1;
      switch (p.state) {
        case 'parked': p.t -= dt; if (p.t <= 0) { if (p.phase % 2 === 0 || this.rnd() < 0.5) this._beginTaxiOut(p); else p.t = 20; } break;
        case 'taxi_out': case 'taxi_in': {
          const sp = p.state === 'taxi_out' ? 9 : 8; p.speed = damp(p.speed, p.path.len - p.s < 14 ? 2.5 : sp, 1.5, dt); p.s = Math.min(p.path.len, p.s + p.speed * dt); p.path.sample(p.s, _o);
          p.x = _o.x; p.z = _o.z; p.yaw = dampAngle(p.yaw, Math.atan2(_o.hx, _o.hz), 2.2, dt); p.alt = 0; p.pitch = 0; p.roll = 0;
          if (p.s >= p.path.len - 0.2) {
            if (p.state === 'taxi_out') { p.state = 'lineup'; p.t = 3 + this.rnd() * 3; p.speed = 0; p.yaw = Math.PI / 2; }
            else { p.state = 'parked'; p.t = 60 + this.rnd() * 140; p.speed = 0; p.yaw = -Math.PI / 2; }
          }
          break;
        }
        case 'lineup': { // turn onto the runway heading south and wait for the go
          p.t -= dt; p.yaw = dampAngle(p.yaw, 0, 1.2, dt); p.speed = 0; p.x = damp(p.x, this.rx, 2, dt);
          if (p.t <= 0 && Math.abs(angDiff(p.yaw, 0)) < 0.05) { p.state = 'takeoff'; p.rollT = 0; }
          break;
        }
        case 'takeoff': {
          p.rollT += dt; p.speed = Math.min(78, p.speed + (p.alt > 0 ? 2.2 : 4.6) * dt);
          p.z += Math.cos(p.yaw) * p.speed * dt; p.x += Math.sin(p.yaw) * p.speed * dt;
          if (p.speed > 55 && p.alt <= 0.01) { p.pitch = damp(p.pitch, -0.2, 1.6, dt); }
          if (p.speed >= 61 && p.alt <= 0.01) { p.alt = 0.05; p.liftedOff = true; bus.emit('life:planeTakeoff', { plane: p, x: p.x, z: p.z, id: p.id }); }
          if (p.alt > 0) {
            const climb = clamp((p.speed - 58) * 0.7, 3, 11.5); p.alt += climb * dt; p.pitch = damp(p.pitch, -0.22, 1.2, dt);
            if (p.z > this.A.runway.z1 + 150) { const yr = clamp((p.z - this.A.runway.z1 - 150) * 0.0006, 0, 0.065); p.yaw += yr * dt * 4.5; p.roll = damp(p.roll, -0.3, 0.9, dt); } // bank gently east out over the sea
          }
          if (p.z > rz1 + 2600 || p.alt > 600) { p.state = 'gone'; p.t = 40 + this.rnd() * 60; p.object3D.visible = false; p.alt = 0; }
          break;
        }
        case 'gone': p.t -= dt; if (p.t <= 0) this._beginApproach(p); break;
        case 'approach': {
          p.z -= p.speed * dt; const zt = p.z - 70; const target = Math.max(0, zt) * Math.tan(0.056);
          p.alt = Math.max(0, damp(p.alt, target, 3, dt) * (zt > 60 ? 1 : 1)); if (p.alt <= 0.02 && zt < 20) p.alt = 0;
          p.pitch = damp(p.pitch, p.alt < 14 ? -0.1 : 0.05, 1.5, dt); p.roll = damp(p.roll, 0, 1.2, dt);
          p.x = damp(p.x, this.rx, 0.4, dt); p.yaw = dampAngle(p.yaw, Math.PI, 0.8, dt);
          if (p.alt <= 0.05 && p.z < 90) { p.state = 'rollout'; p.alt = 0; bus.emit('life:planeLanding', { plane: p, x: p.x, z: p.z, id: p.id }); }
          break;
        }
        case 'rollout': {
          p.speed = Math.max(11, p.speed - (p.speed > 30 ? 5.2 : 2.4) * dt); p.z -= p.speed * dt; p.pitch = damp(p.pitch, 0, 2.5, dt); p.alt = 0;
          if (p.speed <= 11.2 && p.z < this.A.runway.z0 + 160) { p.state = 'taxi_in'; const st = p.stand, tx = this.tx, cz = this.cz; this._route(p, [[this.rx, p.z], [this.rx, cz + 14], [this.rx - 22, cz], [tx + 12, cz], [tx, cz + 18], [tx, st.z - 14], [tx - 22, st.z], [st.x, st.z]]); }
          break;
        }
      }
      p.object3D.visible = p.state !== 'gone'; this._pose(p);
    }
  }
}
