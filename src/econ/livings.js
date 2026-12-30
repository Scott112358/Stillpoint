import { homeFact } from './tenure.js';
import { Mortgages } from './mortgages.js';
import { Walkouts } from './walkouts.js';
import { floorRate, workplacePay } from './civic.js';
import { WAGES } from './catalog.js';
import { hashString } from '../core/rng.js';
import { decide } from './decisions.js';
import { disagreement } from '../town/estrangement.js';

const fresh=()=>({terms:{},homes:{},history:[],prices:[],heard:{}});
const money=x=>Math.round(x*100)/100;
const roll=(n,day)=>hashString(n.id+'|'+n.rngSeed+'|'+day)%100/100;
const tag=(n,t)=>n.traits?.includes(t);
const recent=(x,day)=>x&&day-x.day<=7;
const basket={bread:20,milk:17,apple:10,groceries:29,water:4};

export class Livings {
  constructor(E){this.E=E;this.load();this.walkouts=new Walkouts(this);this.mortgages=new Mortgages(E);}
  load(state){this.state={...fresh(),...structuredClone(state||{})};}
  // The household essentials index excludes discretionary purchases.
  index(){
    const E=this.E;
    let total=20*E.powerTariff;
    for(const [id,weight] of Object.entries(basket)){
      let price=0,base=0;
      for(const s of E.supply.shops.values()){
        const it=s.items.get(id);
        if(!it||it.donated||E.trade.closed(s.id))continue;
        price+=it.price;base+=E.mon?.cat0?.get(s.id+'.'+id)??it.base;
      }
      total+=weight*(base?price/base:1);
    }
    return money(total);
  }
  workplace(id){return id==='hospital'?'St Agnes Hospital':this.E.orgName(id);}
  agreed(job){
    return workplacePay(this.E,job,this.state.terms[WAGES[job]?.[1]]?.rise);
  }
  rate(job){return floorRate(this.E,this.agreed(job));}
  workers(id,manager){
    return this.E.trade.staff(id).filter(n=>n!==manager&&n.age>=18&&WAGES[n.jobKey][0]>0);
  }
  record(id,kind,text,people,via){
    const E=this.E,day=E.clock.day;
    this.state.history.unshift({id,kind,text,day,via});
    this.state.history.length=Math.min(24,this.state.history.length);
    for(const n of people)this.state.heard[n.id]={day,text};
    E.trade.report(id,kind,text,people);
  }
  review(){
    const E=this.E,s=this.state,day=E.clock.day,index=this.index();
    if(s.prices.at(-1)?.day===day)return;
    s.prices.push({day,index});if(s.prices.length>28)s.prices.shift();
    // One workplace per day, with time for another firm to be heard.
    const groups=[];
    for(const id of E.supply.shops.keys()){
      if(E.trade.closed(id))continue;
      const m=E.mon?.owners.manager(id);if(!m||m.life?.dead)continue;
      const staff=this.workers(id,m);if(staff.length<2)continue;
      const t=s.terms[id]??={rise:0,next:0,votes:{},last:0};
      if(t.dispute||day<t.next||t.rise>=20)continue;
      const short=E.trade.debt(id)>0;
      const squeeze=staff.some(n=>E.households.of(n.id)?.arrears>.01||E.market.afford(n).tight);
      const gap=money(index/(staff.reduce((a,n)=>a+this.rate(n.jobKey)/WAGES[n.jobKey][0],0)/staff.length)-100);
      if(!short&&gap<(squeeze?1.5:3))continue;
      const need=staff.filter(n=>E.households.of(n.id)?.arrears>.01).length/staff.length;
      groups.push({id,m,staff,t,short,gap,need});
    }
    const g=groups.sort((a,b)=>a.t.last-b.t.last||Number(b.short)-Number(a.short)||b.need-a.need||b.gap-a.gap)[0];
    if(!g)return;
    const {id,m,staff,t,short,gap}=g;
    t.last=day;t.next=day+3;
    const eligible=()=>this.state===s&&E.clock.day===day&&!E.trade.closed(id)&&E.mon.owners.manager(id)===m&&!m.life?.dead;
    const votes=staff.map(n=>{
      const b=E.market.afford(n),debt=E.payroll.owed.get(n.id)||0;
      const chance=.25+(b.tight ? 0.21:0)+(debt ? 0.25:0)+(tag(n,'shy')?-.22:0)+
        (tag(n,'generous')||tag(n,'stubborn') ? 0.19:0)+Math.min(.32,Math.max(0,gap)/30);
      const friends=staff.filter(x=>x!==n&&recent(t.votes[x.id],day)&&t.votes[x.id].pick==='sign'&&n.rel?.get?.(x.id)?.aff>10);
      return {n,question:'Would you sign a joint pay request at '+this.workplace(id)+'? It takes two signatures. A joint request names its signers to management. It may be refused, win a bonus or increase wages. There is no retaliation or lost shift for signing. Paying more can strain a weak business. Waiting keeps your decision private.',
        details:{hourlyRate:this.rate(n.jobKey),essentialsIndex:index,payIndex:100+t.rise,base:100,
          wagesOwed:debt,householdBuffer:b.buffer,friendsSigned:friends.length,previous:t.votes[n.id]?.pick,
          knownTradingConditions:E.trade.closed(id)?'closed':E.trade.firms[id]?.stage||'open',
          colleagues:staff.length-1,previousReview:this.state.heard[n.id]?.text},
        options:{sign:'Sign for better pay',wait:'Wait and see',decline:'Stay out'},
        reasons:['bills','solidarity','risk','content','pay'],
        fallback:roll(n,day)<chance+.14*friends.length?'sign':'wait',reason:b.tight?'bills':'pay',
        apply:(pick,via,reason)=>{if(eligible())t.votes[n.id]={pick,via,day,reason};}};
    });
    const submit=()=>{
      if(!eligible())return;
      const signers=this.workers(id,m).filter(n=>t.votes[n.id]?.day===day&&t.votes[n.id].pick==='sign');
      if(signers.length<2)return;
      const via=signers.every(n=>t.votes[n.id].via==='ai')?'ai':'local';
      this.record(id,'petition',new Intl.ListFormat('en-GB').format(signers.map(n=>n.name))+' asked '+this.workplace(id)+
        ' for a pay review. '+(short?'Wages were outstanding.':'Essentials were '+gap.toFixed(1)+'% ahead of pay.'),[...signers,m],via);
      t.next=day+7;
      return this.respond(id,m,signers,gap,eligible);
    };
    const result=decide(E,votes);
    return result?result.then(submit):submit();
  }
  respond(id,m,signers,gap,eligible,afterStrike=false){
    const E=this.E,t=this.state.terms[id],opt={refuse:'Decline the request'};
    const cost=()=>this.workers(id,m).length*15;
    const surplus=()=>E.trade.debt(id)||E.payroll.loans[id]>0?0:E.ledger.balance(id)-600;
    const rows=E.mon.rows?.slice(-7)||[];
    // Use the change in reserves as well as turnover. Shop profit excludes
    // public funding, so the cash trend matters for hospitals and charities.
    const week=rows.length===7?rows[0].s?.[id]?.[5]:null;
    const trend=week==null?null:money(E.ledger.balance(id)-week);
    const extra=money(E.trade.staff(id).reduce((v,n)=>v+WAGES[n.jobKey][0]*.05*40,0));
    const sustainable=()=>surplus()>cost()*5&&t.rise<20&&(trend==null?surplus()>extra*8:trend>=extra);
    if(surplus()>=cost())opt.bonus='£15 one-off payment to every employee';
    if(sustainable()&&this.workers(id,m).some(n=>money(WAGES[n.jobKey][0]*(1+(t.rise+5)/100))>this.rate(n.jobKey)))opt.raise='Raise the workplace rate by five points of base pay, including future hires';
    const fallback=opt.raise&&(gap>=5||tag(m,'generous'))?'raise':opt.bonus&&!tag(m,'frugal')?'bonus':'refuse';
    return decide(E,[{n:m,question:'You run '+this.workplace(id)+'. '+(afterStrike?'Staff walked out today. Reconsider your refusal or stand by it. ':'')+'How do you respond to your staff?',
      details:{signatures:signers.length,essentialsAheadOfPayPercent:gap,employees:this.workers(id,m).length,
        businessCash:E.ledger.balance(id),changeSinceLastWeek:trend,estimatedExtraWeeklyPay:extra,loan:E.payroll.loans[id]||0,unpaid:E.trade.debt(id),currentPremium:t.rise},
      options:opt,reasons:['fairness','retention','solvency','risk'],fallback,reason:'solvency',
      apply:(pick,via)=>{
        if(!eligible()||signers.some(n=>!this.workers(id,m).includes(n)))return;
        const staff=this.workers(id,m),name=this.workplace(id);
        let kind='refusal',text=name+' declined the pay request.';
        if(pick==='raise'&&sustainable()){
          t.rise+=5;kind='payRise';
          text=name+' agreed higher pay. Rates are now '+t.rise+'% above starting pay.';
        }else if(pick==='bonus'&&surplus()>=cost()){
          for(const n of staff)E.ledger.pay(id,n.id,15,'cost of living award');
          E.stats.wages+=cost();
          kind='award';text=name+' paid each employee a £15 cost of living award.';
        }
        if(kind==='refusal'&&!afterStrike)this.walkouts.notice(id,E.clock.day,gap);
        if(kind==='refusal'&&afterStrike&&!E.simulating)
          for(const worker of signers)disagreement(E.ctx,m,worker,'pay');
        this.record(id,kind,afterStrike?'After the walkout, '+text:text,[...staff,m],via);
      }}]);
  }
  // One existing rented home can change hands on Saturday. The tenant's
  // bill stays fixed. The new landlord takes on upkeep and vacancy risk.
  listing(){
    const E=this.E,day=E.clock.day,homes=this.state.homes;
    const occupied=[...E.households.map.values()].filter(h=>h.adults>0);
    if(Object.entries(homes).filter(([id,d])=>E.npc(d.owner)?.home!==id).length>=Math.floor(occupied.length/3)||this.state.listed===day)return;
    this.state.listed=day;
    const candidates=E.npcList().filter(n=>n.age>=21&&!n.life?.dead&&
      E.ledger.balance(n.id)>2300&&!E.households.of(n.id)?.arrears&&!Object.values(homes).some(x=>x.owner===n.id))
      .sort((a,b)=>E.ledger.balance(b.id)-E.ledger.balance(a.id));
    if(!candidates.length)return;
    const buyer=candidates[day%Math.min(4,candidates.length)];
    const areas=E.ctx.town?.districts,offers=[];
    for(const h of occupied){
      if(homes[h.id]||this.mortgages.busy(h.id)||buyer.home===h.id)continue;
      const price=this.mortgages.price(h.id),rent=this.mortgages.rents(h.id,h.adults);
      // An occupied discounted rental cannot lose its protection through a sale.
      if(E.ledger.balance(buyer.id)<600+price||rent.bank!==rent.private)continue;
      const local=areas?.forHome?.(h.id);
      // At ordinary town prices, 65 days' gross rent equals the purchase price.
      const score=local?65*rent.private/price+.12*(areas.preference?.(buyer,h.id)??0)-(h.arrears>0 ? .25:0):1;
      offers.push({h,price,rent:rent.private,score});
    }
    if(!offers.length)return;
    const {h,price,rent,score}=offers.sort((a,b)=>b.score-a.score)[0];
    const receipt=+(rent*.35).toFixed(2);
    const net=()=>E.ctx.town?.policy?.get('tax')==='levy'?money(receipt-money(receipt*.2)):receipt;
    const netDailyRentIfPaid=net();
    return decide(E,[{n:buyer,question:'An occupied rental property is for sale. Buy it with savings or keep the cash?',
      details:{price,neighbourhood:areas?.describe?.(h.id),netDailyRentIfPaid,vacancyRisk:true,tenantBehind:h.arrears>0},
      options:{buy:'Buy the property',pass:'Keep my savings'},reasons:['income','risk','family','savings'],
      fallback:roll(buyer,day)<(tag(buyer,'careful') ? 0.28:.51)+(score-1)*.5?'buy':'pass',reason:'income',
      apply:(pick,via)=>{
        if(pick!=='buy'||day!==E.clock.day||buyer.life?.dead||buyer.home===h.id||homes[h.id]||this.mortgages.busy(h.id)||this.state.homes!==homes||
          this.mortgages.price(h.id)!==price||Object.values(homes).some(d=>d.owner===buyer.id)||
          E.households.get(h.id)!==h||E.ledger.balance(buyer.id)<price+600||E.households.of(buyer.id)?.arrears)return;
        const now=this.mortgages.rents(h.id,h.adults);
        if(now.bank!==rent||now.private!==rent||net()!==netDailyRentIfPaid)return;
        if(!E.ledger.pay(buyer.id,'bank',price,'buy property'))return;
        homes[h.id]={owner:buyer.id,price,basePrice:this.mortgages.basePrice(h.id),received:0};
        this.record(h.id,'property',buyer.name+' bought the rental at '+E.homeName(h.id)+' for £'+price+'.',
          [buyer,...h.members.map(id=>E.npc(id)).filter(Boolean)],via);
      }}]);
  }
  landlord(h){
    const deed=this.state.homes[h.id],n=deed&&this.E.npc(deed.owner);
    return n&&!n.life?.dead?n:null;
  }
  inherit(n,heir){
    for(const [id,d] of Object.entries(this.state.homes))if(d.owner===n.id){
      if(heir)d.owner=heir.id;
      else this.mortgages.revert(id);
    }
    // Old rent is owed to the landlord's estate, even after a sale. A
    // household inheriting its own rent claim owes itself nothing.
    for(const h of this.E.households.map.values()){
      const debts=new Map(h.debts||[]);
      if(!debts.has(n.id))continue;
      const creditor=heir?.id||'council';
      if(!h.members.includes(creditor))debts.set(creditor,(debts.get(creditor)||0)+debts.get(n.id));
      debts.delete(n.id);
      h.debts=[...debts];
      h.arrears=h.debts.reduce((sum,[,p])=>sum+p,0)/100;
    }
    delete this.state.heard[n.id];
    for(const t of Object.values(this.state.terms))delete t.votes[n.id];
  }
  fact(n){
    const E=this.E,events=this.state.heard[n.id],rate=this.rate(n.jobKey);
    const h=E.households.of(n.id),owner=h&&this.landlord(h);
    const q=owner===n&&this.mortgages.quote(h.id);
    const vote=this.state.terms[WAGES[n.jobKey]?.[1]]?.votes[n.id];
    return [recent(vote,E.clock.day)?'On day '+vote.day+' you chose to '+vote.pick+' on a joint pay request ('+vote.reason+').':'',
      events?'Day '+events.day+' '+events.text:'',rate?'Your hourly rate is £'+rate.toFixed(2)+'.':'',
      owner?owner.home===h.id?'Your household owns its home.':'Your landlord is '+owner.name+'.':h?homeFact(E,h.id):'',
      q?.debt?'Your mortgage balance is £'+q.debt.toFixed(2)+', with £'+q.overdue.toFixed(2)+' overdue.':''].filter(Boolean).join(' ');
  }
  view(){
    const E=this.E,s=this.state;
    const homes=[...E.households.map.values()].filter(h=>h.members.length);
    const assets=Object.entries(s.homes).map(([id,d])=>({...d,name:E.npc(d.owner)?.name,home:E.homeName(id)}));
    const cash=homes.map(h=>h.members.reduce((v,id)=>v+E.ledger.balance(id),0)).sort((a,b)=>a-b);
    const sum=a=>a.reduce((v,x)=>v+x,0);
    const people=E.npcList().filter(n=>this.rate(n.jobKey)>0&&!n.life?.dead);
    const covered=people.filter(n=>this.state.terms[WAGES[n.jobKey][1]]?.rise).length;
    const index=this.index();
    const top=cash.length/5,whole=Math.floor(top);
    const richest=sum(cash.slice(cash.length-whole))+(top-whole)*(cash[cash.length-whole-1]||0);
    return {index,covered,assets,share:money(richest/Math.max(1,sum(cash))*100),
      below:homes.filter(h=>h.members.reduce((v,id)=>v+E.ledger.balance(id),0)<E.households.bill(h).total).length,
      lag:people.filter(n=>100+(s.terms[WAGES[n.jobKey][1]]?.rise||0)<index-.01).length,
      history:s.history.slice(0,7),decisions:E.market.state.log.slice(0,6)};
  }
}

