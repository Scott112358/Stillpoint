// Test hooks for commitments: __game.debug.promises (see NOTES-phones "Debug"). Split out of plans.js.
import { encode, decode, find, CELLS } from '../core/gridcode.js';

const DAY = 86400;
const clockOf = (at) => { const m = Math.round((at % DAY) / 60); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

export function plansDebug(plans, chat) {
  const ctx = plans.ctx, npc = (id) => plans.npc(id);
  const D = {
    list: () => plans.recs.map((r) => ({ id: r.id, npc: r.npc, name: r.name, kind: r.kind, place: r.place.id, placeName: r.place.name, code: r.place.code || null, at: clockOf(r.at), atWS: r.at, day: Math.floor(r.at / DAY) + 1, leave: r.leaveAt ? clockOf(r.leaveAt) : null, state: r.state, via: r.via, by: r.by, patienceMin: Math.round(r.patience / 60), dist: r.dist, x: +r.place.x.toFixed(1), z: +r.place.z.toFixed(1), arrivedText: r.arrivedText ? clockOf(r.arrivedText) : null, npcPos: (() => { const n = npc(r.npc); return n ? { x: +n.position.x.toFixed(1), z: +n.position.z.toFixed(1) } : null; })() })),
    view: () => plans.view(), historyView: (k) => plans.history(k), // the shared view (plans.js)
    history: (k = 10) => plans.past.slice(-k).map((r) => ({ id: r.id, name: r.name, place: r.place.name, at: clockOf(r.at), result: r.result, via: r.via, by: r.by, end: r.endT ? clockOf(r.endT) : null })),
    // force(id): set off now; force(id,'arrive'): put them at the spot and arrive; force(id,'time'): jump the clock to just before they leave
    force: (id, what = 'depart') => {
      const r = plans.recs.find((x) => x.id === id) || plans.recs[0]; if (!r) return null; const n = npc(r.npc);
      if (what === 'time') { const t = Math.max(plans.now, r.leaveAt - 30); ctx.time.worldSeconds = t; ctx.debug.npc?.sys && (ctx.debug.npc.sys.lastWorld = t); return clockOf(t); }
      if (what === 'arrive') { n.position.x = r.place.x; n.position.z = r.place.z; plans.hold(r, n, { type: 'idle', at: { x: r.place.x, z: r.place.z }, plan: r.id }); r.state = 'travel'; r._ov.done = true; plans.arrive(r, n); if (r.entering && r.seat) { n.position.x = r.seat.x; n.position.z = r.seat.z; plans.sitDown(r, n); } return r.state; }
      plans.depart(r, n); return r.state;
    },
    // make(npcId, placeId, 'HH:MM' | 'now'): a plan without the talking
    make: (npcId, placeId, time = 'now') => {
      const L = ctx.layout, p = L.place(placeId); if (!p) return null; const now = plans.now; let at = now;
      if (time !== 'now') { const [h, m] = String(time).split(':').map(Number); at = now - (now % DAY) + (h + (m || 0) / 60) * 3600; if (at < now) at += DAY; }
      const e = p.entrance, o = p.facing != null ? { x: Math.sin(p.facing), z: Math.cos(p.facing) } : { x: 0, z: 1 };
      const place = { id: placeId, name: p.name, kind: e ? 'building' : 'outdoor', venue: ['pub', 'cafe', 'bakery'].includes(placeId), outdoor: !e, x: e ? e.x + o.x * 0.9 - o.z * 1.3 : p.center.x, z: e ? e.z + o.z * 0.9 + o.x * 1.3 : p.center.z };
      return plans.make(npcId, { kind: 'meet', place, at, now: time === 'now' }, { via: 'debug' })?.id;
    },
    // trouble(id, 'sick'|'fire'|'work'|'rain'): make it happen, then jump to just before they'd leave
    trouble: (id, kind) => {
      const r = plans.recs.find((x) => x.id === id) || plans.recs[0]; if (!r) return null; const n = npc(r.npc), h = ctx.time.hour;
      if (kind === 'sick') { if (n.life?.today) n.life.today.sick = true; else n._sick = true; }
      if (kind === 'fire') ctx.phones.incident({ kind: 'fire', at: { x: r.place.x + 6, z: r.place.z }, severity: 1, source: 'debug' });
      if (kind === 'work') plans.P.divert(n.id, 'work', n.work || '@highstreet', (r.at - plans.now) / 3600 + 1.5, 'kept on at work');
      if (kind === 'rain') ctx.debug.world?.setWeather?.('rain');
      D.force(r.id, 'time'); return { id: r.id, kind, hour: +h.toFixed(2), leave: clockOf(r.leaveAt) };
    },
    clear: () => { for (const r of [...plans.recs]) plans.finish(r, 'cleared'); return true; },
    stats: () => ({ ...plans.stats, open: plans.recs.length }),
    // ── meets round ──
    // eta(npcId, placeId | '///code' | words): where it resolves, the walk, and when they'd really get there if asked now
    eta: (npcId, place) => { const n = npc(npcId); return n ? ctx.npcMind?.etaFor?.(n, place) ?? null : null; },
    // parse(npcId, text): what the arrangement code reads in the player's words (request, place, time)
    parse: (npcId, text) => { const n = npc(npcId); return n ? ctx.npcMind?.readRequest?.(n, text, 'text') ?? null : null; },
    // ask(npcId, text): the player texts them and they answer at once (same reply path as a read text, no waiting)
    ask: async (npcId, text) => {
      const n = npc(npcId); if (!n || !chat) return null; chat.send(npcId, text); chat.jobs.delete(npcId);
      const out = await ctx.npcMind?.remote?.(n, chat.history(npcId), 'text'); const say = out?.say || '…';
      plans.net.text(n.id, 'player', say, { kind: 'chat' }); return say;
    },
    thread: (npcId, k = 6) => (plans.P.ctx.phones?.player?.threads?.get(npcId)?.msgs || []).slice(-k).map((m) => `${m.who === 'me' ? 'you' : 'them'} ${m.clock}: ${m.text}`),
    grid: { encode, decode, find, cells: CELLS, sweep: () => { // every cell round-trips (encode → decode → same cell centre), and codes are unique
      const B = ctx.layout.BOUNDS, seen = new Set(); let n = 0, bad = 0;
      for (let z = B.z0 + 1.5; z < B.z1; z += 3) for (let x = B.x0 + 1.5; x < B.x1; x += 3) { const c = encode(x, z), d = c && decode(c); n++; if (!d || Math.abs(d.x - x) > 1e-6 || Math.abs(d.z - z) > 1e-6 || seen.has(c)) bad++; seen.add(c); }
      return { n, bad, unique: seen.size };
    } },
  };
  return D;
}
