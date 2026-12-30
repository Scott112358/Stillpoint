import { OUTDOOR, makeU, DAY, clamp, hash } from './util.js';
import { estranged } from './estrangement.js';

export const venues=new Set([...OUTDOOR,'cafe','pub','library']);
const available=n=>n?.role==='townsfolk'&&n.age>=18&&!n.life?.dead&&!n.despawned&&!n.departed&&
  !n.hidden&&!n.extHidden&&!n.onBus&&!n.driving&&!n.carried&&!n.override&&!n.life?.hospital&&!n.life?.collapsed;

export function atPlace(ctx,n,place){
  const p=n?.position;
  if(!p||n.at!==place||!available(n))return false;
  if(!OUTDOOR.has(place))return !!n.inside&&ctx.world?.isIndoors?.(p.x,p.z,p.y)===place;
  const q=makeU(ctx).placePos(place);
  return !n.inside&&q&&Math.hypot(p.x-q.x,p.z-q.z)<=8;
}
export function distant(ctx,n,p){
  if(!n||!p||estranged(ctx,n,p)||ctx.minds?.avoids?.(n.id,p.id)||ctx.generations?.bonds?.get?.(n,p)?.hurt)return true;
  const r=ctx.town?.attachment?.get?.(n,p);
  return r&&(['grieving','distant','away'].includes(r.phase)||r.noContactUntil>ctx.time.worldSeconds||r.spaceUntil>ctx.time.worldSeconds);
}
export function canShare(ctx,a,b,place){
  return a!==b&&venues.has(place)&&atPlace(ctx,a,place)&&atPlace(ctx,b,place)&&
    Math.hypot(a.position.x-b.position.x,a.position.z-b.position.z)<=7&&
    ctx.awareness?.canSee?.(a,b)!==false&&ctx.awareness?.canSee?.(b,a)!==false&&
    !distant(ctx,a,b)&&!distant(ctx,b,a);
}

// Interpretation depends on the speaker, never an assertion about the other person's feelings.
export function impression(M,n,p,kind,place,i,event){
  const U=M.U,name=U.first(p.id),where=U.placeName(place);
  const strained=n.needs?.stress>.68||n.needs?.energy<.22;
  const quiet=U.social(n)===0||U.has(n,['shy','quiet','anxious']);
  const welcomed=n.needs?.social<.32||U.social(n)===1;
  const meaning=clamp(30+U.aff(n.id,p.id)*.45+(welcomed?12:0)+(strained?-8:0)+
    (kind==='wedding'?40:event.first?32:kind==='date'?15:kind==='outing'?10:0),12,94);
  const feeling=strained?'torn':quiet?'reflective':welcomed?'grateful':'fond';
  const when=U.hour()>=17?'evening':U.hour()<12?'morning':'afternoon';
  const opening=kind==='wedding'?'Our wedding at '+where:
    kind==='date'?'Our '+(event.first?'first ':'')+'date at '+where:'That '+when+' at '+where;
  const note=strained?
    (i?'I was a bit on edge. I wish I could have relaxed.':'I had so much on my mind that day.'):
    quiet?(i?'I keep coming back to that place in my head.':'I liked having some time with '+name+' without a fuss.'):
    welcomed?(i?'I needed that bit of company.':'I felt so much better for seeing '+name+'.'):
    (i?'It’s the time we made for each other that I remember.':'I think of '+name+' when I picture that place.');
  return {meaning,feeling,text:opening+'. '+note};
}

function leisure(M,n){
  const b=M.U.blockAt(n,M.U.hour());
  return n.settled&&available(n)&&venues.has(n.at)&&b&&!b.amb&&!n.tableRun&&!n.onPhone&&
    !['work','school','rounds','patrol','patient','errand','sleep','away'].includes(b.kind)&&
    !(b.act||'').startsWith('town:')&&!n._promise&&!n.talkingToPlayer;
}

function memorable(M,a,b){
  const U=M.U;
  if(!canShare(M.ctx,a,b,a.at)||Math.min(U.aff(a.id,b.id),U.aff(b.id,a.id))<12)return;
  if(M.list(a).some(e=>e.person===b.id&&e.place===a.at&&
    (U.day()-e.day<28||e.tradition&&e.tradition.state!=='ended')))return;
  return M.meeting(a,b,U.hour()>=17?'evening':'company',a.at);
}
export function sharedChat(M,{a,b,lines}){
  if(!M.live()||!a||!b||!(lines?.length>1)||!leisure(M,a)||!leisure(M,b))return;
  memorable(M,a,b);
}
// An accepted breather, after the extra task actually finished. Never infer a
// weekly outing from time on shift or record what a colleague was struggling with.
export function sharedWork(M,{from,to,id,kind}){
  if(kind!=='work'||!M.live())return;
  const {ctx,U}=M,a=U.npc(from),b=U.npc(to),place=a?.at;
  if(!place||!atPlace(ctx,a,place)||!atPlace(ctx,b,place)||distant(ctx,a,b)||distant(ctx,b,a)||
    M.list(a).some(e=>e.kind==='work'&&e.person===to&&U.day()-e.day<28))return;
  const receipt=ctx.town?.support?.list?.(to)?.find(r=>r.id===id&&r.from===from&&r.to===to);
  if(!receipt?.grateful||!ctx.awareness?.canSee?.(a,b)||!ctx.awareness.canSee(b,a))return;
  M.share(a,b,{id:'hand/'+id,kind,place,private:true,detail:'A short break on shift'},[
    {text:'I took a turn for '+b.first+'. It felt good to be someone they could ask.',feeling:'useful',meaning:42},
    {text:a.first+' stepped in for me. That little breather made such a difference.',feeling:'grateful',meaning:51}
  ]);
}
// Home meals use the kitchen's attendance and funded portions. There may
// be no rendered interior. Remember only two plates from this exact tray.
export function dinner(M,n,meal,place,tray){
  const {U}=M,t=U.now(),d=U.day();
  const here=x=>x?.age>=6&&x.at===place&&x.inside&&x.home===place&&!x.life?.dead&&!x.life?.hospital&&
    !x.carried&&!x.override&&!x.onBus&&!x.life?.collapsed&&!x.doorScene&&!x.onPhone&&
    x.life?.acts?.some(a=>a.s<=U.hour()&&a.e>U.hour()&&a.eat===meal);
  if(!M.live()||!here(n))return;
  const plates=M.plates.get(tray)||new Map();
  if(plates.has(n))return;
  plates.set(n,t);M.plates.set(tray,plates);
  for(const [p,at] of plates){
    if(n===p||at>t||t-at>600||!here(p)||distant(M.ctx,n,p)||distant(M.ctx,p,n)||
      ![n.id,p.id].includes(tray.cook)||[n.id,p.id].includes(tray.recipe?.pupilId)||
      Math.min(U.aff(n.id,p.id),U.aff(p.id,n.id))<15)continue;
    const earlier=M.list(n).find(e=>e.person===p.id&&e.kind==='table'&&e.place===place);
    if(earlier&&d-earlier.day<28){
      if(d>earlier.day&&earlier.lastRecall==null)M.recall(n,earlier.id,{cue:'dinner',text:'Another meal together brought back that day with '+p.first+'.'});
      continue;
    }
    const [cook,guest]=n.id===tray.cook?[n,p]:[p,n];
    const id=['table',d,cook.id,guest.id].join('/');
    if(meal!=='sunday'&&hash(id)%100>=35+U.aff(n.id,p.id)/4)continue;
    M.share(cook,guest,{id,kind:'table',place,private:true,detail:'A meal together at home'},[
      {text:'I remember making that meal and sitting down with '+guest.first+'.',feeling:'content',meaning:43},
      {text:cook.first+' made our meal. Being together at home is what stays with me.',feeling:'warm',meaning:48}
    ]);
  }
}
// A settled visit and a mutual tie, sampled twice. No reconstructed contact on a clock jump.
export function sampleCompany(M,all){
  const buckets=new Map(),now=M.U.now(),next=new Map();
  for(const n of all){
    if(!leisure(M,n))continue;
    const people=buckets.get(n.at)||[];
    for(const p of people){
      if(M.U.aff(n.id,p.id)<15||M.U.aff(p.id,n.id)<15||!canShare(M.ctx,n,p,n.at))continue;
      const key=[n.at,...[n.id,p.id].sort()].join('/'),then=M.seen.get(key);
      if(now-then>=550&&now-then<=700)memorable(M,n,p);
      next.set(key,now);
    }
    people.push(n);buckets.set(n.at,people);
  }
  M.seen=next;
}
export function missedCue(M,n,e){
  if(e.private&&['recipe','place','table'].includes(e.kind))return;
  const U=M.U,y=M.ctx.generations?.s?.years;
  if(n.settled&&atPlace(M.ctx,n,e.place)&&U.now()-e.t>DAY)
    return {cue:'place',text:'Back at '+U.placeName(e.place)+', I thought of '+e.name+'.'};
  const anniversary=Math.round(y-e.year);
  if(['wedding','date'].includes(e.kind)&&anniversary>=1&&
     Math.abs(y-e.year-anniversary)<.001&&e.lastAnniversary!==anniversary){
    e.lastAnniversary=anniversary;
    return {cue:'anniversary',text:'Another year since that day with '+e.name+'.'};
  }
}
