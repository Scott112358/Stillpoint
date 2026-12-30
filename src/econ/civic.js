import { publicRent, shelter } from './tenure.js';
import { BILLS, WAGES, OWNERS } from './catalog.js';

const round=x=>Math.round(x*100)/100;
const policy=(E,k)=>E.ctx?.town?.policy?.get(k);
export const floorRate=(E,rate)=>rate>0&&policy(E,'pay')==='floor'?Math.max(rate,12.50):rate;

// The order applies when a shift is paid. Existing wage claims remain
// denominated in the original pence. Low rates cannot be cut below £12.50.
export function workplacePay(E,job,rise=0,order=policy(E,'publicPay')){
  const [base,id]=WAGES[job]||[];
  if(!base)return 0;
  const normal=round(base*(1+rise/100));
  if(id!=='council')return normal;
  if(order==='raise')return round(normal+base*.05);
  if(order==='cut')return Math.min(normal,Math.max(12.50,round(normal-base*.05)));
  return normal;
}

// A week's essentials prices feed into rent. A rent cap cuts the base
// bill by a tenth and prevents a further rise. Occupiers pay upkeep only.
export function rents(E,id,adults){
  const s=E.market?.living.state,area=E.ctx?.town?.districts?.forHome?.(id);
  const base=BILLS.rentBase+BILLS.rentPerAdult*adults;
  const prices=s?.prices?.slice(-7)||[];
  const index=prices.length?prices.reduce((a,p)=>a+p.index,0)/prices.length:100;
  const factor=area?.rentFactor??1;
  const market=round(base*factor*(1+Math.max(0,Math.min(.12,(index-100)/100))));
  const standard=policy(E,'rent')==='cap'?Math.min(market,round(base*.9)):market;
  // The bank discounts the payable bill, including when a cap is in force.
  const discount=(area?.bankRentFactor??factor)/factor;
  // Remove binary noise in the ratio before rounding a half-penny bill.
  const bank=Math.round(Number((standard*100*discount).toFixed(8)))/100;
  return {base,market,bank:publicRent(E,id,bank),private:standard};
}

export function housing(E,h) {
  if(shelter(E,h.id))return {rent:0,councilTax:0,market:0,base:0,owned:false,standard:0};
  const owner=E.market?.living.landlord(h),owned=owner?.home===h.id;
  const {market,base,bank,private:standard}=rents(E,h.id,h.adults);
  const rent=owned?round(base*.65):owner?standard:bank;
  const councilTax=round(BILLS.councilTax-(policy(E,'tax')==='cut'?1:0));
  return {rent,councilTax,market,base,owned,standard};
}

// Collect only from money that reached a landlord. No charge to a tenant
// for a landlord's levy, no payment on an empty home or an unpaid bill.
export function localRent(E,h,landlord,received) {
  const deed=E.market.living.state.homes[h.id];
  const levy=policy(E,'tax')==='levy'?E.ledger.pay(landlord.id,'council',received*.2,'rental levy'):0;
  deed.received=round((deed.received||0)+received-levy);
  if(levy) {
    deed.levy=round((deed.levy||0)+levy);
    E.emit('econ:impact',{ids:[landlord.id],pid:'tax:levy',amount:-levy});
  }
  if(received>0&&policy(E,'rent')==='cap'){
    const {market,rent}=housing(E,h);
    E.emit('econ:impact',{ids:[landlord.id],pid:'rent:cap',amount:-round(received*(market/rent-1))});
  }
}

export function householdImpact(E,h) {
  if(shelter(E,h.id))return;
  const {rent,market,councilTax,owned,standard}=housing(E,h);
  const ids=h.members.filter(id=>E.npc(id)?.age>=18);
  if(!owned&&market>standard)E.emit('econ:impact',{ids,pid:'rent:cap',amount:round(market-standard)});
  if(!owned&&standard>rent)E.emit('econ:impact',{ids,pid:'affordable',home:h.id,amount:round(standard-rent)});
  if(councilTax<BILLS.councilTax)E.emit('econ:impact',{ids,pid:'tax:cut',amount:round(BILLS.councilTax-councilTax)});
}

// A person's own circumstances. Never give an agent access to other
// households' bank balances or to colleagues' private ballot papers.
export function civicFacts(E,n) {
  const h=E.households.of(n.id),living=E.market.living;
  const job=WAGES[n.jobKey],employer=job?.[1],terms=living.state.terms[employer];
  const homes=Object.entries(living.state.homes).filter(([id,d])=>d.owner===n.id&&id!==n.home);
  const shop=Object.keys(E.trade.firms).find(k=>E.trade.firms[k].owner===n.id)||OWNERS[n.jobKey];
  const bill=h&&E.households.bill(h),home=h&&housing(E,h);
  const cash=h?.members.reduce((sum,id)=>sum+E.ledger.balance(id),0)??E.ledger.balance(n.id);
  const basePay=workplacePay(E,n.jobKey,terms?.rise);
  const rate=living.rate(n.jobKey);
  const index=living.state.prices.at(-1)?.index||100;
  return {publicWorker:employer==='council',rent:home&&!home.owned?home.rent:0,rentRise:home&&!home.owned?round(home.market-home.base):0,
    behind:round(h?.arrears||0),days:bill?round(cash/bill.total):null,
    properties:homes.length,shop,rate,basePay,owed:E.payroll.owed.get(n.id)||0,
    gap:job?.[0]?round(index/(rate/job[0])-100):0};
}
