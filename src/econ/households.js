// Households: pantries (food, drink, health supplies, medicine), shopping lists, daily bills,
// the family car's fuel tank, and the fallbacks LIVES will take over (meals, sickness).
import { protectedHome, shelter } from './tenure.js';
import { householdImpact, housing, localRent } from './civic.js';
import { BILLS, CHILD_BENEFIT, STIPENDS } from './catalog.js';

const isAdult = (n) => n.age >= 18;
export class Households {
  constructor(E) {
    this.E = E; this.map = new Map(); this.byNpc = new Map();
  }
  build(npcs, rng) {
    for (const n of npcs) {
      if (n.role !== 'townsfolk' || !n.home) continue;
      let h = this.map.get(n.home);
      if (!h) {
        h = { id: n.home, members: [], car: false, tank: 0, pantry: { food: 0, drink: 0, health: 0, medicine: 0 }, arrears: 0, sick: {}, wear: {}, soldOut: {}, errandDay: -1, covered: null, wentWithout: 0, lastShop: 0 };
        this.map.set(n.home, h);
      }
      h.members.push(n.id); this.byNpc.set(n.id, h);
    }
    for (const h of this.map.values()) {
      const ad = h.members.map((id) => this.E.npc(id)).filter((n) => n && isAdult(n));
      const earners = ad.filter((n) => this.E.earns(n)).length;
      h.adults = ad.length; h.kids = h.members.length - ad.length;
      h.car = ad.length > 0 && rng() < (earners ? 0.62 : 0.3);
      h.tank = h.car ? 12 + rng() * 30 : 0;
      const t = this.target(h);
      for (const k of Object.keys(t)) h.pantry[k] = Math.round(t[k] * (0.35 + rng() * 0.6));
      for (const id of h.members) h.wear[id] = rng() * 1.12; // (shops round: a few start the week needing something new)
    }
  }
  join(n) {
    if (!n.home || this.byNpc.has(n.id)) return;
    let h = this.map.get(n.home);
    if (!h) { h = { id: n.home, members: [], adults: 0, kids: 0, car: false, tank: 0, pantry: { food: 4, drink: 4, health: 2, medicine: 1 }, arrears: 0, sick: {}, wear: {}, soldOut: {}, errandDay: -1, covered: null, wentWithout: 0, lastShop: 0 }; this.map.set(n.home, h); }
    h.members.push(n.id); if (n.age >= 18) h.adults++; else h.kids++; this.byNpc.set(n.id, h);
  }
  get(id) { return this.map.get(id) || null; }
  of(npcId) { return this.byNpc.get(npcId) || null; }
  target(h) { const m = h.members.length; return { food: m * 6, drink: m * 6, health: Math.max(2, m * 2), medicine: this.sickCount(h) ? 4 : 1 }; }
  sickCount(h) {
    const L = this.E.livesReal() ? this.E.ctx.lives : null;
    if (L?.health) { let n = 0; for (const id of h.members) { const hs = L.health(id); if (hs && hs.score < 0.5) n++; } return n; }
    let n = 0; for (const id of h.members) if ((h.sick[id] || 0) >= this.E.clock.day) n++; return n;
  }
  // What the household needs to buy, most urgent first. [{cat, qty, urgent}]
  shoppingList(id) {
    const h = typeof id === 'object' ? id : this.get(id); if (!h) return [];
    const t = this.target(h), p = h.pantry, m = h.members.length, out = [];
    if (p.food < m * 3) out.push({ cat: 'food', qty: Math.ceil(t.food - p.food), urgent: p.food < m * 1.5 });
    if (p.drink < m * 3) out.push({ cat: 'drink', qty: Math.ceil(t.drink - p.drink), urgent: p.drink < m * 1.5 });
    const sick = this.sickCount(h);
    if (sick && p.medicine < sick * 2) out.push({ cat: 'medicine', qty: Math.ceil(sick * 3 - p.medicine), urgent: true });
    if (p.health < Math.max(1, m * 0.6)) out.push({ cat: 'health', qty: Math.ceil(t.health - p.health), urgent: false });
    const wid = Object.keys(h.want || {}).find((id) => h.want[id]) || h.members.find((pid) => (h.wear[pid] || 0) >= 1); // clothes: econ/clothes-npc.js wants()
    if (wid) out.push({ cat: 'clothing', qty: 1, urgent: false, for: wid, sub: h.want?.[wid] || null });
    if (h.car && h.tank < 10) out.push({ cat: 'fuel', qty: Math.round(40 - h.tank), urgent: h.tank < 4 });
    out.sort((a, b) => (b.urgent ? 1 : 0) - (a.urgent ? 1 : 0));
    return out;
  }
  stockUp(h, goodsPantry, qty) { for (const [k, v] of Object.entries(goodsPantry)) h.pantry[k] = (h.pantry[k] || 0) + v * qty; }
  // The adult who pays household bills: whoever has the most.
  payer(h) {
    let best = null, bp = -1;
    for (const id of h.members) { const n = this.E.npc(id); if (!n || !isAdult(n)) continue; const b = this.E.ledger.bal(id); if (b > bp) { bp = b; best = id; } }
    return best || h.members[0];
  }
  bill(h) {
    const m = h.members.length; const cold = this.E.shockActive('coldSnap') ? 1.45 : 1;
    const power = shelter(this.E,h.id)?0:(BILLS.powerBase + BILLS.powerPer * m) * cold * this.E.powerTariff * (this.E.ctx?.town?.land?.powerFactor?.() ?? 1) *
      (this.E.ventures?.services?.powerFactor(h.id) ?? 1);
    const {rent,councilTax}=housing(this.E,h);
    const q=this.E.market?.living?.mortgages?.quote(h.id);
    const mortgage=q?.owned?q.daily:0;
    return { power: +power.toFixed(2), councilTax, rent, mortgage, total: +(power + councilTax + rent + mortgage).toFixed(2), arrears: +h.arrears.toFixed(2) };
  }
  // Charge one day of bills. Adults chip in; whatever can't be paid becomes arrears.
  charge(h) {
    const E = this.E, L = E.ledger, b = this.bill(h);
    const adults = h.members.filter((id) => { const n = E.npc(id); return n && isAdult(n); }).sort((a, c) => L.bal(c) - L.bal(a));
    // Old saves recorded arrears as a single claim on the outside reserve.
    // Track new shortfalls by creditor so a late bill reaches its payee.
    const prior = Math.round(h.arrears * 100);
    const claims = new Map(h.debts || []);
    if (!claims.size && prior) claims.set('outside', prior);
    const pay = (to, amt, reason) => {
      let pence = Math.round(amt * 100);
      for (const id of adults) {
        if (pence <= 0) break;
        pence -= Math.round(L.pay(id, to, pence / 100, reason, { partial: true }) * 100);
      }
      if (pence && reason !== 'bills: arrears') claims.set(to, (claims.get(to) || 0) + pence);
      return pence / 100;
    };
    let owed = 0;
    owed += pay('power', b.power, 'bills: power');
    owed += pay('council', b.councilTax, 'bills: council tax');
    const landlord=E.market?.living.landlord(h);
    const previousRent=landlord&&claims.get(landlord.id);
    if(protectedHome(E,h.id)){
      owed+=pay('council',b.rent,'bills: council rent');
    }else if(landlord&&landlord.home!==h.id){
      const share=+(b.rent*.35).toFixed(2);
      owed += pay('outside', b.rent-share, 'bills: rent');
      const left=pay(landlord.id,share,'bills: local rent');
      localRent(E,h,landlord,+(share-left).toFixed(2));
      owed+=left;
    }else if(!landlord&&E.market?.living?.mortgages&&L.hasAccount('bank')){
      const share=+(b.rent*.35).toFixed(2);
      owed+=pay('outside',b.rent-share,'bills: upkeep');
      owed+=pay('bank',share,'bills: bank rent');
    }else owed+=pay('outside',b.rent,landlord?'bills: upkeep':'bills: rent');
    householdImpact(E,h);
    // pay off arrears when there's money again
    const unpaid = Math.round(owed * 100);
    if (prior > 0 && !unpaid) {
      let budget = 2000;
      for (const [id, debt] of claims) {
        const to = L.hasAccount(id) ? id : 'outside';
        const instalment = Math.min(debt, budget);
        const left = pay(to, instalment / 100, 'bills: arrears');
        const paid = instalment - Math.round(left * 100);
        if (paid && landlord?.id === to) localRent(E, h, landlord, paid / 100);
        if (paid === debt) claims.delete(id);
        else claims.set(id, debt - paid);
        budget -= paid;
        if (left || !budget) break;
      }
    }
    h.debts = [...claims];
    h.arrears = h.debts.reduce((sum, [,p]) => sum + p, 0) / 100;
    // Tell the two parties only when the private landlord's claim changes
    // between clear and overdue. Other unpaid bills are unrelated.
    if(landlord&&landlord.home!==h.id&&!protectedHome(E,h.id)){
      const outstanding=claims.get(landlord.id)||0;
      if(!!previousRent!==!!outstanding)E.ctx?.bus?.emit('housing:rent',{owner:landlord.id,adults,overdue:!!outstanding});
    }
    if (unpaid > 0) {
      const wasClear = prior === 0;
      if (wasClear) {
        const who = E.npc(adults[0] || h.members[0]);
        E.ledger.note('arrears', `The ${who?.persona?.surname || who?.name || h.id} household fell behind on bills (£${owed.toFixed(2)} short)`);
        E.emit('econ:arrears', { householdId: h.id, members: h.members, owed: +owed.toFixed(2), text: `couldn't pay all the bills this week` });
      }
      E.stats.arrears++;
    }
  }
  // Daily money from beyond the town: pensions, benefits, student loans, child benefit, housing support.
  stipends(h) {
    const E = this.E; let earners = 0;
    for (const id of h.members) { const n = E.npc(id); if (n && isAdult(n) && E.earns(n)) earners++; }
    for (const id of h.members) {
      const n = E.npc(id); if (!n) continue; const k = n.jobKey;
      if(k==='retired'&&E.pensions)continue;
      let amt = STIPENDS[k] || 0;
      if ((k === 'parent' || k === 'jobless') && earners) amt = k === 'jobless' ? STIPENDS.jobless : 0;
      if (k === 'parent' && !earners) amt = 14;
      if (amt) E.ledger.pay('outside', id, amt, k === 'retired' ? 'pension' : k === 'student' ? 'student loan' : 'benefits');
    }
    const first = h.members.find((id) => { const n = E.npc(id); return n && isAdult(n); });
    const children=h.kids+(E.ctx?.generations?.s?.young.filter(b=>b.home===h.id).length||0);
    if (first && children) E.ledger.pay('outside', first, CHILD_BENEFIT * children, 'child benefit');
    if (first && !earners && h.adults) E.ledger.pay('outside', first, 11, 'housing support');
  }
  // ── fallbacks (LIVES takes these over) ──────────────────
  // A meal at home: each eating member uses a portion of food and a drink. Empty cupboard = hungry.
  meal(h, which, eaters) {
    const E = this.E; if (h.covered === `${E.clock.day}:${which}`) return;
    for (const id of eaters) {
      const food = h.pantry.food >= 1, drink = h.pantry.drink >= 1;
      if (food) h.pantry.food -= 1; if (drink) h.pantry.drink -= 1;
      if (!food || !drink) {
        const n = E.npc(id); h.wentWithout++; E.stats.wentWithout++;
        if (n?.needs) n.needs.hunger = Math.min(1, n.needs.hunger + (food ? 0.06 : 0.22));
        if (h.wentWithout === 1 || h.wentWithout % 6 === 0) E.ledger.note('hungry', `${n?.name || id} went without ${food ? 'a drink' : which} - the cupboard at ${E.homeName(h.id)} is bare`);
        E.emit('econ:wentWithout', { npc: id, householdId: h.id, meal: which, missing: food ? 'drink' : 'food', text: `There was nothing in for ${which}.` });
      }
    }
  }
  wearAndTear(h, rng) {
    for (const id of h.members) h.wear[id] = (h.wear[id] || 0) + 0.025 + rng() * 0.02 + (this.E.shockActive('coldSnap') ? 0.03 : 0);
    const m = h.members.length; h.pantry.health = Math.max(0, h.pantry.health - m * 0.18);
    // Wellbeing debits a dose when a sick resident actually takes it.
    if (!this.E.ctx?.wellbeing || this.E.simulating)
      h.pantry.medicine = Math.max(0, h.pantry.medicine - this.sickCount(h));
  }
  sickRoll(h, rng) {
    if (this.E.livesReal()) return;
    const flu = this.E.shockActive('flu') ? 4 : 1;
    for (const id of h.members) if (!((h.sick[id] || 0) >= this.E.clock.day) && rng() < 0.006 * flu) {
      h.sick[id] = this.E.clock.day + 1 + Math.floor(rng() * 3);
      const n = this.E.npc(id); this.E.ledger.note('sick', `${n?.name || id} is under the weather (needs medicine)`);
    }
  }
  // Fuel: commuting and weekend trips.
  drive(h, weekend, rng) {
    if (!h.car) return;
    let use = weekend ? (rng() < 0.5 ? 6 : 1) : 0;
    if (!weekend) for (const id of h.members) { const n = this.E.npc(id); if (n && isAdult(n) && this.E.earns(n)) use += 2.2; }
    h.tank = Math.max(0, h.tank - use);
  }
  serialize() { return [...this.map.values()].map((h) => ({ id: h.id, car: h.car, tank: +h.tank.toFixed(1), p: h.pantry, a: +h.arrears.toFixed(2), debts: structuredClone(h.debts || []), s: h.sick, w: h.wear, ww: h.wentWithout, wt: h.want || {}, bg: h.bag || [], lb: h.lastBig ?? null })); }
  load(list) { for (const d of list || []) { const h = this.map.get(d.id); if (!h) continue; Object.assign(h, { car: d.car, tank: d.tank, pantry: d.p, arrears: d.a, debts: structuredClone(d.debts || []), sick: d.s || {}, wear: d.w || {}, wentWithout: d.ww || 0, want: d.wt || {}, bag: d.bg || [], lastBig: d.lb ?? undefined }); } }
}
