import { villageName } from '../core/village-name.js';
// ECON: Merrowby's money. Accounts for everyone (pence, conserved), shops with stock, deliveries,
// prices that follow scarcity, household pantries and bills, wages, and the player's till.
// Ticks in 10-game-minute slots (never per frame) and only while world time advances.
// See NOTES-econ.md for the API, tunables and debug hooks.
import { GOODS, SHOPS, ORGS, SHOP_START, SAVINGS, WAGES, SHOCKS, fmtH, hoursOf, nextOpen, shopOpen, SERVICE_HOURS } from './catalog.js';
import { Businesses } from './business.js';
import { Education } from './education.js';
import { Recruitment } from './recruitment.js';
import { economicReport } from './economic-report.js';
import { Pensions } from './pensions.js';
import { refreshHomes } from './removals.js';
import { decide } from './decisions.js';
import { civicFacts, housing } from './civic.js';
import { Ventures } from './ventures.js';
import { Market } from './market.js';
import { Ledger } from './ledger.js';
import { storyWallet } from './story-wallet.js';
import { Supply } from './supply.js';
import { Households } from './households.js';
import { Payroll } from './payroll.js';
import { Shoppers } from './shoppers.js';
import { PlayerSide } from './player.js';
import { attachDebug } from './debug.js';
import { Clothes } from './clothes-npc.js'; // shops round: clothes, donations, the big shop (SHOPS builder)
import { attachMonitor } from './stats.js'; // The Ledger's data, owners and adverts (ECONOMY builder)
import { JOBS, worksToday } from '../npc/jobs.js';
import { ITEMS } from '../player/needs.js';

const SLOT = 600; // game seconds per econ slot
const VISIT_KINDS = new Set(['eat', 'shop', 'pub', 'browse']);
const freshStats = () => ({ shortages: 0, priceMoves: 0, switched: 0, wentWithoutShop: 0, wentWithout: 0, substituted: 0, cantAfford: 0, arrears: 0, wages: 0, visitorSpend: 0, comps: 0, errands: 0, visits: 0, waste: 0 });

export async function init(ctx) { const E = new Econ(ctx); E.build(); return E.api; }

class Econ {
  constructor(ctx) {
    this.ctx = ctx; this.rng = ctx.rng.fork(7311); this.stats = freshStats(); this.days = [];
    this.ledger = new Ledger(ctx); this.supply = new Supply(this); this.households = new Households(this);
    this.payroll = new Payroll(this); this.shoppers = new Shoppers(this, ctx.rng.fork(7312)); this.player = new PlayerSide(this);
    this.slot = null; this.clock = { day: ctx.time.day, hour: ctx.time.hour, wd: (ctx.time.day - 1) % 7 };
    this.simulating = false; this.simWeather = 'clear'; this.powerTariff = 1; this.perf = { avg: 0, max: 0, n: 0 };
    this.fallback = { payroll: 'auto', meals: 'auto', errands: 'auto', needs: 'auto', sickness: 'auto' };
    this._pos = new Map(); this._list = null;
    this.trade = new Businesses(this);
    this.recruitment = new Recruitment(this);
    this.market = new Market(this);
    this.ventures = new Ventures(this);
    this.education = new Education(this);
    this.pensions = new Pensions(this);
    this.clothes = new Clothes(this); // (shops round)
  }
  build() {
    const ctx = this.ctx, L = this.ledger, r = ctx.rng.fork(7313);
    for (const [id, o] of Object.entries(ORGS)) L.open(id, 'org', o.name, o.start);
    for (const [id, d] of Object.entries(SHOPS)) L.open(id, 'business', d.title, SHOP_START[id] || 2000);
    for (const n of this.npcList()) L.open(n.id, 'npc', n.name, Math.round((SAVINGS[n.jobKey] ?? 300) * (0.4 + r() * 1.6)));
    this.households.build(this.npcList(), r);
    try { this.clothes.build(this.npcList(), ctx.rng.fork(7317)); } catch (e) { console.warn('[econ] clothes build', e); } // (shops round)
    this.planTrade(true);
    L.seal(this.npcList().length);
    storyWallet(ctx,L);
    this.built = true;
    L.clockFn = () => (this.simulating ? { day: this.clock.day, time: fmtH(this.clock.hour) } : { day: ctx.time.day, time: ctx.time.clockString() });
    this.player.registerBank();
    const h = ctx.time.hour;
    for (const s of this.supply.shops.values()) if (s.def.deliver <= h) s.delivered = ctx.time.day;
    this._wire();
    this.api = this._api();
    attachDebug(this);
    try { attachMonitor(this); } catch (e) { console.warn('[econ] monitor', e); }
    { const S = this.supply, live = S.isOpen.bind(S); S.isOpen = (id, h, wd) => (this.simulating ? !!S.shop(id) && shopOpen(this.trade.hours(id)||S.shop(id).def, h, wd) : live(id, h, wd)); } // simulate(): the timetable, not LIVES' frozen staffing of "now"
  }
  planTrade(opening=false) {
    this.shoppers.calibrate(this.npcList(), JOBS, WAGES, worksToday, opening);
    let cw = 0; for (const n of this.npcList()) { const w = WAGES[n.jobKey], j = JOBS[n.jobKey]; if (w?.[1] === 'council' && j?.shift) { let d = 0; for (let k = 0; k < 7; k++) if (worksToday(j, k)) d++; cw += w[0] * (j.shift[1] - j.shift[0]) * d / 7; } }
    this.payroll.grant = Math.max(300, Math.round(cw * 0.8)); // the rest comes from council tax and business rates
  }
  // ── helpers ────────────────────────────────────────────
  npc(id) { return this.ctx.npcs?.get?.(id) || null; }
  npcList() {
    if (this._list) return this._list;
    this._list = (this.ctx.npcs?.list || []).filter((n) => n.role === 'townsfolk');
    // people who arrived after init get an account (opening savings come from outside, logged) and a household
    if (this.built) for (const n of this._list) if (!this.ledger.acc.has(n.id)) { this.ledger.open(n.id, 'npc', n.name, SAVINGS[n.jobKey] ?? 100); this.households.join(n); }
    return this._list;
  }
  earns(n) { return n.jobKey==='stallholder'||!!WAGES[n.jobKey]; }
  payFishers(shopId, amount) { return this.payroll.payFishers(shopId, amount); }
  livesReal() { const l = this.ctx.lives; return !!l && l.stub !== true && !l.failed; }
  fb(key) { const v = this.fallback[key]; if (v === 'auto' && this.simulating && key !== 'needs') return true; return v === 'auto' ? !this.livesReal() : !!v; } // simulate(): LIVES is frozen, so econ's fallbacks (payroll, meals, errands, sickness) stand in
  emit(evt, p) { if (this.simulating) p.sim = true; this.ctx.bus.emit(evt, p); }
  itemName(id) { return ITEMS[id]?.name || GOODS[id]?.name || id; }
  itemShort(id) { return this.itemLower(id).replace(/^(bottle|loaf|packet|punnet|slice|box|bag|pint) of /, ''); }
  itemLower(id) { const n = this.itemName(id); return id === 'newspaper' || /^Merrowby/.test(n) ? n : n.toLowerCase(); }
  orgName(id) { return SHOPS[id]?.title || ORGS[id]?.name || id; }
  homeName(id) { return this.ctx.layout.place?.(id)?.name || 'home'; }
  shockActive(kind) { return this.supply.shocks.some((k) => k.kind === kind && k.until >= this.clock.day); }
  get weather() { return this.simulating ? this.simWeather : (this.ctx.world?.weather || 'clear'); }
  power() { return { supply: 'grid', demand: +((this.ledger.flows.get('bills: power') || 0) / 100).toFixed(2), priceIndex: +this.powerTariff.toFixed(3), shortages: [] }; }
  placePos(id) {
    if (this._pos.has(id)) return this._pos.get(id);
    const L = this.ctx.layout; const p = this.ctx.world?.doorOf?.(id) || L.place?.(id)?.entrance || L.OUTDOOR_PLACES?.find((q) => q.id === id)?.center || null;
    this._pos.set(id, p); return p;
  }
  distTo(npc, id) { const p = this.placePos(id); return p ? Math.hypot(p.x - npc.position.x, p.z - npc.position.z) : 300; }
  // whoever is actually behind the counter right now (lives/staffing.js): the player's till, comps, the bank greeting
  atCounter(placeId) {
    const D = this.ctx.staffing; if (D?.present) { try { return D.present(placeId); } catch { /* fall through */ } }
    return this.staffAt(placeId).filter((n) => !n.hidden);
  }
  staffAt(placeId) {
    if (this.livesReal() && this.ctx.lives.staff) { try { return (this.ctx.lives.staff(placeId) || []).map((s) => (typeof s === 'string' ? this.npc(s) : s)).filter(Boolean); } catch { /* fall through */ } }
    return this.npcList().filter((n) => n.workPlace === placeId && n.goalBlock?.kind === 'work' && n.at === placeId);
  }
  moneyNeed(npcId) {
    const n = this.npc(npcId); const b = this.ledger.bal(npcId) / 100;
    const scale = !n ? 300 : n.age < 18 ? 15 : n.jobKey === 'retired' ? 600 : 400;
    return Math.max(0, Math.min(1, 1 - Math.exp(-Math.max(0, b) / scale)));
  }
  // ── buying (players and NPCs) ───────────────────────────
  buy(buyerId, placeId, itemId, qty = 1, opts = {}) {
    if (!Number.isSafeInteger(qty) || qty < 1) return { ok: false, reason: 'invalid quantity' };
    if (this.trade.closed(placeId) || this.ctx.town?.society?.isClosed(placeId)) return { ok: false, reason: 'closed' };
    const hours=this.trade.hours(placeId);
    if(hours&&!shopOpen(hours,this.clock.hour,this.clock.wd))return {ok:false,reason:'closed'};
    const s = this.supply.shop(placeId); if (!s) return { ok: false, reason: 'no such shop' };
    const it = s.items.get(itemId); if (!it) return { ok: false, reason: 'not sold here' };
    const isPlayer = buyerId === 'player', paused = isPlayer && (opts.paused ?? this.ctx.time.paused);
    const c = this.clock, g = GOODS[itemId];
    if (!paused && !opts.force) {
      const open = this.supply.isOpen(placeId, c.hour, c.wd) || (!isPlayer && this.supply.isOpen(placeId, c.hour - 0.4, c.wd));
      if (!open) return { ok: false, reason: 'closed', price: it.price };
    }
    let n = g.service ? qty : Math.min(qty, it.stock);
    if (n <= 0 || (n < qty && !opts.partial)) { it.unmet += qty; return { ok: false, reason: 'sold out', price: it.price }; }
    const deal = isPlayer && !paused ? this.player.deal(placeId, itemId, n) : null;
    let unit = it.price; if (deal?.discount) unit = Math.max(0.05, Math.round(unit * (1 - deal.discount) * 20) / 20);
    if (!deal?.free) {
      const bal = this.ledger.bal(buyerId) / 100;
      if (opts.partial || opts.afford) n = Math.min(n, Math.floor((bal + 1e-6) / unit));
      if (n <= 0 || bal + 1e-6 < unit * n) return { ok: false, reason: 'cannot afford', price: unit };
      const paid = this.ledger.pay(buyerId, placeId, unit * n, paused ? 'paused till' : isPlayer ? 'shop' : `spend: ${g.cat}`);
      if (!paid) return { ok: false, reason: 'cannot afford', price: unit };
      if (paused) s.till += Math.round(paid * 100);
    }
    this.supply.take(placeId, itemId, n, buyerId, deal?.free ? 0 : unit); // 5th arg: what was actually paid (0 = a comp, not a sale)
    if (!paused && !this.simulating && itemId === 'newspaper') {
      this.ventures.editions.sold(buyerId,placeId);
      this.ventures.people.paper(this.npc(buyerId));
    }
    if (deal?.free) this.player.noteComp(placeId, itemId, deal.staff, it.price);
    if (isPlayer && !opts.quiet) this.emit('econ:sale', { buyer: 'player', placeId, item: itemId, qty: n, unit: deal?.free ? 0 : unit, price: deal?.free ? 0 : +(unit * n).toFixed(2), cat: g.cat, secondHand: !!(g.secondHand || g.used), paused }); // NPC + visitor sales: stats.js
    return { ok: true, price: deal?.free ? 0 : +(unit * n).toFixed(2), unit, qty: n, comp: !!deal?.free, discount: deal?.discount || 0, staff: deal?.staff || null };
  }
  // ── the clock: 10-minute slots, a few per frame at most ──
  update() {
    const t0 = performance.now();
    const slot = Math.floor(this.ctx.time.worldSeconds / SLOT);
    if (this.slot == null || slot < this.slot) this.slot = slot;
    if (slot - this.slot > 144 * 3) this.slot = slot - 144; // a jump of days: replay only the last one
    let k = 0; while (this.slot < slot && k++ < 3) {
      this.slot++; const s0 = performance.now(); this.slotTick(this.slot, false);
      const sm = performance.now() - s0; if (sm > (this.perf.slotMax || 0)) { this.perf.slotMax = sm; this.perf.slotAt = `${fmtH(this.clock.hour)} sub${this.slot % 6}`; }
      if (sm > 2) { const sl = this.perf.slow || (this.perf.slow = []); sl.push(`${fmtH(this.clock.hour)}:${sm.toFixed(1)}`); if (sl.length > 40) sl.shift(); }
    }
    this.trade.work.attendance();
    this.trade.work.display();
    if (this.shoppers.sendQ.length) this.shoppers.flush();
    if (this.shoppers.sayQ.length && this.ctx.time.simDt > 0) this.shoppers.speak();
    const ms = performance.now() - t0; const p = this.perf; p.n++; p.avg += (ms - p.avg) / Math.min(p.n, 600); if (ms > p.max) p.max = ms; p.last = ms;
  }
  setClock(slot) { const ws = slot * SLOT, day = Math.floor(ws / 86400) + 1; this.clock = { day, hour: (ws % 86400) / 3600, wd: (day - 1) % 7, slot }; return this.clock; }
  syncClock() { const t = this.ctx.time, day = t.day; this.clock = { day, hour: t.hour, wd: (day - 1) % 7, slot: Math.floor(t.worldSeconds / SLOT) }; return this.clock; }
  slotTick(slot, sim) {
    const c = this.setClock(slot), inDay = ((slot % 144) + 144) % 144, sub = inDay % 6;
    this.hourPart(sub, c.day, (inDay - sub) / 6, c.wd, sim);
    if(!sim)this.trade.work.passers();
    const ids = [...this.supply.shops.keys()];
    for (let i = sub; i < ids.length; i += 6) this.shoppers.visitors(ids[i]);
    if (this.fb('needs')) { const L = this.npcList(); for (let i = sub; i < L.length; i += 6) if (L[i].needs) L[i].needs.money = this.moneyNeed(L[i].id); }
    if (sim) this.simVisits(c);
    if (!sim) this.shoppers.expire();
    if (sim || this.fb('errands')) this.shoppers.dispatch(sim);
    this.mon?.slot(c, sub, sim); // adverts' extra customers, owners' reviews (stats.js)
  }
  // The hour's work, staggered over its six 10-minute slots so no single frame does it all.
  hourPart(sub, day, h, wd, sim) {
    const HH = this.households;
    if (sub === 0) {
      if (h === 0) this.newDay(day, wd, sim);
      if (!sim) this.trade.work.hour(h);
      if (!sim) { this.education.hour(h); this.recruitment.hour(h); }
      if(!sim&&h===9)this.market.living.mortgages.review();
      if(!sim&&h===18)this.pensions.review();
      this.market.hour(h,sim);
      if(!sim)this.ventures.hour(h);
      if (h === 4) this.rollShocks(day);
      this.supply.deliverDue(h, day);
      this.supply.closeDue(h);
    } else if (sub === 1) {
      this.payroll.earnings(h, wd);
      if (this.fb('payroll')) this.payroll.endOfShifts(h, wd, sim, this.rng);
    } else if (sub === 2) {
      if (this.fb('meals') && (h === 7 || h === 12 || h === 18)) this.meals(h, wd, sim);
    } else if (sub === 3) {
      if (h === 8 || h === 17) { const panic = this.shockActive('fuelPanic'); for (const hh of HH.map.values()) this.shoppers.fuel(hh, panic); }
      if (h === 10) for (const n of this.npcList()) if (n.dogOwner && this.rng() < 0.02) this.buy(n.id, 'vet', 'consult', 1, { quiet: true, force: wd === 6 });
    } else if (sub === 4) {
      if (h === 19) for (const hh of HH.map.values()) { HH.drive(hh, wd >= 5, this.rng); HH.wearAndTear(hh, this.rng); if (this.fb('sickness')) HH.sickRoll(hh, this.rng); if (this.shockActive('heatwave')) hh.pantry.drink = Math.max(0, hh.pantry.drink - hh.members.length); }
      if (wd === 5 && h === 9) for (const hh of HH.map.values()) this.payroll.pocketMoney(hh);
      try { this.clothes.hourly(h, wd, sim); } catch (e) { console.warn('[econ] clothes', e); } // (shops round)
    } else if (sub === 5) {
      // days out in the city: money spent beyond Merrowby
      for (const n of this.npcList()) { const b = n.plan?.find((x) => x.kind === 'away' && Math.floor(x.s) === h); if (b && this.rng() < 0.8) this.ledger.pay(n.id, 'outside', 8 + this.rng() * 22, 'spent in the city', { partial: true }); }
    }
  }
  newDay(day, wd, sim) {
    this.payroll.daily(day);
    if(!sim)this.trade.daily(day);
    this.ledger.rollDay(day - 1);
    this.days.push({ day: day - 1, weather: this.weather, ...this.stats, shocks: [...new Set(this.supply.shocks.filter((k) => k.until >= day - 1).map((k) => k.kind))] });
    if (this.days.length > 30) this.days.shift();
    try { this.mon?.rollDay(day - 1, wd); } catch (e) { console.warn('[econ] monitor day', e); }
    this.stats = freshStats();
    this.supply.expire(day);
    this._list = null;
    this.pensions.daily();
    for (const hh of this.households.map.values()) { this.households.charge(hh); this.households.stipends(hh); hh.covered = null; }
    this.market.living.mortgages.charge();
    for (const k of Object.keys(this.player.compDay)) if (+k.split(':')[0] < day) delete this.player.compDay[k];
    if (sim) { const r = this.rng(); this.simWeather = r < 0.55 ? 'clear' : r < 0.85 ? 'rain' : r < 0.95 ? 'fog' : 'storm'; }
    if (wd === 0) { // Monday: the co-op reviews its tariff
      this.planTrade();
      const cold = this.days.slice(-7).some((d) => d.shocks.includes('coldSnap') || d.shocks.includes('storm'));
      const from = this.powerTariff; this.powerTariff = Math.max(0.85, Math.min(1.4, cold ? from * 1.06 : from + (1 - from) * 0.3));
      if (Math.abs(this.powerTariff - from) > 0.005) { this.emit('econ:price', { item: 'power', placeId: 'power', from: +from.toFixed(3), to: +this.powerTariff.toFixed(3), day }); this.ledger.note('price', `${villageName()} Power Co-op tariff ${from.toFixed(2)} -> ${this.powerTariff.toFixed(2)}`); }
    }
  }
  rollShocks(day) {
    let added = 0;
    if (!this.simulating && this.ctx.world?.weather === 'storm' && !this.shockActive('storm')) this.shock('storm', day);
    for (const s of SHOCKS) if (added < 2 && this.rng() < s.p && !this.shockActive(s.kind)) { this.shock(s.kind, day); added++; }
  }
  shock(kind, day = this.clock.day) {
    const S = this.supply, L = this.ledger; let text = '';
    if (kind === 'lateVan') {
      const ids = [...S.shops.keys()].filter((id) => SHOPS[id].deliver < 12 && S.shop(id).delivered !== day);
      const id = ids[Math.floor(this.rng() * ids.length)]; if (!id) return;
      S.shop(id).lateUntil = SHOPS[id].deliver + 3 + Math.floor(this.rng() * 4);
      text = `The delivery van for ${SHOPS[id].title} is running late (now due ${fmtH(S.shop(id).lateUntil)})`;
      S.add({ kind, until: day, place: id });
    } else if (kind === 'flu') { S.add({ kind, until: day + 3, cat: 'health', demand: 2.5 }); S.add({ kind, until: day + 3, cat: 'medicine', demand: 2.5 }); text = `A flu bug is going round ${villageName()}`; }
    else if (kind === 'heatwave') { S.add({ kind, until: day + 1 }); text = 'A hot spell on the seafront. The shops have ordered extra water.'; }
    else if (kind === 'harvest') { S.add({kind,until:day+3,items:['bread','apple','groceries','strawberries','bbq'],cost:1.24}); text='A poor harvest has cut deliveries of fruit, bread and groceries for four days.'; }
    else if (kind === 'fuelPanic') { S.add({ kind, until: day }); text = 'A rumour of a tanker strike sends every driver to the marina pump'; }
    else if (kind === 'wholesale') { const cat = ['food', 'drink', 'clothing'][Math.floor(this.rng() * 3)]; S.add({ kind, until: day + 3, cat, cost: 1.18 }); text = `Wholesale ${cat} prices jump 18% for a few days`; }
    else if (kind === 'storm') { S.add({ kind, until: day }); text = 'A storm at sea: the boats stay in and the fuel tanker turns back'; }
    else if (kind === 'coldSnap') { S.add({ kind, until: day + 1, cat: 'clothing', demand: 1.6 }); text = 'A cold snap: heating on, scarves out'; }
    if (!text) return;
    L.note('shock', text); this.emit('econ:shock', { kind, day, text });
  }
  meals(h, wd, sim) {
    const which = h === 7 ? 'breakfast' : h === 12 ? 'lunch' : 'dinner', at = h + 0.5;
    if (which === 'dinner' && wd === 4) this.takeaway();
    for (const hh of this.households.map.values()) {
      const eaters = hh.members.filter((id) => {
        if (which === 'breakfast') return true;
        const n = this.npc(id); const b = n?.plan?.find((x) => x.s <= at && x.e > at);
        return !b || b.kind === 'home' || b.kind === 'sleep' || (which === 'dinner' && b.kind === 'visit');
      });
      if (eaters.length) this.households.meal(hh, which, eaters);
    }
    void sim;
  }
  // Friday night: some families fetch fish and chips instead of cooking.
  takeaway() {
    for (const hh of this.households.map.values()) {
      if (this.rng() > 0.22) continue;
      const npc = this.npc(this.households.payer(hh)); if (!npc || npc.age < 18) continue;
      const r = this.buy(npc.id, 'chippy', 'fish_chips', hh.members.length, { quiet: true });
      if (r.ok) { hh.covered = `${this.clock.day}:dinner`; this.ledger.note('takeaway', `${npc.name} fetched fish and chips for ${hh.members.length}`); }
      else if (r.reason === 'sold out') { this.ledger.note('soldOut', `The Golden Haddock ran out before ${npc.name} got there`); this.emit('econ:soldOut', { npc: npc.id, name: npc.name, placeId: 'chippy', item: 'fish_chips', category: 'food', reaction: 'without', alt: null, text: 'the chippy had sold out on a Friday night' }); this.stats.wentWithoutShop++; }
    }
  }
  // Fast-forward only: people turn up wherever their plan says, without walking there.
  simVisits(c) {
    for (const n of this.npcList()) {
      if (!n.plan) continue;
      for (const b of n.plan) if (b.s >= c.hour && b.s < c.hour + 1 / 6 && (VISIT_KINDS.has(b.kind) || (b.kind === 'leisure' && b.place === 'gym')) && this.rng() < 0.9) this.shoppers.visit(n, b.place, b.kind, { sim: true, kind: b.kind });
    }
  }
  _wire() {
    const bus = this.ctx.bus;
    bus.on('npc:chat',({a,b})=>this.market.chat(a,b));
    bus.on('npc:arrived', ({ npc, place } = {}) => {
      if (!npc || !place || npc.role !== 'townsfolk' || this.simulating) return;
      this.syncClock();
      if (place==='library' && this.ctx.library?.loans?.open()) this.ventures.people.atLibrary(npc);
      if (this.shoppers.arrived(npc, place)) return;
      const b = npc.goalBlock; if (!b || b.place !== place || b.act==='takeaway') return; // HomeLife.fetch handles this specific order.
      if (!(VISIT_KINDS.has(b.kind) || (b.kind === 'leisure' && place === 'gym'))) return;
      const key = `${this.clock.day}:${b.s}`; if (npc._econVisit === key) return; npc._econVisit = key;
      this.shoppers.visit(npc, place, b.kind, { kind: b.kind });
    });
    bus.on('player:money', () => { if (!this.ledger.inPay) this.ledger.reconcilePlayer(); });
  }
  serialize() {
    return { v: 1, pensions:structuredClone(this.pensions.s), education:this.education.save(), recruitment:this.recruitment.save(), ventures:this.ventures.save(), market:this.market.save(), trade:this.trade.save(), slot: this.slot, ledger: this.ledger.serialize(), supply: this.supply.serialize(), hh: this.households.serialize(), owed: this.payroll.serialize(), tariff: this.powerTariff, comp: this.player.compDay, days: this.days.slice(-7), mon: this.mon?.serialize(), cl: this.clothes?.serialize() };
  }
  load(d) {
    if (!d || d.v !== 1) return;
    this.supply.load(d.supply); this.households.load(d.hh); this.payroll.load(d.owed);
    this.powerTariff = d.tariff || 1; this.player.compDay = d.comp || {}; this.days = d.days || [];
    this.ledger.load(d.ledger);
    this.trade.load(d.trade);
    this.recruitment.load(d.recruitment);
    this.education.load(d.education);
    this.pensions.load(d.pensions);
    this._list = null; this.npcList(); // homes added since the save need opening accounts
    this.planTrade();
    this.slot = Math.floor(this.ctx.time.worldSeconds / SLOT); this.setClock(this.slot);
    try { this.mon?.load(d.mon); } catch (e) { console.warn('[econ] monitor load', e); }
    try { this.clothes?.load(d.cl); } catch (e) { console.warn('[econ] clothes load', e); } // (shops round)
    this.market.load(d.market);
    this.ventures.load(d.ventures);
  }
  _api() {
    const E = this;
    return {
      mortgages:E.market.living.mortgages,
      pensions:E.pensions,
      rent:(id,adults)=>housing(E,{id,adults}).rent,
      decide:cases=>decide(E,cases),
      landAccount:id=>{
        if(E.ctx.town?.land?.get(id))E.ledger.open('rural_'+id,'rural',E.homeName(id));
      },
      ventures: E.ventures.api(),
      recruitment: E.recruitment.api(),
      education: {fact:id=>E.education.fact(id),subject:id=>E.education.subject(id),
        affordable:extra=>E.education.affordable(extra),options:()=>E.education.options(),sponsor:job=>E.education.sponsor(job),view:()=>E.education.view()},
      studying:id=>E.education.studying(id),
      qualified:(id,job)=>E.education.qualified(id,job)||E.trade.work.state.seekers[id]?.job===job,
      requiresTraining:job=>E.education.requiresTraining(job),
      economicReport:()=>economicReport(E),
      update: () => E.update(),
      serialize: () => E.serialize(), load: (d) => E.load(d),
      refreshRoster() {
        E._list=null;
        refreshHomes(E.households,E.npcList());
      },
      baseOutfit(n){E.clothes.initialLooks.set(n.id,structuredClone(n.look));},
      bequeath(n,heir){
        const projects=E.ctx.town?.agency?.joint;
        projects?.inherit(n.id,heir?.id);
        E.ctx.town?.land?.inherit(n.id,heir?.id||'council');
        E.ctx.town?.rural?.inherit(n.id,heir?.id||'council');
        // Children under five have a family record before they join the
        // active roster. Their share payments still need a personal account.
        for(const child of E.ctx.generations?.s?.young||[]){
          if(n.kin?.children?.includes(child.id)&&projects?.rows?.some(p=>p.shares.some(s=>s.id===child.id)))
            E.ledger.open(child.id,'npc',child.first,0);
        }
        E.ventures.inherit(n,heir);
        E.trade.inherit(n.id,heir);
        E.market.living.inherit(n,heir);delete E.market.state.people[n.id];
        E.pensions.inherit(n.id,heir?.id||'council');
        E.payroll.inherit(n.id,heir?.id||'council');
        const w=E.clothes.wardrobe(n);
        if(heir) E.clothes.wardrobe(heir).spare.push(...w.spare,...Object.values(w.worn).filter(Boolean));
        E.clothes.wr.delete(n.id);
        const amount=E.ledger.balance(n.id);
        if(amount>0) E.ledger.pay(n.id,heir?.id||'council',amount,'estate of '+n.name);
      },
      canTip(n,amount){
        if(!n||!(n.age>=18)||n.role!=='townsfolk'||n!==E.npc(n.id)||!(amount>0))return false;
        const b=E.market.afford(n);
        return !b.tight&&b.cash>=b.buffer+amount;
      },
      account: (id) => ({ id, balance: E.ledger.balance(id), kind: id === 'player' ? 'player' : E.ledger.acc.get(id)?.kind || null, name: id === 'player' ? 'You' : E.ledger.acc.get(id)?.name || id }),
      pay: (from, to, amount, reason) => E.ledger.pay(from, to, amount, reason || 'transfer'),
      price: (placeId, itemId) => E.supply.price(placeId, itemId),
      stock: (placeId, key) => E.supply.stockOf(placeId, key),
      receiveOrder: (...args) => E.supply.receiveOrder(...args),
      localDelivery: (id,shop,item,qty) => E.supply.localDelivery(id,shop,item,qty),
      buy: (buyerId, placeId, itemId, qty, opts) => { E.syncClock(); return E.buy(buyerId, placeId, itemId, qty, opts); },
      wage: (npcId, hours) => E.payroll.wage(npcId, hours),
      pantry: (hhId) => E.households.get(hhId)?.pantry || null,
      consume: (hhId, need = { food: 1, drink: 1 }) => { const p = E.households.get(hhId)?.pantry; if (!p) return false; let ok = true; for (const [k, v] of Object.entries(need)) { if ((p[k] || 0) >= v) { p[k] -= v; if(k==='food') E.ctx.town?.society?.neighbours?.used(hhId,p[k]); } else ok = false; } return ok; },
      shoppingList: (hhId) => E.households.shoppingList(hhId),
      errandFor: (npcId) => {
        const h=E.households.of(npcId),n=E.npc(npcId);
        if(!h||!n)return null;
        const list=E.households.shoppingList(h).filter(e=>e.cat!=='fuel');
        if(!list.length)return null;
        E.syncClock();
        const trace={},placeId=E.shoppers.bestShop(n,list.map(e=>e.cat),{trace});
        return {placeId,list,...(trace.event?{trace}:{})};
      },
      visit: (npcId, placeId, kind = 'shop') => { const n = E.npc(npcId); if (n) { E.syncClock(); E.shoppers.visit(n, placeId, kind, { kind }); } },
      household: (npcId) => E.households.of(npcId)?.id || null,
      householdInfo: (hhId) => E.households.get(hhId),
      moneyNeed: (npcId) => E.moneyNeed(npcId),
      market: () => E.supply.market(),
      payRate: job=>E.payroll.rate(job),
      spending: n=>E.market.fact(n),
      civic: n=>civicFacts(E,n),
      planWalkouts: day=>E.market.living.walkouts.plan(day),
      bill: (hhId, opts = {}) => { const h = E.households.get(hhId); if (!h) return null; if (opts.charge) E.households.charge(h); return E.households.bill(h); },
      isOpen: (placeId) => { const c = E.syncClock(); return E.supply.isOpen(placeId, c.hour, c.wd); },
      opensAt: (placeId) => E.supply.opensAt(placeId),
      redeemQuiz: () => { E.syncClock(); return E.player.redeemQuiz(ITEMS.pie); },
      shopItems: (placeId) => E.player.shopItems(placeId, ITEMS),
      shops: SHOPS, goods: GOODS, serviceHours: SERVICE_HOURS,
      // the timetable (SHOPS + SERVICE_HOURS): in hours now?, and when it next opens ("08:30" / "Mon 08:30")
      ownedBy:n=>Object.keys(E.trade.firms).find(id=>E.trade.firms[id].owner===n),
      business:id=>E.trade.view(id), tradingHours:id=>E.trade.hours(id),
      hiring:id=>E.trade.hiring(id), ceased:id=>E.trade.closed(id),
      training:id=>{
        const a=E.trade.work.state.seekers[id];
        return E.education.reserved(id)||!!a && E.clock.day-a.day<7;
      },
      pitch:()=>E.trade.work.state.stall?.pitch,
      inHours: (placeId) => { const d = E.trade.hours(placeId)||hoursOf(placeId); if (!d) return null; const c = E.syncClock(); return shopOpen(d, c.hour, c.wd); },
      nextOpen: (placeId) => {
        if(E.trade.closed(placeId))return null;
        const d = E.trade.hours(placeId)||hoursOf(placeId); if (!d) return null;
        const c = E.syncClock(), society = E.ctx.town?.society;
        if (!society?.isClosed(placeId)) return nextOpen(d, c.hour, c.wd);
        let day = society.state.shops.find(r => r.place === placeId).until;
        for (let i = 0; i < 7 && d.shut?.includes((day - 1) % 7); i++) day++;
        return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][(day - 1) % 7] + ' ' + fmtH(d.open[0]);
      },
      staffAt: (placeId) => E.staffAt(placeId), atCounter: (placeId) => E.atCounter(placeId),
      toastDeal: (staff, free, discount) => E.player.toastFor(staff, free, discount),
      fallback: E.fallback,
      registerBank: () => E.player.registerBank(),
      ...E.clothes.api(), // (shops round) donate, donations, garment, wardrobeOf, clothesStats
    };
  }
}
