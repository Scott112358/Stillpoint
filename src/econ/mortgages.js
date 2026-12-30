import { villageText } from '../core/village-name.js';
import { BILLS, INCOME_TAX, LIVING_COSTS, STIPENDS } from './catalog.js';
import { JOBS, worksToday } from '../npc/jobs.js';
import { reviewMortgages } from './mortgage-choices.js';
import { developmentUse, protectedHome } from './tenure.js';
import { rents } from './civic.js';

const term=182;
const pence=x=>Math.round(x*100);
const interest=p=>Math.round(p/2000); // 0.05% daily on outstanding principal
const payment=p=>Math.ceil(p/term);
const adult=n=>n?.age>=18&&!n.life?.dead&&!n.departed&&!n.despawned;
const loan=(p,day)=>({principal:p,step:payment(p),last:day,late:0,fees:0,missed:0});

// A missing private deed denotes a bank rental, including in older villages.
// All mortgage amounts on the deed are pence. Quote and ledger.pay use pounds.
export class Mortgages {
  constructor(E){this.E=E;}
  get state(){return this.E.market.living.state;}
  busy(id){
    const {ctx}=this.E;
    return id==='home'||id==='nell_home'||protectedHome(this.E,id)||!!ctx.town?.council?.planning?.(id)||
      !!ctx.generations?.moves?.busy(id);
  }
  commission(id,kind,owner){
    if(!['self','private','split'].includes(kind)||this.state.homes[id])return false;
    const E=this.E,n=E.npc(owner);
    if(!adult(n)||!E.ledger.hasAccount(owner))return false;
    this.register(id);
    this.state.homes[id]={owner,price:this.price(id),basePrice:this.basePrice(id),received:0,origin:kind};
    this.record(id,n,'title',n.name+' took ownership of '+E.homeName(id)+' on completion.','local','construction');
    return true;
  }
  review(){return reviewMortgages(this);}
  rents(id,adults=1){return rents(this.E,id,adults);}
  // Old deeds predate district prices. Preserve their original base on
  // every transfer so a local premium is never applied twice.
  basePrice(id){
    const h=this.E.households.get(id);
    return this.state.homes[id]?.basePrice||this.state.homes[id]?.price||this.state.values?.[id]||
      65*(BILLS.rentBase+BILLS.rentPerAdult*Math.max(1,h?.adults||0));
  }
  // Freeze the initial valuation when a home enters the register. A new
  // flatmate changes the bill but cannot revalue the same building.
  register(id){
    const values=this.state.values??={};
    values[id]??=this.basePrice(id);
  }
  price(id){
    const area=this.E.ctx.town?.districts?.forHome?.(id);
    return pence(this.basePrice(id)*(area?.priceFactor??1))/100;
  }
  revert(id){
    (this.state.values??={})[id]=this.basePrice(id);
    delete this.state.homes[id];
  }
  quote(id){
    const E=this.E,d=this.state.homes[id],m=d?.mortgage,price=pence(this.price(id));
    const deposit=Math.round(price*.2),principal=m?.principal||0;
    const debt=principal+(m?.fees||0),equity=Math.max(0,price-debt);
    const overdue=(m?.late||0)+(m?.fees||0),bank=E.ledger.bal('bank');
    const n=d&&E.npc(d.owner),owned=!!n&&n.home===id&&!n.life?.dead;
    const release=owned&&adult(n)&&!overdue&&!this.busy(id)?
      Math.max(0,Math.min(bank,Math.floor(price*.6)-debt)):0;
    return {price:price/100,owner:d?.owner||'bank',owned,debt:debt/100,overdue:overdue/100,
      equity:d?equity/100:0,canSell:adult(n)&&price>=debt&&bank>=equity&&E.ledger.hasAccount(n.id),
      daily:m&&adult(n)?(Math.min(m.step,principal-m.late)+interest(principal))/100:0,
      deposit:deposit/100,instalment:(payment(price-deposit)+interest(price-deposit))/100,
      release:release/100};
  }
  // Use the buyer's own expected take-home earnings after regular deductions.
  income(n){
    if(n.jobKey==='retired')return this.E.pensions?.rate(n)??STIPENDS.retired;
    const job=JOBS[n.jobKey];
    if(!job?.shift)return STIPENDS[n.jobKey]||0;
    let days=0;
    for(let i=0;i<7;i++)if(worksToday(job,i,n))days++;
    return this.E.market.living.rate(n.jobKey)*(job.shift[1]-job.shift[0])*days/7*
      (1-INCOME_TAX)*(1-LIVING_COSTS);
  }
  eligible(id,n,q=this.quote(id),vendor='bank'){
    const E=this.E,h=E.households.get(id);
    if(!adult(n)||q.owner!==vendor||n.id===vendor||h?.arrears||n.home!==id||!h?.members.includes(n.id)||
      this.busy(id)||E.payroll?.owed.get(n.id)>0||E.ledger.bal('bank')<pence(q.price-q.deposit)||
      Object.values(this.state.homes).some(d=>d.owner===n.id&&d.mortgage))return false;
    const bills=E.households.bill(h);
    const share=(bills.power+bills.councilTax+.65*(BILLS.rentBase+BILLS.rentPerAdult*h.adults))/h.adults;
    return this.income(n)>=share+q.instalment+5&&E.ledger.bal(n.id)>=pence(q.deposit+7*(share+q.instalment+5));
  }
  canOffer(id,q){
    const n=this.E.npc(q.owner);
    return q.owner!=='bank'&&!q.owned&&adult(n)&&!n.life?.hospital&&!n.life?.collapsed&&
      this.E.ledger.hasAccount(n.id)&&!this.state.homes[id]?.mortgage&&!this.busy(id);
  }
  transferRental(id,buyer,seller,price,via,why){
    const E=this.E,q=this.quote(id),L=E.ledger;
    if(price!==q.price||q.owner!==seller.id||!this.canOffer(id,q)||
      E.npc(buyer.id)!==buyer||E.npc(seller.id)!==seller||!this.eligible(id,buyer,q,seller.id))return false;
    // Both commitments were checked against cleared balances. Pay the
    // vendor directly, retaining the bank advance as the buyer's debt.
    const principal=pence(price)-pence(q.deposit);
    if(!L.pay(buyer.id,seller.id,q.deposit,'tenant deposit'))return false;
    if(!L.pay('bank',seller.id,principal/100,'tenant mortgage advance')){
      L.pay(seller.id,buyer.id,q.deposit,'return deposit');
      return false;
    }
    this.state.homes[id]={owner:buyer.id,price,basePrice:this.basePrice(id),received:0,mortgage:loan(principal,E.clock.day)};
    const text=buyer.name+' bought '+E.homeName(id)+' from '+seller.name+' for £'+price.toFixed(2)+'.';
    this.record(id,buyer,'purchase',text,via,why);
    E.market.living.state.heard[seller.id]={day:E.clock.day,text};
    E.ctx?.bus?.emit('housing:deed',{actor:seller.id,kind:'tenantSale'});
    return true;
  }
  buy(id,owner,via='local',reason='security'){
    const E=this.E,n=E.npc(owner),q=this.quote(id);
    if(!this.eligible(id,n,q))return false;
    // The bank is both seller and lender. Set off its advance against the
    // purchase price at completion. Only the deposit changes cash accounts.
    if(!E.ledger.pay(owner,'bank',q.deposit,'mortgage deposit'))return false;
    this.state.homes[id]={owner,price:q.price,basePrice:this.basePrice(id),received:0,mortgage:loan(pence(q.price-q.deposit),E.clock.day)};
    this.record(id,n,'purchase',n.name+' bought '+E.homeName(id)+' with a £'+(q.price-q.deposit).toFixed(2)+' mortgage.',via,reason);
    return true;
  }
  newPayment(debt){
    const principal=pence(debt);
    return (payment(principal)+interest(principal))/100;
  }
  canRelease(id,owner,amount){
    const E=this.E,n=E.npc(owner),q=this.quote(id),p=pence(amount);
    if(q.owner!==owner||!Number.isSafeInteger(p)||p<=0||p/100!==amount||amount>q.release||
      !E.ledger.hasAccount(owner)||!E.households.get(id)?.members.includes(owner))return false;
    return this.newPayment(q.debt+amount)<=this.income(n)*.25;
  }
  release(id,owner,amount,via='local',reason='bills'){
    if(!this.canRelease(id,owner,amount))return false;
    const E=this.E,n=E.npc(owner),principal=pence(this.quote(id).debt)+pence(amount);
    if(!E.ledger.pay('bank',owner,amount,'equity release'))return false;
    const d=this.state.homes[id];
    d.mortgage=loan(principal,E.clock.day);
    d.mortgage.collateral=pence(this.price(id));
    this.record(id,n,'release',n.name+' borrowed £'+amount.toFixed(2)+' against '+E.homeName(id)+'.',via,reason);
    return true;
  }
  sell(id,owner,via='local',reason='move'){
    const E=this.E,q=this.quote(id),n=E.npc(owner);
    const forced=reason==='default'&&via==='bank'&&this.state.homes[id]?.mortgage?.missed>=14;
    if(!forced&&E.ctx.town?.council?.planning?.(id))return false;
    if(q.owner!==owner||(!q.canSell&&!(forced&&q.debt>q.price&&adult(n))))return false;
    if(q.equity&&!E.ledger.pay('bank',owner,q.equity,'home sale after mortgage'))return false;
    this.revert(id);
    this.record(id,n,forced?'repossession':'sale',forced?
      'The bank took back '+E.homeName(id)+' after 14 days behind. '+n.name+' received £'+q.equity.toFixed(2)+' in equity.':
      n.name+' sold '+E.homeName(id)+' to the bank and received £'+q.equity.toFixed(2)+' after settlement.',via,reason);
    return true;
  }
  charge(){
    const E=this.E,day=E.clock.day;
    for(const [id,d] of Object.entries(this.state.homes)){
      const m=d.mortgage,n=E.npc(d.owner);
      // Normal deaths are handled in Livings.inherit. Older saves can
      // retain deeds for villagers who are no longer on the roster.
      if(!n||n.departed||n.despawned){
        this.revert(id);
        E.ledger.note('property',E.homeName(id)+' reverted to the bank with no surviving owner.');
        continue;
      }
      // A minor can inherit a deed. Pause the loan until adulthood without
      // collecting interest, back payments or fees from a child.
      if(!m||m.last>=day||!adult(n))continue;
      m.last=day;
      // Late principal is a subset of principal. No interest on interest.
      m.late=Math.min(m.principal,m.late+m.step);
      m.fees=Math.min((m.collateral??pence(d.price))-m.principal,m.fees+interest(m.principal));
      const paid=pence(E.ledger.pay(n.id,'bank',(m.late+m.fees)/100,'mortgage repayment',{partial:true}));
      const capital=Math.max(0,paid-m.fees);
      m.fees=Math.max(0,m.fees-paid);
      m.late-=capital;m.principal-=capital;
      m.missed=m.late||m.fees?m.missed+1:0;
      if(!m.principal){
        delete d.mortgage;
        this.record(id,n,'paid',n.name+' paid off the mortgage on '+E.homeName(id)+'.','bank','settled');
      }else if(m.missed===1){
        this.record(id,n,'late',n.name+' fell behind on the mortgage at '+E.homeName(id)+'.','bank','arrears');
      }else if(m.missed>=14)this.sell(id,n.id,'bank','default');
    }
  }
  record(id,n,kind,text,via,reason){
    const E=this.E,events=this.state.propertyHistory??=[];
    events.unshift({id,kind,text,day:E.clock.day,via,reason});
    if(events.length>24)events.pop();
    if(kind!=='wait')E.market.living.record(id,kind,text,[n],via);
    if(kind!=='wait')E.ctx?.bus?.emit('housing:deed',{actor:n.id,kind});
  }
  view(){
    const E=this.E,ids=new Set([...(E.ctx.generations?.availableHomes?.()||E.ctx.generations?.homes||[]),...E.households.map.keys(),...Object.keys(this.state.homes)]);
    const data={publicRentals:0,bankRentals:0,privateRentals:0,ownerOccupied:0,mortgaged:0,debt:0,overdue:0,homes:[],
      history:(this.state.propertyHistory||[]).slice()};
    for(const id of ids){
      if(id==='home'||id==='nell_home'||E.ctx.generations?.moves?.shelter?.(id))continue;
      const q=this.quote(id),occupied=!!E.households.get(id)?.members.length;
      const purpose=developmentUse(E,id),civic=protectedHome(E,id);
      const household=E.households.get(id);
      data.homes.push({...q,id,home:E.homeName(id),occupied,purpose,people:household?.members.length||0,
        capacity:E.ctx.generations?.beds?.(id),ownerName:civic?villageText('Merrowby Council'):E.npc(q.owner)?.name||villageText('Merrowby Savings Bank')});
      data[civic?'publicRentals':q.owned?'ownerOccupied':q.owner==='bank'?'bankRentals':'privateRentals']++;
      if(q.debt)data.mortgaged++;
      data.debt+=pence(q.debt);data.overdue+=pence(q.overdue);
    }
    data.debt/=100;data.overdue/=100;
    return data;
  }
}

