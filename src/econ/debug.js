// ctx.debug.econ: audit, summaries, logs, fast-forward simulation, and hooks to force fame or spikes.
import { GOODS } from './catalog.js';

export function attachDebug(E) {
  const ctx = E.ctx, L = E.ledger, S = E.supply;
  const gbp = (p) => +(+p).toFixed(2);
  const businesses = () => Object.fromEntries([...L.acc.values()].filter((a) => a.kind !== 'npc').map((a) => [a.id, gbp(a.p / 100)]));
  const npcMoney = () => { const v = [...L.acc.values()].filter((a) => a.kind === 'npc').map((a) => a.p / 100).sort((a, b) => a - b); if (!v.length) return null; const sum = v.reduce((a, b) => a + b, 0); return { n: v.length, total: gbp(sum), median: gbp(v[v.length >> 1]), p10: gbp(v[Math.floor(v.length * 0.1)]), p90: gbp(v[Math.floor(v.length * 0.9)]), broke: v.filter((x) => x < 5).length }; };
  const shopView = (id) => { const s = S.shop(id); if (!s) return null; return { title: s.def.title, balance: gbp(L.bal(id) / 100), open: S.isOpen(id, E.clock.hour, E.clock.wd), items: Object.fromEntries([...s.items.values()].map((it) => [it.id, `${it.stock}/${it.cap} £${it.price.toFixed(2)} x${it.mult.toFixed(2)} sold ${it.sold} unmet ${it.unmet}${it.soldOutAt != null ? ' OUT' : ''}`])) }; };
  const D = {
    E,
    log: L.log,
    tail: (n = 20, kind) => L.log.filter((e) => !kind || e.kind === kind).slice(-n).map((e) => `d${e.day} ${e.t} [${e.kind}] ${e.text}`),
    audit: () => L.audit(),
    flows: (back = 0) => back ? L.history.at(-back) : Object.fromEntries([...L.flows].map(([k, v]) => [k, gbp(v / 100)]).sort((a, b) => b[1] - a[1])),
    summary: () => ({ day: E.clock.day, time: ctx.time.clockString(), audit: L.audit(), npcs: npcMoney(), businesses: businesses(), stats: E.stats, shocks: S.shocks, tariff: gbp(E.powerTariff), fallback: Object.fromEntries(Object.keys(E.fallback).map((k) => [k, E.fb(k)])), errands: E.shoppers.errands.size }),
    shop: shopView,
    market: () => S.market(),
    days: () => E.days,
    household: (id) => { const h = E.households.get(id) || E.households.of(id); if (!h) return null; return { id: h.id, members: h.members.map((m) => `${E.npc(m)?.name} (${E.npc(m)?.jobKey}) £${(L.bal(m) / 100).toFixed(2)}`), pantry: h.pantry, list: E.households.shoppingList(h), car: h.car, tank: +h.tank.toFixed(1), arrears: gbp(h.arrears), bill: E.households.bill(h) }; },
    hungry: () => [...E.households.map.values()].filter((h) => h.pantry.food < h.members.length * 1.5).map((h) => `${h.id} food ${h.pantry.food.toFixed(1)} drink ${h.pantry.drink.toFixed(1)} (${h.members.length})`),
    npc: (id) => { const n = E.npc(id); return n ? { name: n.name, job: n.jobKey, balance: gbp(L.bal(id) / 100), moneyNeed: +E.moneyNeed(id).toFixed(3), needsMoney: n.needs?.money, household: E.households.of(id)?.id } : null; },
    perfReset: () => { E.perf = { avg: 0, max: 0, n: 0, slotMax: 0 }; return true; },
    perf: () => ({ avgMs: +E.perf.avg.toFixed(4), maxMs: +E.perf.max.toFixed(3), slotMaxMs: +(E.perf.slotMax || 0).toFixed(3), slotAt: E.perf.slotAt, slow: (E.perf.slow || []).slice(-12), lastMs: +(E.perf.last || 0).toFixed(4), frames: E.perf.n }),
    forceRep: (rep) => { E.player.forced = rep || null; return E.player.reputation(); },
    shock: (kind) => { E.shock(kind, E.clock.day); return S.shocks; },
    // make a thing suddenly popular: demand x mult for `days` (visitors and restock orders follow it)
    spike: (key, mult = 3, days = 1) => { const cat = GOODS[key] ? null : key; S.add({ kind: 'spike', until: E.clock.day + days - 1, cat, item: cat ? undefined : key, demand: mult }); L.note('shock', `Demand spike: ${key} x${mult}`); return S.shocks; },
    empty: (placeId, itemId) => { const it = S.item(placeId, itemId); if (!it) return null; it.stock = 0; if (it.soldOutAt == null) S.soldOut(placeId, it); return shopView(placeId); },
    // Fast-forward the economy `days` days on its own virtual clock (people use their plans without walking).
    simulate: (days = 3, { verbose = false } = {}) => {
      const t0 = performance.now(); const out = [];
      const start = E.slot ?? Math.floor(ctx.time.worldSeconds / 600); const startAudit = L.audit();
      const keep = { slot: E.slot, clock: E.clock }; E.simulating = true;
      const n0 = E.days.length;
      try {
        for (let s = start + 1; s <= start + days * 144; s++) E.slotTick(s, true);
      } finally { E.simulating = false; E.slot = keep.slot; E.syncClock(); }
      for (const d of E.days.slice(n0)) out.push(d);
      const end = L.audit();
      return { days: out.map((d) => ({ day: d.day, weather: d.weather, shocks: d.shocks.join(',') || '-', shortages: d.shortages, priceMoves: d.priceMoves, switched: d.switched, wentWithoutShop: d.wentWithoutShop, wentWithoutMeal: d.wentWithout, substituted: d.substituted, cantAfford: d.cantAfford, arrears: d.arrears, wages: gbp(d.wages), visitorSpend: gbp(d.visitorSpend), comps: d.comps, waste: gbp(d.waste), visits: d.visits })),
        start: startAudit, end, npcs: npcMoney(), businesses: businesses(), ms: Math.round(performance.now() - t0), log: verbose ? D.tail(60) : undefined };
    },
    prices: (cat) => { const out = {}; for (const s of S.shops.values()) for (const it of s.items.values()) if (!cat || GOODS[it.id].cat === cat) out[`${s.id}.${it.id}`] = `£${it.price.toFixed(2)} (base ${it.base.toFixed(2)})`; return out; },
    shops: () => Object.fromEntries([...S.shops.values()].map((s) => [s.id, s.calib || null])),
    pnlReset: () => { L.pnl = new Map(); return true; },
    pnl: (id) => { const out = {}; for (const [k, m] of L.pnl) { if (id && k !== id) continue; let net = 0; const r = {}; for (const [why, p] of m) { r[why] = gbp(p / 100); net += p; } out[k] = id ? r : gbp(net / 100); if (id) r.NET = gbp(net / 100); } return out; },
  };
  ctx.debug.econ = D;
}

// ctx.debug.econ.mon: The Ledger's data, owners and adverts (stats.js, owners.js, ads.js).
export function attachMonitorDebug(M) {
  const E = M.E, ctx = E.ctx, D = ctx.debug.econ || (ctx.debug.econ = {});
  D.mon = {
    M,
    snap: () => ctx.econ?.monitor?.(),
    rows: (n = 5) => M.rows.slice(-n),
    wire: (n = 15) => M.wire.slice(-n).map((w) => `d${w.day} ${w.t} [${w.kind}] ${w.text}`),
    // fast-forward `days` on the econ's virtual clock, then move the world clock on to match (rows stay in order)
    // (simulate() itself now uses econ's fallbacks and the shop timetable while LIVES is frozen: see index.js fb/isOpen)
    ff: (days = 7) => {
      const m0 = { ...M.perf }; const t0 = performance.now(); const r = D.simulate(days); const ms = performance.now() - t0;
      const T = ctx.time; T.worldSeconds += days * 86400; E.slot = Math.floor(T.worldSeconds / 600); E.syncClock();
      const mon = { sale: +(M.perf.sale - m0.sale).toFixed(1), slot: +(M.perf.slot - m0.slot).toFixed(1), day: +(M.perf.day - m0.day).toFixed(1), sales: M.perf.n - m0.n };
      return { ms: Math.round(ms), msPerDay: +(ms / days).toFixed(1), monitorMs: mon, days: r.days.length, rows: M.rows.length, cpi: +M.cpi().toFixed(2), end: r.end };
    },
    engage: (placeId, on = true) => { M.owners.state(placeId).force = on; return M.owners.engaged(placeId); },
    owners: () => [...E.supply.shops.keys()].map((id) => { const n = M.owners.manager(id); return `${id}: ${n ? `${n.name} (${n.jobKey}; ${(n.traits || []).join(',')})` : '-'} eng ${M.owners.engagement(id).toFixed(2)} ${M.owners.engaged(id) ? 'ENGAGED' : ''}`; }),
    // force an owner review now: ai true/false/undefined (auto). Returns the decision (or a promise of it)
    review: (placeId, ai) => M.owners.review(placeId, { ai }),
    dossier: (placeId) => M.owners.dossier(placeId),
    options: (placeId) => { const n = M.owners.manager(placeId); return n ? M.owners.options(M.owners.dossier(placeId), n).map((o) => `${o.score.toFixed(2)} ${o.action} ${o.item || ''}: ${o.desc}`) : null; },
    decisions: (n = 10) => M.owners.log.slice(-n).map((r) => `d${r.day} ${r.t} ${r.placeId} ${r.name} [${r.via}] ${r.action} ${r.item || ''} ${r.channel || ''}: ${r.text}`),
    advertise: (placeId, channel = 'board', item = null, days) => E.ads.start(placeId, { channel, item, days, text: 'Test advert', npc: M.owners.manager(placeId)?.id }),
    ads: () => E.ads.list.map((a) => ({ ...a })),
    appeal: (placeId, item) => E.ads.appeal(placeId, item),
    // per-day footfall / takings / units of one shop (and one item) for the last n rows
    shop: (placeId, n = 14, item) => M.rows.slice(-n).map((r) => { const v = r.s[placeId] || []; return { d: r.d, tk: v[0], foot: v[7], units: v[6], ads: v[8], item: item ? r.i[placeId]?.[item]?.[0] || 0 : undefined }; }),
    talk: (npcId) => ctx.econ?.talkFacts?.(E.npc(npcId) || ctx.npcs?.byName?.(npcId)),
    talkAll: (n = 12) => E.npcList().map((x) => [x.name, ctx.econ.talkFacts(x)]).filter((x) => x[1]).slice(0, n),
    buy: (placeId, itemId, qty = 1) => ctx.econ.buy('player', placeId, itemId, qty, { force: true }),
  };
  return D.mon;
}
