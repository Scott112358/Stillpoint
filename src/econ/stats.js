// Monitor: the economy's memory, for The Merrowby Ledger (ui/ledger*.js), the phone's Money app, owners and talk.
// Every sale passes through Supply.take (NPCs, day-trippers, the player): a thin wrapper installed here counts
// it (takings, footfall, who paid) and emits `econ:sale` for everyone but the player (index.js emits that one).
// At midnight a compact row is kept per day (KEEP days): basket CPI, takings by shop, costs, profit, units by
// item, wages, unemployment, household savings bands, and a wire of real events for the ticker.
// No per-frame work: counting is O(1) per sale, rows are built once a day. See NOTES-econ.md "Monitor".
import { GOODS, WAGES, OWNERS } from './catalog.js';
import { Ads } from './ads.js';
import { Owners } from './owners.js';
import { wireListeners } from './stats-wire.js';
import { snapshot } from './stats-view.js';
import { talkFacts } from './stats-talk.js';
import { attachMonitorDebug } from './debug.js';

const KEEP = 60;
// The cost-of-living basket: [item, weight]; power (the co-op tariff) is weighted separately.
export const BASKET = [['bread', 8], ['milk', 8], ['groceries', 26], ['tea', 4], ['coffee', 5], ['pint', 10], ['fish_chips', 6], ['newspaper', 2], ['apple', 3], ['paracetamol', 2], ['fuel', 12]];
const POWER_W = 14;
export const BANDS = [50, 300, 1500, 5000]; // household savings bands (£): skint | tight | getting by | comfortable | well off
export const BAND_LABELS = ['Skint', 'Tight', 'Getting by', 'Comfortable', 'Well off'];
const STOCK_R = new Set(['wholesale', 'fish from the boats', 'local delivery']);
const OVER_R = new Set(['business rates', 'bills: power', 'agency staff','external services']);
const isSale = (r) => r === 'visitors' || r === 'shop' || r === 'paused till' || r.startsWith('spend');
const p2 = (p) => Math.round(p) / 100; // pence -> £ (2dp)

export function attachMonitor(E) { const M = new Monitor(E); E.mon = M; M.install(); return M; }

export class Monitor {
  constructor(E) {
    this.E = E; this.ctx = E.ctx; this.rows = []; this.wire = []; this.remarks = []; this.today = this.fresh();
    this.foot = { spend: {}, items: {}, total: 0, donated: 0, donations: 0, comps: 0, compValue: 0, tillLeft: 0, reactions: [], first: null };
    this.base0 = new Map(); // item -> mean catalogue price at start (CPI base)
    this.perf = { sale: 0, slot: 0, day: 0, n: 0 }; // ms spent in the monitor (debug ff reports it)
  }
  fresh() { return { day: this.E?.clock?.day ?? 0, shops: new Map(), donations: {}, sales: 0 }; }
  shopDay(id) { let d = this.today.shops.get(id); if (!d) this.today.shops.set(id, (d = { tk: 0, foot: 0, vis: 0, loc: 0, pl: 0, who: new Set() })); return d; }
  install() {
    const E = this.E, S = E.supply;
    for (const [id] of BASKET) { const v = this.avgPrice(id, true); if (v) this.base0.set(id, v); }
    this.cat0 = new Map(); for (const s of S.shops.values()) for (const it of s.items.values()) this.cat0.set(`${s.id}.${it.id}`, it.base);
    this.ads = new Ads(E); this.owners = new Owners(E); E.ads = this.ads; E.owners = this.owners;
    // the one tap every sale goes through
    if (typeof S.take === 'function' && !S.take._mon) {
      const take = S.take.bind(S);
      const wrapped = (placeId, itemId, qty, who, paid) => {
        const it = S.item(placeId, itemId), unit = paid ?? (it ? it.price : 0);
        const n = take(placeId, itemId, qty, who);
        if (n > 0 && paid !== 0) { const t0 = performance.now(); try { this.sale(who, placeId, itemId, n, unit); } catch (e) { console.warn('[econ monitor] sale', e); } this.perf.sale += performance.now() - t0; this.perf.n++; }
        return n;
      };
      wrapped._mon = true; S.take = wrapped;
    }
    wireListeners(this);
    this.extendApi();
    attachMonitorDebug(this);
  }
  // ── per sale (O(1)) ──────────────────────────────────────
  sale(who, placeId, itemId, n, unit) {
    const E = this.E, d = this.shopDay(placeId), pence = Math.round(unit * n * 100), g = GOODS[itemId] || {};
    d.tk += pence; this.today.sales++;
    if (who === 'visitor') { d.vis += pence; d.foot++; }
    else {
      if (!d.who.has(who)) { d.who.add(who); d.foot++; }
      if (who === 'player') d.pl += pence; else d.loc += pence;
    }
    if (who === 'player') {
      const f = this.foot; f.spend[placeId] = (f.spend[placeId] || 0) + pence; f.total += pence;
      const k = `${placeId}.${itemId}`; f.items[k] = (f.items[k] || 0) + n; if (!f.first) f.first = { day: E.clock.day, placeId, item: itemId };
      this.owners?.onPlayerBuy(placeId, itemId, n);
      return; // index.js emits the player's own econ:sale (with any discount)
    }
    if (E.simulating) return; // fast-forward: counted, not broadcast (thousands of sales a day)
    E.emit('econ:sale', { buyer: who, placeId, item: itemId, qty: n, price: +(unit * n).toFixed(2), unit, cat: g.cat || null, secondHand: !!(g.secondHand || g.used) });
  }
  // ── every 10 game minutes (Econ.slotTick): adverts' extra customers, owners' reviews ──
  slot(c, sub, sim) {
    const t0 = performance.now();
    if (this.ads.list.length) { const ids = [...this.E.supply.shops.keys()]; for (let i = sub; i < ids.length; i += 6) this.ads.extraVisitors(ids[i]); }
    this.owners.tick(c, sub, sim);
    this.perf.slot += performance.now() - t0;
  }
  // ── the day's row (called from Econ.newDay, before the day's stats are cleared) ──
  rollDay(day, wd) {
    const t0 = performance.now();
    const E = this.E, L = E.ledger, S = E.supply, pnl = L.lastDayPnl || new Map();
    const row = { d: day, wd: ((wd + 6) % 7), w: E.days.at(-1)?.weather || E.weather, cpi: +this.cpi().toFixed(2), tk: 0, vis: 0, loc: 0, pl: 0, s: {}, i: {}, px: {} };
    for (const s of S.shops.values()) {
      const a = this.today.shops.get(s.id), m = pnl.get(s.id) || new Map();
      let sales = 0, stock = 0, wages = 0, over = 0, ads = 0;
      for (const [r, p] of m) { if (isSale(r)) sales += p; else if (STOCK_R.has(r)) stock -= p; else if (r === 'wages' || r === 'back pay' || r === 'cost of living award') wages -= p; else if (OVER_R.has(r)) over -= p; else if (r === 'advertising') ads -= p; }
      let units = 0; const its = {};
      for (const it of s.items.values()) { if (it.sold || it.unmet || it.wasted) its[it.id] = [it.sold, it.unmet, it.wasted]; units += it.sold; }
      const tk = a ? a.tk : sales;
      row.s[s.id] = [p2(tk), p2(stock), p2(wages), p2(over + ads), p2(sales - stock - wages - over - ads), Math.round(L.bal(s.id) / 100), units, a ? a.foot : 0, p2(ads)];
      if (Object.keys(its).length) row.i[s.id] = its;
      if (a?.pl) (row.p || (row.p = {}))[s.id] = p2(a.pl);
      if (a) { row.tk += a.tk; row.vis += a.vis; row.loc += a.loc; row.pl += a.pl; }
    }
    row.tk = p2(row.tk); row.vis = p2(row.vis); row.loc = p2(row.loc); row.pl = p2(row.pl);
    for (const [id] of BASKET) { const v = this.avgPrice(id); if (v) row.px[id] = +v.toFixed(2); }
    row.px.power = +E.powerTariff.toFixed(3);
    const st = E.stats; row.wg = +(st.wages || 0).toFixed(0); row.sh = st.shortages || 0; row.ww = st.wentWithout || 0; row.ca = st.cantAfford || 0;
    Object.assign(row, this.people());
    row.don = this.today.donations;
    this.rows.push(row); if (this.rows.length > KEEP) this.rows.shift();
    const old = this.rows[this.rows.length - 15]; if (old?.i) delete old.i; // per-item detail is kept for 14 days (owners look back 7 + 7)
    this.wireDay(row);
    this.today = this.fresh(); this.today.day = day + 1;
    this.ads?.expire(day + 1); this.owners?.newDay(day + 1);
    this.perf.day += performance.now() - t0;
    return row;
  }
  // households and work: savings bands, struggling, unemployment, money held by townsfolk
  people() {
    const E = this.E, L = E.ledger, b = [0, 0, 0, 0, 0]; let ar = 0, st = 0, money = 0, jl = 0, lf = 0;
    for (const h of E.households.map.values()) {
      let sum = 0; for (const id of h.members) sum += L.bal(id); sum /= 100; money += sum;
      let k = 0; while (k < BANDS.length && sum >= BANDS[k]) k++; b[k]++;
      if (h.arrears > 0.5) ar++;
      if (h.arrears > 0.5 || h.brokeDay >= E.clock.day - 2 || sum < 20) st++;
    }
    for (const n of E.npcList()) { if (n.age < 18 || n.age > 66) continue; if (n.jobKey === 'jobless') { jl++; lf++; } else if (WAGES[n.jobKey]||n.jobKey==='stallholder') lf++; }
    return { b, ar, st, jl, lf, m: Math.round(money) };
  }
  // ── prices ───────────────────────────────────────────────
  avgPrice(itemId, base = false) {
    let s = 0, n = 0; for (const sh of this.E.supply.shops.values()) { const it = sh.items.get(itemId); if (it) { s += base ? it.base : it.price; n++; } }
    return n ? s / n : 0;
  }
  // Cost of living: 100 = the town's prices on the first morning.
  cpi() {
    let num = 0, den = 0;
    for (const [id, w] of BASKET) { const b = this.base0.get(id); if (!b) continue; num += w * this.avgPrice(id) / b; den += w; }
    num += POWER_W * this.E.powerTariff; den += POWER_W;
    return den ? 100 * num / den : 100;
  }
  // ── the wire (ticker) ────────────────────────────────────
  post(text, o = {}) {
    const E = this.E; if (!text || (E.simulating && !o.sim)) return null;
    const c = E.clock, t = E.ledger.now();
    const last = this.wire.findLast?.((w) => w.text === text);
    if (last && last.day === (t.day ?? c.day)) return last;
    const e = { day: t.day ?? c.day, t: t.time, text, kind: o.kind || 'news', tone: o.tone || 'neutral', placeId: o.placeId || null, sim: !!E.simulating };
    this.wire.push(e); if (this.wire.length > 160) this.wire.shift();
    return e;
  }
  wireDay(row) {
    const prev = this.rows.at(-2); const fmt = (v) => `£${Math.round(v).toLocaleString('en-GB')}`;
    const ch = prev?.tk ? Math.round((row.tk / prev.tk - 1) * 100) : null;
    this.post(`The high street took ${fmt(row.tk)} on day ${row.d}${ch != null ? ` (${ch >= 0 ? 'up' : 'down'} ${Math.abs(ch)}% on the day before)` : ''}`, { kind: 'daily', tone: ch == null ? 'neutral' : ch >= 0 ? 'good' : 'bad', sim: true });
    for (const [pid, n] of Object.entries(row.don || {})) if (n > 0) this.post(`${this.E.orgName(pid)} took in ${n} donation${n === 1 ? '' : 's'}`, { kind: 'charity', tone: 'good', placeId: pid, sim: true });
  }
  // ── reading ──────────────────────────────────────────────
  todayShop(id) { const a = this.today.shops.get(id); return a ? { tk: a.tk / 100, foot: a.foot, vis: a.vis / 100, loc: a.loc / 100, pl: a.pl / 100 } : { tk: 0, foot: 0, vis: 0, loc: 0, pl: 0 }; }
  series(fn, n = KEEP) { return this.rows.slice(-n).map(fn); }
  // sum of a shop column over the last n rows (col: 0 takings, 1 stock, 2 wages, 3 overheads+ads, 4 profit, 6 units, 7 footfall)
  shopSum(id, col, n = 7, skip = 0) { let s = 0; const r = this.rows; for (let k = r.length - 1 - skip; k >= Math.max(0, r.length - skip - n); k--) s += r[k].s[id]?.[col] || 0; return s; }
  itemUnits(id, item, n = 7, skip = 0) { let u = 0, un = 0, w = 0, so = 0; const r = this.rows; for (let k = r.length - 1 - skip; k >= Math.max(0, r.length - skip - n); k--) { const v = r[k].i[id]?.[item]; if (v) { u += v[0]; un += v[1]; w += v[2]; if (v[1] > 0) so++; } } return { u, unmet: un, waste: w, soldOutDays: so }; }
  manager(placeId) { return this.owners?.manager(placeId) || null; }
  ownerOf(placeId) { if(this.E.trade?.firms[placeId])return this.manager(placeId); const n = this.E.npcList().find((x) => OWNERS[x.jobKey] === placeId); return n || this.manager(placeId); }
  // ── API on ctx.econ ──────────────────────────────────────
  extendApi() {
    const E = this.E, A = E.api;
    A.appeal = (placeId, itemId) => this.ads.appeal(placeId, itemId);
    A.monitor = () => snapshot(this);
    A.cpi = () => +this.cpi().toFixed(2);
    A.history = () => this.rows;
    A.wire = (n = 30) => this.wire.slice(-n);
    A.adverts = (channel) => this.ads.list.filter((a) => !channel || a.channel === channel);
    A.decisions = (placeId) => this.owners.log.filter((d) => !placeId || d.placeId === placeId);
    A.talkFacts = (npc) => { try { return talkFacts(this, npc); } catch (e) { console.warn('[econ] talkFacts', e); return ''; } };
    A.footprint = () => snapshot(this).player;
    const up = A.update; A.update = () => { up(); if (this.ads.dirty && this.E.ctx.pixel) this.ads.syncProps(); };
  }
  // ── save ─────────────────────────────────────────────────
  serialize() {
    const t = this.today;
    const bases = []; for (const s of this.E.supply.shops.values()) for (const it of s.items.values()) { const b0 = this.cat0.get(`${s.id}.${it.id}`); if (b0 != null && Math.abs(b0 - it.base) > 1e-4) bases.push([s.id, it.id, it.base]); }
    return { v: 1, bases, rows: this.rows, wire: this.wire.filter((w) => !w.sim).slice(-60), foot: this.foot, base0: [...this.base0], ads: this.ads.serialize(), owners: this.owners.serialize(),
      today: { day: t.day, shops: [...t.shops].map(([id, a]) => [id, a.tk, a.foot, a.vis, a.loc, a.pl]), donations: t.donations } };
  }
  load(d) {
    if (!d || d.v !== 1) return;
    this.rows = d.rows || []; this.wire = d.wire || []; if (d.foot) this.foot = { ...this.foot, ...d.foot };
    if (d.base0?.length) this.base0 = new Map(d.base0);
    this.today = this.fresh(); if (d.today) { this.today.day = d.today.day; this.today.donations = d.today.donations || {}; for (const [id, tk, foot, vis, loc, pl] of d.today.shops || []) this.today.shops.set(id, { tk, foot, vis, loc, pl, who: new Set() }); }
    this.owners.load(d.owners);
    for (const [sid, iid, b] of d.bases || []) { const it = this.E.supply.item(sid, iid); if (it) it.base = b; }
    this.ads.load(d.ads);
  }
}
