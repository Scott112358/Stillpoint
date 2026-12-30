// AMBITIONS: the public face. `ctx.lives.ambitions` (set by lives/index.js) and `ctx.debug.ambitions`.
import { AMBITIONS, IDS, SESSIONS } from './ambitions-data.js';

export function ambitionsApi(M) {
  const get = (id) => (typeof id === 'string' ? M.npc(id) : id) || null;
  return {
    of: (id) => M.of(id), list: () => M.list(),
    // A private decision after reflecting on the day. No intervention by the player.
    reflect: (id, target, delta) => {
      const a = M.by.get(id);
      if (a?.id !== target || !a || !Number.isFinite(delta)) return;
      a.will = Math.max(0, Math.min(1, a.will + Math.max(-0.06, Math.min(0.06, delta))));
    },
    talkFact: (npc) => { const n = get(npc); return n ? M.talk.talkFact(n) : ''; },
    encourage: (id, by = 0.15) => M.encourage(id, by, 'api'),
    help: (id, kind = 'money', amount = 20) => M.help(id, kind, amount),
    setUp: (id, otherId) => M.setUp(id, otherId),
    past: (id) => (M.past.get(typeof id === 'string' ? id : id?.id) || []).slice(),
    catalogue: () => IDS.map((id) => ({ id, title: AMBITIONS[id].title, steps: AMBITIONS[id].steps.map((s) => s.k) })),
    stats: () => ({ ...M.stats, active: M.by.size, eligible: M.eligible().length, share: +(M.by.size / Math.max(1, M.eligible().length)).toFixed(3), stallHolders: M.S.list.filter((n) => n.life?.stall).length, couples: M.S.list.filter((n) => n.life?.sweetheart).length / 2, queued: M.queue.length, ...M.talk.stats }),
  };
}

export function attachAmbitionsDebug(M) {
  const S = M.S, ctx = S.ctx;
  const who = (q) => { if (!q) return null; if (typeof q === 'object') return q; const s = String(q).toLowerCase(); return S.byId.get(q) || S.list.find((n) => n.name.toLowerCase() === s || n.first.toLowerCase() === s) || null; };
  ctx.debug.ambitions = {
    M,
    list: () => M.list().map((a) => `${a.name} (${M.npc(a.npc)?.age}, ${M.npc(a.npc)?.jobKey}): ${a.title} [${a.stage} ${Math.round(a.progress * 100)}%, will ${a.will}] claims "${a.claimed}"${a.overclaims ? ' (over-claims)' : ''}`),
    of: (q) => M.of(who(q)),
    stats: () => ctx.lives?.ambitions?.stats?.(),
    // force(npc, ambitionId, {today:true, k}) → start it now and (by default) put a session in today's plan
    force: (q, id, o = {}) => {
      const n = who(q); if (!n || !AMBITIONS[id]) return { ok: false, why: !n ? 'no such person' : 'no such ambition' };
      const cur = M.by.get(n.id); if (cur) { M.by.delete(n.id); }
      const A = M.start(n, id, o.why || null, 'debug'); if (!A) return { ok: false };
      if (o.step != null) { A.step = o.step; A.cnt = 0; M.progress(A); }
      if (o.data) Object.assign(A.data, o.data);
      if (o.today !== false) { const st = AMBITIONS[id].steps[A.step]; if (st?.s) { const ks = st.s.split('|'); A.sess = { day: S.day(), k: o.k || ks[0], placed: false, here: 0, done: false }; M.place(n, A); if (A.sess.deferJoint) M.placeJoint(n, A, A.sess); } else if (st?.hook) M.apply(n, A, M.act.run(st.hook, n, A)); }
      return { ok: true, of: M.of(n), plan: (n.plan || []).filter((b) => b.amb).map((b) => ({ s: +b.s.toFixed(2), e: +b.e.toFixed(2), kind: b.kind, place: b.place, act: b.act, text: b.text })) };
    },
    // the current step's sessions all done (its hook runs)
    advance: (q) => { const n = who(q), A = n && M.by.get(n.id); if (!A) return null; const st = AMBITIONS[A.id].steps[A.step]; A.cnt = Math.max(A.cnt, st?.n || 0); M.stepDone(n, A); return M.of(n) || { ended: (M.past.get(n.id) || []).slice(-1)[0] }; },
    finish: (q, ok = true) => { const n = who(q), A = n && M.by.get(n.id); if (!A) return null; M.finish(n, A, ok ? 'done' : 'failed', ok ? '' : 'the debug said so'); return (M.past.get(n.id) || []).slice(-1)[0]; },
    session: (q, k) => { const n = who(q), A = n && M.by.get(n.id); if (!A || !SESSIONS[k]) return null; A.sess = { day: S.day(), k, placed: false, here: 0, done: false }; M.place(n, A); if (A.sess.deferJoint) M.placeJoint(n, A, A.sess); return A.sess; },
    byKind: () => { const c = {}; for (const A of M.by.values()) c[A.id] = (c[A.id] || 0) + 1; return c; },
    ages: () => { const c = { teen: 0, adult: 0, old: 0 }; for (const A of M.by.values()) { const n = M.npc(A.npc); c[n.age < 18 ? 'teen' : n.age >= 66 ? 'old' : 'adult']++; } return c; },
    past: () => [...M.past.entries()].flatMap(([id, ps]) => ps.map((p) => `${M.npc(id)?.name}: ${p.result} ${p.title}${p.reason ? ` (${p.reason})` : ''}${p.note ? ` [${p.note}]` : ''} d${p.day}`)),
    queue: () => M.queue.map((q) => ({ id: q.n.id, menu: q.menu })),
    talk: (q) => { const n = who(q); return n ? M.talk.talkFact(n) : ''; },
  };
}
