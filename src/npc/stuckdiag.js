// Stuck diagnostic (debug only): __game.debug.npc.stuck(opts) and __game.debug.npc.routes().
// stuck() fast-forwards the town headlessly (time.update + the chosen systems, no rendering) with every walker
// treated as "on screen" (no abstract far travel, world collision applied to all), samples positions, and flags
// anyone whose state says walking but who has barely moved for `win` sim seconds. Each incident records where
// they were, what they were heading for and which colliders they were touching.
// routes() is a static audit: for every live path, which remaining segments cross a collider.
// While it runs the world clock advances (it is a fast-forward); it refuses to run while paused or on hold.

import { segmentHit, WALK_R as R } from './navfix.js';

export function describeCollider(c) {
  const w = c.maxX - c.minX, d = c.maxZ - c.minZ;
  if (c.water) return 'water';
  if (c.furn != null) return 'furniture';
  if (Math.max(w, d) <= 0.5) return 'post (beacon/lamp/bollard)';
  if (Math.min(w, d) <= 0.3 && Math.max(w, d) > 1.2) return (c.h ?? 1) <= 1.3 ? 'railing/low wall' : 'wall';
  if (Math.max(w, d) <= 2) return 'street furniture';
  if ((c.h ?? 0) >= 3) return 'building';
  return 'other';
}

function walkingNow(n) {
  return !!(n.nav.path && !n.nav.arrived && !n.nav.pending && !n.waitingCross && !n.chatWith && !n.hidden && !n.carried && !n.talkingToPlayer && !n.onBus);
}

export function runStuckDiag(sys, opts = {}) {
  const ctx = sys.ctx, T = ctx.time, W = ctx.world;
  if (T.paused || T.hold) return { error: 'time is stopped: unpause first (the diagnostic advances the world clock)' };
  const secs = opts.secs ?? 600, dt = opts.dt ?? 0.05, win = opts.win ?? 3, minMove = opts.minMove ?? 0.35, every = 0.5;
  const names = opts.systems || ['life', 'lives'];
  const others = ctx.systems.filter((s) => names.includes(s.name) && s.sys?.update);
  const t0 = performance.now(), clock0 = T.clockString();
  const hist = new Map(); const open = new Map(); const incidents = []; let walkSamples = 0;
  sys.diagAllNear = true; // npc/index.js: nobody travels "abstractly"
  let acc = 0, simT = 0;
  const press = new Map(), pressInc = [], prog = new Map(), noProg = [], nanSeen = new Set();
  try {
    for (let k = 0; k * dt < secs; k++) {
      T.update(dt);
      for (const s of others) { try { s.sys.update(dt, ctx); } catch {} }
      sys.update(dt, ctx);
      // the in-game collision only runs for on-screen walkers; here everyone is on screen
      for (const n of sys.list) {
        if (n.hidden || n.carried || !(n.speed > 0) || n.spot || n.inside || n.bench || n.exitVia || n.goal?.kind === 'spot' || !W?.collide) continue;
        const c = W.collide(n.position.x, n.position.z, R); if (c) { n.position.x = c.x; n.position.z = c.z; }
      }
      simT += dt; acc += dt;
      // pressing: walking while touching a barrier and not closing on the waypoint (sampled every frame)
      for (const n of sys.list) {
        const pr = press.get(n) || (press.set(n, { t: 0, d0: 0, tok: -1, i: -1, max: 0, at: null }), press.get(n));
        const wp = walkingNow(n) && n.speed > 0 ? n.nav.path?.[n.nav.i] : null;
        const touching = wp && W?.blocked?.(n.position.x, n.position.z, R + 0.06);
        if (!touching) { if (pr.t > 2.5) pressInc.push(pr.rec); pr.t = 0; pr.rec = null; continue; }
        const d = Math.hypot(wp.x - n.position.x, wp.z - n.position.z);
        if (pr.t === 0 || pr.tok !== n.nav.token || pr.i !== n.nav.i || d < pr.d0 - 0.5) { if (pr.t > 2.5) pressInc.push(pr.rec); pr.t = 0; pr.rec = null; pr.d0 = d; pr.tok = n.nav.token; pr.i = n.nav.i; }
        pr.t += dt;
        if (pr.t > 2.5) pr.rec = { id: n.id, name: n.name, clock: T.clockString(), at: [+n.position.x.toFixed(1), +n.position.z.toFixed(1)], wp: [+wp.x.toFixed(1), +wp.z.toFixed(1)], goal: n.override ? `override:${n.override.type}` : `${n.goal?.kind || '-'}:${n.goal?.place || ''}`, dur: +pr.t.toFixed(1) };
      }
      if (acc < every) continue; acc = 0;
      // route progress: walking for 20 s without the remaining route getting 2 m shorter
      for (const n of sys.list) {
        const g = prog.get(n) || (prog.set(n, { t: 0, best: Infinity, dest: null }), prog.get(n));
        if (!walkingNow(n) || !n.nav.dest) { g.t = 0; g.best = Infinity; continue; }
        if (g.dest !== n.nav.dest) { g.dest = n.nav.dest; g.t = 0; g.best = Infinity; }
        const rem = sys.walker.remaining(n);
        if (rem < g.best - 2) { if (g.t > 20) noProg.push(g.rec); g.best = rem; g.t = 0; g.rec = null; continue; }
        g.t += every;
        if (g.t > 20) g.rec = { id: n.id, name: n.name, clock: T.clockString(), at: [+n.position.x.toFixed(1), +n.position.z.toFixed(1)], dest: [+n.nav.dest.x.toFixed(1), +n.nav.dest.z.toFixed(1)], rem: +rem.toFixed(1), goal: n.override ? `override:${n.override.type}` : `${n.goal?.kind || '-'}:${n.goal?.place || ''}`, dur: g.t };
        if (!Number.isFinite(n.position.x + n.position.z)) nanSeen.add(n.id);
      }
      for (const n of sys.list) {
        let h = hist.get(n); if (!h) hist.set(n, h = []);
        const w = walkingNow(n); if (w) walkSamples++;
        h.push({ x: n.position.x, z: n.position.z, w, i: n.nav.i, tok: n.nav.token }); if (h.length > win / every + 1) h.shift();
        if (h.length < win / every + 1) continue;
        const allW = h.every((s) => s.w && s.tok === h[0].tok);
        let maxD = 0; for (const s of h) maxD = Math.max(maxD, Math.hypot(s.x - h[0].x, s.z - h[0].z));
        const stuck = allW && maxD < minMove;
        if (stuck && !open.has(n)) {
          const wp = n.nav.path?.[n.nav.i] || n.nav.dest || n.position;
          const hit = segmentHit(W, n.position.x, n.position.z, wp.x, wp.z);
          const touch = (W?.nearColliders?.(n.position.x, n.position.z, R + 0.15, []) || []).filter((c) => !c.walkable && n.position.x > c.minX - R - 0.15 && n.position.x < c.maxX + R + 0.15 && n.position.z > c.minZ - R - 0.15 && n.position.z < c.maxZ + R + 0.15).map(describeCollider);
          const inc = { id: n.id, name: n.name, t: +simT.toFixed(1), clock: T.clockString(), at: [+n.position.x.toFixed(1), +n.position.z.toFixed(1)], wp: [+wp.x.toFixed(1), +wp.z.toFixed(1)], wpDist: +Math.hypot(wp.x - n.position.x, wp.z - n.position.z).toFixed(1), wpI: `${n.nav.i}/${n.nav.path?.length}`, goal: n.override ? `override:${n.override.type}` : `${n.goal?.kind || '-'}:${n.goal?.place || ''}`, touching: [...new Set(touch)], blockedBy: hit ? describeCollider(hit) : null, dur: win };
          open.set(n, inc); incidents.push(inc);
        } else if (stuck) open.get(n).dur += every;
        else if (open.has(n) && maxD > minMove * 2) open.delete(n);
      }
    }
  } finally { sys.diagAllNear = false; }
  const byCause = {}, byTouch = {}, cells = {};
  for (const i of incidents) {
    const k = i.blockedBy ? `route crosses ${i.blockedBy}` : i.touching.length ? `touching ${i.touching.join('+')}` : 'no collider (crowd/other)';
    byCause[k] = (byCause[k] || 0) + 1;
    for (const t of i.touching) byTouch[t] = (byTouch[t] || 0) + 1;
    const c = `${Math.round(i.at[0] / 10) * 10},${Math.round(i.at[1] / 10) * 10}`; cells[c] = (cells[c] || 0) + 1;
  }
  const stillStuck = [...open.values()].length;
  for (const pr of press.values()) if (pr.t > 2.5 && pr.rec) pressInc.push(pr.rec);
  for (const g of prog.values()) if (g.t > 20 && g.rec) noProg.push(g.rec);
  const pressing = { incidents: pressInc.length, npcs: new Set(pressInc.map((i) => i.id)).size, over5s: pressInc.filter((i) => i.dur > 5).length, longest: pressInc.reduce((m, i) => Math.max(m, i.dur), 0), sample: pressInc.sort((a, b) => b.dur - a.dur).slice(0, opts.sample ?? 8) };
  const noProgress = { incidents: noProg.length, npcs: new Set(noProg.map((i) => i.id)).size, longest: noProg.reduce((m, i) => Math.max(m, i.dur), 0), sample: noProg.sort((a, b) => b.dur - a.dur).slice(0, opts.sample ?? 8) };
  return {
    sim: `${simT.toFixed(0)} s sim (${clock0} -> ${T.clockString()}), ${(performance.now() - t0).toFixed(0)} ms real`,
    npcs: sys.list.length, walkSamples, incidents: incidents.length, uniqueNpcs: new Set(incidents.map((i) => i.id)).size, stillStuckAtEnd: stillStuck,
    longest: incidents.reduce((m, i) => Math.max(m, i.dur), 0), byCause, byTouch,
    hotspots: Object.entries(cells).sort((a, b) => b[1] - a[1]).slice(0, 8),
    pressing, noProgress, nan: [...nanSeen],
    recovery: sys.walker?.stats ? { ...sys.walker.stats, badLog: undefined } : null,
    sample: incidents.slice(0, opts.sample ?? 8),
  };
}

// Static audit: remaining segments of every live path that cross a collider (route/barrier mismatch).
export function routeAudit(sys, opts = {}) {
  const W = sys.ctx.world; const out = []; let segs = 0, paths = 0;
  for (const n of sys.list) {
    const p = n.nav.path; if (!p || n.nav.arrived || n.hidden) continue; paths++;
    let px = n.position.x, pz = n.position.z;
    for (let i = n.nav.i; i < p.length; i++) {
      segs++; const hit = segmentHit(W, px, pz, p[i].x, p[i].z);
      if (hit) out.push({ id: n.id, from: [+px.toFixed(1), +pz.toFixed(1)], to: [+p[i].x.toFixed(1), +p[i].z.toFixed(1)], what: describeCollider(hit), goal: `${n.goal?.kind || n.override?.type || '-'}:${n.goal?.place || ''}` });
      px = p[i].x; pz = p[i].z;
    }
  }
  const by = {}; for (const o of out) by[o.what] = (by[o.what] || 0) + 1;
  return { paths, segs, blocked: out.length, by, sample: out.slice(0, opts.sample ?? 10) };
}
