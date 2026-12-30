import { STIPENDS, WAGES, OWNERS } from './catalog.js';
import { JOBS } from '../npc/jobs.js';
import { decide } from './decisions.js';

export const retirementAge=66;
const earlier=63, reduced=24;
const resident=n=>n?.role==='townsfolk'&&!n.departed&&!n.despawned&&!n.life?.dead;
const empty=()=>({claims:{},asked:{},log:[]});

// The state grant is drawn from the existing national reserve. Claims and
// payments are separate, so a dry reserve can never turn into new cash.
export class Pensions {
  constructor(E){this.E=E;this.load();}
  load(saved){this.s=structuredClone(saved||empty());}
  rate(n){
    if(!resident(n))return 0;
    if(n.age>=retirementAge)return STIPENDS.retired;
    return n.age>=earlier&&(n.jobKey==='retired'||n.life?.pensioner)?reduced:0;
  }
  record(text,source='local'){
    this.s.log.unshift({text,source,day:this.E.clock.day});
    this.s.log.length=Math.min(12,this.s.log.length);
  }
  pay(n){
    const E=this.E,L=E.ledger,day=E.clock.day,rate=this.rate(n);
    if(!rate||!L.hasAccount(n.id))return;
    const c=this.s.claims[n.id]??={owed:0};
    if(c.day===day)return;
    if(!c.day)this.record(n.name+' joined the state pension roll at '+n.age+' on £'+rate+' a day.');
    if(c.rate===reduced&&rate>c.rate)this.record(n.name+' reached full pension age.');
    c.day=day;c.rate=rate;
    const due=rate+c.owed;
    L.open('pensions','public','State pensions');
    const gap=due-L.balance('pensions');
    if(gap>0)L.pay('outside','pensions',gap,'state pension grant',{partial:true});
    c.paid=L.pay('pensions',n.id,due,'pension',{partial:true});
    c.owed=Math.round((due-c.paid)*100)/100;
    if(c.owed&&!c.behind)this.record('The state pension fund could not meet all payments to '+n.name+'.');
    if(!c.owed&&c.behind)this.record('Outstanding pension payments reached '+n.name+'.');
    c.behind=!!c.owed;
  }
  daily(){
    for(const n of this.E.npcList())this.pay(n);
    for(const [id,c] of Object.entries(this.s.claims)){
      if(!c.beneficiary||!c.owed)continue;
      const L=this.E.ledger;
      const paid=L.pay('outside',c.beneficiary,c.owed,'outstanding pension to estate',{partial:true});
      c.owed=Math.round((c.owed-paid)*100)/100;
      if(!c.owed)delete this.s.claims[id];
    }
  }
  inherit(id,to){
    const s=this.s,c=s.claims[id];
    delete s.asked[id];
    for(const row of Object.values(s.claims))if(row.beneficiary===id)row.beneficiary=to;
    if(c?.owed)c.beneficiary=to;
    else delete s.claims[id];
  }
  fact(id){
    const n=this.E.npc(id),rate=this.rate(n);
    if(!rate)return '';
    const c=this.s.claims[id];
    return (rate===reduced?'Early pension until age 66':'State pension')+' · £'+rate+' a day.'+
      (c?.owed?' £'+c.owed.toFixed(2)+' outstanding.':'');
  }
  view(){
    const people=this.E.npcList().filter(n=>this.rate(n));
    const due=Object.values(this.s.claims).reduce((v,c)=>v+Math.round(c.owed*100),0)/100;
    return {age:retirementAge,early:earlier,rate:STIPENDS.retired,reduced,people:people.length,
      budget:people.reduce((v,n)=>v+this.rate(n),0),due,
      paid:people.reduce((v,n)=>{const c=this.s.claims[n.id];return v+(c?.day===this.E.clock.day?Math.round(c.paid*100):0);},0)/100,
      log:this.s.log.slice(0,4)};
  }
  review(){
    const E=this.E,s=this.s,day=E.clock.day;
    const possible=n=>resident(n)&&n.life&&n.age>=earlier&&n.age<retirementAge&&!this.rate(n)&&
      !n.life.shift&&!n.life.hospital&&!n.life.collapsed&&!n.onBus&&!n.override&&
      WAGES[n.jobKey]&&JOBS[n.jobKey]?.shift&&!OWNERS[n.jobKey]&&!E.education.reserved(n.id)&&
      !E.api.ownedBy(n.id)&&!E.ctx.justice?.isHeld?.(n.id);
    const n=E.npcList().find(n=>possible(n)&&s.asked[n.id]!==n.age);
    if(!n)return;
    const age=n.age,prior=n.jobKey,h=E.households.of(n.id);
    if(!h)return;
    const housing=E.households.bill(h),cash=E.ledger.balance(n.id);
    const comfortable=!h.arrears&&cash>housing.total*20;
    const tired=n.life.health<.68||n.life.today?.caring||age===65;
    s.asked[n.id]=age;
    return decide(E,[{n,question:'Retire early on a smaller pension or keep working until your next birthday?',
      details:{earlyPension:reduced,fullPension:STIPENDS.retired,fullAge:retirementAge,
        dailyHouseholdBills:housing.total,health:n.life.health,dependants:E.ctx.lives.dependants?.(n.id)?.length},
      options:{retire:'Retire now',work:'Keep working'},reasons:['health','family','savings','work','cost'],
      fallback:tired&&comfortable?'retire':'work',reason:tired&&comfortable?'savings':'work',
      apply:(pick,source,reason)=>{
        if(s!==this.s||day!==E.clock.day||E.npc(n.id)!==n||!possible(n)||n.jobKey!==prior||n.age!==age)return;
        if(pick==='retire'){
          E.ctx.lives.changeTrade(n,'retired');
          if(n.jobKey!=='retired')return;
          n.life.pensioner=true;
        }
        const text=n.name+(pick==='retire'?' retired early from work as '+JOBS[prior].label:' chose to keep working')+
          ' at '+age+' ('+reason+').';
        this.record(text,source);
        E.ctx.minds?.add?.(n.id,{kind:'career',text,priority:'high'});
        E.trade.report('townhall','retirement',text,[n]);
      }}]);
  }
}
