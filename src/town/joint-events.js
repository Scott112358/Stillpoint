import { adult } from './circles.js';
import { fmtH, hash } from './util.js';
import { isFree } from '../lives/ambitions-plan.js';
import { season } from '../pixel/village-life.js';
import { open } from './agency-commerce.js';

export const eventAssets={
  festival:{mode:'event',volunteer:true,label:'festival kit',site:'square',price:145,
    topics:/party|parties|community|theatre|festival|celebrat|music|acting|surprise|christmas|summer fair|danc|singing|drama/i,
    trades:['builder','teacher','trader','outfitter'],tasks:['Patch the stall covers','Rebuild the stage','Test the lights'],
    activity:'organise a community event',lessons:['pitching a stall','marking out a stage','calling lighting cues']}
};

// The kit stays in Clock Square. Use the season of the performance, including
// across the last evening of summer and the first morning of winter.
const programme={
  party:{label:'Community street party',start:18,likes:/music|danc|baking/i,line:'Who knows the next dance?',detail:'Neighbours taught each other a dance.'},
  theatre:{label:'Open-air theatre',start:19,likes:/acting|read|drama|theatre/i,line:'Places, please! The tide is coming in.',detail:'The cast put on The Last Ferry.'},
  fair:{label:'Summer fair',start:15,quarter:0,likes:/garden|sport|baking/i,line:'Three hoops each. Mind the ducks!',detail:'The hoopla stall opened beside the stage.'},
  market:{label:'Christmas market',start:16,quarter:2,likes:/knit|craft|baking/i,line:'Come and see the handmade stars!',detail:'Neighbours displayed handmade decorations at the stalls.'},
  lanterns:{label:'Lantern parade',start:20,likes:/craft|paint|walk/i,line:'Hold your lantern up for the last turn!',detail:'A lantern procession circled the clock.'},
  stories:{label:'Seaside story swap',start:17,likes:/fish|read|writing/i,line:'Has anyone else seen the ghost on the pier?',detail:'Neighbours traded ghost stories about the pier.'},
  surprise:{label:'Surprise party',start:18,likes:/music|danc/i,line:'Surprise! This one’s for you.',detail:'Friends unveiled a handmade banner.'}
};

function clash(B,p,e){
  const other=B.ctx.town?.T?.projects?.cur;
  if(other?.venue===e.site&&other.dayOf===e.day&&other.start<e.end&&other.start+other.dur>e.start)return true;
  return B.rows.some(q=>q!==p&&q.event?.site===e.site&&q.event.day===e.day&&q.event.start<e.end&&q.event.end>e.start);
}

function healthy(B,n){
  return adult(n)&&!n.override&&!n.onBus&&!n.carried&&!n.driving&&!n.life?.collapsed&&!B.U.sick(n)
    &&!B.ctx.justice?.isHeld?.(n.id);
}

function free(B,n,e){
  if(!healthy(B,n))return false;
  if(e.day!==B.U.day())return true; // Today's timetable cannot predict tomorrow's shifts.
  const s=Math.max(e.start-.5,B.U.hour()),end=e.end;
  const g=B.ctx.town?.gatherings,outing=g?.plan;
  if(outing&&!outing.cancelled&&outing.day===e.day&&outing.start-.5<end&&outing.start+1.25>s
    &&outing.guests.some(x=>x.id===n.id&&x.answer==='yes'))return false;
  return !B.U.busy(n,s,end)&&!n.plan?.some(b=>b.s<end&&b.e>s&&!isFree(b))
    &&g?.free?.(n.id,s,end)!==false&&!B.ctx.town?.society?.reserved?.(n.id,s,end);
}

function slot(B,p,n,kind){
  const U=B.U,{start,quarter}=programme[kind],site=eventAssets[p.type].site;
  for(let day=U.day();day<=U.day()+1;day++){
    if(U.at(day,start)<U.now()+5400||quarter!=null&&season(day)!==quarter)continue;
    const e={day,start,end:start+1,site};
    if(!clash(B,p,e)&&free(B,n,e))return e;
  }
}

export function eventOptions(B,p,n){
  const d=eventAssets[p?.type],U=B.U;
  if(d?.mode!=='event'||p.stage!=='ready'||p.event||p.due?.length||p.lastJob===U.day()||
    !healthy(B,n)||!p.shares.some(s=>s.id===n.id)||U.weather()==='storm'||!open(B.ctx,d.site))return [];
  const choices=[];
  for(const [id,{label}] of Object.entries(programme)){
    const e=slot(B,p,n,id);
    if(!e)continue;
    if(id!=='surprise'){choices.push({id,label});continue;}
    const friends=U.list().filter(m=>m.id!==n.id&&U.aff(n.id,m.id)>=16&&U.aff(m.id,n.id)>=0&&free(B,m,e))
      .sort((a,b)=>U.aff(n.id,b.id)-U.aff(n.id,a.id));
    for(const m of friends.slice(0,3)){
      choices.push({id:'surprise-'+m.id,label:label+' for '+m.name,person:m.id});
    }
  }
  const rank=c=>{
    const d=programme[c.person?'surprise':c.id];
    const draw=c.person?U.aff(n.id,c.person)/25:d.quarter!=null?2:0;
    return draw+Number(d.likes.test([n.life?.hobbies,n.persona?.want].join(' ')))*2-
      (p.events||[]).slice(0,3).filter(x=>x.id===c.id).length*3;
  };
  return choices.sort((a,b)=>rank(b)-rank(a));
}

export function startEvent(B,p,n,choice,source){
  const selected=eventOptions(B,p,n).find(c=>c.id===choice?.id),U=B.U;
  if(!selected||n.at!==eventAssets[p.type].site||n.hidden||n.inside)
    return {status:'failed',text:'That event is no longer available here.'};
  const kind=selected.person?'surprise':selected.id;
  const e=p.event={...selected,...slot(B,p,n,kind),kind,source,host:n.id,guests:[],arrived:[]};
  p.lastJob=U.day();
  const text=n.name+' organised “'+e.label+'” at '+U.placeName(e.site)+' · Day '+e.day+' · '+fmtH(e.start)+'.';
  B.note(p,text,source,n.id);
  if(!e.person)U.news(text);
  return {status:'done',text};
}

// Decide once on departure day, using the live timetable. A surprise guest
// can decline an ordinary invitation without being told about the party.
function invite(B,p,e){
  const U=B.U,d=programme[e.kind],host=e.host;
  const score=m=>{
    const stake=p.shares.some(s=>s.id===m.id);
    return .27+.2*U.social(m)+U.aff(m.id,host)/125+(stake ? .22 : 0)+
      (d.likes.test([m.life?.hobbies,m.persona?.want].join(' ')) ? .24 : 0)-(m.needs?.stress||0)*.3;
  };
  const guests=U.list().filter(m=>m.id!==host&&U.aff(m.id,host)>=0&&free(B,m,e))
    .filter(m=>!e.person||m.id===e.person||U.aff(e.person,m.id)>0)
    .filter(m=>hash([p.id,e.id,e.day,m.id])%100<Math.min(95,score(m)*100))
    .sort((a,b)=>score(b)-score(a));
  if(e.person&&(U.aff(host,e.person)<16||!guests.some(m=>m.id===e.person)))return 'The guest of honour couldn’t join the outing.';
  if(!guests.length)return 'Nobody could join the organiser.';
  guests.sort((a,b)=>Number(b.id===e.person)-Number(a.id===e.person));
  e.guests=[host,...guests.slice(0,e.person?5:p.upgrade?15:11).map(m=>m.id)];
  if(e.person)U.remember(e.person,'I agreed to meet '+U.first(host)+' in Clock Square at '+fmtH(e.start)+'.',{about:[host]});
}

function resolve(B,p,e,reason){
  delete p.event;
  const success=!!e.began;
  const label=e.person&&!success?'Private outing':e.label;
  const text=label+' · '+(success?programme[e.kind].detail+' '+e.arrived.length+' attended.'+(reason?' '+reason:''):reason);
  p.events=[{id:e.id,day:e.day,text,success,site:e.site,actor:e.host,source:e.source,arrived:e.arrived},...(p.events||[])].slice(0,12);
  if(success)p.uses=(p.uses||0)+1;
  B.note(p,text,'local',e.host);
  if(!e.person||success)B.U.news(text);
}

function observe(B,p,e){
  const U=B.U,spot=U.placePos(e.site),h=U.hour(),present=[];
  for(const id of e.guests){
    const n=U.npc(id);
    if(!healthy(B,n)||B.ctx.town?.society?.reserved?.(id,h,e.end))continue;
    // Lives may rebuild the plan on reload. Only replace genuinely free time.
    const routed=n.plan?.some(b=>b.act==='town:festival'&&b.place===e.site&&b.s<=h&&b.e>h);
    if(!routed){
      if(free(B,n,e))B.ctx.town?.T?.attend?.divert(id,e.site,h,e.end,'festival');
      continue;
    }
    if(h<e.start||n.hidden||n.inside||n.at!==e.site||!n.position||!spot||
      Math.hypot(n.position.x-spot.x,n.position.z-spot.z)>16)continue;
    present.push(id);
  }
  e.present=present;
  if(!present.includes(e.host)||present.length<2||e.person&&!present.includes(e.person))return;
  if(!e.began){
    e.began=U.now();
    U.say(e.host,programme[e.kind].line,6);
  }
  for(const id of present){
    if(e.arrived.includes(id))continue;
    e.arrived.push(id);
    const n=U.npc(id),other=id===e.host?present.find(x=>x!==id):e.host;
    if(id!==e.host)U.bond(id,e.host,id===e.person?4:2);
    if(n.needs)n.needs.social=Math.min(1,(n.needs.social??0)+.14);
    U.remember(id,'I was at “'+e.label+'” with '+U.first(other)+'. '+programme[e.kind].detail,
      {about:[other],kind:'meeting',valence:.4,key:p.id+'/festival/'+e.day});
  }
}

// Timetables are regenerated on load. Restore the people actually there,
// without issuing fresh invitations, awarding memories or counting a second visit.
export function resumeEvents(B){
  const U=B.U,h=U.hour(),ids=[];
  for(const p of B.rows){
    const e=p.event;
    if(!e?.began||e.day!==U.day()||h<e.start||h>=e.end||p.stage!=='ready'||!eventAssets[p.type]||
      U.wet()||!open(B.ctx,e.site)||clash(B,p,e))continue;
    for(const id of e.present??e.arrived){
      const n=U.npc(id);
      if(!e.guests.includes(id)||!healthy(B,n)||n.life?.hospital||B.ctx.town?.society?.reserved?.(id,h,e.end))continue;
      if(B.ctx.lives?.divert?.(id,{kind:'leisure',place:e.site,from:e.start,until:e.end,reason:'town:festival'}))ids.push(id);
    }
  }
  if(ids.length)B.ctx.npcs?.resumeGathering?.(ids);
}

export function tickEvents(B){
  const U=B.U;
  for(const p of B.rows){
    const e=p.event;
    if(!e||eventAssets[p.type]?.mode!=='event')continue;
    if(U.now()>=U.at(e.day,e.end)){
      resolve(B,p,e,e.began?'':'The gathering ended without a confirmed turnout.');
      continue;
    }
    if(U.now()<U.at(e.day,e.start-.5))continue;
    const host=U.npc(e.host);
    const reason=p.stage!=='ready'||!open(B.ctx,e.site)||clash(B,p,e)?'The site was unavailable.':
      U.wet()?'Bad weather closed the stage.':
      !healthy(B,host)||!e.guests.length&&!free(B,host,e)?'The organiser was unavailable.':
      !e.guests.length?invite(B,p,e):null;
    if(reason)resolve(B,p,e,reason);
    else observe(B,p,e);
  }
}
