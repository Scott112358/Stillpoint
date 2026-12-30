// Town policies: what a mayor can actually change, each with a real effect in the system that owns it.
//   bus      the 7's frequency          lives/services.js fleet() reads policy.get('bus') (second bus / one bus only)
//   market   market days                econ.shops.market.shut (+ npc schedule via policy.hoursFor)
//   library  library hours              econ.serviceHours.library (+ schedule); also the "Save the library" failure
//   sunday   Sunday trading             econ.shops.{outfitters, hospiceshop, lifeboatshop}.shut
//   rates    business rates             econ.shops[*].rates (paid daily to the council)
//   charity  charity-shop relief        their rates to 0 and a daily council grant
//   festival festival budget            this module: council money for projects and how often they come round
// The council pays for generosity (bus agency driver, grants) out of its own real account, daily.
export const POLICIES = {
  publicPay:{boardOnly:true,name:'Council payroll',values:{normal:'Agreed council pay',raise:'Add 5% of base pay to council wages for seven days',cut:'Reduce council wages by 5% of base pay for seven days, protecting low rates'},short:{raise:'a council pay supplement',cut:'temporary council pay restraint'}},
  rent: { name:'Rent', values:{ normal:'Rent follows essentials prices, up to 12% above base', cap:'Cap daily rents at 90% of the base bill' }, short:{cap:'a 10% rent cut and cap'} },
  tax: { name:'Local tax', values:{ normal:'Standard council tax and no rental levy', levy:'Council collects 20% of rent received by local landlords', cut:'Every household pays £1 less council tax per day' }, short:{levy:'a 20% levy on rental income',cut:'£1 off daily council tax'} },
  pay: { name:'Wages', values:{normal:'Workplaces set their own rates',floor:'Employers pay at least £12.50 an hour for paid work'}, short:{floor:'a £12.50 hourly wage floor'} },
  bus: { name: 'Bus service', values: { normal: 'The 7 runs with whoever is on shift', more: 'Agency cover for a second Route 7 bus, 07:00–19:00 (£45 per day used)', fewer: 'One bus on the 7, never two' }, short: { more: 'twice the buses', fewer: 'fewer buses' } },
  market: { name: 'Market days', values: { normal: 'Covered Market Monday to Saturday', sunday: 'A Sunday market as well', fewer: 'Market closed on Mondays' }, short: { sunday: 'a Sunday market', fewer: 'no Monday market' } },
  library: { name: 'Library hours', values: { normal: 'Library 09:00–17:00, Monday to Saturday', extended: 'Library open till 7pm', reduced: 'Library shut Mondays and Wednesdays, 10–4 otherwise' }, short: { extended: 'the library open till seven', reduced: 'library hours cut' } },
  sunday: { name: 'Sunday trading', values: { normal: 'Most shops shut on Sundays', open: 'Quayside and the charity shops open Sundays' }, short: { open: 'Sunday trading on the high street' } },
  rates: { name: 'Business rates', values: { normal: 'Business rates as they are', cut: 'Business rates cut by 40%', raise: 'Business rates up 40%' }, short: { cut: 'lower business rates', raise: 'higher business rates' } },
  charity: { name: 'Charity shops', values: { normal: 'Charity shops pay their way', relief: 'Rate relief and a weekly grant for the charity shops' }, short: { relief: 'help for the charity shops' } },
  festival: { name: 'Festival budget', values: { normal: 'A small grant for each town project', big: 'Council matches what townsfolk raise; more events', cut: 'No council money for events' }, short: { big: 'a bigger festival budget', cut: 'no council money for events' } },
};
export const DEFAULTS = Object.fromEntries(Object.keys(POLICIES).map((k) => [k, 'normal']));
const SUNDAY_SHOPS = ['outfitters', 'hospiceshop', 'lifeboatshop'];
const CHARITY = ['hospiceshop', 'lifeboatshop'];

export class Policy {
  constructor(T) { this.T = T; this.U = T.U; this.v = { ...DEFAULTS }; this.hist = []; this.base = null; this.listeners = []; }
  get(k) { return this.v[k] ?? null; }
  all() { return { ...this.v }; }
  history() { return this.hist.slice(); }
  describe(k, v = this.v[k]) { return POLICIES[k]?.values?.[v] || `${k}: ${v}`; }
  label(id) { const [k, v] = String(id).split(':'); return POLICIES[k]?.short?.[v] || this.describe(k, v); }
  snapshot() {
    if (this.base) return; const E = this.U.ctx.econ; if (!E?.shops) return;
    this.base = { shops: {}, svc: {} };
    for (const [id, d] of Object.entries(E.shops)) this.base.shops[id] = { open: d.open ? [...d.open] : null, shut: d.shut ? [...d.shut] : [], rates: d.rates || 0 };
    for (const [id, d] of Object.entries(E.serviceHours || {})) this.base.svc[id] = { open: [...d.open], shut: [...(d.shut || [])] };
  }
  // set a policy (by: npcId | 'council' | 'player'); applies at once and is remembered
  set(k, val, by = 'council', why = '') {
    if (!POLICIES[k] || !POLICIES[k].values[val]) return false;
    const was = this.v[k]; if (was === val) return false;
    this.v[k] = val; this.hist.push({ key: k, value: val, was, by, why, day: this.U.day(), t: this.U.now() }); if (this.hist.length > 60) this.hist.shift();
    this.apply();
    this.U.ctx.bus.emit('town:policy', { key: k, value: val, was, by, text: this.describe(k, val) });
    return true;
  }
  // write every policy's effect into the owning tables (idempotent: base values first, then the changes)
  apply() {
    this.snapshot(); const E = this.U.ctx.econ, B = this.base; if (!E?.shops || !B) return;
    for (const [id, b] of Object.entries(B.shops)) { const d = E.shops[id]; if (!d) continue; if (b.open) d.open = [...b.open]; d.shut = [...b.shut]; d.rates = b.rates; }
    for (const [id, b] of Object.entries(B.svc)) { const d = E.serviceHours?.[id]; if (!d) continue; d.open = [...b.open]; d.shut = [...b.shut]; }
    const shop = (id) => E.shops[id];
    if (this.v.market === 'sunday' && shop('market')) shop('market').shut = shop('market').shut.filter((x) => x !== 6);
    if (this.v.market === 'fewer' && shop('market')) shop('market').shut = [...new Set([...shop('market').shut, 0])];
    const lib = E.serviceHours?.library;
    if (lib && this.v.library === 'extended') lib.open = [lib.open[0], 19];
    if (lib && this.v.library === 'reduced') { lib.open = [10, 16]; lib.shut = [...new Set([...lib.shut, 0, 2])]; }
    if (this.v.sunday === 'open') for (const id of SUNDAY_SHOPS) if (shop(id)) shop(id).shut = shop(id).shut.filter((x) => x !== 6);
    const mult = this.v.rates === 'cut' ? 0.6 : this.v.rates === 'raise' ? 1.4 : 1;
    if (mult !== 1) for (const [id, d] of Object.entries(E.shops)) if (d.rates) d.rates = Math.round(B.shops[id].rates * mult * 100) / 100;
    if (this.v.charity === 'relief') for (const id of CHARITY) if (shop(id)) shop(id).rates = 0;
    this._hours = null;
  }
  // the hours npc/schedule.js should plan with for a place whose hours a policy changed (null = unchanged)
  hoursFor(id) {
    if (!this._hours) {
      const m = {}, E = this.U.ctx.econ;
      if (E?.shops && this.base) {
        if (this.v.market !== 'normal' && E.shops.market) m.market = E.shops.market;
        if (this.v.library !== 'normal' && E.serviceHours?.library) m.library = E.serviceHours.library;
        if (this.v.sunday !== 'normal') for (const s of SUNDAY_SHOPS) if (E.shops[s]) m[s] = E.shops[s];
      }
      this._hours = m;
    }
    const d = this._hours[id]; return d ? { open: d.open, shut: d.shut || [] } : null;
  }
  // The first actual agency turn buys the day, even if the policy is
  // reversed later. The old midnight flag did not survive a save.
  busRan() {
    const U=this.U,day=U.day();
    if(this.v.bus!=='more')return false;
    if(this.busPaidDay===day)return true;
    if(U.balance('council')<45 || U.pay('council','outside',45,'council: agency bus driver')!==45)return false;
    this.busPaidDay=day;
    return true;
  }
  // daily costs and grants (midnight): the council's real account pays
  daily() {
    const U = this.U;
    if (this.v.charity === 'relief' && U.wd() === 0) for (const id of CHARITY) U.pay('council', id, 70, 'council: charity grant');
    if (this.v.library === 'extended') U.pay('council', 'outside', 12, 'council: library late opening');
  }
  serialize() { return { v: this.v, hist: this.hist, busPaidDay:this.busPaidDay }; }
  load(d) { this.busPaidDay=d?.busPaidDay; if (!d) return; this.v = { ...DEFAULTS, ...(d.v || {}) }; this.hist = d.hist || []; this.apply(); }
}
