// Cars the player drives: their own little hatchback outside Flat 3 Alma Terrace, plus any parked car they take.
// AI traffic sees them through lane "proxies" (entries in a lane's vehicle list that IDM treats as a leader) and
// through hazard points in junction boxes, so queues form behind the player's car and cross traffic waits.
import * as THREE from 'three';
import { LAMPS_PER } from './fleet.js';
import { footprint } from './lateral.js';

export const OWN_CAR_TINT = 0x8f7ccf; // lavender: nothing else in Merrowby is this colour

export class FreeCars {
  constructor(traffic) {
    this.T = traffic; this.cars = new Set(); this.proxyOf = new Map(); this.driven = null; this.statics = [];
    this.lampBase = traffic.fleet.allocLamps(LAMPS_PER); this.glowBase = traffic.fleet.allocGlow(2);
    this.own = this._makeOwn();
    this.origins = new Map();
  }
  _makeOwn() {
    const T = this.T, L = T.L, F = T.fleet, home = L.place('home'); if (!home) return null;
    const inst = F.allocBody('hatch'), wb = F.allocWheels(4); if (inst < 0 || wb < 0) return null;
    const sp = F.spec.hatch;
    // north kerb of the High Street in front of the house, nose east (UK: parked with the traffic flow)
    const x = home.entrance.x + 6.5;
    const road = L.ROADS.find(r=>r.axis==='x'&&r.fixed===L.ZS[L.NZ]&&x>r.start&&x<r.end);
    const roadZ = L.centre(road,x);
    const side = Math.sign(home.entrance.z - roadZ) || -1;
    const z = roadZ + side * (L.ROAD_W / 2 - sp.wid / 2 - 0.12);
    const v = { id: 'player_car', kind: 'car', model: 'hatch', parked: true, active: true, own: true, speed: 0, object3D: new THREE.Object3D(), inst, wheelBase: wb,
      lampBase: -1, glowBase: -1, len: sp.len, half: sp.len / 2, wid: sp.wid, R: sp.R, wb: sp.zf - sp.zr, x, z, yaw: side < 0 ? Math.PI / 2 : -Math.PI / 2, pitch: 0, roll: 0, spin: 0, steer: 0, y: 0, moment: null,
      name: 'your car' };
    v.yaw -= Math.atan(L.centre(road,x+.5)-L.centre(road,x-.5));
    v.object3D.name = 'player_car'; v.object3D.position.set(x, 0, z); v.object3D.rotation.y = v.yaw; T.root.add(v.object3D);
    v.tint = OWN_CAR_TINT;
    // clear any town car that was parked on that spot
    for (let i = T.parked.length - 1; i >= 0; i--) { const p = T.parked[i]; if (Math.hypot(p.x - x, p.z - z) < 7) { p.active = false; T.parked.splice(i, 1); } }
    T.parked.push(v); this.cars.add(v);
    return v;
  }
  // The player starts driving v (or stops: v = null).
  setDriven(v) {
    const old = this.driven;
    if (old && old !== v) { old.lampBase = -1; old.glowBase = -1; }
    this.driven = v;
    if (v && !v.own && !this.origins.has(v)) this.origins.set(v,{x:v.x,z:v.z,yaw:v.yaw});
    if (v) { this.cars.add(v); if (this.lampBase >= 0) { v.lampBase = this.lampBase; v.glowBase = this.glowBase; } }
  }
  // Sync a player car's node to its x/y/z/yaw right away.
  render(v) {
    v.object3D.position.set(v.x, v.y || 0, v.z); v.object3D.rotation.y = v.yaw;
  }
  // ── traffic awareness ──
  _clearProxies() {
    for (const list of this.proxyOf.values()) for (const p of list) { if (!p.path) continue; const a = p.path.vehicles, i = a.indexOf(p); if (i >= 0) { a[i] = a[a.length - 1]; a.pop(); } p.path = null; }
    for (const p of this.statics) { const a = p.path?.vehicles; if (a) { const i = a.indexOf(p); if (i >= 0) { a[i] = a[a.length - 1]; a.pop(); } } p.path = null; }
    this.statics.length = 0;
  }
  sync() {
    this._clearProxies();
    const G = this.T.G, now = this.T.T;
    for (const v of this.cars) {
      if (v.active === false) continue;
      if ((v.speed || 0) > 0.3 || v.movedAt == null) v.movedAt = (v.speed || 0) > 0.3 ? now : -1e9;
      let list = this.proxyOf.get(v); if (!list) this.proxyOf.set(v, list = []);
      let n = 0;
      const hx = Math.sin(v.yaw), hz = Math.cos(v.yaw), vx = (v.vx ?? hx * (v.speed || 0)), vz = (v.vz ?? hz * (v.speed || 0));
      const add = (path, s, dx, dz, lat) => {
        const p = list[n] || (list[n] = { id: `proxy_${v.id}_${n}`, isProxy: true, car: v, s: 0, half: 0, wid: 0, lat: 0, speed: 0, path: null });
        n++;
        const c = Math.abs(hx * dx + hz * dz), sn = Math.sqrt(Math.max(0, 1 - c * c)); p.s = s; p.half = c * v.half + sn * v.wid / 2;
        p.wid = c * v.wid + sn * v.len; p.lat = lat; // lat: metres right of the lane centre (AI cars can pass it if there is room)
        p.speed = Math.max(0, vx * dx + vz * dz); p.path = path; path.vehicles.push(p);
      };
      for (const ln of G.lanes) {
        const { s, lat, hx: dx, hz: dz } = ln.local(v.x, v.z);
        if (s >= -3 && s <= ln.len + 3 && Math.abs(lat) < 2.1) add(ln, Math.max(0, Math.min(ln.len, s)), dx, dz, lat);
      }
      // inside a junction box: every turn path that passes under the car
      for (const J of G.junctions) {
        const reach = (J.node.radius || 6) + 5;
        if (Math.abs(v.x - J.x) > reach || Math.abs(v.z - J.z) > reach) continue;
        for (const t of J.turns) {
          const pr = t.project(v.x, v.z);
          if (pr.d < 1.9) {
            const {hx, hz} = t.sample(pr.s, {});
            add(t, pr.s, hx, hz, 0);
          }
        }
      }
    }
    // badly parked town cars poking out into a lane: static obstacles AI drivers steer round
    const bad = this.T.badParked; if (bad) for (const c of bad) {
      if (c.active === false || c.driven || c.dynamic || this.cars.has(c) || !c.obsLane) continue;
      const p = c.obsProxy; p.path = c.obsLane; c.obsLane.vehicles.push(p); this.statics.push(p);
    }
  }
  // set up a badly parked car once (it does not move unless the player takes it)
  addBadParked(c, lane) {
    const f = footprint(lane, c);
    c.obsLane = lane; c.obsProxy = { id: `obst_${c.id}`, isProxy: true, isObstacle: true, car: null, parkedCar: c, s: (f.sR + f.sF) / 2, half: (f.sF - f.sR) / 2, lat: (f.latL + f.latR) / 2, wid: f.latR - f.latL, speed: 0, path: null };
    (this.T.badParked ||= []).push(c);
  }
  // Hazard points (front / middle / rear) for the pedestrian-avoidance sampler.
  hazards(addPoint) {
    for (const v of this.cars) {
      if (v.active === false) continue;
      const hx = Math.sin(v.yaw), hz = Math.cos(v.yaw), k = v.half - 0.7;
      addPoint(v.x + hx * k, v.z + hz * k); addPoint(v.x, v.z); addPoint(v.x - hx * k, v.z - hz * k);
    }
  }
  // A borrowed car abandoned on the line must survive a reload too. Restore
  // each previous car to its original slot before applying a different save.
  borrowed() {
    return [...this.origins.keys()].map(({id,x,z,yaw})=>({id,x,z,yaw}));
  }
  restoreBorrowed(list) {
    const place = (v,s) => {
      Object.assign(v,{x:s.x,z:s.z,yaw:s.yaw,dynamic:false,driven:false,vx:0,vz:0,speed:0});
      this.render(v);
    };
    for (const [v,origin] of this.origins) { place(v,origin); this.cars.delete(v); }
    this.origins.clear();
    for (const s of list || []) {
      const v = this.T.parked.find(p=>!p.own && p.id===s.id);
      if (!v || ![s.x,s.z,s.yaw].every(Number.isFinite)) continue;
      this.origins.set(v,{x:v.x,z:v.z,yaw:v.yaw});
      this.cars.add(v); place(v,s);
    }
    if (this.T.solid) this.T.solid.staticDirty=true;
  }
  serialize() { const v = this.own; return v ? { x: +v.x.toFixed(2), z: +v.z.toFixed(2), yaw: +v.yaw.toFixed(3) } : null; }
  load(s) {
    const v = this.own; if (!v || !s || !Number.isFinite(s.x)) return;
    v.x = s.x; v.z = s.z; v.yaw = s.yaw || 0; v.speed = 0; v.vx = v.vz = 0; this.render(v); this.T.solid && (this.T.solid.staticDirty = true);
  }
}
