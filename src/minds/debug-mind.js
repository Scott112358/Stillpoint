// ctx.debug.minds extras for the human-imperfection features: rumours, whispers, fixations, claims.
import { chainOf } from './whispers.js';

export function mindDebug(M) {
  return {
    // start a rumour now (seed: 'closing' | 'pier' | 'council' | 'bakery'; opts: {place, starter, subject}). Returns its view.
    rumour: (seed, o = {}) => { const r = M.rumours.start({ ...o, key: seed, force: true }); return r ? M.rumours.view(r) : null; },
    rumours: () => M.rumours.list(),
    // the hop chain of one story (a sid, or a memory text fragment), truth first
    whispers: (sid) => {
      let s = sid; if (s && !/^s[0-9a-z]+$/.test(s)) { for (const f of M.files.values()) { const m = f.mems.find((x) => (x.tell || x.text || '').includes(sid)); if (m?.sid) { s = m.sid; break; } } }
      const rows = chainOf(M, s); return { sid: s, holders: rows.length, drifted: rows.filter((r) => r.drift).length, chain: rows.map((r) => `hop${r.hops} ${r.name}${r.drift ? ` [${r.drift}]` : ''}: ${r.tell}${r.orig && r.orig !== r.tell ? `  (orig: ${r.orig})` : ''}`) };
    },
    fixate: (npcId, kind) => { const f = M.fixations.start(npcId, kind); return f ? M.fixations.view(f) : null; },
    fixations: () => M.fixations.list(),
    claim: (npcId, actual, o) => M.claims.claim(npcId, actual, o),
    // run the daily jobs (fade etc.) on demand
    fade: () => { let n = 0; for (const f of M.files.values()) n += M.fadeFile(f); return n; },
    rates: (o = {}) => { if (o.rumour != null) M.rumours.rate = o.rumour; if (o.fixation != null) M.fixations.rate = o.fixation; return { rumour: M.rumours.rate, fixation: M.fixations.rate }; },
  };
}
