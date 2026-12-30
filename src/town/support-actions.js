import { contactable } from './persistence-contact.js';
import { makeU } from './util.js';

// Repeated small gifts are one gesture per pair per day. Consider witnesses
// only at a public, physical handover. The support ledger verifies sightlines.
export function shared(ctx,from,to,text,kind='gift',publicly=false,item){
  const S=ctx.town?.support;
  if(!S||ctx.catchingUp)return;
  const giver=from==='player'?ctx.player:from,receiver=to==='player'?ctx.player:to;
  const a=from.id||from,b=to.id||to;
  const witnesses=publicly&&!giver?.inside&&!receiver?.inside&&giver?.position?
    (ctx.npcs.list||[]).filter(p=>p.position&&!p.inside&&p.age>=18&&p!==giver&&p!==receiver&&
      Math.hypot(p.position.x-giver.position.x,p.position.z-giver.position.z)<8).map(p=>p.id):[];
  return S.give({id:[kind,a,b,ctx.time.day].join('/'),from,to,kind,text,witnesses,item});
}

// Only the speaker knows what is in their own cupboard. An actual chat
// or house visit lets them tell one trusted contact about a difficult day.
export function shareConcern(ctx,a,b){
  const S=ctx.town?.support,U=makeU(ctx);
  if(!S||ctx.time.paused||ctx.time.hold||ctx.catchingUp||a.home===b.home||
      !a.position||!b.position||a.inside!==b.inside||
      a.inside&&a.at!==b.at||Math.hypot(a.position.x-b.position.x,a.position.z-b.position.z)>4||
      [a,b].some(p=>p.override||p.onBus||p.driving||p.carried||p.life?.hospital||p.life?.collapsed||
        p.talkingToPlayer||p.onPhone||ctx.justice?.isHeld?.(p.id)||U.asleep(p)))return;
  const privateVisit=a.inside&&[a.home,b.home].includes(a.at);
  if(!privateVisit&&(a.hidden||b.hidden||ctx.awareness?.canSee?.(a,b)===false||
    ctx.awareness?.canSee?.(b,a)===false))return;
  for(const [n,p] of [[a,b],[b,a]]){
    if(!contactable(ctx,p,n)||!n.life?.today||n.life.today.confided||
      U.aff(n.id,p.id)+S.trust(n,p)<15||U.aff(p.id,n.id)<0)continue;
    const home=n.inside&&n.at===n.home;
    const short=n.life.wentWithout>0||home&&ctx.econ?.pantry?.(n.home)?.food<
      (ctx.econ.householdInfo?.(n.home)?.members?.length||1);
    const lonely=n.needs?.social<.45||n.life.today.caring;
    if(!short&&!lonely)continue;
    const kind=short?'groceries':'company';
    const text=short?'I’m short of food today.':'I could do with some company later.';
    const id=['chat',n.id,p.id,U.day()].join('/');
    // An evening conversation should allow the friend a daytime window.
    // It never grants advance consent to visit or share the information.
    const nextDay=U.hour()>=17;
    const until=nextDay?U.at(U.day()+1,15):U.now()+8*3600;
    const row=S.need({id,person:n.id,knownBy:p.id,kind,text,until});
    if(!row)continue;
    n.life.today.confided={id:row.id,to:p.id,kind};
    n.life.eveningConfidence=nextDay?{...n.life.today.confided,until,home:n.home}:null;
    U.say(n.id,text);
    return row;
  }
}

