import { eligible } from './priorities.js';
import { clamp, hash, money } from './util.js';

const needed=3;
const roll=(n,key)=>hash(n.id+'|'+n.rngSeed+'|'+key)%1000/1000;
const adult=n=>eligible(n)&&!n.departed;
const terms='Cut rents on bank-owned homes here by 15% for seven days. The bank collects less. Private rents and deposits stay unchanged.';
const costly=d=>d&&(d.pressure>=.35||d.rentFactor>=1.06&&d.affordability<=.6);

// One live neighbourhood appeal. The signatures earn consideration, never a
// guaranteed place ahead of other business or a guaranteed yes from a seat.
export class Affordable {
  constructor(C){
    this.C=C;this.U=C.U;
    this.U.ctx.bus.on('econ:impact',e=>{
      if(e.sim||e.pid!=='affordable'||!Number.isFinite(e.amount)||e.amount<=0)return;
      const c=this.state.current;
      if(c?.stage!=='relief'||this.expired(c)||!this.area(c.id)?.homes.includes(e.home))return;
      const m=C.office.state.records.find(r=>r.id===c.motion);
      if(!m)return;
      m.savedPence=(m.savedPence||0)+Math.round(e.amount*100);
      m.beneficiaries??=[];
      if(!m.beneficiaries.includes(e.home))m.beneficiaries.push(e.home);
    });
  }
  get state(){return this.C.state.affordable??={next:0,rest:{}};}
  areas(){return this.U.ctx.town?.districts?.list?.()||[];}
  area(id){return this.areas().find(d=>d.id===id);}
  expired(c){return this.U.now()>=this.U.at(c.until,9);}
  view(id){
    const c=this.C.state.affordable?.current;
    if(!c||c.id!==id||c.stage==='relief'&&this.expired(c))return null;
    return {id,name:c.name,stage:c.stage,organiser:this.U.name(c.lead),needed,
      voting:c.stage==='submitted'&&c.voting,modelSigners:c.models?.filter(id=>c.signers.includes(id)).length,
      signers:c.signers.map(id=>this.U.name(id)),signed:c.signers.includes('player'),close:c.close,until:c.until};
  }
  stake(n,d){
    const U=this.U,q=U.ctx.econ.mortgages?.quote?.(n.home);
    const local=d.residents.includes(n.id)&&d.homes.includes(n.home);
    const tenant=local&&q?.owner==='bank';
    const short=tenant&&U.balance(n.id)<q.deposit;
    const p=this.C.priorities.profile(n);
    const personal=.28+(short ? .12:0)+(n.age<30 ? .06:0)+.32*clamp(p.stakes['rent:cap']);
    const score=(tenant?personal:0)+.24*p.facts.solidarity+.14*d.solidarity+.18*d.pressure;
    return {n,d,score,tenant,short};
  }
  affected(d){
    return costly(d)&&d.residents.some(id=>{
      const n=this.U.npc(id);
      return adult(n)&&d.homes.includes(n.home)&&this.U.ctx.econ.mortgages?.quote?.(n.home)?.owner==='bank';
    });
  }
  tick(){
    const U=this.U,day=U.day(),s=this.state,c=s.current;
    if(c){
      if(c.stage==='relief'){
        if(this.expired(c))this.end(c,'The seven days of reduced bank rents have ended.');
        return;
      }
      if(!this.affected(this.area(c.id)))return this.end(c,'Local conditions changed. The appeal closed.');
      if(c.stage==='submitted'){
        if(day>c.close)this.end(c,'The petition expired without a decision.');
        return;
      }
      if(U.now()>=U.at(c.close,12)){
        c.signers=c.signers.filter(id=>id==='player'||adult(U.npc(id)));
        if(c.signers.length<needed)return this.end(c,'The rent petition fell short of three signatures.');
        c.stage='submitted';c.close=day+10;
        this.C.publish(c.signers.length+' people backed lower bank rents in '+c.name+'. The council has until day '+c.close+' to call a vote.','petition');
      }else if(U.hour()>=10&&c.invited!==day)this.invite(c);
      return;
    }
    if(day<s.next||U.hour()<10||U.hour()>19||s.checked===day)return;
    s.checked=day;
    const list=this.areas().filter(d=>costly(d)&&!(s.rest[d.id]>day)).flatMap(d=>
      d.residents.map(id=>U.npc(id)).filter(n=>adult(n)&&!U.sick(n)&&n.id!==s.last)
        .map(n=>this.stake(n,d)).filter(x=>x.tenant));
    const lead=list.sort((a,b)=>b.score-a.score)[0];
    if(!lead){delete s.last;return;}
    const {n,d,score,short}=lead;
    s.last=n.id;s.next=day+3;
    const chance=clamp(score-.32+(U.has(n,['blunt','stubborn']) ? .15:0)-(U.has(n,'shy') ? .2:0),.05,.85);
    this.C.choose(n,'housingCampaign','Would you publicly organise a local rent petition? Three signatures bring it to the council.',
      {open:'Start collecting signatures',pass:'Leave it for now'},roll(n,'lead'+day)<chance?'open':'pass',
      {area:d.name,terms,belowDeposit:short,localRentFactor:d.rentFactor},(key,src)=>{
        const area=this.area(d.id);
        if(key!=='open'||s.current||day!==U.day()||!adult(n)||!costly(area)||!this.stake(n,area).tenant)return;
        s.current={id:d.id,name:d.name,start:day,lead:n.id,stage:'petition',signers:[n.id],models:src==='jev'?[n.id]:[],asked:[n.id],close:day+3};
        U.remember(n.id,'I started a petition for lower bank rents in '+d.name+'.',{priority:'high'});
        this.C.publish(n.name+' started a petition in '+d.name+'. '+terms+' Three signatures needed by noon on day '+(day+3)+'.','petition');
      });
  }
  invite(c){
    const U=this.U,d=this.area(c.id);
    c.invited=U.day();
    const candidates=this.C.people().filter(n=>adult(n)&&!U.sick(n)&&!c.asked.includes(n.id)&&
      (d.residents.includes(n.id)||U.aff(n.id,c.lead)>20)).map(n=>{
      const x=this.stake(n,d);
      return {...x,score:x.score+clamp(U.aff(n.id,c.lead)/120,-.25,.25)};
    }).sort((a,b)=>b.score-a.score);
    for(const {n,score,tenant,short} of candidates.slice(0,2)){
      c.asked.push(n.id);
      this.C.choose(n,'housingSignature','Would you add your name to this public petition?',
        {sign:'Sign',pass:'Decline'},roll(n,'sign'+c.start)<clamp(score,.05,.92)?'sign':'pass',
        {area:d.name,terms,organiser:U.name(c.lead),wouldBenefit:tenant,belowDeposit:short},(key,src)=>{
          if(key==='sign'&&this.state.current===c)this.sign(c.id,n.id,src);
        });
    }
  }
  sign(id,who='player',src){
    const c=this.state.current,U=this.U;
    if(c?.stage!=='petition'||c.id!==id||c.signers.includes(who)||U.now()>=U.at(c.close,12)||
      who!=='player'&&(!c.asked.includes(who)||!adult(U.npc(who))))return false;
    c.signers.push(who);
    if(src==='jev')c.models?.push(who);
    U.remember(who,'I signed the rent petition for '+c.name+'.',{key:'localRent'+c.start});
    this.C.changed();return true;
  }
  tabled(m){
    const c=this.state.current;
    if(c?.stage!=='submitted'||c.start!==m.petition||c.id!==m.area||m.day>c.close)return;
    // A motion tabled on the last day still has its normal overnight ballot.
    // Changed conditions and the vote itself are checked again at enactment.
    c.voting=this.U.dayOf(m.deadline);
    c.close=Math.max(c.close,c.voting);
  }
  plan(){
    const c=this.state.current,day=this.U.day();
    if(c?.stage!=='submitted'||day>c.close||!this.affected(this.area(c.id)))return;
    return {key:'affordable/'+c.id,route:'affordable',area:c.id,petition:c.start,priority:5,
      title:'Lower bank rents in '+c.name,reason:this.U.name(c.lead)+' collected '+c.signers.length+' signatures for affordable housing in '+c.name+'.',
      detail:terms};
  }
  support(seat,m,p){
    const n=this.U.npc(seat.id),local=this.area(m.area)?.residents.includes(seat.id);
    const tenant=local&&this.U.ctx.econ.mortgages?.quote?.(n.home)?.owner==='bank';
    return (tenant ? .25:0)+p.facts.solidarity*.3+(seat.platform?.includes('rent:cap') ? .18:0)-.12;
  }
  enact(m){
    const c=this.state.current;
    if(c?.start!==m.petition||c.id!==m.area||c.stage!=='submitted')return false;
    // The ballot closes at 09:00. Bills are charged at midnight, so today's bill has already gone out.
    c.stage='relief';c.until=this.U.day()+7;c.motion=m.id;
    return true;
  }
  decision(m){
    const c=this.state.current;
    if(!c||c.start!==m.petition||c.id!==m.area)return;
    const text=m.result+' · '+m.title+'.';
    this.notify(c,text);
    if(!m.passed)this.clear(c);
  }
  notify(c,text){
    for(const id of c.signers)if(adult(this.U.npc(id)))this.U.remember(id,text,{priority:'high'});
  }
  clear(c){
    this.state.rest[c.id]=this.U.day()+10;
    this.state.next=this.U.day()+3;
    delete this.state.current;
  }
  end(c,reason){
    const text=c.name+' · '+reason;
    this.clear(c);this.notify(c,text);
    this.C.publish(text,'localRent',false);
  }
  review(m){
    const homes=m.beneficiaries?.length||0;
    const count=homes===1?'1 bank rental':homes+' bank rentals';
    return {score:homes?1:0,outcome:homes?count+' had bills reduced by '+money(m.savedPence/100)+' in total.':'No reduced rent bills were recorded.'};
  }
}
