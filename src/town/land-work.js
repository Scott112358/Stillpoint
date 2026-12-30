import { parcels } from '../core/woodland.js';
import { hash, money } from './util.js';
import { uses, account, services, adult, alive, productive, affinity, priorities } from './land-use.js';
import { manage } from './land-steward.js';

const byId=new Map(parcels.map(p=>[p.id,p]));
export function present(L,n,id){
  const door=byId.get(id)?.gate,pos=n?.position;
  return alive(n)&&!n.onBus&&!n.driving&&!n.override&&!L.U.sick(n)&&
    (L.U.ctx.lives?.scheduledAt?.(n,id)||n.at===id&&n.inside||
    !!(pos&&door&&Math.hypot(pos.x-door.x,pos.z-door.z)<3.6));
}
function free(U,n,from,until){
  if(!alive(n)||!n.plan||n.life?.shift||n.caringFor||n.life?.holiday?.away||n.onBus||n.driving||
    n.override||U.busy(n,from-.2,until+.2)||n.life?.today?.pickup?.some(t=>t.s<until+.2&&t.s+.6>from-.2))return false;
  return !n.plan.some(b=>b.s<until+.15&&b.e>from-.15&&(!['home','leisure','stroll','browse','eat'].includes(b.kind)||
    b.with||b.host||/collect|childcare|caring|placement|study|training|construction|round|delivery|shift/.test(b.act||'')));
}
const ready=(R,a)=>Object.entries(a.materials).every(([k,v])=>R.stock(a.id,k)>=v);

function open(L,a){
  const {T,U}=L,R=T.rural,site=account(a.id),name=byId.get(a.id).name;
  for(const [k,v] of Object.entries(a.materials)){R.take(a.id,k,v);R.need(a.id,k,0);}
  const surplus=U.balance(site)-(productive(a.use)?80:0);
  if(surplus>0)U.pay(site,a.owner,surplus,'unspent site budget');
  a.stage='open';a.day=U.day();L.revision++;
  if(a.use==='house'){
    const ok=U.ctx.econ.mortgages?.commission?.(a.id,'self',a.owner);
    if(!ok)a.owner='council';
    a.tenure={kind:ok?'self':'social',owner:a.owner,applicant:a.owner,day:U.day()};
  }
  R.refresh();
  L.record(uses[a.use]+' opened at '+name+' after '+a.work+' paid shifts.',a.id,'local',a.by);
  if(a.use==='house')U.ctx.bus?.emit('generations:roster',{});
}

const functions={
  woodland:'Walk the public footpath',reserve:'Look for wildlife',skatepark:'Skate at the park',
  school:'Teach a field lesson', university:'Tutor an evening class',data:'Run a computing clinic',
  power:'Run the generator',wind:'Service the turbines'
};
const lessons={
  school:'I learnt to tell a replanted patch from a mature stand. The date on the stump matters.',
  university:'We tested the cost of a building against wages, materials and working capital.',
  data:'I practised backing up my work and publishing it from a library computer.'
};
function session(L,a){
  const {U}=L;
  if(a.stage==='building')return {act:'Construction shift',pay:18,from:account(a.id)};
  if(['power','wind'].includes(a.use))return {act:functions[a.use],pay:8,from:'power'};
  if(lessons[a.use])return {act:functions[a.use],pay:8,from:'council',class:true};
  return {act:functions[a.use],pay:0};
}

function settle(L,a,h){
  const {U,T}=L,b=a.shift;
  if(!b)return;
  if(b.day===U.day()&&b.check>h)return;
  delete a.shift;
  if(b.day!==U.day()||b.check!==h)return;
  const n=U.npc(b.id),guest=U.npc(b.guest),job=session(L,a);
  const attended=n=>{
    const block=n&&U.ctx.lives.currentBlock(n);
    return block?.act===b.act&&block.place===a.id&&present(L,n,a.id);
  };
  if(b.act!=='town:'+job.act||!attended(n)||job.pay&&!adult(n)||a.stage==='building'&&!ready(T.rural,a))return;
  if(job.pay&&U.pay(job.from,n.id,job.pay,'woodland '+job.act)!==job.pay)return;
  a.last=U.day();
  const where=byId.get(a.id).name;
  const text=n.name+' · '+job.act+' at '+where+(job.pay?' · '+money(job.pay)+' earned':'');
  U.remember(n.id,text,{kind:job.pay?'career':'place',key:a.id+'/'+U.day()});
  if(a.stage==='building'){
    a.work++;L.record(text+' ('+a.work+'/'+a.shifts+').',a.id,b.source);
    if(a.work>=a.shifts)open(L,a);
    U.ctx.bus?.emit('land:build',{actor:n.id,point:byId.get(a.id).gate,open:a.stage==='open',kind:a.use==='house'?'home':'site'});
    return;
  }
  a.visits=(a.visits||0)+1;
  if(job.class){
    if(attended(guest)){
      U.bond(n.id,guest.id,2);
      U.remember(guest.id,'With '+n.name+' at '+where+'. '+lessons[a.use],{priority:'normal',kind:'learning'});
      a.students=(a.students||0)+1;
    }
    a.output=(a.students||0)+' lessons attended';
  }else if(job.pay){
    a.supplied=U.day();a.output='Power supplied on day '+a.supplied;
  }else{
    if(n.life&&Number.isFinite(n.life.mood))n.life.mood=Math.min(1,n.life.mood+.05);
    a.output=a.visits+' visits';
  }
  U.ctx.bus?.emit('land:visit',{actor:n.id,site:a.id,use:a.use,guest:job.class&&attended(guest)?guest.id:null});
}

function invite(L,a,h,offers){
  const {U}=L,day=U.day(),from=h+1,until=h+3.4,job=session(L,a);
  if(a.last===day||a.asked===day||a.shift||U.hour()>=from||job.pay&&U.balance(job.from)<job.pay)return;
  const pool=U.list().filter(n=>!offers.some(o=>o.n===n||o.guest===n)&&free(U,n,from,until));
  const score=n=>hash([n.id,a.id,day,h])/4294967296+(affinity(n,a.use)?2:0)+
    (a.stage==='building'&&n.jobKey==='builder'?3:0)+(job.pay&&n.jobKey==='jobless'?1:0);
  const candidates=pool.filter(n=>job.pay?adult(n)&&n.age<75&&n.life?.health>.5:n.age>=14);
  const n=candidates.sort((a,b)=>score(b)-score(a))[0];
  if(!n)return;
  const guest=job.class&&pool.find(g=>g!==n&&(a.use==='school'?g.age>=10&&g.age<18:g.age>=16));
  if(job.class&&!guest)return;
  const state=L.s,name=byId.get(a.id).name,stage=a.stage,use=a.use;
  const willing=score(n)>1||hash([day,a.id,n.id])%5!==0;
  a.asked=day;
  offers.push({n,guest,question:job.act+' at '+name+' today?',
    details:{use:uses[a.use],from,until,wage:job.pay,visitor:guest?.name,resident:priorities(n),
      freeWindow:true,plansReplaced:n.plan.filter(b=>b.s<until&&b.e>from).map(b=>b.act||b.kind),
      attendanceCheck:h+3},
    options:{yes:job.act,no:'Keep my plans'},reasons:['pay','community','interest','hours','family'],
    fallback:willing?'yes':'no',reason:willing?job.pay?'pay':'interest':'hours',
    apply:(pick,source)=>{
      if(pick!=='yes'||L.s!==state||U.day()!==day||U.hour()>=from||U.npc(n.id)!==n||
        stage!==a.stage||use!==a.use||a.shift||!free(U,n,from,until)||
        guest&&(U.npc(guest.id)!==guest||!free(U,guest,from,until)))return;
      const act='town:'+job.act;
      const book=n=>U.ctx.lives.divert(n.id,{kind:'leisure',place:a.id,from,until,reason:act});
      if(!book(n))return;
      a.shift={day,id:n.id,act,check:h+3,source};
      if(guest&&book(guest))a.shift.guest=guest.id;
    }});
}
export function dayWork(L,h){
  const {T,U}=L;
  if(!U.ctx.lives?.divert)return;
  const offers=[];
  for(const a of Object.values(L.s.lots)){
    settle(L,a,h);
    if(a.stage==='building'&&[8,13].includes(h)&&ready(T.rural,a))invite(L,a,h,offers);
  }
  if(offers.length)U.ctx.econ.decide(offers);
}
export function tend(L,h){
  const {T,U}=L,day=U.day(),lots=Object.values(L.s.lots);
  if(h===10)for(const a of lots)if(a.stage==='open'&&productive(a.use))manage(L,a);
  if(!U.ctx.lives?.divert||![9,15].includes(h))return;
  const offers=[],wild=lots.filter(a=>a.stage==='wild');
  for(const a of lots)if(a.stage==='open'&&services.includes(a.use)){
    if(h===9&&!['wind','power'].includes(a.use))continue;
    invite(L,a,h,offers);
  }
  if(wild.length)invite(L,wild[hash([L.s.seed,day,h])%wild.length],h,offers);
  if(offers.length)U.ctx.econ.decide(offers);
}
