import { available } from '../econ/trades.js';
import { hash, money } from './util.js';

const wage=18, yard='housing';
export function specification(site){
  return site.parent||site.kind==='flat'?
    {budget:120,shifts:3,materials:{timber:1,planks:3,tools:1,furniture:1}}:
    {budget:200,shifts:6,materials:{timber:3,planks:5,tools:1,furniture:2}};
}

// One site at a time. Reserve construction cash before transferring rights.
// A failed transfer unwinds the cleared payments in reverse order.
export function commission(P,m){
  const {U,T}=P,site=P.site(m.site),s=P.state,a=s.petition;
  if(!site||s.build||P.stage(m.site)||a?.site!==m.site||U.balance(yard)!==0)return false;
  const deal=P.valid(a);
  if(!deal||(m.kind||'market')!==deal.kind||m.applicant&&m.applicant!==a.id||
    (m.land||0)!==deal.land||m.fee!==deal.fee)return false;
  const spec=specification(site),{fee,bank,owner,land,kind,funding}=deal;
  const paid=[];
  for(const [from,to,sum,reason] of [
    ['bank',yard,bank,'housing investment'],['council',yard,fee,'housing grant'],
    [owner,yard,owner?spec.budget:0,'commissioned building'],[owner,'council',land,'housing rights']
  ]){
    if(!sum)continue;
    if(U.pay(from,to,sum,reason)!==sum){
      for(const [f,t,q] of paid.reverse())U.pay(t,f,q,'housing payment returned');
      return false;
    }
    paid.push([from,to,sum]);
  }
  const p=s.build={...spec,site:m.site,day:U.day(),work:0,stage:1,sponsor:a.name,people:[],last:0,
    kind,owner,applicant:a.id,land,funding,conditions:a.conditions,appeal:a.appeal};
  delete s.petition;
  for(const [k,q] of Object.entries(p.materials))T.rural.need(yard,k,q);
  P.record('Work approved at '+site.name+'. '+funding);
  U.ctx.bus?.emit('land:decision',{people:[a.id],result:'approved',use:'house'});
  return true;
}

export function supplies(T,p){
  return Object.entries(p.materials).map(([key,qty])=>({key,qty,stock:T.rural.stock(yard,key)}));
}

function fit(P,n){
  return n&&!n.departed&&!n.despawned&&available({ctx:P.U.ctx},n)&&!P.U.sick(n)&&!n.life.shift&&
    n.life.health>.55&&!n.onBus&&!n.driving&&!n.override&&!n.life.holiday?.away&&!n.caringFor&&n.age<70;
}
function free(P,n,from,until){
  if(!fit(P,n)||!n.plan||n.life.today?.pickup?.some(t=>t.s<until+.25&&t.s+.6>from-.25))return false;
  return !n.plan.some(b=>b.s<until+.15&&b.e>from-.15&&(!['home','leisure','stroll','browse','eat'].includes(b.kind)||
    b.with||b.host||/collect|childcare|caring|placement|study|training/.test(b.act||'')));
}
function complete(P,p,site){
  const {T,U}=P,s=P.state;
  for(const [k,q] of Object.entries(p.materials)){
    T.rural.take(yard,k,q);
    T.rural.need(yard,k,0);
  }
  const kind=p.kind||'market',n=p.owner&&U.npc(p.owner);
  const owner=n&&!n.life.dead&&!n.departed&&!n.despawned?n.id:undefined;
  const cash=Math.round(U.balance(yard)*100);
  const council=kind==='market'?Math.round(cash/4):p.owner?0:cash;
  if(council)U.pay(yard,'council',council/100,'unspent housing grant');
  if(cash>council)U.pay(yard,owner||'bank',(cash-council)/100,'unspent housing investment');
  const text=site.name+' opened with '+site.beds+' beds. '+p.sponsor+' proposed it. '+p.work+' paid shifts cost '+money(wage*p.work)+'.'+
    (p.owner&&!owner?' The bank took over after the owner left or died.':'');
  s.finished[p.site]={site:p.site,day:U.day(),cost:(p.budget*100-cash)/100+(p.land||0),sponsor:p.sponsor,people:p.people,
    kind,owner,applicant:p.applicant,land:p.land,funding:p.funding,appeal:p.appeal,conditions:p.conditions};
  delete s.build;
  U.ctx.econ.mortgages?.commission?.(site.home,kind,owner);s.next=U.day()+2;
  P.record(text);P.C.publish(text,'followUp',false);
  P.O.stamp=-1;
}

// Credit only a real visit during a free slot. A booking can be displaced
// by illness, childcare or another obligation without generating a wage.
export function work(P,h){
  const {T,U}=P,s=P.state,p=s.build,L=U.ctx.lives;
  if(!p||!L?.divert||!T.rural||p.last===U.day())return;
  const site=P.site(p.site),day=U.day();
  if(!site||supplies(T,p).some(x=>x.stock<x.qty)||U.balance(yard)<wage)return;
  const b=p.shift;
  if(b&&b.day===day&&b.check>=h){
    if(b.check!==h)return;
    delete p.shift;
    const n=U.npc(b.id),block=n&&L.currentBlock(n);
    if(!fit(P,n)||block?.act!=='housing construction'||block.place!==site.home)return;
    const pos=n.position,door=site.address.entrance;
    if(!L.scheduledAt(n,site.home)&&!(pos&&Math.hypot(pos.x-door.x,pos.z-door.z)<3))return;
    if(U.pay(yard,n.id,wage,'housing construction wage')!==wage)return;
    p.work++;p.last=day;
    if(!p.people.includes(n.id))p.people.push(n.id);
    p.stage=1+Math.floor(3*p.work/p.shifts);
    const text=n.name+' earned '+money(wage)+' working on '+site.name+' ('+p.work+'/'+p.shifts+').';
    P.record(text,b.source);U.remember(n.id,text,{kind:'career',key:'housing/'+day});
    if(p.work===p.shifts)complete(P,p,site);
    U.ctx.bus?.emit('land:build',{actor:n.id,point:door,open:p.work===p.shifts,kind:'home'});
    return;
  }
  if(p.conditions&&h>=17||![8,13,17].includes(h)||p.asked===day||U.hour()>=h+.9)return;
  const from=h+1,until=h+3.25;
  const score=n=>(p.kind==='self'&&n.id===p.owner?9:0)+(n.jobKey==='builder'?4:0)+(p.people.includes(n.id)?1:0)+
    (n.jobKey==='jobless'?2:0)+(n.jobKey==='freelance'?1:0)+hash(n.id+day)/4294967296;
  const n=U.list().filter(n=>free(P,n,from,until)).sort((a,b)=>score(b)-score(a))[0];
  if(!n)return;
  p.asked=day;
  const willing=score(n)>1||U.traits(n).includes('kind')||hash(day+'work'+n.id)%5!==0;
  return U.ctx.econ.decide([{n,question:'Take a paid housing construction shift today?',
    details:{site:site.name,from,until,wage,progress:p.work,total:p.shifts},
    options:{build:'Help on site',pass:'Keep my free time'},reasons:['pay','community','hours','family'],
    fallback:willing?'build':'pass',reason:willing?'pay':'hours',
    apply:(pick,source,reason)=>{
      if(s!==P.state||p!==s.build||U.day()!==day||U.hour()>=from||U.npc(n.id)!==n)return;
      if(pick!=='build'){P.record(n.name+' declined a building shift ('+reason+').',source);return;}
      if(!free(P,n,from,until))return;
      if(L.divert(n.id,{kind:'leisure',place:site.home,from,until,reason:'housing construction'})){
        p.shift={day,id:n.id,check:h+3,source};
      }
    }}]);
}
