import { villageText } from '../core/village-name.js';
// Cheap typed decisions (TypeSafe Jev via ctx.brain.decide) for simple AI behaviour: stuck drivers, NPCs'
// next free-time activity, whether two people stop to chat, a cat's mood for a stroke, a dog's interest.
// Shared by life and npcs (`ctx.life.jev`). Requests are batched per domain (one call answers several
// cases in parallel), rate-limited to a per-minute budget, and resolve null whenever Jev is unavailable,
// switched off (?jev=0), over budget or slow, so every caller keeps a deterministic fallback.
// Jev never gates anything physical: callers re-check safety in code.
export class JevService {
  constructor(ctx) {
    this.ctx = ctx;
    this.enabled = ctx.qp('jev', '1') !== '0';
    this.perMin = +ctx.qp('jevrate', 30) || 30;   // our own budget, well under brain.decide's ~90/min cap
    this.stamps = []; this.batches = new Map();
    this.stats = { calls: 0, answered: 0, nulls: 0, dropped: 0, questions: 0, cases: 0, byDomain: {}, ms: 0, costUsd: 0, log: [] };
    this.decisions = {}; // feature -> { jev, fallback, ...outcomes }: every decision made, whoever made it
    ctx.debug.jev = { stats: () => this.summary(), log: (n = 20) => this.stats.log.slice(-n), decisions: () => this.decisions, set: (on) => { this.enabled = !!on; return this.enabled; } };
  }
  // Callers report each decision they act on: src 'jev' or 'fallback', plus an optional outcome label.
  count(feature, src, outcome) { const d = this.decisions[feature] || (this.decisions[feature] = { jev: 0, fallback: 0 }); d[src] = (d[src] || 0) + 1; if (outcome != null) d[outcome] = (d[outcome] || 0) + 1; }
  get available() { const b = this.ctx.brain; return this.enabled && !!b && b.online && typeof b.decide === 'function'; }
  summary() {
    const s = this.stats, mins = Math.max(1 / 60, performance.now() / 60000 - (this.t0 ?? (this.t0 = performance.now() / 60000)));
    return { enabled: this.enabled, available: this.available, decisions: this.decisions, calls: s.calls, answered: s.answered, nulls: s.nulls, dropped: s.dropped, cases: s.cases, questions: s.questions, byDomain: s.byDomain, avgMs: s.answered ? Math.round(s.ms / s.answered) : null, costUsd: +s.costUsd.toFixed(6), callsPerMin: +(s.calls / mins).toFixed(1) };
  }
  // ask(domain, caseId, caseState, {name: question}) -> Promise<{name: answer} | null>
  ask(domain, id, cas, questions, { maxCases = 3, waitMs = 220 } = {}) {
    if (!this.available) return Promise.resolve(null);
    this.t0 ??= performance.now() / 60000;
    let b = this.batches.get(domain);
    if (!b) { b = { cases: {}, qs: {}, waiters: [], n: 0 }; this.batches.set(domain, b); b.timer = setTimeout(() => this._flush(domain), waitMs); }
    if (b.cases[id]) return Promise.resolve(null); // already asking about this one
    b.cases[id] = cas;
    for (const k in questions) { const q = questions[k]; b.qs[`${id}__${k}`] = { ...q, instructions: `[case ${id}] ${q.instructions} (Answer for state.cases["${id}"] only.)` }; }
    return new Promise((res) => { b.waiters.push({ id, keys: Object.keys(questions), res }); if (++b.n >= maxCases) this._flush(domain); });
  }
  _flush(domain) {
    const b = this.batches.get(domain); if (!b) return; this.batches.delete(domain); clearTimeout(b.timer);
    const now = performance.now(); this.stamps = this.stamps.filter((t) => now - t < 60000);
    const done = (r) => { for (const w of b.waiters) { let out = null; if (r) { out = {}; for (const k of w.keys) { const a = r[`${w.id}__${k}`]; if (a) out[k] = a; } if (!Object.keys(out).length) out = null; } if (!out) this.stats.nulls++; try { w.res(out); } catch {} } };
    if (this.stamps.length >= this.perMin) { this.stats.dropped++; done(null); return; }
    this.stamps.push(now);
    const S = this.stats; S.calls++; S.cases += b.waiters.length; S.questions += Object.keys(b.qs).length; S.byDomain[domain] = (S.byDomain[domain] || 0) + 1;
    const state = { setting: this.context(), cases: b.cases };
    // Reviewing a setback is asynchronous. A batch can take longer than
    // a street reaction. Its owner still enforces a separate in-game expiry.
    const timeoutMs = domain==='market_design'?12000:['npc_persistence','npc_support','npc_attachment'].includes(domain) ? 6000 : 3000;
    this.ctx.brain.decide({ state, questions: b.qs, timeoutMs }).then((r) => {
      if (r?.answers) { S.answered++; S.ms += r.ms || 0; S.costUsd += r.cost || 0; } // per-call cost from brain.decide
      const brief = {}; if (r?.answers) for (const [k, a] of Object.entries(r.answers)) brief[k] = a.choice ?? (a.noul != null ? +a.noul.toFixed(2) : a.score != null ? +a.score.toFixed(2) : null);
      S.log.push({ t: +(performance.now() / 1000).toFixed(1), domain, cases: Object.keys(b.cases), ms: r ? Math.round(r.ms) : null, answers: r ? brief : null });
      if (S.log.length > 80) S.log.shift();
      done(r?.answers || null);
    }).catch(() => done(null));
  }
  context() {
    const c = this.ctx, t = c.time;
    return { town: villageText('Merrowby, a small British seaside village (UK, traffic drives on the left)'), time: t?.clockString?.() ?? '', day: t?.weekday ?? '', weather: c.world?.weather || 'clear' };
  }
}
