// Walking: A* paths over the pavement graph (throttled), lateral lanes so crowds don't
// walk in single file, waiting at kerbs for the green man, local avoidance and collisions.
// Distant walkers still observe lights and approach at their ordinary speed.
// Routes are checked against the world colliders (navfix.js) before they are walked, and a walker that makes no
// headway for ~2 s re-plans, then skips to the next waypoint, then is eased to the nearest free spot.
import { NavFix, WALK_R } from './navfix.js';
import { companionPace } from './everyday.js';
import { familyPace } from './school.js';
import { railOperator } from './room-route.js';

const TURN = 7; // rad/s
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

export class Walker {
  constructor(ctx) {
    this.ctx = ctx; this.queue = []; this.perFrame = 4;
    this.fix = new NavFix(ctx); this.stats = this.fix.stats;
  }
  // Ask for a path; npc.nav.pending until computed.
  go(npc, x, z, opts = {}) {
    const nav = npc.nav;
    if (!Number.isFinite(x) || !Number.isFinite(z)) { this.stats.badGoal = (this.stats.badGoal || 0) + 1; (this.stats.badLog ||= []).push(`${npc.id} ${npc.goal?.kind || npc.override?.type || '-'}:${npc.goal?.place || ''}`); if (this.stats.badLog.length > 10) this.stats.badLog.shift(); this.stop(npc); return; }
    if (!Number.isFinite(npc.position.x) || !Number.isFinite(npc.position.z)) { this.stats.badPos = (this.stats.badPos || 0) + 1; npc.position.x = x; npc.position.z = z; }
    // a destination inside a collider (a bus-stop pole, a bench, a pond edge) can never be reached: aim for the nearest free spot
    if (!npc.inside && npc.goal?.kind !== 'spot' && npc.goal?.kind !== 'bench' && this.ctx.world?.blocked?.(x, z, WALK_R)) { const f = this.fix.freeSpot(x, z); if (f) { x = f.x; z = f.z; this.stats.destFix = (this.stats.destFix || 0) + 1; } }
    if (!opts.keepStage) { nav.tries = {}; nav.gaveUp = false; }
    nav.dest = { x, z }; nav.path = null; nav.i = 0; nav.pending = true; nav.run = !!opts.run; nav.direct = !!opts.direct;
    nav.token = (nav.token || 0) + 1; nav.arrived = false; nav.crossing = false; npc.waitingCross = false;
    nav.refine = true; nav.nudge = null; nav.pI = -1; nav.laneI = -1;
    nav.approach = opts.room||npc.exitVia?.room||null;
    nav.operator = !!(npc.exitVia?.operator||opts.room==='signals'&&railOperator(npc));
    // A fresh route can start at waypoint zero just like the previous leg.
    // Don't count the time spent at the old destination as a blocked approach.
    nav.wpi = nav.cutI = -1; if (!opts.keepStage) nav.stage = 0;
    if (opts.direct) { nav.path = npc.exitVia ? [{ x: npc.exitVia.x, z: npc.exitVia.z }, { x, z }] : [{ x, z }]; npc.exitVia = null; nav.pending = false; return; }
    if (!this.queue.includes(npc)) this.queue.push(npc);
  }
  stop(npc) { const n = npc.nav; n.path = null; n.nudge = null; n.progress = null; n.pending = false; n.dest = null; n.arrived = false; npc.waitingCross = false; npc.speed = 0; const i = this.queue.indexOf(npc); if (i >= 0) this.queue.splice(i, 1); }
  processQueue(budget = this.perFrame) {
    this.aislesLeft=3;
    const L = this.ctx.layout; this.refineLeft = 3; // route checks per frame (called once per frame by npc/index.js)
    for (let k = 0; k < budget && this.queue.length; k++) {
      const npc = this.queue.shift(); const nav = npc.nav;
      if (!nav.pending || !nav.dest) continue;
      let path;
      const start = npc.exitVia || npc.position;
      try { path = L.findPath(start.x, start.z, nav.dest.x, nav.dest.z); } catch { path = null; }
      if (!path || !path.length) path = [{ x: nav.dest.x, z: nav.dest.z }];
      const ex = !!npc.exitVia;
      if (npc.exitVia) { path.unshift({ x: npc.exitVia.x, z: npc.exitVia.z }); npc.exitVia = null; }
      // drop the first node if we're already past it (avoids walking backwards)
      if (path.length > 2 && !ex) {
        const a = path[0], b = path[1];
        const ab = Math.hypot(b.x - a.x, b.z - a.z), pb = Math.hypot(b.x - npc.position.x, b.z - npc.position.z);
        if (pb < ab + 0.5 && !b.edge?.crossing) path.shift();
      }
      if (!ex) this.trimStart(npc, path);
      nav.path = path; nav.i = 0; nav.pending = false;
    }
  }
  // Graph paths start at the nearest node, which can be behind us: skip leading nodes when a later one (up to 3 ahead,
  // never past a crossing) is in clear sight and nearer than going via them, so nobody walks back to come forward.
  trimStart(npc, path) {
    if (path.length < 3 || npc.inside) return;
    const p = npc.position; let acc = 0; const cum = [0];
    for (let k = 1; k < Math.min(path.length, 5); k++) { acc += Math.hypot(path[k].x - path[k - 1].x, path[k].z - path[k - 1].z); cum.push(acc); }
    for (let k = Math.min(path.length - 2, 3); k >= 1; k--) {
      let crossing = false; for (let j = 0; j <= k; j++) if (path[j].edge?.crossing) crossing = true; if (crossing) continue;
      const direct = Math.hypot(path[k].x - p.x, path[k].z - p.z), via = Math.hypot(path[0].x - p.x, path[0].z - p.z) + cum[k];
      if (direct + 1 < via && this.fix.clear(p.x, p.z, path[k].x, path[k].z)) { path.splice(0, k); this.stats.trimmed = (this.stats.trimmed || 0) + 1; return; }
    }
  }
  remaining(npc) {
    const n = npc.nav; if (!n.path) return n.dest ? Math.hypot(n.dest.x - npc.position.x, n.dest.z - npc.position.z) : 0;
    let d = 0, px = npc.position.x, pz = npc.position.z;
    for (let i = n.i; i < n.path.length; i++) { const w = n.path[i]; d += Math.hypot(w.x - px, w.z - pz); px = w.x; pz = w.z; }
    return d;
  }
  // Advance one NPC. Returns true on arrival this frame.
  step(npc, dt, far) {
    const n = npc.nav, ctx = this.ctx;
    if (npc.talkingToPlayer || npc._hzHold || !n.path || n.arrived) { npc.speed = 0; return false; }
    let path = n.path;
    if (n.i >= path.length) { n.arrived = true; npc.speed = 0; return true; }
    // No route search for resyncs, which place residents immediately.
    if(n.approach){
      if(this.aislesLeft===0)return false;
      if(this.aislesLeft!=null)this.aislesLeft--;
      const first=path[n.i];
      const aisle=this.fix.indoor(npc.position,first,n.approach,n.operator);
      path=n.path=[...aisle,{...first,aisle:true,via:true},...path.slice(n.i+1)];
      n.approach=null;
      n.i=0;
    }
    // Replanning a leg resets its waypoint timer. Measure actual displacement
    // too, so repeated plans or blocked nudges can't pin someone to a doorway.
    if (far || npc.waitingCross || n.crossing || path[n.i].edge?.crossing || path[n.i].aisle || npc.inside || npc.anchored || npc.talkingToPlayer) n.progress=null;
    else if (this.stalled(npc,dt)) return this.giveUp(npc);
    if (!far && n.nudge) return this.glide(npc, dt);
    // check the rest of the route against the world colliders once the walker is close enough to be seen
    if (!far && n.refine && !path[n.i].aisle && this.refineLeft > 0) { this.refineLeft--; n.refine = false; if (!(npc.inside || npc.goal?.kind === 'spot')) { const p2 = this.fix.refine(npc.position.x, npc.position.z, path, n.i); if (p2 !== path) { n.path = p2; n.pI = -1; n.laneI = -1; return false; } } }
    const wp = path[n.i];
    // kerb: about to use a crossing edge?
    if (wp.edge?.crossing && !n.crossing && wp.cont) n.crossing = true; // detour point inside a crossing: no second kerb wait
    if (wp.edge?.crossing && !n.crossing) {
      const e = wp.edge;
      let ok = true;
      try { ok = ctx.life?.pedestrianCanCross ? ctx.life.pedestrianCanCross(e.intersection, e.crossesAxis) !== false : true; } catch { ok = true; }
      if (ok) {
        // even on a green man, don't step in front of something moving
        try { const mx = (wp.x + npc.position.x) / 2, mz = (wp.z + npc.position.z) / 2; const v = ctx.life?.vehicleAt?.(mx, mz, 7); if (v && (v.speed ?? 1) > 0.5) ok = false; } catch {}
      }
      if (!ok) {
        npc.waitingCross = true; npc.speed = 0;
        const ty = Math.atan2(wp.x - npc.position.x, wp.z - npc.position.z);
        npc.yaw += wrap(ty - npc.yaw) * Math.min(1, dt * 4);
        n.waitT = (n.waitT || 0) + dt;
        return false;
      }
      // small human reaction delay after the light changes
      if (npc.waitingCross && (n.react = (n.react ?? (0.2 + Math.random() * 0.8)) - dt) > 0) return false;
      n.react = null; npc.waitingCross = false; n.crossing = true; n.waitT = 0;
    }
    // lateral lane offset along pavement segments (not on crossings or the final approach)
    let tx = wp.x, tz = wp.z;
    const last = n.i === path.length - 1;
    const pace = !far && !npc.override ? companionPace(npc) : null;
    const lane = pace ? (npc.id < npc.walkWith.id ? -0.5 : 0.5) : npc.laneOff;
    if (!last && !wp.edge?.crossing && n.i > 0 && lane && !wp.via && !path[n.i - 1].via) {
      const prev = path[n.i - 1]; const sx = wp.x - prev.x, sz = wp.z - prev.z; const sl = Math.hypot(sx, sz) || 1;
      const ox = (-sz / sl) * lane, oz = (sx / sl) * lane;
      if (n.lane !== lane) { n.lane = lane; n.laneI = -1; }
      // a lane that runs into a post or bench falls back to the (checked) centre line
      if (!far && n.laneI !== n.i) { n.laneI = n.i; n.laneOK = this.fix.clear(npc.position.x + ox, npc.position.z + oz, wp.x + ox, wp.z + oz); if (!n.laneOK) this.stats.laneOff++; }
      if (far || n.laneOK !== false) { tx += ox; tz += oz; }
    }
    const dx = tx - npc.position.x, dz = tz - npc.position.z;
    const dist = Math.hypot(dx, dz);
    let speed = pace ?? (n.run ? npc.runSpeed : npc.walkSpeed);
    if (!npc.override && npc.goalBlock?.escort) {
      speed=familyPace(ctx,npc,npc.goalBlock.escort,this);
      if(!speed) {
        // Waiting for a child or parent isn't a failed route.
        npc.speed=0;n.progress=null;n.stuckT=n.pT=0;
        return false;
      }
    }
    if (npc.hurry) speed *= 1.25;
    if (n.crossing) speed *= 1.15;
    // Distant walkers skip fine steering, but keep their normal pace.
    const reach = last ? 0.3 : wp.aisle ? .10 : Math.max(0.6, speed * dt * 1.5);
    // crowded targets (a door, a bus stop): if progress stalls close by, call it reached
    if (n.wpi !== n.i) { n.wpi = n.i; n.bestD = dist; n.stuckT = 0; }
    else if (dist < n.bestD - 0.03) { n.bestD = dist; n.stuckT = 0; } else n.stuckT += dt;
    const stuck = n.stuckT > (last ? 1.2 : 2) && dist < (last ? 2.5 : 3.5);
    // cutting the corner early is fine in the open, but a detour point hugs an obstacle: only turn early if the next leg is clear
    let early = dist < reach && !stuck && !last && dist > 0.22 && !far;
    if (early && n.cutI !== n.i) { const nx = path[n.i + 1]; n.cutI = n.i; n.cutOK = !nx || this.fix.clear(npc.position.x, npc.position.z, nx.x, nx.z); }
    if (early && !n.cutOK) early = false; else early = dist < reach;
    if (early || stuck) {
      n.crossing = false;
      n.i++;
      if (n.i >= path.length) { n.arrived = true; npc.speed = 0; return true; }
      return false;
    }
    // safety net: no headway toward the waypoint for ~2 s of sim time -> re-plan, then skip, then nudge
    if (!far) {
      if (n.pI !== n.i) { n.pI = n.i; n.pBest = dist; n.pT = 0; }
      else if (dist < n.pBest - 0.4) { n.pBest = dist; n.pT = 0; n.stage = 0; }
      else if ((n.pT += dt) > 2) { n.pT = 0; n.pBest = dist; return this.unstick(npc); }
    }
    const step = Math.min(dist, speed * dt);
    npc.position.x += (dx / dist) * step; npc.position.z += (dz / dist) * step;
    if (!far) { const b = ctx.life?.blockers?.(npc.position.x, npc.position.z, 0.32, tx, tz); if (b) { npc.position.x = b.x; npc.position.z = b.z; } } // step around vehicles (life)
    if (!far&&!wp.aisle) this.slide(npc, dx / dist, dz / dist, step);
    npc.speed = speed;
    const ty = Math.atan2(dx, dz);
    const dy = wrap(ty - npc.yaw); npc.yaw += Math.sign(dy) * Math.min(Math.abs(dy), TURN * dt * (far ? 10 : 1));
    return false;
  }
  // The collision the frame loop applies to visible walkers (npc/index.js), applied here to every near walker so
  // the safety net sees it. A walker pushed straight back by a post or bench face slides along it instead.
  collides(npc) { return !(npc.hidden || npc.carried || npc.spot || npc.inside || npc.bench || npc.exitVia || npc.goal?.kind === 'spot'); }
  slide(npc, ux, uz, step) {
    const W = this.ctx.world; if (!W?.collide || !this.collides(npc)) return;
    const n = npc.nav, p = npc.position; let c;
    try { c = W.collide(p.x, p.z, WALK_R); } catch { return; }
    const px = c.x - p.x, pz = c.z - p.z, pl = Math.hypot(px, pz);
    if (pl < 1e-5) return;
    if ((px * ux + pz * uz) / pl < -0.6) {
      if (n.slideI !== n.i) { n.slideI = n.i; n.slideS = (npc.laneOff || 0) >= 0 ? 1 : -1; }
      const k = step * 0.9 * n.slideS; this.stats.slides++;
      try { c = W.collide(c.x - (pz / pl) * k, c.z + (px / pl) * k, WALK_R); } catch {}
    }
    p.x = c.x; p.z = c.z;
  }
  // Escalating recovery. Returns true when the walk is over (arrived by skipping the last waypoint).
  unstick(npc) {
    const n = npc.nav, path = n.path, p = npc.position; n.stage = (n.stage || 0) + 1;
    // the real (non-detour) waypoint we are trying to reach: a re-plan that wins 0.4 m and then presses again must not loop
    // forever, so count rounds per target and escalate even when the stage was reset by a little headway
    let ti = n.i; while (ti < path.length - 1 && path[ti].via) ti++;
    const tw = path[ti], key = `${tw.x.toFixed(1)},${tw.z.toFixed(1)}`, tries = n.tries || (n.tries = {});
    tries[key] = (tries[key] || 0) + 1;
    if (tries[key] > 3 || n.stage > 6) {
      if (ti >= path.length - 1 || n.stage > 6) return this.giveUp(npc); // the destination itself: settle and let the routine choose again
      this.stats.skips++; n.crossing = false; n.i = ti + 1; n.refine = true; n.pI = -1; n.stage = 0; return false; // skip past it
    }
    let st = ((n.stage - 1) % 3) + 1;
    // close to the waypoint with nothing solid in between: a crowd (people standing about), not a barrier
    const w0 = path[n.i];
    if (st === 1 && Math.hypot(w0.x - p.x, w0.z - p.z) < 1.6 && this.fix.clear(p.x, p.z, w0.x, w0.z) && !w0.edge?.crossing) { st = 2; n.stage++; }
    if (st === 1) { // re-plan the leg around whatever is in the way (or to the next reachable waypoint)
      this.stats.replans++;
      for (let k = n.i; k < Math.min(path.length, n.i + 3); k++) {
        const wp = path[k]; if (k > n.i && wp.edge?.crossing) break; // never skip into a crossing without the kerb wait
        const det = this.fix.detour(p.x, p.z, wp.x, wp.z, 10) || this.fix.detour(p.x, p.z, wp.x, wp.z, 28) || (k === n.i && this.fix.detour(p.x, p.z, wp.x, wp.z, 50));
        if (!det) continue;
        const last = det[det.length - 1]; if (det.length > 1 && Math.hypot(last.x - wp.x, last.z - wp.z) < 0.9) det.pop();
        const cross = !!wp.edge?.crossing && n.crossing;
        n.path = [...path.slice(0, n.i), ...det.map((d) => ({ x: d.x, z: d.z, via: true, edge: cross ? wp.edge : undefined, cont: cross })), ...path.slice(k)];
        n.pI = -1; n.laneI = -1; return false;
      }
    }
    if (st <= 2) { // give up on this waypoint
      this.stats.skips++; n.crossing = false; n.i++; n.refine = true; n.pI = -1;
      if (n.i >= path.length) { n.arrived = true; npc.speed = 0; return true; }
      return false;
    }
    // last resort: ease them to the nearest free spot (a short walk on screen, a snap off screen), then re-plan
    this.stats.nudges++;
    const f = this.fix.freeSpot(p.x, p.z);
    if (f && Math.hypot(f.x - p.x, f.z - p.z) > 0.05) { if (npc._lastVis) { n.nudge = f; return false; } p.x = f.x; p.z = f.z; }
    this.replan(npc); return false;
  }
  // The safety net is exhausted: stop here (the walk counts as over) and flag it so the routine can pick another way in,
  // another destination or a wait (npc/obstacle.js, Jev-assisted; deterministic without AI).
  giveUp(npc) {
    const n = npc.nav; this.stats.gaveUp = (this.stats.gaveUp || 0) + 1;
    n.gaveUp = { x: n.dest?.x, z: n.dest?.z, at: { x: npc.position.x, z: npc.position.z } }; n.stage = 0; n.arrived = true; npc.speed = 0;
    return true;
  }
  stalled(npc,dt) {
    const n=npc.nav,p=npc.position,q=n.progress;
    if(!q||(q.x-p.x)**2+(q.z-p.z)**2>.32**2){
      const point=n.progress??={};
      point.x=p.x;point.z=p.z;point.t=0;point.attempts=0;
      return false;
    }
    if((q.t+=dt)<4)return false;
    q.t=0;
    if(++q.attempts>2){n.progress=null;n.nudge=null;return true;}
    const target=n.path[n.i];
    const angle=Math.atan2(target.z-p.z,target.x-p.x);
    for(const side of (q.attempts===1 ? [1,-1] : [-1,1])){
      const x=p.x-side*Math.sin(angle),z=p.z+side*Math.cos(angle);
      if(this.ctx.layout?.isOnRoad?.(x,z)||!this.fix.clear(p.x,p.z,x,z)||this.ctx.life?.blockers?.(x,z,.32)) continue;
      n.nudge={x,z};this.stats.nudges++;break;
    }
    return false;
  }
  glide(npc, dt) {
    const n = npc.nav, f = n.nudge, p = npc.position; const dx = f.x - p.x, dz = f.z - p.z, d = Math.hypot(dx, dz);
    const s = Math.min(d, npc.walkSpeed * dt);
    if (d > 1e-4) { p.x += (dx / d) * s; p.z += (dz / d) * s; npc.yaw = Math.atan2(dx, dz); }
    npc.speed = npc.walkSpeed;
    if (d - s < 0.02 || d > 4) { n.nudge = null; this.replan(npc); }
    return false;
  }
  replan(npc) { const n = npc.nav; if (n.dest) this.go(npc, n.dest.x, n.dest.z, { run: n.run, direct: n.direct, keepStage: true }); }
}

// The map spans only a few hundred metres. Pack normal cell coordinates
// into a number, falling back to a string outside that range for custom maps.
export function crowdKey(x, z) {
  return Math.abs(x) < 32768 && Math.abs(z) < 32768 ? x * 65536 + z : `${x},${z}`;
}

// Spatial hash separation between nearby walkers (and the player). Mutates positions slightly.
export function separate(npcs, player, dt) {
  const cell = 3, grid = new Map();
  for (const n of npcs) {
    if (n.hidden || n.carried || n.lodFar) continue;
    const k = crowdKey(Math.floor(n.position.x / cell), Math.floor(n.position.z / cell));
    let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(n);
  }
  const R = 0.62;
  for (const a of grid.values()) {
    for (const n of a) {
      if (n.anchored) continue;
      const cx = Math.floor(n.position.x / cell), cz = Math.floor(n.position.z / cell);
      let px = 0, pz = 0;
      for (let ix = -1; ix <= 1; ix++) for (let iz = -1; iz <= 1; iz++) {
        const b = grid.get(crowdKey(cx + ix, cz + iz)); if (!b) continue;
        for (const m of b) {
          if (m === n) continue;
          const dx = n.position.x - m.position.x, dz = n.position.z - m.position.z; const d2 = dx * dx + dz * dz;
          const rr = (n.chatWith === m ? 0.85 : R); if (d2 > rr * rr * 4) continue;
          // Two people can leave the same door in the very same frame.
          // Give the normal a stable sign until their positions diverge.
          if (d2 < 1e-6) { px += n.id < m.id ? -1 : 1; continue; }
          const d = Math.sqrt(d2); if (d > rr * 2) continue;
          const f = (rr * 2 - d) / (rr * 2); px += (dx / d) * f; pz += (dz / d) * f;
        }
      }
      if (player) {
        const dx = n.position.x - player.x, dz = n.position.z - player.z; const d = Math.hypot(dx, dz);
        if (d < 0.75 && d > 1e-4) { const f = (0.75 - d) / 0.75; px += (dx / d) * f * 2; pz += (dz / d) * f * 2; }
      }
      const k = Math.min(1, dt * 3.5);
      n.position.x += px * k; n.position.z += pz * k;
    }
  }
}
