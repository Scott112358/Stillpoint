import { adult } from './circles.js';
import { homeVisit, isAvailable } from './agency-actions.js';
import { clamp, hash, OUTDOOR } from './util.js';

export const careAssets={
  homehelp:{mode:'care',volunteer:true,label:'house cleaning trolley',site:'townhall',price:36,
    topics:/housework|clean|neighbour|help|carer|volunteer/i,trades:['cleaner','parent','carer'],
    tasks:['Refit the castors','Wash the mop heads and check the wringer'],activity:'help with housework by invitation',
    lessons:['wringing out a mop','washing windows','planning a cleaning round']},
  litterpick:{mode:'care',volunteer:true,label:'litter picking cart',site:'park',price:24,
    topics:/litter|clean.up|environment|beach|park|shore|wildlife|volunteer/i,trades:['cleaner','builder','fisher'],
    tasks:['True the wheels','Repair the grabbers'],activity:'clear litter from a public space',
    lessons:['using a grabber','sorting recycling','mapping litter hotspots']},
  storybox:{mode:'care',volunteer:true,label:'travelling story box',site:'library',price:20,
    topics:/compan|neighbour|lonel|book|stor(y|ies)|reading|volunteer/i,trades:['teacher','librarian','carer'],
    tasks:['Mend the case','Rebind the large print books'],activity:'read with a neighbour who wants company',
    lessons:['binding a booklet','reading aloud','listening to a story']}
};

const sites=[...OUTDOOR];
const social=n=>n.needs?.social??1;
const mess=(B,site)=>B.ctx.lives?.mess?.(site)||0;
const inNeed=(B,n,type)=>{
  if(type==='storybox')return social(n)<.4;
  const level=mess(B,n.home);
  return !!B.ctx.lives?.cleanWindows && level>=.4 && (level>=.9 || n.needs?.stress>=.4 ||
    n.needs?.energy<.4 || n.life?.today?.caring || B.U.sick(n) || B.U.comfort(n.id)<.35);
};

// One adult invites help at their own address. A private resident can
// restrict their invitation to people they know, or decline for the day.
function hosting(B,n,site,type){
  const U=B.U;
  return adult(n)&&n.home===site&&site!=='home'&&n.at===site&&n.inside&&
    !!(B.ctx.rooms?.addresses?.get(site)?.spots?.length||B.ctx.world?.interiors?.[site]?.spots?.length)&&!n.onBus&&!n.driving&&!n.carried&&
    !n.life?.hospital&&!n.life?.today?.patient&&!n.life?.collapsed&&!U.asleep(n)&&
    !n.override&&!n.chatWith&&!n.talkingToPlayer&&inNeed(B,n,type);
}

function requests(B,state){
  const U=B.U,day=U.day();
  const types=['homehelp','storybox'].filter(type=>B.rows.some(p=>p.type===type&&p.stage==='ready'));
  state.requests=state.requests.filter(r=>r.day===day&&types.includes(r.type)&&
    hosting(B,U.npc(r.person),r.site,r.type));
  if(!types.length||U.hour()<8||U.hour()>=20)return;
  const occupied=new Set(state.requests.map(r=>r.site));
  for(const n of U.list()){
    if(!n.home||n.at!==n.home||occupied.has(n.home)||state.visited.includes(n.home))continue;
    for(const type of types){
      if(!hosting(B,n,n.home,type))continue;
      const privateVisit=U.has(n,['private','shy','suspicious'])||U.social(n)===0;
      const willing=privateVisit?55:U.social(n)===1?90:75;
      if(hash([day,type,n.id,'invite'])%100>=willing)continue;
      const id=[day,type,n.id,++state.seq].join('/');
      state.requests.push({id,type,person:n.id,site:n.home,day,privateVisit});
      occupied.add(n.home);
      break;
    }
  }
}

// Count real footfall each day. The busiest site accumulates another
// wrapper overnight. Storms also leave debris along the water's edge.
export function tickCare(B){
  const U=B.U,day=U.day(),s=B.care??={};
  if(!s.litter){
    s.litter=Object.fromEntries(sites.map(site=>[site,2+hash(site)%5]));
    s.requests=[];s.seq=0;
  }
  if(s.day!==day){
    if(s.day!=null){
      const busy=sites.slice().sort((a,b)=>(s.footfall[b]||0)-(s.footfall[a]||0))[0];
      if(s.footfall[busy])s.litter[busy]=Math.min(12,s.litter[busy]+1);
    }
    s.day=day;s.footfall={};s.visited=[];s.storm=false;
  }
  if(!s.storm&&U.weather()==='storm'){
    s.storm=true;
    for(const site of ['marina','pier','promenade'])s.litter[site]=Math.min(12,s.litter[site]+2);
  }
  for(const n of U.list()){
    if(OUTDOOR.has(n.at)&&!n.hidden&&!n.inside&&n.settled)s.footfall[n.at]=(s.footfall[n.at]||0)+1;
  }
  requests(B,s);
  for(const p of B.rows){
    if(!p.slot||!['homehelp','storybox'].includes(p.type))continue;
    const n=U.npc(p.slot.id);
    if(!n||canVisit(B,n,p.slot.site))continue;
    // Release just the cancelled visit. Don't replace a new work or care commitment.
    const b=n.plan?.find(b=>b.act==='agency'&&b.kind==='visit'&&b.place===p.slot.site&&b.e>U.hour());
    if(b&&n.home)B.ctx.lives?.divert?.(n.id,{from:Math.max(b.s,U.hour()),until:b.e,kind:'home',place:n.home});
    delete p.slot;
  }
}

export function canVisit(B,n,site){
  const p=B.rows.find(p=>p.slot?.id===n.id&&p.slot.site===site&&p.slot.until>B.U.now()&&p.stage==='ready');
  const r=p&&B.care.requests?.find(r=>r.id===p.slot.choice&&r.site===site&&r.type===p.type);
  return !!r&&permitted(B,n,r);
}

function permitted(B,n,r){
  const {U,care}=B;
  return r.day===U.day()&&U.hour()>=8&&U.hour()<20&&!care.visited.includes(r.site)&&
    !B.rows.some(p=>p.slot?.site===r.site&&p.slot.id!==n.id&&p.slot.until>U.now())&&
    n.id!==r.person&&n.home!==r.site&&U.aff(r.person,n.id)>=(r.privateVisit?5:0)&&
    hosting(B,U.npc(r.person),r.site,r.type);
}

export function careOptions(B,p,n){
  const {care,U}=B;
  if(!care?.litter||p.stage!=='ready'||p.lastJob===U.day()||!adult(n))return [];
  if(p.type==='litterpick'){
    if(U.weather()==='storm')return [];
    return sites.filter(site=>care.litter[site]>0).sort((a,b)=>care.litter[b]-care.litter[a])
      .map(site=>({site,id:'pick/'+site,label:'Clear litter at '+U.placeName(site)+' ('+care.litter[site]+' left)'}));
  }
  const pinned=p.slot?.id===n.id&&p.slot.until>U.now()?p.slot.choice:null;
  const rank=r=>r.id===pinned?100:(p.type==='homehelp'?mess(B,r.site):1-social(U.npc(r.person)))+
    (B.ctx.town?.support?.bias(n,r.person,'care')||0)/60;
  return care.requests.filter(r=>r.type===p.type&&permitted(B,n,r)).sort((a,b)=>rank(b)-rank(a))
    .slice(0,5).map(({site,person,id})=>({site,person,id,
      label:U.name(person)+(p.type==='homehelp'?' asked for help cleaning':' asked to read together')}));
}

const failed=()=>({status:'failed',text:'This volunteer shift is no longer needed or available.'});

export function finishCare(B,p,n,choice,source){
  const {care,U,ctx}=B,day=U.day();
  const option=careOptions(B,p,n).find(o=>o.id===choice?.id);
  if(!option||option.person!==choice.person||option.site!==choice.site||!isAvailable(ctx,n)||
    n.at!==option.site||n.hidden&&!(option.person&&homeVisit(ctx,n))||!!n.inside===OUTDOOR.has(n.at))return failed();
  const {person,site}=option;
  let before,after,text;
  if(p.type==='litterpick'){
    before=care.litter[site];after=Math.max(0,before-5);
    care.litter[site]=after;
    const count=before-after;
    const nearby=ctx.town?.streets?.weather.clearNear(site,n,source,5-count)||0;
    text=n.name+' collected '+count+(count===1?' item':' items')+' of litter at '+U.placeName(site)+
      (after?'. '+after+' left.':'. The area is clear.')+
      (nearby?' Also cleared '+nearby+' nearby frontages.':'');
    for(const visitor of U.list()){
      if(visitor.at===site&&visitor.settled&&!visitor.inside&&!visitor.hidden&&visitor.needs)
        visitor.needs.stress=clamp((visitor.needs.stress||0)-.04);
    }
  }else{
    const host=U.npc(person);
    if(p.type==='homehelp'){
      before=mess(B,site);
      ctx.lives.cleanWindows(site);
      after=mess(B,site);
      if(!(after<before))return failed();
      text=n.name+' helped '+host.name+' clean the house and wash the windows.';
    }else{
      before=social(host);
      host.needs.social=after=clamp(before+.35);
      if(n.needs)n.needs.social=clamp((n.needs.social??.5)+.15);
      text=n.name+' and '+host.name+' read a story aloud together.';
    }
    care.visited.push(site);
    care.requests=care.requests.filter(r=>r.site!==site);
    if(host.needs)host.needs.stress=clamp((host.needs.stress||0)-.12);
    ctx.town?.support?.give({id:'volunteer/'+option.id,from:n,to:host,kind:'care',
      text:p.type==='homehelp'?'Helped clean the house and wash the windows.':'Spent time reading aloud together.'});
    U.bond(person,n.id,3);
    U.remember(person,text,{kind:'project',about:[n.id],valence:.5});
    B.record(person,text,{kind:'volunteer',link:p.id,person:n.id,source});
  }
  p.lastJob=day;p.uses=(p.uses||0)+1;
  (p.events??=[]).unshift({day,text,site,person,actor:n.id,source,before,after});
  p.events.length=Math.min(16,p.events.length);
  B.note(p,text,source,n.id);
  return {status:'done',text};
}
