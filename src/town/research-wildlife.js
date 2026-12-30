import { parcels, wooded } from '../core/woodland.js';
import { songbird } from '../core/songbird.js';
import { uses, usable } from './land-use.js';
import { fmtH } from './util.js';

export const near=(n,p,d)=>p&&Math.hypot(n.position.x-p.x,n.position.z-p.z)<=d;
export const outside=(ctx,n)=>!n.inside&&!ctx.world?.isIndoors?.(n.position.x,n.position.z,n.position.y);
export function visible(ctx,n,p,d){
  return near(n,p,d)&&ctx.awareness?.sense?.(n,{position:p},{sight:d,detail:d,peripheral:2.6})==='seen';
}
export function indoors(ctx,n,id){
  return n.inside&&n.at===id&&n.settled&&ctx.world?.isIndoors?.(n.position.x,n.position.z,n.position.y)===id;
}
export function sight(ctx,topic,id,title,place,text,data={}){
  const {day,hour}=ctx.time;
  return {id,topic,title,place,note:{event:'field/'+id+'/'+day,mode:'seen',source:'self',
    place,text:fmtH(hour)+' · '+text,...data}};
}

const waymark=p=>({x:p.x-2,z:p.z+5.7});
const where={duck:'park',pigeon:'square',gull:'promenade'};
const names={duck:'ducks',pigeon:'pigeons',gull:'gulls',doe:'deer',hare:'hares',fox:'foxes'};
const motions={swim:'swimming',peck:'pecking',perch:'perched',walk:'walking',rest:'resting'};
function animal(ctx,n,a,p){
  if(!a.position||a.alive===false||a.hidden||a.raw?.carried||a.flying||!visible(ctx,n,a.position,10))return;
  const place=p?.id||where[a.kind],location=p?.name||ctx.layout?.place?.(place)?.name;
  if(!location||!names[a.kind])return;
  const movement=motions[a.mode]||(a.moving?'moving':'in view');
  const title=names[a.kind]+' at '+location;
  return sight(ctx,p?'wildlife':'birds',a.kind+'/'+place,title[0].toUpperCase()+title.slice(1),place,
    'I saw a '+a.species+' '+movement+' at '+location+'.',{version:movement,animal:a.id});
}
export function wildlife(ctx,n){
  const out=[];
  if(ctx.time.daylight<.15||ctx.world?.weather==='storm')return out;
  for(const p of parcels){
    if(!near(n,p.gate,13))continue;
    const b=songbird(ctx,p);
    if(b&&visible(ctx,n,b.position,11)){
      const title='The '+b.species+' at '+p.name;
      out.push(sight(ctx,'birds','songbird/'+p.id,title,p.id,
        'A '+b.species+' was '+b.mode+' beside the gate at '+p.name+'.',
        {animal:'songbird/'+p.id,version:b.mode,species:b.species}));
    }
    const lot=ctx.town?.land?.get?.(p.id);
    if(!lot||!wooded(lot))continue;
    for(const a of ctx.animals?.wild||[]){
      if(!a.position||!near(a,p.gate,8))continue;
      const seen=animal(ctx,n,a,p);
      if(seen&&!out.some(x=>x.id===seen.id))out.push(seen);
    }
    if(visible(ctx,n,waymark(p),6)){
      const note=p.protected?'a permanent sanctuary':uses[lot.use]?.toLowerCase();
      if(note)out.push(sight(ctx,'history','register/'+p.id,'The land register at '+p.name,p.id,
        'At the gate of '+p.name+' the register listed '+note+'.',{version:lot.use}));
    }
  }
  for(const a of ctx.life?.birds?.animals||[]){
    const place=where[a.kind];
    if(!place||!near(n,a,10)||!near(n,ctx.layout?.place?.(place)?.center,place==='promenade'?44:33)||
       out.some(x=>x.id===a.kind+'/'+place))continue;
    const resident=ctx.animals?.get?.(a.id);
    if(resident){
      const seen=animal(ctx,n,resident);
      if(seen)out.push(seen);
    }
  }
  return out;
}

// An application identifies exactly one parcel. Old notices remain dated
// evidence, never a licence to campaign against another site's applicant.
function proposal(ctx,p){
  const land=ctx.town?.land,m=land?.s?.pending,a=land?.get?.(p.id);
  return m?.id===p.id&&usable(p,m.use)&&!['reserve','forestry'].includes(m.use)&&
    a?.stage==='wild'&&a.use==='woodland'&&m.day<=ctx.time.day?m:null;
}
const ownSight=a=>a?.mode==='seen'&&a.source==='self'&&!a.private&&!a.doubted&&!a.corrected&&!a.partial;
function habitat(subject){
  if(!['birds','wildlife'].includes(subject.topic))return;
  const a=subject.origin;
  if(!ownSight(a)||!a.animal||a.place!==subject.place||a.event!=='field/'+subject.id+'/'+a.day)return;
  return parcels.find(p=>p.id===subject.place);
}
export function habitatRisk(ctx,subject){
  const p=habitat(subject),m=p&&proposal(ctx,p),r=subject.risk;
  return !!(m&&ownSight(r)&&r.threat&&r.place===p.id&&r.application===m.day&&r.use===m.use&&
    r.event==='notice/'+p.id+'/'+m.use+'/'+m.day&&subject.origin.t<=r.t&&r.t<=ctx.time.worldSeconds);
}
export function checkRegister(ctx,n,s){
  const p=habitat(s);
  if(!p||!near(n,p.gate,7)||ctx.time.daylight<.15)return;
  const land=ctx.town?.land?.get?.(p.id);
  if(!land)return;
  const forest=wooded(land);
  if(!visible(ctx,n,forest?waymark(p):p.gate,6))return;
  const m=proposal(ctx,p);
  if(m){
    if(habitatRisk(ctx,s))return;
    return {mode:'seen',source:'self',place:p.id,event:'notice/'+p.id+'/'+m.use+'/'+m.day,
      application:m.day,use:m.use,threat:true,version:'proposed',
      text:'The gate notice at '+p.name+' proposed a '+uses[m.use].toLowerCase()+
        '. This could remove trees where I watched wildlife. A vote was still due when I checked.'};
  }
  if(!s.risk?.threat&&(forest||s.risk?.version==='cleared'))return;
  return {mode:'seen',source:'self',place:p.id,event:'review/'+p.id+'/'+ctx.time.day,threat:false,
    version:forest?'ended':'cleared',text:forest?'The earlier proposal was no longer on display at '+p.name+'.':
      'The trees had been cleared at '+p.name+'. I cannot say where the animals went.'};
}
