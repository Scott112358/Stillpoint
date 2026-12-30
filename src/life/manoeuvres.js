// Other ways round: three-point turns, taking a different exit, making way for sirens, the bus pulling in to
// the kerb at its stops, breakdowns, and "ghost" entries that let oncoming traffic see a car on its side of the
// road. Installed as a mixin on Traffic (this = the Traffic instance).
import { LANE_GAP, moveLat, latGoal, lanePoint, latClear } from './lateral.js';
import { clamp } from './util.js';

// three-point turn keyframes in the lane frame: [along, lat, yaw offset, seconds to reach]
const UT = [[0, 0, 0, 0], [4.0, 4.1, 1.2, 1.9], [2.7, 5.1, 2.15, 1.5], [0.6, 6, Math.PI, 1.8]];
const _p = { x: 0, z: 0 };

export const ManoeuvreMixin = {
  _tryUturn(v, nearJunction = false) {
    if (v.isBus || v.script || v.emergency || v.model === 'bus' || v.ov) return false;
    const p = v.path, opp = p.opp; if (p.kind !== 'lane' || !opp) return false;
    if (v.s < 9 || v.s > (nearJunction ? p.len - 5 : p.stopS - 6) || Math.abs(v.lat || 0) > 0.3) return false;
    for (const u of p.vehicles) { if (u === v) continue; const d = u.s - v.s; if (d > 0 && d - u.half - v.half < 1.2 && Math.abs(u.lat || 0) < 2.5) return false; }
    // the swept area reaches a little behind us in the other lane too (the car ends up facing back)
    for (const u of opp.vehicles) { const q = opp.len - u.s; if (u.owner !== v && q + u.half > v.s - v.half - 3 && q - u.half < v.s + 9) { this.ovStats.refused.uturn = (this.ovStats.refused.uturn || 0) + 1; return false; } }
    const r = this._oncoming(v, v.s + 7, 7.5); if (!r.ok) { this.ovStats.refused.uturn = (this.ovStats.refused.uturn || 0) + 1; return false; }
    if (this._pedsOnPath(v, v.s - 2, v.s + 7, () => 3, 3.6)) return false;
    // nothing parked across the far kerb where the nose swings
    lanePoint(p, v.s + 5, 7.2, _p); if (this.solid?.overlaps(_p.x, _p.z, 1.2, v)) return false;
    v.ov = { phase: 'uturn', t: 0, s0: v.s, k: 1, kt: 0, along: 0, lat: 0, yo: 0 };
    v.speed = 0; v.ind = -1; this.ovStats.uturns++;
    const ev = { t: +this.T.toFixed(1), id: v.id, model: v.model, uturn: true, lane: p.id, s: +v.s.toFixed(1), oncomingGap: Number.isFinite(r.gap) ? +r.gap.toFixed(1) : null, strategy: v.strategy?.act || null };
    this.ovStats.log.push(ev); if (this.ovStats.log.length > 60) this.ovStats.log.shift();
    this.ctx.bus.emit('life:overtake', ev);
    return true;
  },
  _uturnRun(v, dt) {
    const o = v.ov, p = v.path; o.kt += dt;
    const a = UT[o.k - 1], b = UT[o.k], dur = b[3];
    const t = clamp(o.kt / dur, 0, 1), e = t * t * (3 - 2 * t);
    o.along = a[0] + (b[0] - a[0]) * e; o.lat = a[1] + (b[1] - a[1]) * e; o.yo = a[2] + (b[2] - a[2]) * e;
    v.reversing = o.k === 2; v.speed = (t > 0.05 && t < 0.95) ? 1.2 : 0.2; v.ind = o.k === 1 ? -1 : 0;
    lanePoint(p, o.s0 + o.along, o.lat, _p);
    v.x = _p.x; v.z = _p.z; v.yaw = Math.atan2(p.dx, p.dz) - o.yo; v.prevYaw = v.yaw;
    if (t >= 1 && o.kt > dur + 0.35) { o.k++; o.kt = 0; }
    if (o.k >= UT.length) {
      const opp = p.opp, s = clamp(opp.len - (o.s0 + 0.6), 1, opp.len - 1);
      v.reversing = false; this._place(v, opp, s); v.speed = 1.5; v.dest = null; v.ind = 0;
      v.blockT = 0; v.blockKey = null; v.strategy = null; this.ovStats.uturnsDone++;
    }
    return 0;
  },

  // Turn paths / exits blocked by something that is not going to move (an abandoned car in the junction box).
  _exitBlocked(t) {
    for (const u of t.vehicles) if (u.isProxy && this._isObstacle(u) === true) return true;
    const out = t.outLane; if (out) for (const u of out.vehicles) if (u.s - u.half < 9 && this._isObstacle(u) === true) return true;
    return false;
  },
  // Waiting at a stop line: if the way ahead is blocked by an obstacle (or we have waited far too long for
  // a gridlock to clear), take another exit; failing that, turn round.
  _junctionUnblock(v, dt) {
    const p = v.path; if (p.kind !== 'lane' || !p.junction || v.committed || v.script || !v.n1) { v.jWait = 0; return; }
    const sig = p.junction.ctl, red = sig && sig.stateFor(p.axis) !== 'green';
    if (v.speed > 0.3 || v.reason !== 'junction') { v.jWait = 0; return; }
    if (red && !v.exitBlocked) return; // a red light is not a gridlock (but do not forget how long we have been here)
    v.jWait = (v.jWait || 0) + dt;
    const blocked = v.exitBlocked && v.jWait > 2.2, gridlock = v.jWait > 24;
    if (!blocked && !gridlock) return;
    const alts = p.nexts.filter((t) => t !== v.n1 && !this._exitBlocked(t) && t.outLane && !t.outLane.vehicles.some((u) => u.s - u.half < v.len + 3));
    if (alts.length) {
      let best = alts[0];
      if (v.dest || v.isBus) { let bd = 1e9; for (const t of alts) { const d = this.G.dist.get(t.outLane.to)?.get(v.dest || this.busSeq[v.routeI]) ?? 99; if (d < bd) { bd = d; best = t; } } }
      else best = alts[Math.floor(this.rnd() * alts.length)];
      v.n1 = best; v.n2 = best.nexts[0]; v.jWait = 0; v.exitBlocked = false; this.ovStats.reroutes++;
      this.ovStats.log.push({ t: +this.T.toFixed(1), id: v.id, reroute: best.id, why: blocked ? 'exit blocked' : 'gridlock' });
      return;
    }
    if (blocked && v.jWait > 5) this._tryUturn(v, true);
  },

  // Sirens: traffic ahead pulls over to the left and slows; oncoming traffic eases off and keeps left.
  _sirenYield() {
    const T = this.T;
    for (const E of this.sirens) {
      if (!E.path || E.speed < 1) continue;
      const mark = (u, same) => { if (u === E || u.isProxy || u.script || u.emergency) return; u.yieldUntil = T + 0.7; u.yieldSame = same; };
      const p = E.path;
      for (const u of p.vehicles) if (u.s > E.s && u.s - E.s < 55) mark(u, true);
      let rem = 55 - (p.len - E.s);
      if (rem > 0 && E.n1) { for (const u of E.n1.vehicles) if (u.s < rem) mark(u, true); const q = E.n1.kind === 'turn' ? E.n1.nexts[0] : E.n2; rem -= E.n1.len; if (q && rem > 0) for (const u of q.vehicles) if (u.s < rem) mark(u, true); }
      if (p.kind === 'lane' && p.opp) for (const u of p.opp.vehicles) { const q = p.opp.len - u.s; if (q > E.s - 4 && q - E.s < 60) mark(u, false); }
    }
  },
  _yieldStep(v) {
    if (v.yieldUntil > this.T && !v.emergency) {
      let cap = v.yieldSame ? 1.8 : 3.5;
      if (!v.ov && v.path.kind === 'lane' && v.s > 4) {
        if (!v.pulledOver && v.path.stopS - v.s > 12) {
          const d = Math.max(5, v.speed * 1.8), room = this._pullRoom(v, -v.half, d + v.half + 3), wide = v.wid > 2.2;
          moveLat(v, v.s, v.s + d, room ? (wide ? -1.2 : -1.5) : wide ? 0 : -0.2); v.pulledOver = room ? 2 : 1; // wide vehicles only tuck in where the kerb is free
        }
        // tucked in at the kerb with a parked car coming up: stop there rather than swing back out under the siren
        else if (v.pulledOver === 2 && !this._pullRoom(v, v.half, v.half + 4)) cap = 0;
      }
      return cap;
    }
    if (v.pulledOver) {
      if (v.path.kind === 'lane' && !this._rightClear(v)) return 2; // someone still alongside: wait before pulling back out
      v.pulledOver = false; if (!v.ov && v.path.kind === 'lane') this._unpark(v, Math.max(4, v.speed * 1.2)); else v.lat = 0;
    }
    return Infinity;
  },
  // Back out from the kerb to the lane centre. With a parked car close ahead, steer out at a crawl first.
  _unpark(v, dist) {
    if ((v.lat || 0) > -0.3 || this._pullRoom(v, v.half - 1, v.half + dist + 2, (v.lat || 0) - 0.1, 1.0)) { moveLat(v, v.s, v.s + dist, 0); return; }
    latGoal(v, 0); v.unparking = true;
  },
  _pullRoom(v, k0 = 0, k1 = 12, lat = -1.6, r = 1.0) {
    const p = v.path; if (!this.solid) return true;
    for (let k = k0; k <= k1; k += 2) { lanePoint(p, v.s + k, lat, _p); if (this.solid.overlaps(_p.x, _p.z, r, v)) return false; }
    return true;
  },

  // Bus: pull in to the kerb for a stop (cars can then squeeze past in their own lane) and pull out after.
  _busKerb(v, st, g) {
    if (st.farSide || v.pullIn === st.id || v.lm) return;
    const sStop = st.front - v.half - 1;
    if (sStop - v.s > 9 && g < 28 && this._pullRoom(v, -v.half, sStop - v.s + v.half, -1.3, 1.35)) { moveLat(v, v.s, sStop, -1.3); v.pullIn = st.id; }
  },
  _busCanLeave(v) { return this._rightClear(v, 14); },
  // nobody alongside on our right (or coming up behind us on the right, or part-way through passing us)
  _rightClear(v, behind = 6) {
    for (const u of v.path.vehicles) {
      if (u === v || u.isProxy) continue;
      if (u.ov && u.ov.ref === v && u.ov.phase !== 'back') return false;
      // in a separate corridor to our right (i.e. passing, not queued behind us) and close by
      if ((u.lat || 0) > (v.lat || 0) + 0.8 && latClear(v, u) && u.s - v.s > -(v.half + u.half + behind) && u.s - v.s < v.half + u.half + 4) return false;
    }
    return true;
  },

  // Breakdowns: now and then an ordinary vehicle stops dead with its hazards on, then is fixed and drives on.
  _breakdowns(dt) {
    this.bdT = (this.bdT ?? 200 + this.rnd() * 160) - dt;
    for (const v of this.vehicles) if (v.broken && (v.brokenT -= dt) <= 0) { v.broken = false; v.hazard = false; if (v.path?.kind === 'lane' && !v.ov) this._unpark(v, 10); this.ovStats.log.push({ t: +this.T.toFixed(1), id: v.id, fixed: true }); }
    if (this.bdT > 0) return; this.bdT = 240 + this.rnd() * 240;
    const pick = this.vehicles.filter((v) => !v.isBus && !v.script && !v.emergency && !v.keep && v.model !== 'police' && v.model !== 'ambulance' && v.path?.kind === 'lane' && v.s > 14 && v.path.stopS - v.s > 34 && !v.ov);
    if (pick.length) this.breakDown(pick.find((v) => v.model === 'van') || pick[Math.floor(this.rnd() * pick.length)]);
  },
  breakDown(v, secs = 70 + this.rnd() * 60) {
    if (!v || v.broken) return null;
    v.broken = true; v.brokenT = secs; v.hazard = true;
    if (v.path?.kind === 'lane' && !v.ov) moveLat(v, v.s, v.s + Math.max(4, v.speed * 1.4), this._pullRoom(v, 0.5) ? -1.4 : -0.15); // limps to the kerb if it can
    this.ovStats.breakdowns++; this.ovStats.log.push({ t: +this.T.toFixed(1), id: v.id, model: v.model, breakdown: true, lane: v.path?.id });
    this.ctx.bus.emit('life:breakdown', { vehicle: v, x: v.x, z: v.z });
    return v;
  },

  // Entries in the oncoming lane for cars that are over the centre line (overtaking, turning round), so
  // oncoming IDM sees them. Rebuilt every sim step; cheap (only cars that are actually out).
  _ovProxies() {
    for (const q of this.ovGhosts) { const a = q.path?.vehicles; if (a) { const i = a.indexOf(q); if (i >= 0) { a[i] = a[a.length - 1]; a.pop(); } } q.path = null; }
    this.ovGhosts.length = 0;
    for (const v of this.vehicles) {
      const o = v.ov; if (!o || !v.path || v.path.kind !== 'lane' || !v.path.opp) continue;
      const ut = o.phase === 'uturn'; const lat = ut ? o.lat : (v.lat || 0);
      if (!ut && lat + v.wid / 2 < 2.6) continue;
      const opp = v.path.opp, g = v.ghost2 || (v.ghost2 = { id: `ghost_${v.id}`, isProxy: true, ovGhost: true, owner: v, s: 0, half: 0, wid: 0, lat: 0, speed: 0, path: null });
      g.s = opp.len - (ut ? o.s0 + o.along : v.s); g.half = ut ? 2.6 : v.half; g.wid = ut ? 4.6 : v.wid; g.lat = LANE_GAP - lat; g.speed = ut ? 0 : -v.speed;
      g.path = opp; opp.vehicles.push(g); this.ovGhosts.push(g);
    }
  },
};
