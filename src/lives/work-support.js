import { clamp, hash } from '../town/util.js';
import { ROLE_OF } from './data.js';
import { thankYou, supportCurrent } from '../npc/support-talk.js';

// A colleague can take a little extra work so someone beside them can
// pause. Neither changes shift, leaves the workplace or earns extra pay.
const tasks={
  office:'took over the filing',bank:'sorted the paperwork',townhall:'sorted the forms',
  cafe:'cleared the tables',pub:'collected the glasses',bakery:'packed the orders',
  cornershop:'unpacked the deliveries',market:'sorted the crates',library:'shelved the returns',
  supermarket:'restocked the shelves',boutique:'folded the clothes',outfitters:'tidied the racks',
  hospiceshop:'sorted the donations',lifeboatshop:'restocked the shelves'
};
const publicCounter=new Set(['cafe','pub','bakery','cornershop','market','library',
  'supermarket','boutique','outfitters','hospiceshop','lifeboatshop']);
function ready(S,n,place){
  const b=n&&S.blockNow(n);
  return n?.age>=18&&n.role==='townsfolk'&&ROLE_OF[n.jobKey]?.[0]===place&&n.life?.shift?.place===place&&n.at===place&&
    b?.kind==='work'&&b.place===place&&!b.cover&&!b.late&&b.act!=='covering'&&
    n.inside&&n.settled&&!n.override&&!n.onPhone&&!n.chatWith&&!n.talkingToPlayer&&!n.tableRun&&
    !n.life.dead&&!n.life.hospital&&!n.life.collapsed&&!n.life.today.off&&!n.life.today.sick&&
    !n.departed&&!n.despawned&&!S.ctx.justice?.isHeld?.(n.id);
}
function together(S,n,p,place){
  return n!==p&&ready(S,p,place)&&S.ctx.awareness?.canSee?.(n,p,undefined,4)&&
    S.ctx.awareness.canSee(p,n,undefined,4)&&!S.ctx.minds?.avoids?.(n.id,p.id)&&
    !S.ctx.minds?.avoids?.(p.id,n.id);
}
const canHelp=n=>n.needs?.energy>.35&&n.needs.hunger<.82&&n.needs.stress<.56;

// Colleagues do not normally start street conversations on a shift. A
// short acknowledgement can wait for a quiet moment after the handover.
function acknowledge(S,n,place,note){
  const peer=S.byId.get(note.helper),now=S.now();
  if(now-note.t<900||!n.say||n.speaking||peer?.speaking||!together(S,n,peer,place)||
    n.needs.stress>.7||n.needs.energy<.2||peer.life.today.breather)return;
  delete n.life.today.acknowledge;
  const quiet=n.traits?.some(t=>['shy','guarded','aloof'].includes(t));
  if(hash([note.id,'thanks'])%100>=(quiet?35:75))return;
  const out=thankYou(S.ctx,n,peer.id);
  if(out?.support.id!==note.id||!supportCurrent(S.ctx,out))return;
  n.say(out.say,3);
  supportCurrent(S.ctx,out,true);
}

export function shareWork(S,n,activity){
  const ctx=S.ctx,s=ctx.town?.support,today=n.life.today,job=today.breather;
  if(!s||ctx.time.paused||ctx.time.hold)return;
  const place=activity.place,now=S.now();
  if(S.ff||ctx.catchingUp||!activity.onShift||!Object.hasOwn(tasks,place)||!ready(S,n,place)){
    delete today.breather;
    return;
  }
  if(job){
    const p=S.byId.get(job.helper),elapsed=now-job.t;
    if(job.place!==place||elapsed<0||elapsed>660||n.life.shift.t>job.t||!together(S,n,p,place)||
      p.life.shift.t>job.t||p.life.today.extraTask!==job.id||!canHelp(p)){
      delete today.breather;
      return;
    }
    if(elapsed<300)return;
    delete today.breather;
    p.needs.energy=clamp(p.needs.energy-.025);
    n.needs.energy=clamp(n.needs.energy+.035);
    n.needs.stress=clamp(n.needs.stress-.07);
    const help=s.give({id:job.id,from:p,to:n,kind:'work',place,
      witnesses:publicCounter.has(place)?ctx.npcs.list.filter(w=>w.at===place&&w.age>=18).map(w=>w.id):undefined,
      text:p.first+' '+tasks[place]+' so '+n.first+' could take a breather.'});
    if(help?.grateful)today.acknowledge={id:job.id,helper:p.id,t:now};
    return;
  }
  if(today.acknowledge)acknowledge(S,n,place,today.acknowledge);
  if(today.askedWork||today.extraTask&&now-(today.extraTaskAt??now)<5400||now-n.life.shift.t<3600||
    !(n.needs?.stress>=.4||n.needs?.energy<=.36)||S.blockNow(n).e-S.hour()<.2)return;
  // Ask once, in person. The requester knows their own ties and experience,
  // not a colleague's reserves or whether they would agree.
  const score=p=>(n.rel.get(p.id)?.aff||0)+s.trust(n,p);
  const p=S.services.staffBy?.get(place)?.filter(p=>n.rel?.has(p.id)&&score(p)>=5&&
    together(S,n,p,place)).sort((a,b)=>score(b)-score(a))[0];
  if(!p)return;
  const id=['breather',S.day(),n.id,p.id].join('/');
  today.askedWork=id;
  if(!s.request({id,from:n,to:p,kind:'work'}))return;
  const other=p.life.today,aff=p.rel?.get(n.id)?.aff;
  if(!(aff>=0)||other.extraTask||other.breather||!canHelp(p)||S.blockNow(p).e-S.hour()<.2)return;
  const warm=p.traits?.some(t=>['kind','generous','loyal','friendly'].includes(t));
  const chance=clamp(40+Math.min(30,aff)+(warm?12:0)+s.bias(p,n,'work')*2,5,92);
  if(hash(id)%100>=chance)return;
  other.extraTask=id;
  other.extraTaskAt=now;
  today.breather={id,helper:p.id,t:now,place};
}
