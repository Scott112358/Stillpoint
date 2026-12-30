import { villageName } from '../core/village-name.js';
// Payroll and institutional money: wages (LIVES calls econ.wage at shift end; a flagged fallback
// pays from the job table until it does), earnings of outside-funded organisations, business
// overheads (rates, power, owner-run staff), the fishermen's catch, and Saturday pocket money.
import { WAGES, EARNINGS, COUNCIL_GRANT, FISHER_DAY, SHOP_START, SHOPS, ORGS, INCOME_TAX, OWNERS, LIVING_COSTS } from './catalog.js';
import { workplacePay, floorRate } from './civic.js';
import { JOBS, worksToday } from '../npc/jobs.js';

export class Payroll {
  constructor(E) { this.E = E; this.owed = new Map(); this.claims = []; this.fishedToday = new Set(); this.loans = {}; }
  rate(jobKey) { return this.E.market?.living.rate(jobKey) ?? (WAGES[jobKey]?.[0] || 0); }
  payerFor(npc) { const w = WAGES[npc.jobKey]; return w ? w[1] : null; }
  // Pay `hours` of work. The employer pays from its own account; a struggling one pays what it can.
  wage(npcId, hours) {
    const E = this.E, n = E.npc(npcId); if (!n || !(hours > 0)) return 0;
    const payer = this.payerFor(n), rate = this.rate(n.jobKey);
    if (!payer || !rate) return 0;
    const due = +(rate * hours).toFixed(2);
    const paid = E.ledger.pay(payer, npcId, due, 'wages', { partial: true });
    if (paid < due) {
      const short = Math.round((due-paid)*100);
      let claim=this.claims.find(c=>c.id===npcId && c.payer===payer);
      if(!claim)this.claims.push(claim={id:npcId,payer,pence:0});
      claim.pence+=short;
      this.owed.set(npcId, +((this.owed.get(npcId)||0)+short/100).toFixed(2));
      const org = E.orgName(payer);
      E.ledger.note('payroll', `${org} couldn't cover ${n.name}'s wages (£${paid.toFixed(2)} of £${due.toFixed(2)})`);
      E.emit('econ:wagesShort', { npc: npcId, payer, paid, due, text: `${org} couldn't pay my full wages today` });
    }
    if (paid > 0) this.deductions(npcId,paid);
    // Compare the same shift with the normal agreement and the same
    // statutory floor. Partial payments do not count unpaid supplements.
    const order=payer==='council'&&E.ctx?.town?.policy?.get('publicPay');
    if(order==='raise'||order==='cut'){
      const rise=E.market?.living.state?.terms?.council?.rise;
      const normal=floorRate(E,workplacePay(E,n.jobKey,rise,'normal'));
      const normalDue=+(normal*hours).toFixed(2);
      const amount=+(paid-Math.min(normalDue,paid+E.ledger.balance(payer))).toFixed(2);
      if(amount)E.emit('econ:impact',{ids:[npcId],pid:'publicPay:'+order,amount});
    }
    const agreed=E.market?.living.agreed(n.jobKey)??rate;
    const premium=+(paid-agreed*hours).toFixed(2);
    if(premium>0&&rate>agreed)E.emit('econ:impact',{ids:[npcId],pid:'pay:floor',amount:premium});
    E.emit('econ:payday', { npc: npcId, amount: paid, net: +(paid * (1 - INCOME_TAX)).toFixed(2), payer, hours, due });
    E.stats.wages += paid;
    return paid;
  }
  deductions(id,paid) {
    this.E.ledger.pay(id,'outside',paid*INCOME_TAX,'income tax');
    this.E.ledger.pay(id,'outside',paid*(1-INCOME_TAX)*LIVING_COSTS,'living costs',{partial:true});
  }
  // Keep a trading float and split spare cash proportionally. The debt
  // belongs to the original employer, even if the worker has since left.
  settle(only=null,float=400) {
    const E=this.E, L=E.ledger, total=new Map();
    for(const c of this.claims)total.set(c.payer,(total.get(c.payer)||0)+c.pence);
    for(const c of this.claims){
      if(only&&c.payer!==only)continue;
      const outstanding=total.get(c.payer), available=Math.max(0,L.bal(c.payer)-float*100);
      total.set(c.payer,outstanding-c.pence);
      const share=Math.min(c.pence,Math.round(available*c.pence/outstanding));
      if(!share)continue;
      const paid=L.pay(c.payer,c.id,share/100,'back pay');
      if(!paid)continue;
      c.pence-=Math.round(paid*100);
      const left=+((this.owed.get(c.id)||0)-paid).toFixed(2);
      if(left>0)this.owed.set(c.id,left);else this.owed.delete(c.id);
      this.deductions(c.id,paid); E.stats.wages+=paid;
      E.emit('econ:backpay',{npc:c.id,payer:c.payer,amount:paid,remaining:Math.max(0,left)});
    }
    this.claims=this.claims.filter(c=>c.pence>0);
  }
  inherit(id,heir) {
    if(!this.owed.has(id))return;
    for(const c of this.claims)if(c.id===id)c.id=heir;
    this.owed.set(heir,+((this.owed.get(heir)||0)+this.owed.get(id)).toFixed(2));
    this.owed.delete(id);
  }
  // Fallback payroll: from the job table, at the end of each shift. Off once LIVES is real.
  endOfShifts(hour, wd, sim, rng) {
    const E = this.E;
    for (const n of E.npcList()) {
      const j = JOBS[n.jobKey]; if (!j?.shift || !WAGES[n.jobKey]) continue;
      const end = Math.floor(j.shift[1]) % 24; if (end !== hour) continue;
      // a night shift ending in the morning started yesterday
      const startWd = j.shift[1] >= 24 ? (wd + 6) % 7 : wd;
      if (!worksToday(j, startWd)) continue;
      if (sim ? rng() < 0.06 : n.dayOff) continue;
      if (n.jobKey === 'fisher') { this.fishedToday.add(n.id); E.ledger.pay('outside', n.id, FISHER_DAY, 'catch sold elsewhere'); continue; }
      this.wage(n.id, j.shift[1] - j.shift[0]);
    }
  }
  // The market buys the morning catch from whichever fishermen went out (paid before they're back: tab settled at delivery).
  payFishers(shopId, amount) {
    const E = this.E;
    const fishers = E.npcList().filter((n) => n.jobKey === 'fisher');
    if (!fishers.length) return E.ledger.pay(shopId, 'outside', amount, 'wholesale');
    let paid = 0; const each = amount / fishers.length;
    for (const f of fishers) paid += E.ledger.pay(shopId, f.id, each, 'fish from the boats');
    return paid;
  }
  // Organisations funded from outside bill for their staff's hours.
  earnings(hour, wd) {
    const E = this.E; const on = { office: 0, bank: 0, hospital: 0 };
    for (const n of E.npcList()) {
      const j = JOBS[n.jobKey]; if (!j?.shift) continue;
      const pl = j.place; if (!(pl in EARNINGS)) continue;
      let h = hour; if (j.shift[1] > 24 && h < j.shift[1] - 24) h += 24;
      const startWd = h >= 24 ? (wd + 6) % 7 : wd;
      if (h >= j.shift[0] && h < j.shift[1] && worksToday(j, startWd)) on[pl]++;
    }
    for (const [org, k] of Object.entries(on)) if (k) E.ledger.pay('outside', org, EARNINGS[org] * k, org === 'hospital' ? 'NHS funding' : 'client fees');
  }
  daily(day) {
    const E = this.E;
    this.surplus();
    E.ledger.pay('outside', 'council', this.grant || COUNCIL_GRANT, 'government grant');
    // overheads: business rates to the council, power to the co-op, wages of owner-run shops' staff (agency)
    const over = (id, def) => {
      if (def.rates) E.ledger.pay(id, 'council', def.rates, 'business rates', { partial: true });
      if (def.power) E.ledger.pay(id, 'power', def.power * E.powerTariff * (E.shockActive('coldSnap') ? 1.3 : 1), 'bills: power', { partial: true });
      if (def.staffCost) E.ledger.pay(id, 'outside', def.staffCost, 'agency staff', { partial: true });
    };
    for (const [id, def] of Object.entries(SHOPS)) if(!E.trade?.closed(id))over(id, def);
    for (const [id, def] of Object.entries(ORGS)) if (def.power) over(id, def);
    // the co-op buys the grid power it sold yesterday
    const sold = (E.ledger.flows.get('bills: power') || 0) / 100;
    const bought = Math.min(E.ledger.bal('power') / 100, sold * 0.82);
    if (bought > 0) E.ledger.pay('power', 'outside', bought, 'grid power');
    this.fishedToday.clear();
    this.settle();
    for (const id of Object.keys(SHOPS)) if(!E.trade?.closed(id))this.rescue(id, day);
  }
  // As reserves run low, well-capitalised institutions spend some of
  // their surplus on external services. Keep opening capital and working
  // cash intact. Never debit a resident, a borrower or an unpaid payroll.
  surplus() {
    const E=this.E,L=E.ledger;
    const target=Math.floor(L.grand*.30);
    if(L.outside>=target)return;
    for(const a of L.acc.values()){
      if(!['business','org'].includes(a.kind)||this.loans[a.id]||E.trade?.closed(a.id)||
         this.claims.some(c=>c.payer===a.id))continue;
      const floor=((ORGS[a.id]?.start||SHOP_START[a.id]||2000)+2000)*100;
      const p=Math.min(target-L.outside,Math.floor((a.p-floor)*.02));
      if(p>0)L.pay(a.id,'outside',p/100,'external services');
    }
  }
  // A business running dry: the owner puts their own savings in, or the bank lends. Loans are repaid from takings.
  rescue(id, day) {
    const E = this.E, L = E.ledger, bal = L.bal(id) / 100, title = E.orgName(id);
    const loan = this.loans[id] || 0;
    if (loan > 0 && bal > 400) { const r = L.pay(id, 'bank', Math.min(loan, bal-400, 15 + loan * 0.04), 'loan repayment'); this.loans[id] = +(loan - r).toFixed(2); if (this.loans[id] <= 0) { delete this.loans[id]; L.note('business', `${title} paid off its bank loan`); } }
    if (bal >= 150) return;
    const owner = E.trade?.owner(id) || E.npcList().find((n) => OWNERS[n.jobKey] === id);
    const ob = owner ? L.bal(owner.id) / 100 : 0;
    if (owner && owner.age>=18 && ob > 600 && !E.households.of(owner.id)?.arrears) {
      const amt = Math.min(600, Math.round(ob * 0.5));
      L.pay(owner.id, id, amt, 'owner top-up');
      L.note('business', `${owner.name} put £${amt} of their own savings into ${title}`);
      E.emit('econ:struggling', { placeId: id, how: 'owner', npc: owner.id, amount: amt, day, text: `had to put £${amt} of my own savings into ${title} to keep it going` });
    } else if (loan < 2500 && L.bal('bank') > 100000) {
      const amount=L.pay('bank',id,Math.min(700,2500-loan),'bank loan');
      if(!amount)return;
      this.loans[id]=+(loan+amount).toFixed(2);
      L.note('business', `${villageName()} Savings Bank lent ${title} £${amount.toFixed(2)} (owes £${this.loans[id].toFixed(0)})`);
      E.emit('econ:struggling', { placeId: id, how: 'loan', amount, owes: this.loans[id], day, text: `${title} had to borrow from the bank to stay open` });
    } else {
      L.note('business', `${title} is out of money: staff wages and deliveries will be short`);
      E.emit('econ:struggling', { placeId: id, how: 'none', day, text: `${title} is in real trouble` });
    }
  }
  pocketMoney(h) {
    const E = this.E; const kids = h.members.map((id) => E.npc(id)).filter((n) => n && n.age < 18);
    if (!kids.length) return;
    const parent = h.members.find((id) => { const n = E.npc(id); return n && n.age >= 18; }); if (!parent) return;
    for (const k of kids) E.ledger.pay(parent, k.id, k.age < 12 ? 3 : 7, 'pocket money');
  }
  serialize() { return { owed: [...this.owed.entries()], claims:this.claims.map(c=>({...c})), loans: this.loans }; }
  load(d) {
    this.owed = new Map(Array.isArray(d) ? d : d?.owed || []); this.loans = d?.loans || {};
    // Older saves have totals only. Preserve them without billing an unrelated employer.
    this.claims=(d?.claims||[]).map(c=>({...c}));
  }
}
