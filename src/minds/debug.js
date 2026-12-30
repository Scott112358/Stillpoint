// ctx.debug.minds: inspect files, fast-forward the social life on a virtual clock, stage a rescue and trace
// how the story travels, force a street approach, measure lines and perf.
import { SOCIAL, TEMPERAMENT, OUTLOOK } from '../npc/persona.js';
import { CAP } from './store.js';

export function makeDebug(M) {
  const disk = (id) => { const f = M.file(id); return f ? M.disk(f) : null; };
  const exact = (id) => { const d = disk(id); return d ? JSON.stringify(d, null, 1).split('\n').length : 0; };
  return {
    M,
    log: (n = 30) => M.log.slice(-n),
    stats: () => M.api.stats(),
    file: (id) => disk(id),
    text: (id) => JSON.stringify(disk(id), null, 1),
    lines: () => {
      let max = 0, sum = 0, over = [], mism = 0, who = null; const all = [];
      for (const f of M.files.values()) { const L = exact(f.id); all.push(L); sum += L; if (L > max) { max = L; who = f.name; } if (L > CAP) over.push(f.id); if (L !== f.lineCount(Object.keys(M.relsOf(f.id)).length)) mism++; }
      all.sort((a, b) => a - b);
      return { files: all.length, max, maxWho: who, avg: Math.round(sum / Math.max(1, all.length)), p50: all[all.length >> 1], p90: all[Math.floor(all.length * 0.9)], over, estimateMismatches: mism };
    },
    persona: () => {
      const c = { social: {}, temperament: {}, outlook: {} }; const list = M.sys?.list || [];
      for (const n of list) { const p = n.persona || {}; for (const k of Object.keys(c)) c[k][p[k] || '-'] = (c[k][p[k] || '-'] || 0) + 1; }
      return { n: list.length, ...c, targets: { social: SOCIAL, temperament: TEMPERAMENT, outlook: Object.fromEntries(Object.entries(OUTLOOK).map(([k, v]) => [k, v.q])) } };
    },
    rep: (id = 'player') => { M.rep.dirty = true; const r = M.rep.get(id); return { fame: r.fame, warmth: r.warmth, known: r.known.length, weight: r.weight }; },
    // Fast-forward the off-screen social life on a virtual clock (people use their current day plans).
    simulate: (days = 1, { step = 0.5, advance = true } = {}) => {
      const t0 = performance.now(), c = M.now(); let t = c.t; const end = t + days * 86400; let ticks = 0, meets = 0, incidents = 0;
      const before = { ...M.stats };
      while (t < end) {
        t += step * 3600; const day = Math.floor(t / 86400) + 1, hour = (t % 86400) / 3600;
        M.vclock = { t, day, hour };
        const r = M.gossip.lifeTick(true, hour); ticks++; meets += r?.meets || 0; incidents += r?.incidents || 0;
        if (ticks % Math.max(1, Math.round(1 / step)) === 0) M.behave.runPending(true);
        if (hour < step) M.onDay();
      }
      M.vclock = null;
      if (advance) { M.ctx.time.worldSeconds = end; }
      const d = {}; for (const k of Object.keys(M.stats)) d[k] = M.stats[k] - (before[k] || 0);
      return { days, ticks, meets, incidents, ms: Math.round(performance.now() - t0), delta: d };
    },
    // The bus rescue (or any victim): victim high, witnesses by distance. at:'hotspot' moves the victim into a crowd first.
    stageRescue: (id = 'nell', { at } = {}) => {
      const v = M.npc(id); if (!v) return null;
      if (at === 'hotspot') { const h = M.ctx.debug.npc?.hotspot?.(25); if (h) { v.teleport?.(h.x + 1, h.z + 1); } }
      const sid = M.rescue(v.id, { staged: true }); return { sid, victim: v.name, ...spreadOf(M, sid) };
    },
    spread: (sid) => spreadOf(M, sid),
    // bad news for someone (as LIVES would add it), told straight to their two closest friends outside the house
    badNews: (id, text = 'The doctor wants me in St Agnes for more tests. I\'m frightened.') => {
      const n = M.npc(id); if (!n) return null; const mem = M.add(id, { text, kind: 'health', priority: 'high', valence: -0.8, source: 'lives' });
      const fr = [...n.rel.keys()].map((k) => M.npc(k)).filter((o) => o && o.home !== n.home && o.age >= 16 && o.role !== 'story').sort((a, b) => M.closeness(n, b) - M.closeness(n, a)).slice(0, 2);
      const told = fr.map((o) => { const r = M.gossip.share(id, o.id, { memory: mem }); return `${o.name} (${M.closeness(o, n).toFixed(2)}, ${o.persona?.temperament}): ${r ? r.priority : 'not stored'}`; });
      return { told, pending: M.behave.pending.map((p) => `${M.npc(p.who)?.name} > ${M.npc(p.to)?.name}`) };
    },
    // who holds memories about someone, and how
    holders: (subject = 'player', n = 12) => [...M.files.values()].map((f) => [f, f.mems.filter((m) => m.about.includes(subject))]).filter(([, ms]) => ms.length).slice(0, n).map(([f, ms]) => `${f.name}: ${ms.map((m) => `[${m.priority}] ${m.text}`).join(' / ').slice(0, 220)}`),
    // make the best candidate walk up to the player now (moves a holder within 11 m if nobody is in range)
    approachNow: () => {
      const A = M.approach; let c = A.candidates(26)[0];
      if (!c) {
        const pp = M.ctx.player?.position; if (!pp) return 'no player';
        const holder = [...M.files.values()].map((f) => [f, M.npc(f.id), f.mems.find((m) => m.about.includes('player') && !['seen', 'talk', 'routine', 'chat', 'gist'].includes(m.kind) && !f.approached.has(m.sid || m.key || m.text))])
          .filter(([, n, m]) => n && m && n.role !== 'story' && n.age >= 13).sort((a, b) => (b[1].persona?.social === 'extrovert') - (a[1].persona?.social === 'extrovert'))[0];
        if (!holder) return 'nobody knows anything about the player yet';
        const [, n] = holder; M.sys.setOverride(n, null); n.inside = false; n.hidden = false; n.at = null; n.teleport(pp.x + 4.5, pp.z + 3); n._approachDay = null;
        c = A.candidates(26).find((x) => x.n === n);
        if (!c) return `moved ${n.name} but they are not a candidate`;
      }
      A.cool = 0; A.start(c, { force: true }); return { who: c.n.name, social: c.n.persona?.social, temperament: c.n.persona?.temperament, memory: c.m.text, score: +c.score.toFixed(2) };
    },
    approach: () => ({ ...M.approach.stats, active: M.approach.active ? M.approach.active.n.name : null, last: M.approach.lastOpen, cool: +M.approach.cool.toFixed(1) }),
    // stuff one file with distinct memories to show compaction at the cap
    stress: (id, n = 600) => {
      const f = M.file(id); if (!f) return null; const c0 = f.compactions, kinds = ['chat', 'seen', 'event', 'shop', 'news', 'uncanny', 'kindness'];
      for (let i = 0; i < n; i++) { const day = 1 + Math.floor(i / 40); M.add(id, { key: `stress:${i}`, text: `Test note ${i}: ${kinds[i % 7]} thing number ${i}.`, kind: kinds[i % 7], priority: i % 9 === 0 ? 'high' : 'low', about: i % 3 ? [] : ['player'], valence: (i % 5 - 2) / 4, t: (day - 1) * 86400 + (i % 40) * 1800, day }, { quiet: true }); }
      return { lines: exact(id), compactions: f.compactions - c0, memories: f.mems.length, gists: f.gists.length, sampleGists: f.gists.slice(-3).map((g) => g.text) };
    },
    flush: async () => { const n = await M.flushNow('all'); return { written: n, io: M.persist.stats }; },
    perf: () => ({ avgMs: +M.perf.ms.toFixed(4), maxMs: +M.perf.max.toFixed(3), maxBy: Object.fromEntries(Object.entries(M.perf.parts || {}).map(([k, v]) => [k, +v.toFixed(2)])), npcPerf: M.ctx.debug.npc?.perf?.() }),
    perfReset: () => { M.perf = { ms: 0, max: 0 }; return true; },
    timeTicks: (n = 5) => { const t0 = performance.now(); for (let i = 0; i < n; i++) M.gossip.lifeTick(false); return +((performance.now() - t0) / n).toFixed(2); },
  };
}

export function spreadOf(M, sid) {
  const holders = [];
  for (const f of M.files.values()) { const m = f.mems.find((x) => x.sid === sid); if (m) holders.push({ id: f.id, name: f.name, priority: m.priority, hops: m.heardFrom?.length || 0, via: m.heardFrom || [] }); }
  const byHop = {}; for (const h of holders) { const k = `hop${h.hops}`; byHop[k] = byHop[k] || { high: 0, low: 0 }; byHop[k][h.priority]++; }
  let heardOnly = 0; for (const f of M.files.values()) if (f.heard.has(sid) && !f.mems.some((x) => x.sid === sid)) heardOnly++;
  const nm = (id) => M.npc(id)?.first || id;
  const chains = holders.filter((h) => h.hops >= 2).sort((a, b) => b.hops - a.hops).slice(0, 4).map((h) => [...h.via].reverse().map(nm).concat(`${h.name} [${h.priority}]`).join(' → '));
  return { holders: holders.length, byHop, droppedOrForgotten: heardOnly, chains };
}
