import { villageText } from '../core/village-name.js';
// A double-ended woodland tram. State and events retain the train contract for
// the mixer, renderer, signal box and story. All movement uses simulation time.
import * as THREE from 'three';
import { railPose, railStops, end, corner, straight, tramLength, tramWidth } from '../core/rail-line.js';
import { scan, caution, hazardName } from './rail-driver.js';

const dwellTime = 8, cruise = 14, brake = 3, margin = 1.4;
const last = railStops.length - 1;
const valid = n => Number.isInteger(n) && n >= 0 && n <= last;

export class Train {
  constructor(ctx, parent) {
    this.ctx = ctx;
    this.group = new THREE.Object3D(); this.group.name = 'train'; parent.add(this.group);
    this.vehicle = { id:'train', kind:'train', object3D:this.group, length:tramLength, half:tramLength/2, wid:tramWidth, solidPad:0 };
    this.stops = railStops;
    this.reset(1, 1); // Merrowby Central
  }
  get position() { return this.group.position; }
  get at() { return this.state === 'dwell' ? railStops[this.i] : null; }
  get next() { return railStops[this.i + this.dir]; }
  get passengers() { return (this.residents?.count() || 0) + (this.ctx.player?.riding?.vehicle === this.vehicle ? 1 : 0); }
  get delayed() { return !!this.hold; }
  reset(i, dir) {
    this.i = i; this.dir = dir; this.s = railStops[i].s;
    this.state = 'dwell'; this.speed = 0; this.dwell = dwellTime;
    this.hold = this.blocker = this.choosing = null; this.crawl = 0; this.limit = 0;
    this.sync();
  }
  sync() {
    const p = railPose(this.s);
    this.x = p.x; this.z = p.z; this.yaw = p.yaw + (this.dir < 0 ? Math.PI : 0);
    this.group.position.set(p.x, this.ctx.world?.rail?.topY ?? .48, p.z);
    this.group.rotation.y = this.yaw;
    Object.assign(this.vehicle, {x:p.x,z:p.z,yaw:this.yaw,speed:this.speed});
    this.residents?.move();
  }
  // Debug/story requests may dispatch an idle tram, never teleport a service.
  arrive(dir = 1) {
    if (this.at && !this.passengers && !this.choosing) {
      if (this.i > 0 && this.i < last) this.dir = dir < 0 ? -1 : 1;
      this.dwell = 0; this.sync();
    }
  }
  status() {
    if (this.hold) return this.hold.clear ? 'Driver checking the line before restarting.' : 'Delayed by ' + hazardName(this.hold.kind) + ' before ' + villageText(this.next.name) + '.';
    if (this.at) return `${villageText(this.at.name)} · leaves in ${Math.ceil(this.dwell)}s for ${villageText(this.next.name)}.`;
    return `Next stop ${villageText(this.next.name)} · ${Math.ceil(Math.abs(this.s-this.next.s))} m.`;
  }
  update(dt) {
    if (!(dt > 0) || !Number.isFinite(dt)) return;
    while (dt > 1e-9) {
      const h = Math.min(dt,.1); dt -= h;
      this.step(h);
    }
  }
  step(dt) {
    const bus = this.ctx.bus;
    if (this.at) {
      if (this.choosing || this.checkPlatform?.()) return;
      this.dwell = Math.max(0, this.dwell-dt);
      if (this.dwell > 1e-8) return;
      const station = this.at.id;
      this.state = 'approach';
      bus.emit('life:trainDeparted', {station});
      bus.emit('life:trainApproach', {dir:this.dir, station:this.next.id});
    }
    const rem = Math.abs(this.next.s-this.s);
    const sight = Math.min(rem, this.speed**2/(2*brake) + margin + 3);
    const hit = scan(this, sight);
    if (hit && !this.hold) {
      caution(this,hit);
      this.notify?.('Tram braking for ' + hazardName(hit.kind) + '.');
    }
    if (this.hold) {
      if (hit) {
        if (this.hold.clear || hit.kind !== this.hold.kind || (this.blocker && hit.actor !== this.blocker)) caution(this,hit);
        this.blocker = hit.actor;
      } else if ((this.hold.clear += dt) + 1e-9 >= (this.hold.choice === 'wait' ? 4 : 1)) {
        if (this.hold.source === 'pending') this.ctx.life.jev.count('tram driver','fallback','wait');
        this.limit = this.hold.choice === 'wait' ? 1.8 : 4;
        this.crawl = 10; this.hold = this.blocker = null;
        this.notify?.('Line clear. Moving off slowly.');
      } else if (this.hold.clear === dt && this.hold.choice === 'wait') {
        this.notify?.('Obstruction gone. The driver is checking for anyone else crossing.');
      }
    }
    let room = hit ? Math.min(rem, Math.max(0,hit.d-margin)) : rem;
    // Once stopped, keep the brakes on even if a moving obstruction opens
    // a small gap. Only a continuous clear interval authorises a restart.
    if (this.hold && (!hit || this.speed===0)) room = 0;
    // Slow before entering the curve from either direction.
    const bend = this.dir > 0 ? corner-this.s : this.s-straight;
    const past = this.dir > 0 ? this.s > straight : this.s < corner;
    const curveLimit = past ? cruise : Math.sqrt(6**2 + 2*brake*Math.max(0,bend));
    const target = Math.min(cruise,curveLimit,this.crawl > 0 ? this.limit : cruise,Math.sqrt(2*brake*room));
    // The hard clamp covers a sudden crossing, a car reversing onto the
    // line or a large time step, even if comfortable braking is impossible.
    this.speed = Math.min(target,this.speed + 2*dt);
    const travel = Math.min(room,this.speed*dt);
    this.s += this.dir*travel; this.crawl = Math.max(0,this.crawl-travel);
    if (travel >= room) this.speed = 0;
    if (travel >= rem && !this.hold) {
      this.i += this.dir; this.s = railStops[this.i].s;
      if (this.i === 0 || this.i === last) this.dir *= -1;
      this.state = 'dwell'; this.dwell = dwellTime; this.speed = 0; this.sync();
      bus.emit('life:trainArrived', {station:this.at.id, stop:this.at, x:this.x, z:this.z, dir:this.dir});
    } else this.sync();
  }
  serialize() {
    const {s,i,dir,state,speed,dwell,crawl,limit,hold} = this;
    const ride = this.ctx.player?.riding;
    return {s,i,dir,state,speed,dwell,crawl,limit,hold:hold && {...hold},
      ride:ride?.vehicle === this.vehicle ? {from:ride.from,to:ride.to} : null,
      riders:this.residents?.save()};
  }
  load(data) {
    this.reset(1,1);
    if (!data || !valid(data.i) || !valid(data.i+data.dir) || Math.abs(data.dir)!==1) return;
    const {s,i,dir,state,speed,dwell,crawl,limit,hold} = data;
    if (![s,speed,dwell,crawl,limit].every(Number.isFinite) || s<0 || s>end ||
        (s-railStops[i].s)*dir < 0 || (railStops[i+dir].s-s)*dir < 0) return;
    this.reset(i,dir);
    if (state==='approach') {
      this.state = state; this.s = s; this.speed = Math.min(cruise,Math.max(0,speed));
      this.crawl = crawl; this.limit = limit;
      if (hold) this.hold = {...hold,clear:0,source:hold.source==='pending'?'fallback':hold.source};
    } else this.dwell = Math.max(0,Math.min(dwell,dwellTime));
    this.sync();
    this.restoreRide?.(data.ride);
    this.residents?.load(data.riders);
  }
}
