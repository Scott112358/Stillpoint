// Follow is a short outing, not a replacement timetable. Bound it by
// actual commitments, including a shift after a free lunch break.
import { fmtHour, isOpen, PLAN_PLACES } from './schedule.js';
import { freeUntil } from './free-time.js';

const duties=new Set(['work','school','rounds','patrol','patient','sleep','errand','away','bus']);
const fixed=b=>duties.has(b.kind)||b.escort||b.errand||b.patrol||
  b.act&&b.act!=='lunch'&&b.act!=='meeting the stranger';
const current=(ctx,n)=>n.plan?.find(b=>b.s<=ctx.time.hour&&ctx.time.hour<b.e)||
  (!n.plan?.length?n.goalBlock:null);

function dutyLine(n,b){
  if(b.kind==='school')return "I’m still at school. I can't leave now.";
  if(['work','rounds','patrol'].includes(b.kind)){
    let end=b.e;
    for(const next of n.plan||[])if(next.s===end&&next.kind===b.kind)end=next.e;
    if(n.plan?.some(next=>next.s===end&&next.act==='lunch'))return "I'm on shift. My break starts at "+fmtHour(end)+".";
    return "I can't leave my shift."+(Number.isFinite(end)&&end<24?' I finish at '+fmtHour(end)+'.':'');
  }
  if(b.escort||b.act==='collect')return "I've got the school run to do.";
  return "I've already got something on. Another time?";
}

function closed(ctx,place,h){
  return place&&(!isOpen(place,h,ctx.time.weekday==='Sun')||ctx.econ?.ceased?.(place)||
    ctx.town?.society?.isClosed?.(place)||ctx.npcs?.fireClosed?.(place));
}

export function outingWindow(ctx,n,place){
  const {hour,worldSeconds:now}=ctx.time;
  const b=current(ctx,n),today=n.life?.today;
  // A seated or standing friend can continue this very meeting on foot.
  // Plans holds player meetings only. Match the live task as well as its
  // saved identifier so a replacement, wait or unrelated duty cannot move.
  const plans=ctx.phones?.plans,open=plans?.openFor?.(n.id)||[],o=n.override;
  const meeting=o?.plan&&o.plan===n._promise&&['idle','sit'].includes(o.type)&&plans?.finish&&
    open.find(r=>r.id===o.plan&&r._ov===o&&r.npc===n.id&&r.kind==='meet'&&r.state==='met'&&r.until>now);
  if(o&&o.type!=='follow'&&!meeting&&(o.until==null||o.until>now))
    return {reason:"I've already got something on. Another time?"};
  if(n.despawned||n.life?.dead||n.life?.hospital||n.life?.collapsed||n._hzHold||n.override?.hazard||
     n.carried||n.onBus||n.driving||n.caringFor||today?.sick||today?.caring||today?.youngCare||
     ctx.justice?.isHeld?.(n.id)||ctx.commitments?.busy?.(n))return {reason:"I can't come along at the moment."};
  if(b&&fixed(b))return {reason:dutyLine(n,b)};
  if(n.age<13||n.age<18&&(hour>=21||hour<6.5||place==='pub'||place==='home'))
    return {reason:"I'm not allowed to go with you."};
  if(n.relationshipWithPlayer < -30)return {reason:"I'd rather not, thanks."};
  if(place&&closed(ctx,place,hour)&&!(n.inside&&n.at===place))
    return {reason:"It's closed. Shall we go somewhere else?"};
  let until=Math.min(now+10800,(Math.floor(now/86400)+1)*86400);
  if(n.age<18)until=Math.min(until,now+(21-hour)*3600);
  for(const next of n.plan||[]){
    if(next.s>hour&&fixed(next))until=Math.min(until,now+(next.s-hour)*3600);
  }
  for(const r of open){
    if(r.state!=='met'&&r.at>now&&r.place?.id!==place)until=Math.min(until,r.at);
  }
  return {until,meeting};
}

// Use the same valid destinations and clear stretch of free time as the
// hourly planner. Talking to the player is expected during this decision.
export function planChange(ctx,n,place){
  const h=ctx.time.hour,start=h+.02;
  if(!PLAN_PLACES.includes(place)||!n.plan||place==='home'&&!n.home||
     place==='pub'&&(n.age<18||h<12)||n.age<13||closed(ctx,place,start))return;
  const end=freeUntil(ctx,n,start,Math.min(23.8,h+1.5),false,true);
  if(end)return {start,end};
}
