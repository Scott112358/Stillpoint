// Decision log: every choice a townsperson makes through the decision layer (choices.js, obstacle.js, hazard.js),
// whoever made it (Jev or the deterministic fallback), so the player can see it and tests can audit it.
//  • record(npc, kind, choice, src, why, opts) → the entry; also counted in ctx.life.jev.decisions (feature `kind`)
//  • visible: a thought bubble when the player is near (opts.think), and a low-priority memory line
//    ("Took the bus: it's raining") in the person's MINDS file (opts.memory !== false)
//  • ctx.debug.npc.decisions(n, filter) lists the recent entries with their source.
export class DecisionLog {
  constructor(sys) { this.sys = sys; this.ctx = sys.ctx; this.list = []; this.counts = {}; }
  record(npc, kind, choice, src, why, opts = {}) {
    if (!npc) return null;
    const t = this.ctx.time;
    const e = { clock: t.clockString(), day: t.day, id: npc.id, who: npc.name, kind, choice, src, why: why || '' };
    this.list.push(e); if (this.list.length > 300) this.list.shift();
    const c = this.counts[kind] || (this.counts[kind] = { jev: 0, fallback: 0 }); c[src] = (c[src] || 0) + 1;
    try { this.ctx.life?.jev?.count?.(kind, src, choice); } catch {}
    npc.lastDecision = e;
    const line = opts.line || null;
    if (line && opts.memory !== false) {
      const M = this.ctx.minds;
      try { if (M && !M.stub && M.add) M.add(npc.id, { kind: 'decision', text: line, priority: 'low', valence: opts.valence ?? 0, key: opts.key || `dec:${kind}` }, { quiet: true }); } catch {}
    }
    if (line && opts.think && !npc.hidden && this.sys.distToPlayer(npc) < (opts.r || 22)) {
      try { this.sys.bubbles.show(npc, opts.thought || line, { kind: 'thought', secs: 4.5, who: npc.first }); } catch {}
    }
    return e;
  }
  recent(n = 30, filter) {
    let l = this.list; if (filter) l = l.filter((e) => e.kind === filter || e.src === filter || e.id === filter);
    return { counts: this.counts, recent: l.slice(-n) };
  }
}
