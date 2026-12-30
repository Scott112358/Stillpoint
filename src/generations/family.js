import { NAMES } from '../npc/persona.js';
import { enrol, welcome, homePlaces } from './roster.js';

export const supplies={formula:12,nappies:16};
const live=n=>n?.life&&!n.life.dead;
const unique=ids=>[...new Set(ids.filter(Boolean))];
const able=(ctx,n)=>live(n)&&!n.despawned&&!n.departed&&!n.life.collapsed&&!n.carried&&
  !n._hzHold&&!n.override?.hazard&&!ctx.justice?.isHeld?.(n.id);
export function childCarer(G,b,pram=false){
  const {ctx}=G, guardian=G.get(b.guardian);
  const ward=b.parents.map(G.get).find(n=>able(ctx,n)&&!ctx.npcs?.fireClosed?.('hospital')&&
    n.life.hospital?.reason==='Maternity · postnatal care');
  if(ward)return ward;
  if(pram && able(ctx,guardian) && !guardian.override && guardian.goalBlock?.act==='pram')return guardian;
  if(ctx.npcs?.fireClosed?.(b.home))return;
  const sitter=b.sitter?.day===G.day && b.sitter.until>G.hour && b.sitter.id;
  return unique([sitter,b.guardian,...b.parents,...b.grandparents]).map(G.get).find(n=>
    able(ctx,n)&&!n.life.hospital&&!n.override&&!n.doorScene&&!n.onBus&&!n.driving&&G.at(n,b.home));
}
const checks=[.18,.4,.61]; // fraction of a village year from conception
const stages=['booking appointment','scan','final check'];
export const weeks=p=>Math.min(40,Math.max(1,Math.floor(p.progress*52)));
export const nextVisit=p=>stages[p.visits.length]||'birth';
export const clinical=G=>(G.ctx.lives.staff('hospital')||[]).filter(n=>['doctor','registrar','nurse','nurseNight'].includes(n.jobKey));

export function planFamily(G){
  const {s}=G;
  if(G.occupied()>=G.cap){s.wait=0;return;}
  s.wait++;
  const places=homePlaces(G);
  const eligible=G.people().filter(n=>{
    const partner=G.get(n.kin.partner);
    if(!live(n)||!live(partner)||partner.kin.partner!==n.id||n.id>partner.id)return false;
    const guardian=[n,partner].find(x=>x.sex==='f'&&x.age<=42&&G.get(x.kin.partner).sex==='m')||n;
    if(G.moves?.shelter?.(guardian.home))return false;
    if(places.get(guardian.home)>=(G.beds?.(guardian.home)??5)||G.moves?.guest(n.id)||G.moves?.guest(partner.id))return false;
    return [n,partner].every(x=>x.age>=21&&x.age<=55&&x.life.health>.48&&!x.life.hospital&&
      !s.expecting.some(p=>p.parents.includes(x.id))&&!s.young.some(c=>c.parents.includes(x.id)&&c.age<2)&&
      x.kin.children.length<4 && (x.rel.get(x.kin.partner)?.aff??50)>=20);
  });
  const prospects=eligible.filter(n=>{
    const partner=G.get(n.kin.partner);
    return [n,partner].some(x=>x.age<=42) && G.seed('family:'+n.id)%10!==0;
  });
  // Individual hopes, a stable relationship and some money put by make a difference.
  function score(n){
    const partner=G.get(n.kin.partner);
    const money=G.ctx.econ.account(n.id).balance+G.ctx.econ.account(partner.id).balance;
    return n.life.happy+partner.life.happy+(money>100?.45:0)-n.kin.children.length*.38+G.seed(n.id+':'+G.day)%100/100;
  }
  const parent=prospects.sort((a,b)=>score(b)-score(a))[0];
  const spare=G.cap-G.occupied();
  const delay=Math.max(1,Math.ceil(s.rate*.12/(spare>2?2:1)),spare>2?1:2);
  if(parent && s.wait>=delay && score(parent)>.55){
    const partner=G.get(parent.kin.partner);
    const parents=[parent.id,partner.id];
    const mother=[parent,partner].find(n=>n.sex==='f'&&n.age<=42&&G.get(n.kin.partner).sex==='m');
    const p={parents,mother:mother?.id,progress:0,visits:[],started:G.day};
    s.expecting.push(p);s.wait=0;
    G.record('family',parent.name+' and '+partner.name+(mother?' are expecting a baby.':' are preparing to adopt a baby.'),parents,parent.home);
  }else if(s.wait>=(spare>=3?2:spare===2?Math.max(2,delay):Math.max(7,delay*3)) && welcome(G))s.wait=0;
}

function register(G,p,medic){
  const {s}=G, id=G.id();
  const parents=p.parents.map(G.get).filter(live);
  const guardian=G.get(p.mother)||parents[0]||G.people().find(n=>live(n)&&n.age>=21);
  if(!guardian)return;
  const sex=G.pick(['f','m'],id);
  const surname=guardian.surname;
  const first=G.pick(NAMES.kid[sex].filter(x=>!G.people().some(n=>n.name===x+' '+surname)&&!s.young.some(b=>b.first===x&&b.surname===surname)),id+'name')||G.pick(NAMES.young[sex],id);
  const siblings=unique(parents.flatMap(n=>n.kin.children));
  const grandparents=unique(parents.flatMap(n=>n.kin.parents));
  const appearance={};
  if(p.mother)for(const key of ['skin','hairColor','eyes']){
    const colour=G.pick(parents,id+key)?.look?.[key];if(colour)appearance[key]=colour;
  }
  const b={id,first,surname,sex,adopted:!p.mother,parents:p.parents,grandparents,siblings,appearance,guardian:guardian.id,home:guardian.home,
    age:0,born:s.years,birthday:G.day,formula:4,nappies:4,feeds:0,changes:0,missed:0,care:'Settling in',visits:p.visits};
  for(const n of parents)n.kin.children.push(id);
  for(const x of siblings)(G.get(x)?.kin||s.young.find(y=>y.id===x))?.siblings.push(id);
  for(const x of grandparents)G.get(x)?.kin.grandchildren.push(id);
  s.young.push(b);s.expecting=s.expecting.filter(x=>x!==p);
  // A crib reserved before a short stay becomes the baby's place on return.
  G.moves?.guest(guardian.id)?.ids.push(id);
  const where=p.mother?'hospital':b.home;
  const text=p.mother?first+' '+surname+' was born at St Agnes. '+(medic?.name||'The on-call team')+' attended.':
    parents.map(x=>x.first).join(' and ')+' welcomed '+first+' '+surname+' home through adoption.';
  G.record('birth',text,[id,...b.parents,...grandparents,medic?.id].filter(Boolean),where);
  b.assigned=G.day;assign(G,b);
}

export function maternity(G,p){
  const {day,hour,ctx}=G,mum=G.get(p.mother);
  if(!p.mother){if(p.progress>=.75)register(G,p);return;}
  if(!live(mum))return;
  const medic=clinical(G).find(n=>n!==mum);
  if(p.progress>=.75){
    if(!mum.life.hospital)ctx.lives.admit(mum,'Maternity · labour');
    if(!mum.life.hospital)return;
    if(p.labour==null)p.labour=ctx.time.worldSeconds;
    const elapsed=ctx.time.worldSeconds-p.labour;
    if(elapsed>=3600 && (medic||elapsed>=6*3600)){
      mum.life.hospital.reason='Maternity · postnatal care';
      mum.life.hospital.day=day;
      mum.life.health=Math.max(.5,mum.life.health-.04);
      register(G,p,medic);
    }
    return;
  }
  if(p.visits.length>=checks.length||p.progress<checks[p.visits.length]||hour<9||hour>=16)return;
  if(p.attempt!==day && !mum.life.hospital&&!mum.override){
    p.attempt=day;
    ctx.lives.divert(mum.id,{kind:'visit',place:'hospital',until:Math.min(18,hour+3),reason:'antenatal'});
  }
  if(!medic||p.last===day||!(mum.life.hospital||G.at(mum,'hospital')))return;
  const label=nextVisit(p);
  p.visits.push({day,staff:medic.name,label});p.last=day;
  mum.life.happy=Math.min(1,mum.life.happy+.04);
  G.record('antenatal',mum.name+' had a '+label+' with '+medic.name+' at St Agnes.',[...p.parents,medic.id],'hospital');
}

function assign(G,b){
  if(G.ctx.npcs?.fireClosed?.(b.home))return;
  const adults=unique([...b.parents,...b.grandparents,b.guardian]).map(G.get).filter(n=>live(n)&&n.age>=18);
  const available=n=>able(G.ctx,n)&&!n.life.hospital&&n.age<80&&!n.override&&
    !n.life.collecting&&!n.life.today?.pickup?.length&&!n.life.today?.patient;
  const willing=adults.filter(available);
  const local=willing.filter(n=>n.home===b.home);
  const free=local.filter(n=>!n.plan?.some(x=>x.kind==='work'&&x.s<19&&x.e>7));
  const relocating=!b.parents.some(x=>G.get(x)?.home===b.home);
  const canHost=n=>!relocating||n.home===b.home||n.home!=='park'&&
    G.ctx.town?.council?.tenure?.(n.home)?.kind!=='retirement'&&!G.moves?.busy?.(n.home)&&
    (homePlaces(G).get(n.home)||0)<(G.beds?.(n.home)??5);
  const carer=G.pick(free.length?free:local,b.id+G.day)||willing.find(canHost)||
    adults.find(n=>able(G.ctx,n)&&canHost(n)) || G.people().find(n=>live(n)&&n.age>=21&&available(n)&&canHost(n));
  if(!carer)return;
  b.guardian=carer.id;
  if(relocating)b.home=carer.home;
  if(available(carer)&&G.hour<19){
    const from=Math.max(6,G.hour+.03),until=19.8;
    if(G.ctx.lives.divert(carer.id,{kind:carer.home===b.home?'home':'visit',place:b.home,from,until,reason:'childcare'})){
      carer.life.today.caring=b.id;
      const walk=!adults.some(n=>n.life.hospital?.reason==='Maternity · postnatal care') &&
        !['rain','storm'].includes(G.ctx.world?.weather) && b.age<3 && G.seed(b.id+':walk:'+G.day)%3!==0 && from<14;
      carer.life.today.youngCare={home:b.home,walk};
      if(walk)G.ctx.lives.divert(carer.id,{kind:'stroll',place:'park',from:14,until:15.5,reason:'pram'});
    }
  }
}

export function careForChild(G,b){
  const {day,hour,ctx}=G;
  b.age=Math.max(0,G.s.years-b.born);
  if(b.age>=5-1e-8){enrol(G,b);return;}
  if(b.assigned!==day||!able(ctx,G.get(b.guardian))){
    assign(G,b);
    if(!ctx.npcs?.fireClosed?.(b.home))b.assigned=day;
  }
  const guardian=G.get(b.guardian);
  // A real carer can still read or play with a preschool child before bed.
  if(b.age>=3 && hour>=19.25 && hour<20 && b.storyDay!==day){
    const carer=childCarer(G,b);
    if(carer){
      b.storyDay=day;b.care=carer.first+' read a story';
      G.childhood.infant(b,carer,[]);
    }
  }
  // Milk feeds continue overnight. Older children eat at the three
  // mealtimes. A midnight story mustn't count as care or clear missed meals.
  if(b.age>=1 && (hour<7.25 || hour>=20 || hour>=12 && hour<12.25 || hour>=18 && hour<18.25))return;
  const slot=day*4+Math.floor(hour/6);
  if(b.slot===slot)return;
  b.slot=slot;
  const items=b.age<1?['formula','nappies']:b.age<3?['nappies']:[];
  const unsafe=ctx.npcs?.fireClosed?.(b.home);
  if(!unsafe&&hour>=7&&hour<22)for(const item of items){
    if(b[item]>5)continue;
    for(const n of unique([b.guardian,...b.parents]).map(G.get).filter(n=>able(ctx,n))){
      if(ctx.econ.buy(n.id,'supermarket',item,1,{quiet:true}).ok){b[item]+=supplies[item];break;}
    }
  }
  const present=childCarer(G,b);
  const short=items.filter(k=>b[k]<1);
  const meal=b.age>=1 && hour>=7 && hour<20;
  if(!short.length && present && meal && ctx.econ.consume && !ctx.econ.consume(b.home,{food:1}))short.push('food');
  if(present&&!short.length){
    for(const k of items)b[k]--;
    if(b.age<1||meal)b.feeds++;
    if(b.age<3)b.changes++;
    b.missed=0;
    b.care=present.first+(b.age<1?' gave a bottle and changed a nappy':meal?' helped with a meal':b.age<3?' changed a nappy':' read a story');
    G.childhood.infant(b,present,short);
    if(b.age<1)present.needs.energy=Math.max(.1,present.needs.energy-.035);
    present.life.happy=Math.min(1,present.life.happy+.012);
  }else{
    G.childhood.infant(b,null,short);
    b.missed++;b.care=short.length?'Low on '+short.join(' and '):'Waiting for a carer';
    if(able(ctx,guardian))guardian.needs.stress=Math.min(1,guardian.needs.stress+.04);
    if(b.missed>=3&&!unsafe){
      for(const k of short){
        if(k==='food'){
          const pantry=ctx.econ.pantry?.(b.home);
          if(pantry)pantry.food+=2;
        }else b[k]+=4;
      }
      b.missed=0;b.care='A health visitor called in';
      G.record('support','A health visitor checked on '+b.first+(short.length?' and brought emergency supplies.':'.'),b.parents,b.home);
    }
  }
}
