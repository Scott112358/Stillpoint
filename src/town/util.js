import { villageText } from '../core/village-name.js';
// Shared helpers for the town module: the clock in game seconds, people (null-safe reads of npcs / lives / minds /
// econ / phones), places and small text helpers. Nothing here keeps state.
export const DAY = 86400;
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const OUTDOOR = new Set(['park', 'square', 'pier', 'promenade', 'marina']);
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const hash = (s) => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
export const fmtH = (h) => { const m = Math.round((((h % 24) + 24) % 24) * 60); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
export const money = (v) => (Math.abs(v - Math.round(v)) < 0.005 ? `£${Math.round(v)}` : `£${v.toFixed(2)}`);
export const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '');
export const fill = (t, v) => String(t).replace(/Merrowby|\{(\w+)\}/g, (word, k) => k ? (v[k] ?? '') : villageText(word));
// "half seven" style for the chat
export function spokenTime(h) {
  const hh = Math.floor(h), mm = Math.round((h - hh) * 60), h12 = ((hh + 11) % 12) + 1;
  const ap = hh < 12 ? 'am' : 'pm';
  if (mm === 0) return `${h12}${ap}`; if (mm === 30) return `half ${h12}`; return `${h12}:${String(mm).padStart(2, '0')}`;
}

export function makeU(ctx) {
  const t = () => ctx.time;
  const U = {
    ctx,
    now: () => t().worldSeconds,
    day: () => t().day,
    hour: () => t().hour,
    wd: (day = t().day) => (day - 1) % 7,
    at: (day, h) => (day - 1) * DAY + h * 3600,
    dayOf: (ws) => Math.floor(ws / DAY) + 1,
    hourOf: (ws) => (ws % DAY) / 3600,
    // "on Saturday at half two", "tomorrow at 7pm", "today at noon"
    when(ws) {
      const d = U.dayOf(ws), h = U.hourOf(ws), dd = d - t().day;
      const day = dd === 0 ? 'today' : dd === 1 ? 'tomorrow' : dd < 7 ? `on ${DAYS[U.wd(d)]}` : dd === 7 ? `next ${DAYS[U.wd(d)]}` : `on ${DAYS[U.wd(d)]} week`;
      return `${day} at ${h === 12 ? 'noon' : spokenTime(h)}`;
    },
    dayName: (d) => DAYS[U.wd(d)],
    npc(id) { if (!id || id === 'player' || id === 'council') return null; try { return ctx.npcs?.get?.(id) || null; } catch { return null; } },
    list() { return (ctx.npcs?.list || []).filter((n) => n && n.role !== 'story' && !n.despawned); },
    first(id) { if (id === 'player') return 'you'; if (id === 'council') return 'The Council'; const n = U.npc(id); return n?.first || n?.name?.split(' ')[0] || 'Someone'; },
    name(id) { if (id === 'player') return 'You'; if (id === 'council') return villageText('Merrowby Town Council'); return U.npc(id)?.name || 'Someone'; },
    traits(n) { n = typeof n === 'string' ? U.npc(n) : n; return (n?.traits || n?.persona?.traits || []).map((x) => String(x).toLowerCase()); },
    has(n, tr) { const ts = U.traits(n); return Array.isArray(tr) ? tr.some((x) => ts.includes(x)) : ts.includes(tr); },
    temper(n) { n = typeof n === 'string' ? U.npc(n) : n; return n?.persona?.temperament || ''; },
    social(n) { n = typeof n === 'string' ? U.npc(n) : n; const s = n?.persona?.social; return s === 'extrovert' ? 1 : s === 'introvert' ? 0 : 0.5; },
    // the block of today's plan at hour h, and whether they're tied up between s and e
    blockAt(n, h) { return (n?.plan || []).find((b) => h >= b.s && h < b.e) || null; },
    busy(n, s, e) {
      if (!n) return true; const T = n.life?.today || {};
      if (T.sick || T.patient || T.caring || n.life?.hospital || n.hidden && n.onBus) return true;
      for (const b of n.plan || []) { if (b.e <= s || b.s >= e) continue; if (['work', 'school', 'sleep', 'away'].includes(b.kind) || b.act === 'hosting' || b.act === 'guest' || b.act === 'prep' || String(b.act || '').startsWith('town:') || (b.kind === 'visit' && b.act !== 'agency')) return true; }
      if (n._promise) return true;
      return false;
    },
    asleep(n, h = t().hour) { const b = U.blockAt(n, h); return !b ? (h < 6.5 || h > 23.2) : b.kind === 'sleep'; },
    sick(n) { const T = n?.life?.today || {}; return !!(T.sick || T.patient || n?.life?.hospital); },
    phone(id) { try { return ctx.phones?.has ? !!ctx.phones.has(id) : true; } catch { return true; } },
    // affection between two townsfolk (-100..100), read from the npc relationship map; 'player' uses relationshipWithPlayer
    aff(a, b) {
      if (a === b) return 50;
      const na = U.npc(a), nb = U.npc(b);
      if (a === 'player') return nb?.relationshipWithPlayer ?? 0; if (b === 'player') return na?.relationshipWithPlayer ?? 0;
      const r = na?.rel?.get?.(b); if (!r) return 0; return r.kind === 'family' || r.kind === 'partner' ? Math.max(40, r.aff || 0) : (r.aff || 0);
    },
    // nudge a relationship (both ways), the same shape the npc social sim keeps
    bond(a, b, d) {
      if (!a || !b || a === b || !d) return;
      if (a === 'player' || b === 'player') { const n = U.npc(a === 'player' ? b : a); if (n) n.relationshipWithPlayer = clamp((n.relationshipWithPlayer || 0) + d, -100, 100); return; }
      for (const [x, y] of [[a, b], [b, a]]) { const n = U.npc(x); if (!n?.rel?.set) continue; const r = n.rel.get(y) || { aff: 0, fam: 0, kind: null }; r.aff = clamp((r.aff || 0) + d, -100, 100); r.fam = Math.min(1, (r.fam || 0) + 0.1); n.rel.set(y, r); }
    },
    remember(id, text, o = {}) {
      if (!id || id === 'player' || id === 'council') return;
      const m = ctx.minds;
      try { if (m && !m.stub && m.add) { m.add(id, { text, priority: o.priority || 'low', kind: o.kind || 'town', about: o.about || [], valence: o.valence ?? 0, source: 'town', ...(o.tell ? { tell: o.tell } : {}), ...(o.key ? { key: o.key } : {}) }); return; } } catch {}
      try { ctx.npcs?.remember?.(id, text); } catch {}
    },
    say(id, text, secs = 4) { const n = U.npc(id); if (!n || n.hidden || !text) return; if ((n.distCam ?? 999) > 60) return; try { n.say?.(text, secs); } catch {} },
    // money: comfort 0..1 (econ), pay (econ; returns pounds moved)
    comfort(id) { try { const v = ctx.econ?.moneyNeed?.(id); return Number.isFinite(v) ? v : 0.5; } catch { return 0.5; } },
    balance(id) { try { return ctx.econ?.account?.(id)?.balance ?? (id === 'player' ? ctx.player?.stats?.money ?? 0 : 0); } catch { return 0; } },
    pay(from, to, amount, reason) {
      amount = Math.round(amount * 100) / 100; if (!(amount > 0)) return 0;
      const E = ctx.econ; try { if (E && !E.stub && E.pay) return E.pay(from, to, amount, reason) || 0; } catch {}
      if (from === 'player' && ctx.player?.stats) { if (ctx.player.stats.money < amount) return 0; ctx.player.addMoney ? ctx.player.addMoney(-amount) : (ctx.player.stats.money -= amount); return amount; }
      return 0;
    },
    placeName(id) {
      if (!id) return 'somewhere'; const NAMES = { square: 'Clock Square', park: 'Mill Pond Park', promenade: 'the Promenade', pier: 'the pier', marina: 'the marina', townhall: 'the Village Hall', pub: 'The Stopped Clock', church: "St Brendan's", library: 'the library', supermarket: 'Tidemark', cafe: 'Kettle & Crumb', market: 'the Covered Market' };
      if (NAMES[id]) return NAMES[id];
      try { return ctx.npcs?.placeName?.(id) || ctx.layout?.place?.(id)?.name || id; } catch { return id; }
    },
    placePos(id) {
      try { const d = ctx.world?.doorOf?.(id); if (d && !OUTDOOR.has(id)) return d; } catch {}
      const p = ctx.layout?.place?.(id) || ctx.world?.W?.extraPlaces?.find?.((q) => q.id === id);
      return p ? (OUTDOOR.has(id) ? p.center : p.entrance || p.center) : null;
    },
    weather() { return ctx.world?.weather || 'clear'; },
    wet() { return ['rain', 'storm'].includes(U.weather()); },
    toast(text, kind = 'good', secs = 4) { try { ctx.ui?.toast?.(text, { kind, secs }); } catch {} },
    news(text, w = 2.5) { try { ctx.activities?.news?.add?.(text, w, 'town'); } catch {} ctx.bus.emit('town:news', { text, w }); },
  };
  return U;
}
