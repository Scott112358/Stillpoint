import { hashString } from '../core/rng.js';
import { decide } from './decisions.js';
import { housing } from './civic.js';

const money=x=>Math.round(x*100)/100;
const roll=(n,day)=>hashString(n.id+'|'+n.rngSeed+'|housing|'+day)%100/100;

// One household per review. A mortgage belongs to a single willing adult.
// The bank will not spend a partner's savings or make them a joint debtor.
export function reviewMortgages(M){
  const E=M.E,s=M.state,day=E.clock.day;
  if(day<(s.nextMortgage||0))return;
  s.nextMortgage=day+3;
  const options=[];
  for(const h of E.households.map.values()){
    if(!h.adults||M.busy(h.id))continue;
    const q=M.quote(h.id),vendor=q.owner;
    // A sitting tenant may bid for an unmortgaged rental. The landlord
    // receives a separate offer and can refuse without losing the tenancy.
    const buy=vendor==='bank'||!q.owned;
    if(vendor!=='bank'&&buy&&!M.canOffer(h.id,q))continue;
    const n=buy?h.members.map(id=>E.npc(id)).filter(x=>M.eligible(h.id,x,q,vendor))
      .sort((a,b)=>E.ledger.bal(b.id)-E.ledger.bal(a.id))[0]:E.npc(q.owner);
    if(!n||n.life?.dead||n.age<18||n.home!==h.id||n.life?.hospital||n.life?.collapsed)continue;
    const cash=E.ledger.balance(n.id),bill=E.households.bill(h);
    const short=cash<bill.total*6||h.arrears>0;
    const release=money(Math.min(q.release,300));
    if(!buy&&!q.canSell&&release<25)continue;
    if(!buy&&!short&&!q.overdue&&release<25)continue;
    // A first missed payment is a new decision, even straight after purchase.
    // A fresh refusal still stands for three days while the loan is behind.
    if(s.propertyHistory?.some(e=>e.id===h.id&&(q.overdue?
      e.kind==='wait'&&day-e.day<3:day-e.day<14)))continue;
    options.push({h,n,q,buy,cash,bill,short,release,priority:q.overdue?2:!buy&&short?1:0});
  }
  const chance=o=>roll(o.n,day)*(o.buy&&o.q.owner!=='bank' ? .35 : 1)*(E.ctx.generations?.moves?.saving?.(o.n.id) ? .5 : 1);
  const item=options.sort((a,b)=>b.priority-a.priority||chance(a)-chance(b))[0];
  if(!item)return;
  const {h,n,q,buy,cash,bill,short,release}=item;
  const members=h.members.slice(),job=n.jobKey;
  const {base}=housing(E,h),areas=E.ctx.town?.districts;
  const preference=areas?.preference?.(n,h.id)??0;
  const choices={wait:buy?'Continue renting':'Keep my current terms'};
  const details={home:E.homeName(h.id),neighbourhood:areas?.describe?.(h.id),preference,price:q.price,dailyBills:bill.total,expectedDailyIncome:money(M.income(n)),
    dailyInterestPercent:.05,termDays:182,bankTakesBackAfterDaysBehind:14};
  let fallback='wait',reason='savings';
  if(buy){
    Object.assign(details,{dailyRent:bill.rent,deposit:q.deposit,firstDailyInstalment:q.instalment,
      dailyUpkeep:money(.65*base),remainingSavings:money(cash-q.deposit)});
    choices.buy='Pay the deposit and take a mortgage in my own name';
    const saving=bill.rent-details.dailyUpkeep-q.instalment;
    const local=areas?.forHome?.(h.id)?preference*.22+Math.max(-.2,Math.min(.2,saving*.03)):0;
    if(roll(n,day)<(n.traits?.includes('careful') ? .38:.62)+local){fallback='buy';reason='security';}
  }else{
    Object.assign(details,{debt:q.debt,overdue:q.overdue,dailyPayment:q.daily,equity:q.equity});
    if(q.canSell){
      choices.sell='Sell to the bank, clear the debt and stay as a tenant';
      details.dailyRentAfterSale=M.rents(h.id,h.adults).bank;
    }
    if(release>=25&&M.canRelease(h.id,n.id,release)){
      details.newDebt=money(q.debt+release);
      details.firstDailyPayment=M.newPayment(details.newDebt);
      choices.release='Borrow £'+release.toFixed(2)+' from the bank against my home on a fresh term';
    }
    if(short||q.overdue){
      if(choices.release&&roll(n,day)<.6)fallback='release';
      else if(choices.sell&&(q.overdue||cash<bill.total)&&roll(n,day)<.8)fallback='sell';
      reason='bills';
    }
  }
  if(Object.keys(choices).length===1)return;
  const direct=buy&&q.owner!=='bank';
  if(direct)details.subjectToLandlordApproval=true;
  const offer={n,question:direct?'Offer to buy the home you rent from your landlord with a bank mortgage?':
    buy?'Buy the home you rent from the bank?':'What would you like to do with your home?',
    details,options:choices,reasons:['security','risk','family','savings','bills'],fallback,reason,
    apply:(pick,via,why)=>{
      if(s!==M.state||day!==E.clock.day||E.npc(n.id)!==n||n.life?.dead||n.home!==h.id||n.jobKey!==job||
        n.life?.hospital||n.life?.collapsed||members.length!==h.members.length||members.some(id=>!h.members.includes(id))||
        E.households.get(h.id)!==h||M.busy(h.id))return;
      const live=M.quote(h.id);
      if(q.owner!==live.owner||q.price!==live.price||q.debt!==live.debt||q.overdue!==live.overdue)return;
      if(buy?E.households.bill(h).rent!==bill.rent:pick==='sell'&&M.rents(h.id,h.adults).bank!==details.dailyRentAfterSale)return;
      if(pick==='buy')M.buy(h.id,n.id,via,why);
      else if(pick==='sell')M.sell(h.id,n.id,via,why);
      else if(pick==='release')M.release(h.id,n.id,release,via,why);
      else M.record(h.id,n,'wait',n.name+(buy?' chose to carry on renting.':' kept the current terms.'),via,why);
    }};
  if(!direct)return decide(E,[offer]);
  const seller=E.npc(q.owner),deed=s.homes[h.id];
  const valid=()=>s===M.state&&day===E.clock.day&&s.homes[h.id]===deed&&deed.owner===seller.id&&
    E.npc(n.id)===n&&n.jobKey===job&&!n.life?.hospital&&!n.life?.collapsed&&E.npc(q.owner)===seller&&
    E.households.get(h.id)===h&&members.length===h.members.length&&members.every(id=>h.members.includes(id))&&
    E.households.bill(h).rent===bill.rent&&M.quote(h.id).price===q.price&&M.canOffer(h.id,M.quote(h.id))&&
    M.eligible(h.id,n,q,q.owner);
  let bid;
  const answer=offer.apply;
  offer.apply=(pick,via,why)=>{
    if(pick==='buy')bid=via;
    else answer(pick,via,why);
  };
  const consider=()=>{
    if(!bid||!valid())return;
    const accept=E.ledger.balance(seller.id)<q.price*.5||roll(seller,day)<.42;
    return decide(E,[{n:seller,question:'Sell your rental home to its sitting tenant at the offered price?',
      details:{home:E.homeName(h.id),buyer:n.name,offer:q.price,rentShareBeforeLevy:money(.35*bill.rent),receivedToDate:deed.received},
      options:{sell:'Accept the offer and transfer ownership',keep:'Keep letting the home'},
      reasons:['income','security','family','investment','cash'],fallback:accept?'sell':'keep',reason:accept?'cash':'income',
      apply:(pick,via,why)=>{
        if(!valid())return;
        const both=bid==='ai'&&via==='ai'?'ai':'local';
        if(pick==='sell')M.transferRental(h.id,n,seller,q.price,both,why);
        else M.record(h.id,seller,'refusal',seller.name+' declined '+n.name+'’s offer for '+E.homeName(h.id)+'. The tenancy continues.',via,why);
      }}]);
  };
  const vote=decide(E,[offer]);
  return vote?vote.then(consider):consider();
}
