import { parcels, treeCover } from '../core/woodland.js';
import { isFree, freeWindows } from '../lives/ambitions-plan.js';
import { free, isAvailable } from './agency-actions.js';
import { hash } from './util.js';
import { wildlife, near, outside } from './research-wildlife.js';
import { fieldwork } from './heritage-fieldwork.js';

const byId=new Map(parcels.map(p=>[p.id,p]));
const purpose='watching the birds';
const partners=(a,b)=>a.age>=18&&b.age>=18&&a.kin?.partner===b.id&&b.kin?.partner===a.id;
const there=(H,n,p)=>H.list(n).find(r=>r.kind==='place'&&r.place===p.id);
function partnerWatch(H,a,b,p,bird){
  const asked=H.U.blockAt(b,H.U.hour())?.birdLeader===b.id;
  if(!partners(a,b)||there(H,a,p)||there(H,b,p)||!(asked?H.agrees(b,a,'place'):H.agrees(a,b,'place'))||
    H.list(a).length>=10||H.list(b).length>=10)return;
  const id=['birds',p.id,H.U.day(),a.id,b.id].join('/'),title='The '+bird+' at '+p.name;
  const lines=['I remember how quiet we both went when we spotted the '+bird+'.',
    'We watched the '+bird+' together. It’s the company I’ll remember.'];
  if(!H.ctx.town.memories?.share(a,b,{id,kind:'place',place:p.id,detail:title,private:true},
    lines.map((text,i)=>({text,feeling:i?'close':'peaceful',meaning:i?78:68}))))return;
  for(const [n,m,i] of [[a,b,0],[b,a,1]]){
    H.adopt(n,{id,title,kind:'place',place:p.id,bird,partner:m.id,
      partnerName:m.first,partnerKey:H.key(m)},null,null,id,lines[i],
      i?'I’d like to come back here together.':'I want to see when the birds come to feed.');
    H.ctx.town.attachment?.contact(n,m,{id,kind:'visit',place:p.id,quality:2,text:lines[i]});
  }
}
function teach(H,a,b,p,bird){
  const source=there(H,a,p);
  if(!source||source.bird!==bird||H.U.dayOf(source.learned)>=H.U.day()||
    there(H,b,p)||H.list(b).length>=10||!H.family(a,b)||!H.agrees(a,b,'place'))return;
  const lost=source.partner&&H.ctx.town.attachment?.get(a,source.partner);
  const late=lost?.phase==='grieving'&&lost.loyalty?.loss?.t>=source.learned&&
    (!H.U.npc(source.partner)||H.key(source.partner)===source.partnerKey&&H.U.npc(source.partner).life.dead);
  const idea={kind:'place',place:p.id,bird,id:source.id,title:source.title};
  const history=late?'I used to watch birds here with my late partner '+source.partnerName+'.':
    source.teacher?'I learned to watch here from '+source.teacherName+'.':'I’ve watched birds at this gate before.';
  const story=a.first+' told me, “'+history+'”';
  const tip='stand still and look low beside the gate';
  const mine='I showed '+b.first+' how to '+tip+'. '+history;
  const theirs='I saw a '+bird+' at '+p.name+'. '+story;
  const id=['watch',p.id,H.U.day(),a.id,b.id].join('/');
  if(!H.ctx.town.memories?.share(a,b,{id,kind:'place',place:p.id,private:true,detail:source.title},
    [{text:mine,feeling:late?'bittersweet':'proud',meaning:80},
      {text:theirs,feeling:'fascinated',meaning:66}]))return;
  H.adopt(b,idea,source,a,id,story,hash(b.id)%2?
    'I want to come back and see what changes here.':'I like the stillness before I spot the bird.');
  H.ctx.town.memories.recall(a,source.memory,{cue:p.name,text:history});
}

// Require two successive samples in sight of the same living bird. No
// partial observation survives off-line catch-up, movement or reloading.
export function watch(H,all){
  const ctx=H.ctx,t=H.U.now(),now=new Map(),visitors=new Map();
  for(const n of all){
    const p=byId.get(n.at);
    if(!p||!n.position||!n.settled||n.hidden||!H.ready(n)||!near(n,p.gate,4)||!outside(ctx,n))continue;
    const block=H.U.blockAt(n,H.U.hour());
    if(block?.place!==p.id||!isFree(block)&&!['research',purpose].includes(block.act))continue;
    const observed=wildlife(ctx,n).find(x=>x.id==='songbird/'+p.id);
    if(!observed)continue;
    const key=H.key(n),last=H.watching.get(key),bird=observed.note.species;
    now.set(key,{p,t,bird,n});
    if(!last||last.n!==n||last.p!==p||last.bird!==bird||t-last.t<540||t-last.t>660)continue;
    const others=visitors.get(p)||[];
    for(const m of others){
      if(!ctx.awareness?.canSee?.(n,m,undefined,4)||!ctx.awareness.canSee(m,n,undefined,4))continue;
      if(partners(n,m))partnerWatch(H,m,n,p,bird);
      else if(H.family(n,m))teach(H,n,m,p,bird);
      else if(H.family(m,n))teach(H,m,n,p,bird);
    }
    others.push(n);visitors.set(p,others);
  }
  H.watching=now;
  for(const [p,people] of visitors)for(const n of people){
    const r=there(H,n,p);
    if(!r||H.U.dayOf(r.fieldTime??-1)===H.U.day())continue;
    r.fieldTime=t;
    H.practise(n,r,p.name,'I came back to watch the '+r.bird+' at '+p.name+'.');
    fieldwork(H,n,r,p);
  }
}

// A family can arrange a walk over breakfast or after sharing Sunday
// lunch. Keep the whole existing visit and any other commitments intact.
function finishing(n,b,h,day){
  if(!b||!n.inside||!n.settled||b.place!==n.at||b.e-h>.5||n.doorScene)return false;
  if(b.kind==='home'&&b.act==='morning')return !n.life.acts?.some(a=>a.s<=h&&a.e>h&&
    /shower|bath|loo|asleep/.test(a.act));
  return ['hosting','guest'].includes(b.act)&&b.meal==='sunday'&&
    n.life.served?.day===day&&n.life.served.m?.sunday;
}
function available(H,n){
  const h=H.U.hour(),ctx=H.ctx,b=H.U.blockAt(n,h),life=n.life;
  return n.settled&&n.position&&H.ready(n)&&!life.today?.off&&
    !life.today?.youngCare&&!life.today?.expecting&&!life.today?.strike&&!life.ill&&
    !life.today?.pickup?.some(x=>x.s<h+4&&x.s+1>h)&&
    !(n.needs?.energy<.4||n.needs?.hunger>.68||life.health<.55)&&
    b&&b.place===n.at&&!b.escort&&(isFree(b)&&isAvailable(ctx,n)||finishing(n,b,h,H.U.day()));
}
function together(H,n,p){
  if(!p||p.at!==n.at||!available(H,p)||!H.open(n,p))return false;
  if(n.home===n.at&&n.home===p.home&&n.inside&&p.inside)return true;
  const h=H.U.hour(),a=H.U.blockAt(n,h),b=H.U.blockAt(p,h);
  if(H.family(n,p)&&finishing(n,a,h,H.U.day())&&finishing(p,b,h,H.U.day())&&
    a.meal==='sunday'&&b.meal==='sunday'&&
    (a.act==='hosting'&&a.guests?.includes(p.id)&&b.host===a.host||
      b.act==='hosting'&&b.guests?.includes(n.id)&&a.host===b.host))return true;
  return p.age>=18&&!p.inside&&!n.inside&&H.ctx.awareness?.canSee?.(n,p,undefined,4);
}
function plan(H,party,p){
  const ctx=H.ctx,h=H.U.hour(),day=H.U.day(),lot=ctx.town.land.get(p.id);
  if(!lot||treeCover(p,lot,day)<.35)return;
  const start=Math.max(h,...party.map(n=>{
    const b=H.U.blockAt(n,h);
    return finishing(n,b,h,day)?b.e:h;
  }));
  const [leader,learner]=party;
  const escort=learner?.age<18&&{leader:leader.id,children:[learner.id],heritage:true};
  const destination=escort&&leader.home!==learner.home?ctx.layout?.placePos?.(learner.home):null;
  if(escort&&leader.home!==learner.home&&!destination)return;
  const travel=Math.max(...party.map(n=>Math.hypot(n.position.x-p.gate.x,n.position.z-p.gate.z)*
    1.7*(ctx.time.timeScale||20)/(3600*(n.walkSpeed||1.25))));
  const back=destination?Math.max(...party.map(n=>Math.hypot(destination.x-p.gate.x,destination.z-p.gate.z)*
    1.7*(ctx.time.timeScale||20)/(3600*(n.walkSpeed||1.25)))):travel;
  const until=start+travel+.8,end=until+back+.15;
  const clear=n=>{
    const window=freeWindows(n.plan,start,end+.05)[0];
    const after=start>h?!H.U.busy(n,start,end)&&!ctx.town.society?.reserved?.(n.id,start,end)&&
      ctx.town.gatherings?.free?.(n.id,start,end)!==false:free(ctx,n,end);
    return window&&window[0]<=start&&window[1]>=end+.05&&after&&
      !n.plan.some(b=>b.s<end&&b.e>h&&(b.escort||b.kind==='away'||
        b.e<=start&&!isFree(b)&&!finishing(n,b,h,day)));
  };
  if(end>18||party.some(n=>!clear(n)||
    n.life.acts?.some(a=>a.s<end&&a.e>start&&(a.cook||a.eat||a.chore||/shower|bath|loo|homework|lunch|breakfast/.test(a.act)))))return;
  if(escort&&!destination&&party.some(n=>H.U.blockAt(n,h).kind!=='home'))return;
  // Don't leave children at home without cover to take a leisure trip.
  for(const home of new Set(party.map(n=>n.home))){
    const remaining=ctx.npcs.list.filter(n=>n.home===home&&!party.includes(n)&&!n.life?.dead&&
      !n.life?.hospital&&!n.departed&&!n.despawned);
    if(remaining.some(n=>n.age<12&&n.plan?.some(b=>b.kind==='home'&&b.s<end&&b.e>h))&&
      !remaining.some(n=>n.age>=18&&!n.life?.collapsed&&n.inside&&n.at===home&&
        n.plan?.some(b=>b.kind==='home'&&b.s<=h&&b.e>=end)))return;
  }
  for(const n of party)H.attempts.set(H.key(n),day);
  const original=party.map(n=>({plan:n.plan.map(b=>({...b})),acts:n.life.acts}));
  function rollback(){
    party.forEach((n,i)=>{n.plan=original[i].plan;n.life.acts=original[i].acts;});
  }
  for(const n of party){
    if(!ctx.lives.divert(n.id,{kind:'leisure',place:p.id,from:start>h?start:h+.02,until,reason:purpose}))return rollback();
    const booked=H.U.blockAt(n,start+.1);
    if(booked?.act!==purpose)return rollback();
    booked.birdLeader=leader.id;
    if(!escort)continue;
    if(!ctx.lives.divert(n.id,{kind:learner.home===n.home?'home':'visit',place:learner.home,from:until,until:end,reason:'returning from birdwatching'}))
      return rollback();
    const out=H.U.blockAt(n,start+.1),back=H.U.blockAt(n,until+.05);
    if(out?.act!==purpose||back?.act!=='returning from birdwatching')return rollback();
    out.escort=back.escort=escort;
  }
  return true;
}
export function walks(H,all){
  const ctx=H.ctx,h=H.U.hour(),day=H.U.day();
  if(!ctx.town?.land?.get||!ctx.lives?.divert||h<7||h>16||ctx.world?.weather==='storm'||
    ctx.time.daylight<.15||ctx.time.daylight==null)return;
  for(const n of all){
    if(n.age<18||!n.kin||
      H.attempts.get(H.key(n))>day-4||!available(H,n))continue;
    const known=H.list(n).filter(r=>r.kind==='place'&&H.U.dayOf(r.last)<day-2);
    const r=known[hash([n.id,day])%known.length];
    const interested=n.life.hobbies?.some(h=>h==='birds'||h==='birdwatching')||n.traits?.includes('nature-loving');
    if(hash([n.id,day,'outing'])%100>=(r?36:13)+(interested?20:0))continue;
    const partner=H.U.npc(n.kin.partner);
    const pupil=r&&byId.has(r.place)&&[...(n.kin.grandchildren||[]),...(n.kin.children||[])].map(H.U.npc)
      .find(p=>p&&H.family(n,p)&&!there(H,p,byId.get(r.place))&&together(H,n,p)&&H.agrees(n,p,'place'));
    const companion=pupil||(partner&&partners(n,partner)&&together(H,n,partner)&&H.agrees(n,partner,'place')&&partner);
    if(!companion&&!r||companion&&H.attempts.get(H.key(companion))>day-4)continue;
    const distance=p=>Math.hypot(p.gate.x-n.position.x,p.gate.z-n.position.z);
    const p=r?byId.get(r.place):[...parcels].sort((a,b)=>distance(a)-distance(b))[hash(n.id)%3];
    if(p)plan(H,companion?[n,companion]:[n],p);
  }
}
