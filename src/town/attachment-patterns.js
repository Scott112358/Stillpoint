import { DAY } from './util.js';
import { knownLoss } from './attachment-loyalty.js';

const close=(a,b,d=4)=>a&&b&&Math.hypot(a.x-b.x,a.z-b.z)<=d&&Math.abs((a.y||0)-(b.y||0))<1.4;
const cares=(A,n,p)=>A.U.aff(n.id,p.id)>=15||A.get(n,p)?.importance>=24;
const valid=n=>!!n?.position&&n.at&&n.settled&&n.speed<.3&&!n.hidden&&!n.extHidden&&
  !n.override&&!n.onPhone&&!n.chatWith&&!n.talkingToPlayer&&!n.carried&&!n.onBus&&!n.driving&&
  !n.life?.today?.caring&&!n.life?.today?.sick&&!n.life?.today?.off&&!n.life?.holiday?.away&&
  !n.life?.hospital&&!n.life?.collapsed&&!n.life?.dead&&!n.despawned&&!n.departed;
const publicPlace=(n,place)=>place&&place!==n.home&&!/^(res_|@|home$|police$|hospital$|vet$)/.test(place);
function context(n){
  const b=n.goalBlock;
  if(b?.kind==='work'&&b.place===n.at)return 'shift';
  if(n.at==='school')return 'school';
  return 'regular';
}
function schoolSession(A,n){
  const b=A.U.blockAt(n,A.U.hour());
  if(A.U.wd()<5&&b?.kind==='school'&&b.place==='school')return b.tag||'lesson';
}
const sees=(ctx,n,p,d=4)=>close(n.position,p.position,d)&&ctx.awareness?.canSee?.(n,p,undefined,d);

// A conversation, visit or handover is evidence in its own right. A
// booking, undelivered message or private fact about a third party isn't.
export function connect(A){
  const {ctx}=A;
  // These are the movers and the people actually taking them in. No
  // automatic notification to friends, neighbours or the former workplace.
  ctx.bus?.on?.('generations:home',({ids,move})=>{
    if(!move?.movers?.length||!ids?.length)return;
    for(const who of ids)for(const p of move.movers)if(who!==p)
      A.excuse(who,p,A.U.now()+2*DAY,'They’ve just moved. Our routines may change.');
  });
  ctx.bus?.on?.('generations:farewell',({ids})=>{
    const [person,...told]=ids||[];
    const lost=A.actor(person);
    if(!lost?.life?.dead)return;
    A.people.delete(person);
    for(const who of told){
      const r=A.get(who,person);
      if(!r||!A.actor(who))continue;
      if(r.phase!=='grieving')knownLoss(ctx,A.actor(who),lost,'friend');
      if(r.phase!=='grieving')A.change(who,person,'grieving','I heard they died. I’ll miss them.');
    }
    // Mark existing first-hand notifications as final. Nobody else hears
    // about the death simply because a roster entry has been removed.
    for(const [who] of A.people){
      const r=A.get(who,person);
      if(r?.phase==='grieving')r.finalLoss=true;
    }
  });
  ctx.bus?.on?.('npc:chat',({a,b,lines})=>{
    if(!(lines?.length>=2)||!a||!b||!sees(ctx,a,b,5))return;
    for(const [n,p] of [[a,b],[b,a]])A.contact(n,p,{kind:'chat',quality:2,
      place:n.at===p.at?n.at:null,text:'We stopped for a chat.'});
  });
  ctx.bus?.on?.('npc:dialogueEnd',({npc:n,transcript,attachmentPrivate})=>{
    if(attachmentPrivate)return;
    const asked=transcript?.findIndex(m=>m.role==='player'&&m.text?.trim());
    if(!(asked>=0)||!transcript.slice(asked+1).some(m=>m.role==='npc'&&m.text?.trim())||
      !ctx.player||!sees(ctx,n,ctx.player,5)||n.relationshipWithPlayer<0)return;
    A.contact(n,'player',{kind:'chat',place:n.at,quality:2,text:'We spent time talking.'});
  });
  ctx.bus?.on?.('phones:plan',({npc,state,result,id})=>{
    const n=A.actor(npc);
    if(!n)return;
    if(['cancelled','playerCancelled','replaced','npcFailed'].includes(result))
      A.excuse(n,'player',A.U.now()+DAY,'We’ve had to change our plans.');
    if(state==='met'&&ctx.player&&sees(ctx,n,ctx.player,7))
      A.contact(n,'player',{kind:'visit',place:n.at,id:'plan/'+id,quality:3,text:'We made time to meet.'});
  });
  ctx.bus?.on?.('town:support',({from,to,id,kind})=>{
    for(const [who,other] of [[to,from],[from,to]]){
      const n=A.actor(who),p=A.actor(other);
      if(!n||who==='player'||!p)continue;
      A.contact(who,other,{id:'help/'+id,kind:'help',quality:who===to?3:2,
        place:sees(ctx,n,p)?n.at:null,text:who===to?'They made time to help me.':'I was able to lend a hand.'});
    }
  });
}

// Learn a time and place from independent days. Keep a second candidate
// while an established routine is still useful. One-off changes are normal.
export function learn(A,n,r,e){
  if(!publicPlace(n,e.place)||!n.position||n.at!==e.place||!A.running())return;
  const d=A.U.day(),h=A.U.hour(),kind=context(n),p=n.position;
  const session=kind==='school'?schoolSession(A,n):undefined;
  if(kind==='school'&&!session)return;
  const matches=s=>s&&s.place===e.place&&s.inside===!!n.inside&&s.kind===kind&&
    s.session===session&&Math.abs(h-s.hour)<=.75&&close(p,s,5);
  let s=matches(r.pattern)?r.pattern:matches(r.extra)?r.extra:null;
  if(!s){
    // A different morning encounter must not hide a regular afternoon
    // meeting. Keep one other window without recording every ten minutes.
    if(e.again&&(r.extra||r.pattern?.place===e.place&&Math.abs(h-r.pattern.hour)<1.5))return;
    s={place:e.place,inside:!!n.inside,x:p.x,y:p.y||0,z:p.z,kind,session,days:[],hour:h,interval:0};
    if(!r.pattern)r.pattern=s;
    else if(r.extra&&!r.pattern.interval&&r.extra.days.length>=r.pattern.days.length&&
            r.extra.days.at(-1)>=r.pattern.days.at(-1))r.pattern=s;
    else r.extra=s;
  }
  if(s.days.at(-1)===d)return;
  s.days.push(d);if(s.days.length>5)s.days.shift();
  const last=d-s.days.at(-2),prior=s.days.at(-2)-s.days.at(-3);
  const weekday=k=>(k-1)%7<5;
  const daily=last===prior&&[1,2,3,7].includes(last);
  const weekdays=last===3&&prior===1&&(d-1)%7===0||last===1&&prior===3&&(d-1)%7===1;
  s.interval=daily?last:weekdays?1:0;
  s.weekdays=s.interval===1&&s.days.slice(-3).every(weekday);
  s.suspended=false;
  if(s!==r.pattern&&(s.interval||!r.pattern.interval&&s.days.length>r.pattern.days.length))
    [r.pattern,r.extra]=[s,r.pattern];
}

function expected(A,n,r,looks){
  const s=r.pattern,d=A.U.day(),h=A.U.hour(),t=A.U.now();
  if(!s?.interval||s.suspended||n.at!==s.place||s.kind!==context(n)||!!n.inside!==s.inside||
    r.lastDay===d||s.days.at(-1)>=d||s.weekdays&&(d-1)%7>=5||
    r.phase!=='close'&&r.phase!=='missing'||r.excusedUntil>t||r.spaceUntil>t)return;
  const gap=d-s.days.at(-1);
  if(gap%s.interval||gap>Math.max(5,s.interval*2)||Math.abs(h-s.hour)>.78||
    s.kind==='school'&&s.session!==schoolSession(A,n)||
    s.kind==='shift'&&n.life?.shift?.place!==s.place)return;
  // The observer needs a clear view of their familiar spot. Seeing the
  // other person nearby overrides an empty seat, even if they are busy.
  const ctx=A.ctx,p=A.actor(r.person),point={position:s,inside:s.inside,at:s.place};
  if(!p?.position||p.life?.dead||p.departed||p.despawned||
    !sees(ctx,n,point,5)||ctx.npcs?.fireClosed?.(s.place))return;
  const key=n.id+'/'+r.person;
  if(sees(ctx,n,p,9)||p.at===n.at&&!!p.inside===!!n.inside&&(p.hidden||p.extHidden||close(p.position,s,6))){
    s.seen=d;
    if(r.phase==='missing'&&sees(ctx,n,p,9))A.outcome(n,r,'reunited','I saw them again at our usual spot.');
    return;
  }
  if(s.seen===d||r.lastMiss===d)return;
  const seen=A.looks.get(key);
  const since=seen?.s===s&&t-seen.t<=700?seen.since:t;
  looks.set(key,{since,s,t});
  if(t-since>=1100&&h>=s.hour+.45)A.miss(n,r);
}

// A quiet ten minutes together counts for people who already know one
// another. Passing a stranger or sharing a postcode cannot teach a habit.
export function sampleRoutines(A,all){
  const ctx=A.ctx,t=A.U.now(),d=A.U.day(),places=new Map(),present=new Map(),looks=new Map();
  for(const n of all){
    if(!valid(n)||A.U.asleep(n)||A.U.blockAt(n,A.U.hour())?.kind==='away')continue;
    if(!publicPlace(n,n.at)){
      // At home someone can recognise a relative back from St Agnes.
      // Never build an attendance pattern from a private address.
      if(n.inside&&n.at===n.home)for(const r of A.list(n)){
        if(r.phase!=='grieving'||r.finalLoss)continue;
        const p=A.actor(r.person);
        if(valid(p)&&p.inside&&p.at===n.at&&sees(ctx,n,p))
          A.contact(n,p,{kind:'together',text:'I saw them at home again.'});
      }
      continue;
    }
    if(n.inside&&ctx.world?.isIndoors&&ctx.world.isIndoors(n.position.x,n.position.z,n.position.y)!==n.at)continue;
    const others=places.get(n.at)||[];
    for(const p of others){
      if(!!p.inside!==!!n.inside||(n.age<18)!==(p.age<18)||!close(n.position,p.position,4)||
        !cares(A,n,p)&&!cares(A,p,n)||!sees(ctx,n,p)||!sees(ctx,p,n))continue;
      if(ctx.minds?.avoids?.(n.id,p.id)||ctx.minds?.avoids?.(p.id,n.id))continue;
      const key=n.id+'/'+p.id+'/'+n.at,last=A.present.get(key);
      present.set(key,t);
      if(!(t-last>0&&t-last<=700))continue;
      for(const [a,b] of [[n,p],[p,n]]){
        const prior=A.get(a,b);
        if(!cares(A,a,b))continue;
        if(prior?.lastDay===d&&prior.phase!=='grieving'){
          if(prior.phase==='close'&&prior.spaceUntil<=t&&!(prior.noContactUntil>t))
            learn(A,a,prior,{place:a.at,again:true});
          continue;
        }
        A.contact(a,b,{kind:'together',place:a.at,quality:1,
          text:context(a)==='shift'?'We spent part of a shift working alongside each other.':'We spent a while together here.'});
      }
    }
    others.push(n);places.set(n.at,others);
    for(const r of A.list(n))expected(A,n,r,looks);
  }
  A.present=present;A.looks=looks;
}
