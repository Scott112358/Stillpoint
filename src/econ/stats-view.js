import { villageName } from '../core/village-name.js';
// snapshot(M): everything The Merrowby Ledger and the phone's Money app draw, in one plain object.
// Built on demand (about once a second while the paper is open), never per frame. Money in £.
import { GOODS } from './catalog.js';
import { BAND_LABELS } from './stats.js';
import { CHANNELS } from './ads.js';
import { headline, mood, priceMover, money } from './stats-talk.js';

const r2 = (v) => Math.round(v * 100) / 100;
export function snapshot(M) {
  const E = M.E, ctx = E.ctx, t = ctx.time, rows = M.rows, day = E.clock.day;
  const cpiNow = M.cpi(), ref = rows.length > 7 ? rows[rows.length - 8].cpi : rows[0]?.cpi ?? 100;
  let tkToday = 0, footToday = 0, vis = 0, loc = 0, pl = 0;
  for (const a of M.today.shops.values()) { tkToday += a.tk; footToday += a.foot; vis += a.vis; loc += a.loc; pl += a.pl; }
  const week = rows.slice(-7), avgTk = week.length ? week.reduce((a, r) => a + r.tk, 0) / week.length : 0;
  const y = rows.at(-1), ppl = M.people();
  const hl = headline(M), md = mood(M), mover = priceMover(M, Math.min(7, rows.length || 7));
  const shops = [...E.supply.shops.values()].map((s) => shopView(M, s));
  const lede = [
    y ? `${villageName()}'s shops took £${Math.round(y.tk).toLocaleString('en-GB')} yesterday${avgTk ? `, ${y.tk >= avgTk ? 'above' : 'below'} the week's average of £${Math.round(avgTk).toLocaleString('en-GB')}` : ''}.` : `The tills opened this morning with £${Math.round(tkToday / 100).toLocaleString('en-GB')} taken so far.`,
    `The cost of living stands at ${cpiNow.toFixed(1)}${Math.abs(cpiNow - ref) >= 0.2 ? `, ${cpiNow > ref ? 'up' : 'down'} ${Math.abs(cpiNow - ref).toFixed(1)} points ${rows.length > 7 ? 'on the week' : 'since the first morning'}` : ', barely moved'}.`,
    mover ? `${mover.name} ${/s$|chips/.test(mover.name) ? 'have' : 'has'} ${mover.d > 0 ? 'risen' : 'fallen'} ${mover.power ? `${Math.round(Math.abs(mover.pct) * 100)}%` : money(mover.d)}.` : '',
    ppl.ar ? `${ppl.ar} household${ppl.ar === 1 ? ' is' : 's are'} behind on bills.` : 'No household is behind on its bills.',
  ].filter(Boolean).join(' ');
  return {
    meta: { day, clock: t.clockString?.() || '', weekday: t.weekday || '', paused: !!t.paused, weather: E.weather, ai: { ...M.owners.aiStats }, online: !!ctx.brain?.online },
    living:E.market?.living.view(),cash:{...E.ledger.audit(),capacity:E.ledger.capacity,exchange:structuredClone(E.ledger.exchange)},stall:E.trade.work.state.stall?{...E.trade.work.state.stall,open:E.trade.work.serving()}:null,
    headline: { ...hl, lede }, mood: md,
    cpi: { now: r2(cpiNow), change: r2(cpiNow - ref), series: [...rows.map((r) => ({ d: r.d, v: r.cpi })), { d: day, v: r2(cpiNow), live: true }] },
    takings: { today: r2(tkToday / 100), foot: footToday, vis: r2(vis / 100), loc: r2(loc / 100), pl: r2(pl / 100), avg: r2(avgTk), yesterday: y?.tk ?? null, series: rows.map((r) => ({ d: r.d, v: r.tk, w: r.w, wd: r.wd })) },
    jobs: { jobless: ppl.jl, lf: ppl.lf, rate: ppl.lf ? ppl.jl / ppl.lf : 0, wages: y?.wg ?? Math.round(E.stats.wages || 0), wagesToday: Math.round(E.stats.wages || 0), series: rows.map((r) => ({ d: r.d, v: r.wg })), short: M.wire.filter((w) => w.kind === 'business' && w.day >= day - 6).length },
    households: { bands: ppl.b, labels: BAND_LABELS, n: E.households.map.size, struggling: ppl.st, arrears: ppl.ar, money: ppl.m, series: rows.map((r) => ({ d: r.d, st: r.st, ar: r.ar, m: r.m })), wentWithout: y?.ww ?? 0, cantAfford: y?.ca ?? 0, remarks: M.remarks.slice(-8).reverse() },
    shops, player: player(M, shops), wire: M.wire.slice(-50).reverse(), movers: movers(M),
    adverts: E.ads.list.map((a) => adView(E, a)),
  };
}
function adView(E, a) { return { id: a.id, placeId: a.placeId, shop: E.orgName(a.placeId), channel: a.channel, short: CHANNELS[a.channel]?.short, label: CHANNELS[a.channel]?.label, kind: a.kind, item: a.item, itemName: a.item ? E.itemShort(a.item) : null, text: a.text, from: a.from, until: a.until, cost: a.cost, at: a.at || null, drawn: E.ads.drawn[a.placeId] || 0 }; }
function shopView(M, s) {
  const E = M.E, id = s.id, rows = M.rows, owner = M.owners.manager(id), td = M.todayShop(id);
  const items = [...s.items.values()].map((it) => { const w = M.itemUnits(id, it.id, 7), g = GOODS[it.id] || {}; return { id: it.id, name: E.itemShort(it.id), pressure:it.marketNote, price: it.price, was: it.was, base0: M.cat0?.get(`${id}.${it.id}`) ?? it.base, stock: it.stock, cap: it.cap, service: !!g.service, sold: it.sold, u7: w.u + it.sold, unmet7: w.unmet + it.unmet, waste7: w.waste, soldOutDays: w.soldOutDays, out: !g.service && it.stock <= 0, appeal: +E.ads.appeal(id, it.id).toFixed(2), adItem: E.ads.appeal(id, it.id) > E.ads.shopAppeal(id) + 0.001 }; });
  const best = items.filter((i) => i.u7 > 0).sort((a, b) => b.u7 - a.u7).slice(0, 4);
  const open = E.supply.isOpen(id, E.clock.hour, E.clock.wd);
  const warn = items.filter((i) => !i.service && (i.out || i.stock <= Math.max(2, i.cap * 0.1))).slice(0, 4).map((i) => ({ id: i.id, name: i.name, kind: i.out ? 'out' : 'low', stock: i.stock }));
  const tk7 = M.shopSum(id, 0, 7), tkPrev = M.shopSum(id, 0, 7, 7), n7 = Math.min(7, rows.length), nPrev = Math.min(7, Math.max(0, rows.length - 7));
  const trend = nPrev >= 2 && tkPrev > 0 ? (tk7 / n7) / (tkPrev / nPrev) - 1 : null;
  return {
    id, business:E.trade.view(id), title: s.def.title, sub: s.def.sub || '', open, bal: Math.round(E.ledger.bal(id) / 100), loan: E.payroll.loans?.[id] || 0,
    owner: owner ? { id: owner.id, name: owner.name, first: owner.first || owner.name.split(' ')[0], job: owner.jobKey, engaged: M.owners.engaged(id), eng: +M.owners.engagement(id).toFixed(2) } : null,
    today: { tk: r2(td.tk), foot: td.foot, vis: r2(td.vis), loc: r2(td.loc), pl: r2(td.pl) },
    series: rows.slice(-30).map((r) => { const v = r.s[id] || []; return { d: r.d, tk: v[0] || 0, stock: v[1] || 0, wages: v[2] || 0, over: v[3] || 0, profit: v[4] || 0, bal: v[5] || 0, units: v[6] || 0, foot: v[7] || 0, ads: v[8] || 0 }; }),
    tk7: r2(tk7), tkPrev: r2(tkPrev), trend, profit7: r2(M.shopSum(id, 4, 7)), foot7: M.shopSum(id, 7, 7),
    best, warn, items, decisions: M.owners.log.filter((r) => r.placeId === id).slice(-6).reverse(),
    ads: E.ads.active(id).map((a) => adView(E, a)), appeal: +E.ads.shopAppeal(id).toFixed(2), drawn: E.ads.drawn[id] || 0,
  };
}
function player(M, shops) {
  const E = M.E, f = M.foot, rows = M.rows.slice(-7);
  const wk = {}; for (const r of rows) for (const [id, v] of Object.entries(r.p || {})) wk[id] = (wk[id] || 0) + v;
  for (const [id, a] of M.today.shops) if (a.pl) wk[id] = (wk[id] || 0) + a.pl / 100;
  const spend = Object.entries(f.spend).map(([id, p]) => ({ id, title: E.orgName(id), v: r2(p / 100), week: r2(wk[id] || 0) })).sort((a, b) => b.v - a.v);
  const items = Object.entries(f.items).map(([k, n]) => { const [pid, iid] = k.split('.'); return { placeId: pid, item: iid, name: E.itemShort(iid), n }; }).sort((a, b) => b.n - a.n).slice(0, 8);
  const wages = Object.entries(wk).map(([id, v]) => {
    const sh = shops.find((s) => s.id === id), mg = M.owners.manager(id); const rate = (mg && E.payroll.rate(mg.jobKey)) || 12;
    let cost = 0.45; const it = sh?.items || []; if (it.length) cost = it.reduce((a, i) => a + (GOODS[i.id]?.cost ?? 0.45), 0) / it.length;
    return { placeId: id, title: E.orgName(id), who: mg?.first || mg?.name?.split(' ')[0] || null, hours: +((v * (1 - cost)) / rate).toFixed(1), spend: r2(v) };
  }).filter((w) => w.hours >= 0.1).sort((a, b) => b.hours - a.hours);
  const totalWeek = Object.values(wk).reduce((a, v) => a + v, 0), townWeek = rows.reduce((a, r) => a + r.tk, 0) + (M.today.shops.size ? [...M.today.shops.values()].reduce((a, x) => a + x.tk, 0) / 100 : 0);
  return { total: r2(f.total / 100), week: r2(totalWeek), share: townWeek ? totalWeek / townWeek : 0, spend, items, donated: r2(f.donated / 100), donations: f.donations, comps: f.comps, compValue: r2(f.compValue / 100), tillLeft: r2(f.tillLeft / 100), reactions: f.reactions.slice(-6).reverse(), wages, balance: r2(E.ledger.balance('player')), first: f.first };
}
function movers(M) {
  const E = M.E, out = [];
  for (const s of E.supply.shops.values()) for (const it of s.items.values()) { if (GOODS[it.id]?.service) continue; const b = M.cat0?.get(`${s.id}.${it.id}`); if (!b) continue; const p = it.price / b - 1; if (Math.abs(p) >= 0.05) out.push({ placeId: s.id, shop: s.def.title, item: it.id, name: E.itemShort(it.id), from: b, to: it.price, pct: p }); }
  return out.sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct)).slice(0, 8);
}
