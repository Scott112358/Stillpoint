import { villageText } from '../core/village-name.js';
import { wireCivic } from './world-civic.js';
import { wireWork } from './world-work.js';
import { wireOutdoors } from './world-outdoors.js';
import { railStops } from '../core/rail-line.js';

const cautious=n=>n.traits?.some(t=>['careful','anxious','shy'].includes(t))||n.age<13;
const duty=n=>/police|medic|nurse|doctor|firefighter/.test(n.jobKey);
const crews={fire:'A fire engine',police:'A police vehicle',ambulance:'An ambulance'};

function roads(M,O){
  const ctx=M.ctx;
  // A siren has no visually identifiable source. Even those who saw the
  // crew arrive have no evidence about the caller, patient or outcome.
  for(const [name,topic,text,hearing] of [
    ['horn','traffic','A horn sounded in the street.',12],
    ['siren','emergency','A siren started up nearby.',24]
  ])O.on('life:'+name,e=>{
    if(name==='siren'&&!e.on)return;
    const event=M.newSid();
    O.near(e,{sight:0,hearing,key:name,limit:1},n=>({
      topic,event,kind:name==='horn'?'transport':'event',version:name,text,confidence:.76,everyday:true,
      reaction:duty(n)?'I’d keep the road clear.':cautious(n)?'Made me jump. I couldn’t tell why.':'Couldn’t tell where it was going.'
    }));
  });
  O.on('phones:dispatch',e=>{
    if(e.stage!=='onscene'||!crews[e.service])return;
    const v=ctx.life?.dispatch?.jobs?.find(j=>j.id===e.id)?.v;
    if(!v||v.id!==e.unit)return;
    const event=M.newSid();
    O.near({x:v.x,z:v.z},{sight:18,detail:11,key:'crew'},(n,sense)=>({
      event,topic:'emergency',version:sense==='seen'?e.service:'lights',
      text:sense==='seen'?crews[e.service]+' pulled up by the kerb.':'An emergency vehicle pulled up.',
      confidence:sense==='seen'?.93:.63,valence:-.12,
      reaction:duty(n)?'They’ll need room to work.':cautious(n)?'I’d keep clear of there for now.':'I hope everyone’s all right.'
    }));
  });
  for(const [name,version] of [['nearMiss','nearMiss'],['breakdown','hazards']])O.on('life:'+name,e=>{
    const event=M.newSid(),close=name==='nearMiss';
    O.near(e,{sight:12,detail:8,key:version,limit:2},(n,sense)=>{
      // To recognise a near miss both the pedestrian and vehicle must be visible.
      if(sense!=='seen'||close&&ctx.awareness.sense(n,{position:e.vehicle},{detail:9})!=='seen')return;
      const uneasy=cautious(n);
      return {event,version,topic:'traffic',kind:'transport',confidence:.92,valence:close?-.42:-.1,
        text:close?'A moving vehicle came very close to a pedestrian.':'A vehicle put its hazard lights on.',
        reaction:uneasy?'I’ll be extra careful crossing there.':n.life?.drives?'Worth leaving a bigger gap.':
          close?'Someone could have been hurt.':'Could be a breakdown, but I couldn’t tell.'};
    });
  });
}

function trams(M,O){
  O.on('life:trainArrived',e=>{
    const stop=railStops.find(p=>p.id===e.station);
    if(!stop)return;
    const event=M.newSid();
    O.near({x:e.x,z:e.z},{sight:14,detail:11,key:'platform',limit:1},(n,sense)=>{
      if(sense!=='seen'||n.goal?.tram)return;
      return {event,topic:'tram',version:'arrived',kind:'transport',place:stop.id,everyday:true,
        text:'The woodland tram stopped at '+villageText(stop.name)+'.',confidence:.9,valence:.1,
        reaction:n.age>65?'That would save my legs.':'I might try the tram from there.'};
    });
  });
  for(const [name,version] of [['trainBoarded','boarded'],['tramWaitEnded','waited']])O.on('npc:'+name,e=>{
    const stop=railStops.find(p=>p.id===e.from),n=e.npc,p=n?.position;
    const waited=version==='waited';
    if(!stop||!p||M.ctx.time.hold||n.inside||n.role==='story'||n.life?.collapsed||n.life?.hospital||
      Math.hypot(p.x-stop.x,p.z-stop.z)>7||(waited?n.onBus||n.hidden:!n.onBus))return;
    O.record(n,{event:M.newSid(),topic:'tram',version,kind:'transport',place:stop.id,confidence:.98,
      text:waited?'A wait at '+villageText(stop.name)+' ended without a tram ride.':'The tram picked up at '+villageText(stop.name)+'.',
      reaction:waited?(cautious(n)?'I’d rather not risk that wait again.':'I could have walked part of the way.'):
        n.age>65?'That saved my legs.':'I’d use that tram again.',valence:waited?-.28:.24},
      {key:'tram/'+version,interval:10800,limit:2});
  });
}

export function wireWorld(M,observer){
  const O={...observer,on:(name,fn)=>observer.on(name,e=>{
    if(!e?.sim&&!e?.paused&&!M.ctx.time.hold&&!M.vclock)fn(e||{});
  })};
  roads(M,O);
  trams(M,O);
  wireOutdoors(M,O);
  wireWork(M,O);
  wireCivic(M,O);
}
