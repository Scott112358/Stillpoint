// Blocked walks. When the walker's safety net is exhausted (walker.giveUp: a railing, a fence or furniture between
// someone and where they were going), code works out the ways forward and one is picked:
//   around    a long-window A* route round the barrier (through the park gate, past the tables), if one exists
//   here      make do on this side: stand somewhere free nearby (outdoor places), and keep milling about near here
//   wait      stand a moment, then try again
//   settle    close enough / a building door: carry on as if arrived (the old behaviour)
// Jev (ctx.life.jev, batched + cached, only near the player) picks between the options code computed, so the choice
// is in character; without it (offline, rate-limited, ?jev=0) the deterministic order is around > here > wait.
// Nothing here is the safety gate: every option is a route or spot the grid already proved walkable.

const DESC = {
  around: 'walk round to the gap or gate and go that way',
  here: 'give up on getting through; stay on this side and stand about here instead',
  wait: 'stop, have a look, and try the same way again in a moment',
};

export class Obstacles {
  constructor(sys) { this.sys = sys; this.ctx = sys.ctx; this.stats = { handled: 0, around: 0, here: 0, wait: 0, settle: 0, jev: 0, fallback: 0, pending: 0 }; }
  get walker() { return this.sys.walker; }

  // Called from npc/index.js _arrived when nav.gaveUp is set. Returns true if it took over (no arrival this time).
  handle(npc) {
    const g = npc.nav.gaveUp; npc.nav.gaveUp = false;
    if (!g || !Number.isFinite(g.x) || npc.override || npc.goal?.kind === 'roam' || npc.goal?.kind === 'bus') return false;
    const p = npc.position, d = Math.hypot(g.x - p.x, g.z - p.z);
    if (d < 2.5) return false; // near enough: that IS arriving
    const key = `${Math.round(g.x)},${Math.round(g.z)}`;
    const o = npc._obst && npc._obst.key === key ? npc._obst : (npc._obst = { key, n: 0 });
    o.n++; this.stats.handled++;
    const opts = this.options(npc, g, o.n);
    if (!opts.length) { this.stats.settle++; return false; }
    this.hold(npc);
    const fall = opts[0];
    const J = this.ctx.life?.jev;
    if (opts.length > 1 && J?.available && this.sys.distToPlayer(npc) < 70) {
      this.stats.pending++; npc._obstWait = true;
      const crit = {}; for (const k of opts) crit[k.key] = k.desc;
      const n = npc.needs || {}, hurry = npc.goalBlock && (npc.goalBlock.kind === 'work' || npc.goalBlock.kind === 'school');
      const state = { person: `${npc.name}, ${npc.age}`, traits: (npc.traits || []).join(', '), mood: npc.mood, in_a_hurry: !!hurry, tired: (n.energy ?? 1) < 0.3,
        heading_for: this.sys.placeName(npc.goal?.place), problem: `a ${g.what || 'railing or barrier'} is in the way, ${Math.round(d)} m short of where they were going` };
      J.ask('obstacle', npc.id, state, { way: { type: 'choice', instructions: 'Something is blocking the way this person was walking. What do they do?', criteria: crit } }, { maxCases: 3, waitMs: 250 })
        .then((a) => { npc._obstWait = false; this.stats.pending--; const ch = a?.way?.choice; const pick = opts.find((k) => k.key === ch); this.apply(npc, pick || fall, pick ? 'jev' : 'fallback', g); })
        .catch(() => { npc._obstWait = false; this.apply(npc, fall, 'fallback', g); });
      return true;
    }
    this.apply(npc, fall, 'fallback', g);
    return true;
  }
  hold(npc) { this.walker.stop(npc); npc.animMode = 'idle'; npc.speed = 0; npc.settled = false; }
  options(npc, g, tries) {
    const fix = this.walker.fix, p = npc.position, out = [], outdoor = npc.goal?.kind === 'place' && !npc.goal.enter;
    if (tries <= 2) {
      const det = fix.detour(p.x, p.z, g.x, g.z, 40);
      if (det && det.length) {
        let len = 0, px = p.x, pz = p.z; for (const w of det) { len += Math.hypot(w.x - px, w.z - pz); px = w.x; pz = w.z; }
        if (len < Math.hypot(g.x - p.x, g.z - p.z) * 4 + 50) out.push({ key: 'around', desc: `${DESC.around} (about ${Math.round(len)} m)`, det });
      }
    }
    if (outdoor || npc.goal?.kind === 'front') { const s = this.nearSpot(p.x, p.z, 2, 7); if (s) out.push({ key: 'here', desc: DESC.here, spot: s }); }
    if (tries <= 1) out.push({ key: 'wait', desc: DESC.wait });
    return out;
  }
  apply(npc, opt, src, g) {
    if (npc.override || npc.carried || npc.talkingToPlayer) return;
    this.stats[opt.key]++; this.stats[src === 'jev' ? 'jev' : 'fallback']++;
    const W = this.walker, nav = npc.nav;
    let line = null;
    if (opt.key === 'around') {
      W.stop(npc);
      nav.dest = { x: g.x, z: g.z }; nav.path = [...opt.det.map((w) => ({ x: w.x, z: w.z, via: true })), { x: g.x, z: g.z }];
      nav.i = 0; nav.pending = false; nav.arrived = false; nav.refine = false; nav.tries = {}; nav.stage = 0; nav.pI = -1; nav.laneI = -1;
      npc.animMode = 'walk'; npc.settled = false;
      line = `Had to go round to get to ${this.sys.placeName(npc.goal?.place)}: the way was blocked.`;
    } else if (opt.key === 'here') {
      if (npc.goal) npc.goal.near = { x: opt.spot.x, z: opt.spot.z, r: 6 };
      W.go(npc, opt.spot.x, opt.spot.z, { direct: true });
      line = `Couldn't get through to ${this.sys.placeName(npc.goal?.place)}, so I stopped on this side.`;
    } else if (opt.key === 'wait') {
      npc.animMode = 'idle'; npc.storyGesture = null;
      this.sys.later(3 + this.sys.rnd() * 4, () => { if (!npc.override && !npc.carried && npc.goal && !npc.nav.path) W.go(npc, g.x, g.z, {}); });
    }
    this.sys.decisions?.record(npc, 'obstacle', opt.key, src, opt.desc, { line, think: src === 'jev', thought: opt.key === 'around' ? 'Round the other way, then.' : opt.key === 'here' ? 'This\'ll do.' : null, memory: !!line, key: `dec:obstacle:${opt.key}` });
  }
  // a free, directly reachable spot r0..r1 m from (x,z) (deterministic order, seeded by position)
  nearSpot(x, z, r0, r1) {
    const fix = this.walker.fix, W = this.ctx.world; if (!W?.blocked) return null;
    const a0 = ((Math.abs(Math.round(x * 7 + z * 13)) % 12) / 12) * Math.PI * 2;
    for (let k = 0; k < 12; k++) {
      const a = a0 + k * 2.4, r = r0 + ((k * 0.37) % 1) * (r1 - r0), sx = x + Math.cos(a) * r, sz = z + Math.sin(a) * r;
      if (!W.blocked(sx, sz, 0.45) && fix.clear(x, z, sx, sz) && !this.ctx.layout?.isOnRoad?.(sx, sz)) return { x: sx, z: sz };
    }
    return null;
  }
  // routine mill-about hook: someone who settled for "this side" keeps to it
  millTarget(npc) {
    const n = npc.goal?.near; if (!n) return null;
    const s = this.nearSpot(n.x, n.z, 0.5, n.r || 6); return s ? { x: s.x, z: s.z, enter: false } : null;
  }
}
