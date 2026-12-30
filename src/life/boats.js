// Boats: bobbing moorings in the marina, a ferry crossing the bay, a fishing boat trailed by gulls, sailing dinghies.
// State only: `list` holds one {model, x, z, yaw} per boat, refreshed each update, and pixel/actors.js draws them.
import { dampAngle, TAU } from './util.js';

export class Boats {
  constructor(ctx) {
    this.ctx = ctx; this.L = ctx.layout; this.rnd = ctx.rng.fork(6006); this.T = 0;
    // marina moorings: berths between the pontoon fingers of the world's two basins (or a plain grid on the stub world)
    const mar = ctx.world?.marina;
    this.moor = []; let mi = 0, si = 0, n = 0;
    const slots = [];
    if (mar?.basins?.length) {
      for (const bsn of mar.basins) {
        const mid = (bsn.z0 + bsn.z1) / 2;
        for (let x = bsn.x0 + 7.5; x < bsn.x1 - 2; x += 5) slots.push({ x, z: bsn.z0 + 3.5 + 5.2 + this.rnd() * 3, yaw: (this.rnd() < 0.5 ? 0 : Math.PI) + (this.rnd() - 0.5) * 0.1 });
        for (let x = bsn.x0 + 6; x < bsn.x1 - 5; x += 10) slots.push({ x: x + 1.4, z: mid + 7 + this.rnd() * 8, yaw: Math.PI / 2 + (this.rnd() - 0.5) * 0.3 });
      }
    } else { const mc = this.L.OUTDOOR_PLACES.find((p) => p.id === 'marina').center; for (let i = 0; i < 8; i++) slots.push({ x: mc.x + (i % 4 - 1.5) * 9, z: mc.z + (Math.floor(i / 4) - 0.5) * 16, yaw: Math.PI / 2 }); }
    for (const sl of slots) {
      if (mi >= 9 && si >= 4) break; const sail = n % 3 === 1 ? si < 4 : false; n++;
      if (!sail && mi >= 9) continue;
      const m = { sail, x: sl.x, z: sl.z, yaw: sl.yaw, ph: this.rnd() * TAU, amp: 0.5 + this.rnd() * 0.5, idx: sail ? si++ : mi++ };
      this.moor.push(m);
    }
    // sea traffic
    this.ferry = { x: -500, z: this.L.SEA_Z + 146, yaw: Math.PI / 2, dir: 1, speed: 3.6, turnT: 0 };
    this.fishing = { x: 60, z: this.L.SEA_Z + 80, yaw: 0.6, ph: 0, a: 0 };
    // Boats with masts never cross the pier (stem + T-head, plus a wide margin): each sailing loop and the trawler's circuit
    // is an ellipse that lies wholly west or east of it (x ranges below), so they sail round the end instead.
    const pr = ctx.world?.pier, hd = pr?.head;
    this.keep = { x0: (hd ? Math.min(hd.x0, pr.x0) : -66) - 12, x1: (hd ? Math.max(hd.x1, pr.x1) : -24) + 12, z0: (pr?.z0 ?? 262) - 6, z1: (pr?.z1 ?? 446) + 12 };
    const kp = this.keep, ell = (xa, xb) => ({ cx: (xa + xb) / 2, rx: (xb - xa) / 2 });
    const loops = [[ell(kp.x0 - 175, kp.x0 - 10), this.L.SEA_Z + 58, 32], [ell(kp.x1 + 10, kp.x1 + 100), this.L.SEA_Z + 68, 38], [ell(kp.x1 + 140, kp.x1 + 400), this.L.SEA_Z + 76, 40]];
    this.dinghies = loops.map(([e, cz, rz], i) => ({ idx: si++, cx: e.cx, cz, rx: e.rx, rz, a: this.rnd() * TAU, w: (i % 2 ? -1 : 1) * 0.022 * 130 / e.rx, x: 0, z: 0, yaw: 0 }));
    this.fishRing = { ...ell(kp.x1 + 60, kp.x1 + 330), cz: this.L.SEA_Z + 82, rz: 38 };
    if (ctx.debug) ctx.debug.boats = { sweep: (sec = 1500, step = 1) => this.sweep(sec, step), keep: this.keep };
    // draw list (pad: how far off screen it still counts as near): the ferry and the trawler, the moored motor
    // boats, then the sailing boats (moored, then the dinghies)
    const rec = (model, len, wid, pad, src) => ({ model, len, wid, pad, src, x: 0, z: 0, yaw: 0 });
    this.list = [rec('ferry', 30, 30 / 3.4, 30, this.ferry), rec('trawler', 14, 14 / 3.4, 30, this.fishing),
      ...this.moor.filter((m) => !m.sail).map((m) => rec('motorboat', 7, 2.4, 10, m)), ...this.moor.filter((m) => m.sail).map((m) => rec('sailboat', 7, 2.4, 10, m)),
      ...this.dinghies.map((d) => rec('sailboat', 7, 2.4, 10, d))];
    this.update(0.0001, true);
  }
  fishingPos() { return this.fishing; }
  // debug: advance the sea traffic `sec` seconds and report the smallest gap between any boat's hull circle and the pier
  // (stem + head rectangles, from world.pier) and how many samples were inside the keep-out box
  sweep(sec, step) {
    const pr = this.ctx.world?.pier; if (!pr) return 'no pier'; const hd = pr.head;
    const rects = [[pr.x0, pr.z0, pr.x1, hd.z0], [hd.x0, hd.z0, hd.x1, hd.z1]]; let min = 1e9, who = '', bad = 0, n = 0;
    for (let t = 0; t < sec; t += step) {
      this.update(step); n++;
      for (const r of this.list) { for (const [x0, z0, x1, z1] of rects) { const d = Math.hypot(Math.max(x0 - r.x, 0, r.x - x1), Math.max(z0 - r.z, 0, r.z - z1)) - r.len / 2; if (d < min) { min = d; who = r.model; } } if (r.model !== 'motorboat' && r.x > this.keep.x0 && r.x < this.keep.x1 && r.z > this.keep.z0 && r.z < this.keep.z1) bad++; }
    }
    return { samples: n, minGapM: +min.toFixed(1), nearest: who, insideKeepOut: bad };
  }
  update(dt, force) {
    if (dt <= 0 && !force) return; this.T += dt; const T = this.T;
    // marina: moored boats swing a little on their lines
    for (const m of this.moor) m.yawNow = m.yaw + Math.sin(T * 0.12 + m.ph) * 0.06;
    // ferry: long slow crossing, turning around out of sight of the bay centre
    const f = this.ferry;
    if (f.turnT > 0) { f.turnT -= dt; f.yaw += (f.dir > 0 ? -1 : 1) * Math.PI * dt / 22; if (f.turnT <= 0) { f.dir = -f.dir; f.yaw = f.dir > 0 ? Math.PI / 2 : -Math.PI / 2; } }
    else { f.x += f.dir * f.speed * dt; if (Math.abs(f.x) > 640) f.turnT = 22; }
    // fishing boat: slow lazy circuits
    const fb = this.fishing; fb.a += dt * 0.012; const fr = this.fishRing; const px = fr.cx + Math.cos(fb.a) * fr.rx, pz = fr.cz + Math.sin(fb.a) * fr.rz; const dx = -Math.sin(fb.a) * fr.rx, dz = Math.cos(fb.a) * fr.rz;
    fb.x = px; fb.z = pz; fb.yaw = dampAngle(fb.yaw, Math.atan2(dx, dz), 2, dt || 0.016);
    // dinghies
    for (const d of this.dinghies) {
      d.a += d.w * dt; d.x = d.cx + Math.cos(d.a) * d.rx; d.z = d.cz + Math.sin(d.a) * d.rz;
      d.yaw = Math.atan2(-Math.sin(d.a) * d.rx * Math.sign(d.w), Math.cos(d.a) * d.rz * Math.sign(d.w));
    }
    for (const r of this.list) { const o = r.src; r.x = o.x; r.z = o.z; r.yaw = o.yawNow ?? o.yaw; }
  }
}
