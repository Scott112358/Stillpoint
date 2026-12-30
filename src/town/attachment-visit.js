import { isFree } from '../lives/ambitions-plan.js';
import { makeU } from './util.js';

const purpose='calling in for a chat';
const here=(n,home)=>n.home&&n.inside&&n.at===home&&!n.onBus&&!n.driving&&!n.carried&&
  !n.extHidden&&!n.override&&!n.tableRun&&!n.life?.hospital&&!n.life?.collapsed;
const freeNow=(ctx,n)=>!n.life?.collecting&&!n.life?.foodDrop&&!n.life?.supportVisit&&
  !n.life?.today?.invite&&!n.life?.today?.hosting&&!n._promise&&!n.life?.holiday?.away&&!n.caringFor&&
  !ctx.commitments?.active?.(n)&&!ctx.phones?.plans?.openFor?.(n.id)?.length;

export function canWrite(ctx,n,reply=false){
  const U=makeU(ctx),h=U.hour(),b=U.blockAt(n,h);
  return h>=8&&h<21&&b&&b.kind!=='away'&&(!b.act&&!b.nudged&&isFree(b)||
      reply&&b.kind==='home'&&['sick','caring','resting'].includes(b.act))&&
    !n.override&&!n.extHidden&&!n.onPhone&&!n.chatWith&&!n.talkingToPlayer&&!n.driving&&
    !n.onBus&&!n.carried&&!n.tableRun&&!n.life?.hospital&&!n.life?.collapsed&&
    !n.life?.collecting&&!n.life?.holiday?.away&&!n._promise&&
    !ctx.justice?.isHeld?.(n.id)&&!ctx.phones?.people?.asleep?.(n.id)&&
    !ctx.town.society?.reserved?.(n.id,h,h+.05)&&!ctx.commitments?.busy?.(n);
}

// Check one diary at a time. The guest can propose a visit without
// knowing whether the recipient is in, willing or free at that hour.
export function visitWindow(ctx,n,length){
  const U=makeU(ctx),h=U.hour(),end=h+length,b=U.blockAt(n,h),t=n.life?.today;
  const held=t?.expecting;
  return here(n,n.home)&&b?.kind==='home'&&b.place===n.home&&b.e>=end&&end<=20.5&&
    (!held||held.until<=U.now())&&isFree(b)&&!b.escort&&freeNow(ctx,n)&&
    !n.chatWith&&!n.talkingToPlayer&&!n.onPhone&&!ctx.justice?.isHeld?.(n.id)&&
    !n.life.ill&&!t?.youngCare&&!t?.sick&&!t?.caring&&!t?.patient&&
    !(n.needs?.energy<.25||n.needs?.hunger>.75||n.life.health<.55)&&
    !t?.pickup?.some(x=>x.s-.5<end&&x.s+1.5>h)&&
    !n.life.acts?.some(x=>x.s<end&&x.e>h&&(x.cook||x.eat||/sleep|bath|shower|using the loo/.test(x.act)))&&
    !U.busy(n,h,end)&&!ctx.town.society?.reserved?.(n.id,h,end)&&
    ctx.town.gatherings?.free?.(n.id,h,end)!==false;
}
export function setOut(ctx,n,p,q){
  const U=makeU(ctx),h=U.hour(),length=1.6;
  const a=U.placePos(n.home),b=U.placePos(p.home);
  if(a&&b&&Math.hypot(a.x-b.x,a.z-b.z)*1.6*(ctx.time.timeScale||20)/(n.walkSpeed||1.2)>3600)return false;
  if(q.place!==p.home||p.home===n.home||!visitWindow(ctx,n,length)||!visitWindow(ctx,p,length)||
    (p.rel?.get(n.id)?.aff||0)<0||!p.life.today)return false;
  const until=h+length;
  if(!ctx.lives?.divert?.(n.id,{kind:'visit',place:p.home,from:h,until,reason:purpose}))return false;
  q.visiting=true;
  q.until=U.now()+length*3600;
  p.life.today.expecting={id:q.id,until:q.until};
  return true;
}
export function leaveVisit(ctx,n,q){
  // Withdraw only this diversion. A new job, illness or care arrangement wins.
  const h=ctx.time.hour,b=makeU(ctx).blockAt(n,h);
  if(q.visiting&&b?.act===purpose&&b.place===q.place&&q.day===ctx.time.day&&
     !n.life?.dead&&!n.departed&&!n.despawned&&ctx.npcs.get(n.id)===n)
    ctx.lives?.divert?.(n.id,{kind:'home',place:n.home,from:h,until:b.e,reason:'returning home'});
}
export function visitProgress(ctx,n,p,q){
  const U=makeU(ctx),t=U.now(),b=U.blockAt(n,U.hour());
  if(t>=q.until||p.home!==q.place||b?.act!==purpose||b.place!==q.place||
    p.life?.today?.expecting?.id!==q.id||[n,p].some(x=>!freeNow(ctx,x)||x.life.ill||
      x.life.today?.sick||x.life.today?.caring||ctx.justice?.isHeld?.(x.id))||
    (p.rel?.get(n.id)?.aff||0)<0)return 'cancelled';
  // Private rooms can be hidden in the street view. Both people must have
  // reached this actual home, with the host still free to receive a visitor.
  const home=U.blockAt(p,U.hour());
  if(home?.kind!=='home'||home.place!==q.place||!isFree(home)||!here(p,q.place))return 'cancelled';
  if(!here(n,q.place)||!n.settled||!p.settled||
      [n,p].some(x=>x.talkingToPlayer||x.onPhone||x.chatWith&&x.chatWith!==n&&x.chatWith!==p)){
    delete q.since;return;
  }
  if(q.last!=null&&(t-q.last>660||t<q.last))delete q.since;
  q.since??=t;q.last=t;
  if(t-q.since<600)return;
  U.bond(n.id,p.id,2);
  for(const x of [n,p])if(x.needs)x.needs.social=Math.min(1,(x.needs.social??.5)+.1);
  return 'met';
}
