// Getting round things. AI drivers pass a stopped or abandoned car (the player's included), a broken-down
// van, the bus at its stop, a parked car poking out, or a person standing in the lane. Strategy (wait /
// overtake / turn round / honk) and patience may come from Jev (see drivers.js); SAFETY IS DETERMINISTIC:
// every manoeuvre starts only after the checks in _ovPlan pass, and is re-checked while pulling out.
// Installed as a mixin on Traffic (this = the Traffic instance).
import { clamp, dist2 } from './util.js';
import { LANE_OFF, LANE_GAP, sm, invSm, latAt, moveLat, latGoal, footprint, lanePoint } from './lateral.js';

const SQUEEZE_EDGE = LANE_OFF - 0.15;  // a pass whose right edge stays inside this needs no oncoming lane
const MAX_LAT = 5.0;                   // furthest right an overtaking car goes (oncoming lane centre is 6)
const OV_SPEED = 8;                    // m/s cap while alongside
const _p = { x: 0, z: 0 }, _fp = { sR: 0, sF: 0, latL: 0, latR: 0 };

export const OvertakeMixin = {
  // Is u (an entry in a lane's vehicle list) something to drive round rather than queue behind?
  _isObstacle(u) {
    if (u.isProxy) {
      if (u.isObstacle) return true;
      const c = u.car; if (!c || u.speed > 0.3) return false;
      return this.T - (c.movedAt ?? -1e9) > (c.driven ? 7 : 1.2); // a player sitting in a stopped car gets a little longer
    }
    if (u.broken) return u.speed < 0.4;
    if (u.isBus && u.dwellT > 2.6) return true;           // about to pull out: not passable (bus has right of way)
    if (u.pulledOver && u.speed < 3) return 'soft';       // making way for a siren: only the siren passes
    return false;
  },
  _obsKey(u) { return u.isProxy ? (u.car?.id || u.id) : u.id; },

  // Oncoming lane clear for a manoeuvre ending at sEnd that takes T seconds? Returns {ok, gap}.
  // gap = distance from v to the nearest oncoming vehicle (for logs), Infinity if none in range.
  _oncoming(v, sEnd, T, lite = false) {
    const p = v.path, opp = p.opp, res = this._onc || (this._onc = { ok: true, gap: Infinity, who: null });
    res.ok = true; res.gap = Infinity; res.who = null; if (!opp) return res;
    const zoneEnd = sEnd + v.half + 6;
    const test = (u, q, accel) => {
      if (u === v || u.owner === v) return;
      if (q + u.half < v.s + v.half + 1) return;               // level with or behind our front: our body there stays in lane
      const d = q - u.half - (v.s + v.half); if (d > 0 && d < res.gap) { res.gap = d; res.who = u; } // bumper gap to oncoming traffic still ahead
      const left = LANE_GAP - (u.lat || 0) - (u.wid || 1.8) / 2, right = v.ovLat + v.wid / 2; // their near edge, our far edge
      if (lite && left > right + 0.8 && !u.isBus) return;
      // a car standing in a queue over there only matters sideways: it cannot come at us, and drives past at its lane centre
      const queued = !u.isProxy && (u.speed || 0) < 0.3 && (u.reason === 'leader' || u.reason === 'junction' || u.reason === 'dwell');
      if (queued && left > right + 0.35) return;
      const sp = Math.max(0, u.speed || 0);
      const R = accel ? Math.min(sp * T + 0.5 * 2.4 * T * T, 14 * T) : sp * T;
      if (q - u.half - R < zoneEnd) res.ok = false;
    };
    for (const u of opp.vehicles) test(u, opp.len - u.s, !(u.isProxy && u.car && !u.car.driven) && !u.isObstacle && !u.broken);
    // things about to turn into the oncoming lane at the far junction
    const J = p.junction;
    if (J) for (const t of J.turns) {
      if (t.outLane !== opp) continue;
      for (const u of t.vehicles) test(u, p.len + (t.len - u.s), true);
      const inl = t.inLane;
      for (const u of inl.vehicles) if (u.n1 === t && inl.len - u.s < 90) test(u, p.len + t.len + (inl.len - u.s), true);
    }
    return res;
  },
  _pedsOnPath(v, s0, s1, latFn, r = 1.7) {
    const p = v.path, n = this.hzPeds ?? 0; if (!n) return false;
    for (let s = s0; s <= s1; s += 1.6) {
      lanePoint(p, s, latFn(s), _p);
      for (let i = 0; i < n; i++) { const dx = this.hz[i * 2] - _p.x, dz = this.hz[i * 2 + 1] - _p.z; if (dx * dx + dz * dz < r * r) return true; }
    }
    return false;
  },
  _timeFor(v, d, vcap) { const A = v.A * 0.85, v0 = v.speed; const tA = Math.max(0, (vcap - v0) / A), dA = (v0 + vcap) / 2 * tA; return d <= dA ? (Math.sqrt(v0 * v0 + 2 * A * d) - v0) / A : tA + (d - dA) / vcap; },

  // Deterministic plan for passing obstacle O ({sR,sF,latR,ref,kind}). Returns a plan or {ok:false, why}.
  _ovPlan(v, O, emergency = false) {
    const p = v.path; if (p.kind !== 'lane' || !p.opp) return { ok: false, why: 'path' };
    let sF = O.sF, latR = O.latR; const lat0 = v.lat || 0;
    const items = this._items || (this._items = []); items.length = 0; items.push({ sR: O.sR, latR: O.latR });
    // merge anything else standing in the pass window, including anything between us and O (a parked-up queue
    // counts as one long obstacle); anything slow just beyond it means there is no room to pull back in
    let roomBlocked = false; const ahead = this._ahead || (this._ahead = []); ahead.length = 0;
    for (const u of p.vehicles) {
      if (u === v || u === O.ref || u.s <= v.s || (u.lat || 0) > 2.2 || u.ovGhost) continue;
      const f = u.isProxy && !u.car ? { sR: u.s - u.half, sF: u.s + u.half, latL: (u.lat || 0) - (u.wid || 1.8) / 2, latR: (u.lat || 0) + (u.wid || 1.8) / 2 } : { ...footprint(p, u.isProxy ? u.car : u, _fp) };
      if (f.sF < v.s + v.half - 0.3) continue;
      const still = (u.speed || 0) < 0.6 || (f.sR < O.sR && emergency);
      const passable = emergency || this._isObstacle(u) === true; // a queue at the lights is not something to pass
      if (still && passable && f.sR <= sF + 22) { if (f.sF > sF) sF = f.sF; if (f.latR > latR) latR = f.latR; items.push(f); }
      else if (!still && f.sR < sF + 30 && (u.speed || 0) < 5) roomBlocked = true;
      else if (still && f.sR < O.sR) return { ok: false, why: 'queue' }; // someone else is waiting in front of us
      else ahead.push(f);
    }
    if (roomBlocked) return { ok: false, why: 'room' };
    const clear = O.kind === 'ped' ? 1.3 : emergency ? 0.7 : 0.9;
    const need = latR + clear + v.wid / 2;
    const squeeze = need + v.wid / 2 <= SQUEEZE_EDGE;
    let latT, lite = false;
    if (squeeze) latT = Math.max(need, lat0);
    else if (emergency && need <= 3.3) { latT = clamp(need, 2.2, 3.3); lite = true; }
    else { if (need > MAX_LAT) return { ok: false, why: 'wide' }; latT = clamp(need + 0.5, need, Math.max(need, 3.4)); }
    v.ovLat = latT;
    // pull-out length: by the time our front reaches each item's rear we must already be clear of it sideways
    // (the front axle, wb/2 ahead of the centre, rides on the profile). Not too sharp, or the tail swings.
    const hb = (v.wb || 2.6) / 2, minD = squeeze ? 4.2 : 7;
    let Dout = 16, back = 0;
    for (const it of items) {
      const g = it.sR - (v.s + v.half) + hb;
      const fr = clamp((it.latR + v.wid / 2 + (O.kind === 'ped' ? 0.9 : 0.3) - lat0) / Math.max(0.05, latT - lat0), 0.02, 0.97);
      if (fr <= 0.02) continue;
      const tN = invSm(fr), D = g > 0 ? g / tN : 0;
      if (D < Dout) Dout = D;
      if (D < minD) back = Math.max(back, minD * tN + 0.3 - g);
    }
    if (Dout < minD) {
      if (v.speed > 0.5) return { ok: false, why: 'close' };
      return { ok: false, why: 'backup', back };
    }
    Dout = Math.min(Dout, 16);
    const sOut = v.s + Dout, sPass = sF + v.half + (O.kind === 'ped' ? 2.2 : 1.6);
    // a squeeze stays in our own lane, so it may finish closer to the junction than a real overtake
    const Dback = squeeze ? clamp(6 + v.speed * 0.4, 6, 10) : clamp(8 + v.speed * 0.6, 9, 15), sEnd = Math.max(sPass, sOut) + Dback;
    // past the obstacle before the stop line, and back in lane by the junction box (a squeeze, which never
    // leaves our own lane, may finish its drift back in while crossing the box)
    if (sPass + v.half > (squeeze ? p.len - 1 : p.stopS - 1) || sEnd > p.len + (squeeze ? 6 : 1)) return { ok: false, why: 'junction' };
    for (const f of ahead) if (f.sR < sEnd + v.half + 3 && f.latR > -v.wid / 2 - 0.3 && f.latL < v.wid / 2 + 0.3) return { ok: false, why: 'room' };
    const prof = (s) => (s < sOut ? lat0 + (latT - lat0) * sm((s - v.s) / Dout) : s < sPass ? latT : latT * (1 - sm((s - sPass) / Dback)));
    if (this._pedsOnPath(v, v.s + v.half, sEnd + v.half, prof)) return { ok: false, why: 'ped' };
    // a bus pulling away from a stop has the right of way
    for (const u of p.vehicles) if (u.isBus && u !== v && u.s > v.s && u.s - u.half < sEnd && (u.dwellT > 0 ? u.dwellT < 2.6 : u.pullOut)) return { ok: false, why: 'bus' };
    let gap = Infinity;
    if (!squeeze) {
      const T = this._timeFor(v, sEnd - v.s, OV_SPEED) + 1.5;
      const r = this._oncoming(v, sEnd, T, lite); gap = r.gap;
      if (!r.ok) return { ok: false, why: 'oncoming', gap };
    }
    return { ok: true, latT, lat0, sOut, sPass, Dback, sEnd, sR: O.sR, sF, squeeze, lite, gap, Dout };
  },

  _ovStart(v, plan, O) {
    v.ov = { phase: plan.squeeze || v.emergency ? 'out' : 'signal', t: 0, chk: 0, ...plan, ref: O.ref, kind: O.kind, latR: O.latR, refX: O.ref?.x ?? O.ref?.car?.x, refZ: O.ref?.z ?? O.ref?.car?.z, pedX: O.pedX, pedZ: O.pedZ };
    if (v.ov.phase === 'out') moveLat(v, v.s, plan.sOut, plan.latT);
    const st = this.ovStats; st.started++; if (plan.squeeze) st.squeezes++;
    const ev = { t: +this.T.toFixed(1), id: v.id, model: v.model, kind: O.kind, lane: v.path.id, s: +v.s.toFixed(1), lat: +plan.latT.toFixed(2), squeeze: plan.squeeze, oncomingGap: Number.isFinite(plan.gap) ? +plan.gap.toFixed(1) : null, strategy: v.strategy?.act || null };
    st.log.push(ev); if (st.log.length > 60) st.log.shift();
    this.ctx.bus.emit('life:overtake', ev);
  },

  // Called from _step after the IDM terms. Returns a speed cap for this frame (Infinity = none).
  _ovUpdate(v, dt, ld, gap, reason) {
    if (v.ov) return this._ovRun(v, dt);
    if (v.script || v.path.kind !== 'lane' || (v.yieldUntil > this.T && !v.emergency)) { v.blockT = 0; return Infinity; }
    if (v.retryT > 0) v.retryT -= dt;
    // what is in the way?
    let O = null;
    if (ld && gap < (v.emergency ? 26 : 30) && (reason === 'leader' || reason === 'player' || v.emergency)) {
      const ob = this._isObstacle(ld);
      if (ob === true || (v.emergency && (ob === 'soft' || (ld.speed < 4 && !ld.isProxy && ld.reason !== 'junction')))) O = this._obsOf(v, ld, ld.broken ? 'breakdown' : ld.isBus ? 'bus' : ld.isProxy ? (ld.car?.own || ld.car?.driven ? 'player car' : ld.isObstacle ? 'parked car' : 'car') : ob === 'soft' ? 'pulled over' : 'slow');
    } else if (reason === 'ped' && v.pedStillT > 5 && v.pedIdx != null) O = this._pedObs(v);
    if (!O) { if (v.blockT) { v.blockT = 0; v.blockKey = null; v.strategy = null; v.jevPending = false; } return Infinity; }
    const key = O.key;
    if (key !== v.blockKey) { v.blockKey = key; v.blockT = 0; v.strategy = null; v.jevPending = false; v.honkedObs = false; }
    v.blockT += dt;
    if (v.retryT > 0) return Infinity;
    // squeezes (stay in our own lane) and sirens need no strategy: just check and go
    const rolling = v.emergency || O.squeezeHint;
    if (!rolling && v.speed > 0.6) return Infinity;
    if (rolling && v.speed > 0.6 && O.sR - (v.s + v.half) > 6 + v.speed * 1.6) return Infinity; // not yet: start the swerve nearer
    if (O.ref?.isBus && O.ref.dwellT > 0 && O.ref.dwellT < 2.6) return Infinity; // bus about to pull out: it has the right of way
    v.ovChk = (v.ovChk || 0) - dt; if (v.ovChk > 0) return Infinity; v.ovChk = 0.25;
    let act = 'overtake';
    if (!rolling) {
      act = this.drivers.strategy(v, O); // 'pending' | 'wait' | 'overtake' | 'reroute' | 'honk'
      if (act === 'pending' || act === 'wait') return Infinity;
      if (act === 'honk' && !v.honkedObs) { v.honkedObs = true; this._honk(v); }
      if (act === 'reroute' && this._tryUturn(v)) return Infinity;
    }
    const plan = this._ovPlan(v, O, v.emergency);
    if (plan.ok) { this._ovStart(v, plan, O); return OV_SPEED; }
    v.ovWhy = plan.why; this.ovStats.refused[plan.why] = (this.ovStats.refused[plan.why] || 0) + 1;
    if (plan.why === 'backup') { this._startBackup(v, plan.back); return 0; }
    // cannot pass here: blocked both ways, too near the junction, or the oncoming lane never clears
    if ((plan.why === 'wide' || plan.why === 'junction' || (plan.why === 'oncoming' && v.blockT > 24)) && v.blockT > 4) this._tryUturn(v);
    return Infinity;
  },
  _obsOf(v, u, kind) {
    const f = footprint(v.path, u.isProxy ? (u.car || { x: 0, z: 0, yaw: 0 }) : u, _fp);
    let { sR, sF, latL, latR } = f;
    if (u.isProxy && !u.car) { sR = u.s - u.half; sF = u.s + u.half; latL = (u.lat || 0) - (u.wid || 1.8) / 2; latR = (u.lat || 0) + (u.wid || 1.8) / 2; }
    const O = this._O || (this._O = {}); O.pedX = O.pedZ = undefined;
    O.sR = sR; O.sF = sF; O.latL = latL; O.latR = latR; O.ref = u; O.kind = kind; O.key = this._obsKey(u);
    O.squeezeHint = latR + 0.9 + v.wid <= SQUEEZE_EDGE;
    return O;
  },
  _pedObs(v) {
    const x = this.hz[v.pedIdx * 2], z = this.hz[v.pedIdx * 2 + 1], p = v.path;
    const { s, lat } = p.local(x, z);
    const O = this._O || (this._O = {});
    O.sR = s - 0.45; O.sF = s + 0.45; O.latL = lat - 0.45; O.latR = lat + 0.45; O.ref = null; O.kind = 'ped'; O.pedX = x; O.pedZ = z; O.key = `ped@${Math.round(x)},${Math.round(z)}`;
    O.squeezeHint = O.latR + 1.3 + v.wid <= SQUEEZE_EDGE;
    return O;
  },
  _honk(v) {
    const pl = this.ctx.player?.position;
    if (pl && dist2(pl.x, pl.z, v.x, v.z) < 45 * 45) { this.ctx.audio?.play?.('horn'); }
    this.ctx.bus.emit('life:horn', { vehicle: v, x: v.x, z: v.z });
  },

  _ovRun(v, dt) {
    const o = v.ov; o.t += dt;
    // watchdog: distance-based lateral moves never finish if the car is held up mid-manoeuvre (something else
    // stopped ahead). After 3 s standing still, steer back at a crawl and let the obstacle logic look again.
    if (o.phase === 'out' || o.phase === 'pass' || o.phase === 'back') {
      o.stillT = v.speed < 0.2 ? (o.stillT || 0) + dt : 0;
      if (o.stillT > 3) { if (o.phase === 'back') { latGoal(v, 0); v.ov = null; v.ind = 0; v.retryT = 1; this.ovStats.stalled = (this.ovStats.stalled || 0) + 1; return Infinity; } return this._abort(v, 'held up'); }
    }
    switch (o.phase) {
      case 'signal': {
        v.ind = -1;
        if (o.t < 1.1) return 0;
        const plan = this._ovPlan(v, this._refObs(v, o), v.emergency);
        if (!plan.ok) { v.ov = null; v.retryT = 1; v.ind = 0; this.ovStats.cancelled++; return 0; }
        Object.assign(o, plan); o.phase = 'out'; o.t = 0; moveLat(v, v.s, plan.sOut, plan.latT);
        return OV_SPEED;
      }
      case 'out': case 'pass': {
        v.ind = o.phase === 'out' ? -1 : 0;
        o.chk -= dt;
        if (o.chk <= 0) {
          o.chk = 0.2;
          // the thing we are passing started moving: drop back in behind it if we are still behind it, otherwise finish passing it
          const r = o.ref, mob = o.kind !== 'slow' && o.kind !== 'pulled over';
          const moving = r && (r.isProxy ? (r.car && Math.hypot(r.car.x - o.refX, r.car.z - o.refZ) > 0.8) : (r.speed > 0.8 || (r.isBus && r.dwellT <= 0)));
          if (moving) {
            const f = footprint(v.path, r.isProxy ? r.car : r, _fp);
            if (mob && v.s + v.half < f.sR - 1) return this._abort(v, 'obstacle moved');
            if (f.sF + v.half + 1.6 > o.sPass) o.sPass = f.sF + v.half + 1.6;
          }
          if (o.phase === 'out' && !o.squeeze && v.s + v.half < o.sR + 0.3) {
            const T = this._timeFor(v, o.sEnd - v.s, OV_SPEED) + 1;
            if (!this._oncoming(v, o.sEnd, T, o.lite).ok) return this._abort(v, 'oncoming');
          }
        }
        if (o.phase === 'out' && v.s >= o.sOut) o.phase = 'pass';
        if (o.phase === 'pass' && v.s >= o.sPass) {
          if (this._laneClearToReturn(v, o.Dback)) { o.phase = 'back'; moveLat(v, v.s, v.s + o.Dback, 0); }
          else o.sPass = v.s + 1; // someone in the lane beside / just ahead: keep going until there is a gap
        }
        return OV_SPEED;
      }
      case 'back': {
        v.ind = 1;
        if (!v.lm) { v.ov = null; v.ind = 0; v.blockT = 0; v.blockKey = null; v.strategy = null; this.ovStats.done++; }
        return Infinity;
      }
      case 'abort': {
        v.ind = 1;
        // never slide sideways into someone who is alongside on our left: hold the line until they are clear
        let blocked = false;
        for (const u of v.path.vehicles) { if (u === v || u.ovGhost || (u.lat || 0) >= (v.lat || 0) - 0.2) continue; if (Math.abs(u.s - v.s) < v.half + u.half + 0.6 && ((v.lat || 0) - v.wid / 2) - ((u.lat || 0) + (u.wid || 1.8) / 2) < 0.35) { blocked = true; break; } }
        if (blocked) {
          if (v.latGoal != null) { o.goal = v.latGoal; v.latGoal = null; } v.latSlope = 0;
          o.heldT = (o.heldT || 0) + dt; if (o.heldT > 4) { v.ov = null; v.ind = 0; v.retryT = 0.5; } // re-plan from where we are
          return Infinity; // drive on: moving forward is what clears someone alongside
        }
        if (o.goal != null && v.latGoal == null && !v.lm) { v.latGoal = o.goal; o.goal = null; }
        if (v.latGoal == null && !v.lm) { v.ov = null; v.ind = 0; v.retryT = 2.5; }
        return v.s + v.half < o.sR - 1.5 ? 2 : 0;
      }
      case 'backup': {
        // creep backwards to make room to pull out, unless someone is right behind
        let behind = 1e9; for (const u of v.path.vehicles) if (u !== v && u.s < v.s && Math.abs((u.lat || 0) - (v.lat || 0)) < 2) behind = Math.min(behind, v.s - v.half - u.s - u.half);
        const step = 0.9 * dt;
        if (o.t > 6 || behind < 1.6 || v.s - step < v.half + 1 || o.left <= 0) { v.ov = null; v.ovChk = 0; v.retryT = behind < 1.6 ? 2 : 0; return 0; }
        v.s -= step; o.left -= step; v.speed = 0; v.reversing = true;
        return 0;
      }
      case 'uturn': return this._uturnRun(v, dt);
    }
    return Infinity;
  },
  _refObs(v, o) {
    const r = o.ref; if (r) return this._obsOf(v, r, o.kind);
    const O = this._O || (this._O = {}); O.sR = o.sR; O.sF = o.sF; O.latR = o.latR ?? 0.45; O.ref = null; O.kind = o.kind; O.pedX = o.pedX; O.pedZ = o.pedZ; return O;
  },
  // Is our own lane free where we would pull back in (nobody alongside or just ahead in it)?
  _laneClearToReturn(v, d) {
    for (const u of v.path.vehicles) {
      if (u === v || u.ovGhost || (u.lat || 0) > 1.6) continue;
      const ds = u.s - v.s; if (ds > -(v.half + u.half + 0.5) && ds < v.half + u.half + d * 0.6 + Math.max(0, v.speed - (u.speed || 0)) * 1.5) return false;
    }
    return true;
  },
  _abort(v, why) {
    v.ov.phase = 'abort'; latGoal(v, 0); const st = this.ovStats; st.aborted++; st.abortWhy[why] = (st.abortWhy[why] || 0) + 1;
    st.log.push({ t: +this.T.toFixed(1), id: v.id, abort: why }); return 0;
  },
  _startBackup(v, d) { v.ov = { phase: 'backup', t: 0, left: Math.min(d, 3) }; this.ovStats.backups++; },
};
