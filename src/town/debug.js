// __game.debug.town: drive projects and elections from tests (headless runs auto-pause and run slowly).
import { mountGroupChat } from '../ui/phone-group.js';

export function attachDebug(ctx, T, api) {
  const U = T.U; let float = null;
  const D = ctx.debug.town = {
    T, api,
    startProject: (tplId, o = {}) => { if (T.projects.cur && o.force) { T.projects.finish(T.projects.cur); } return T.projects.start(tplId || null, { now: true, ...o }); },
    advanceProject: (n = 1) => { let r = null; for (let i = 0; i < n; i++) r = T.projects.advance(); return r; },
    // run the project's steps until (and including) the named one
    projectTo: (step) => { const p = T.projects.cur; if (!p) return null; for (let i = 0; i < 80; i++) { const a = p.agenda.find((x) => !x.done); if (!a) break; T.projects.advance(); if (a.step === step || T.projects.cur !== p) break; } return T.projects.current(); },
    agenda: () => (T.projects.cur?.agenda || []).map((a) => ({ step: a.step, at: `D${U.dayOf(a.at)} ${String(Math.floor(U.hourOf(a.at))).padStart(2, '0')}:${String(Math.round((U.hourOf(a.at) % 1) * 60)).padStart(2, '0')}`, done: a.done, twist: a.twist })),
    startElection: () => { const c = T.election.cur; if (c && c.phase !== 'done') return T.election.current(); T.election.nextAt = U.now(); T.election.start(); return T.election.current(); },
    advanceElection: (n = 1) => { let r = null; for (let i = 0; i < n; i++) r = T.election.advance(); return r; },
    electionTo: (step) => { const c = T.election.cur; if (!c) return null; for (let i = 0; i < 80; i++) { const a = c.agenda.find((x) => !x.done); if (!a) break; T.election.advance(); if (a.step === step) break; } return T.election.current(); },
    eagenda: () => (T.election.cur?.agenda || []).map((a) => ({ step: a.step, at: `D${U.dayOf(a.at)} ${U.hourOf(a.at).toFixed(2)}`, done: a.done })),
    chat: (n = 20) => T.chat.list(n).map((m) => `${m.kind === 'chat' ? '' : `[${m.kind}] `}${m.name}: ${m.text}`),
    flush: () => { for (const q of T.chat.queue) q.at = 0; T.chat.tick(); T.chat.tick(); T.chat.tick(); T.chat.tick(); return T.chat.list(10).length; },
    post: (text) => T.player.post(text),
    policy: () => ({ now: T.policy.all(), history: T.policy.history(), library: ctx.econ?.serviceHours?.library, market: ctx.econ?.shops?.market && { open: ctx.econ.shops.market.open, shut: ctx.econ.shops.market.shut } }),
    setPolicy: (k, v, by = 'council') => T.policy.set(k, v, by, 'debug'),
    openChat: () => {
      if (float) { float.close(); float = null; return false; }
      const wrap = document.createElement('div'); wrap.className = 'pg-float'; document.body.appendChild(wrap);
      const h = mountGroupChat(wrap, ctx, { onClose: () => { h.destroy?.(); wrap.remove(); float = null; } }); float = { close: () => { h.destroy?.(); wrap.remove(); } };
      return true;
    },
    present: () => { const p = T.projects.cur; if (!p) return null; return { venue: p.venue, invited: p.invited.length, presentNow: T.attend.present(p.venue, p.invited).length, everPresent: p.present.length }; },
    props: (pre = '') => T.props.list(pre),
    stats: () => ({ chat: T.chat.stats, ai: T.ai.stats, attend: T.attend.stats, projects: T.projects.stats, election: T.election.stats, props: T.props.stats, player: T.player.stats, members: T.chat.ids.length }),
    fund: () => U.balance('townfund'),
    tp: (place) => { const p = U.placePos(place); if (p) ctx.debug.teleport?.(p.x, p.z + 3); return p; },
  };
  return D;
}
