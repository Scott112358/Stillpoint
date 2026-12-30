// Traffic-signal controllers (N-S / E-W with amber, all-red, on-demand pedestrian phase). The pixel view draws
// the poles and reads each controller's stateFor(axis) (pixel/streetprops.js).

// phase table: [name, ns, ew, ped, seconds]
const PH = [
  ['ns', 'green', 'red', false, 11],
  ['ns_a', 'amber', 'red', false, 2.4],
  ['r1', 'red', 'red', false, 1.5],
  ['ew', 'red', 'green', false, 11],
  ['ew_a', 'red', 'amber', false, 2.4],
  ['r2', 'red', 'red', false, 1.5],
  ['ped', 'red', 'red', true, 10],
  ['r3', 'red', 'red', false, 1.2],
];

export class SignalCtl {
  constructor(J, rnd) {
    this.id = J.id; this.junction = J; this.x = J.x; this.z = J.z; J.ctl = this;
    this.i = rnd.int(0, 5); this.t = rnd.range(0, PH[this.i][4]);
    this.ns = 'red'; this.ew = 'red'; this.ped = false; this.name = 'ns';
    this.demandUntil = rnd.range(-20, 50); // sim-seconds; ped phase runs while "recently asked for"
    this._apply();
  }
  _apply() { const p = PH[this.i]; this.name = p[0]; this.ns = p[1]; this.ew = p[2]; this.ped = p[3]; this.dur = p[4]; }
  stateFor(axis) { return axis === 'x' ? this.ew : this.ns; }
  get remaining() { return this.dur - this.t; }
  step(dt, now) {
    this.t += dt;
    while (this.t >= this.dur) {
      this.t -= this.dur; this.i = (this.i + 1) % PH.length;
      if (PH[this.i][0] === 'ped' && now > this.demandUntil) this.i = (this.i + 1) % PH.length; // skip: nobody waiting
      this._apply();
    }
  }
  forcePed(now = 0) { this.demandUntil = now + 60; }
}

export class Signals {
  constructor(ctx, G, rnd) {
    this.ctx = ctx; this.list = []; this.byId = new Map(); this.now = 0;
    for (const J of G.junctions) {
      if (!J.signal) continue;
      const c = new SignalCtl(J, rnd); this.list.push(c); this.byId.set(c.id, c);
    }
  }
  update(dt) {
    if (dt <= 0) return;
    this.now += dt;
    for (const c of this.list) c.step(dt, this.now);
  }
  // NPC-facing API
  pedestrianCanCross(id, crossesAxis) {
    const c = this.byId.get(id); if (!c) return true;
    if (c.ped && c.remaining > 3.5) return true;
    c.demandUntil = Math.max(c.demandUntil, this.now + 45); // someone is waiting: schedule a walk phase
    return false;
  }
  stateOf(id) { const c = this.byId.get(id); return c ? { ns: c.ns, ew: c.ew, ped: c.ped, phase: c.name, remaining: +c.remaining.toFixed(1) } : null; }
}
