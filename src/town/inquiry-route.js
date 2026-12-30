import { country } from '../core/countryside.js';
import { freeWindows } from '../lives/ambitions-plan.js';
import { inquiryPlace, inquiryPoint } from '../minds/investigate.js';
import { isOpen, PLAN_PLACES } from '../npc/schedule.js';
import { free, isAvailable } from './agency-actions.js';
import { makeU } from './util.js';

const here=(n,p)=>!n.hidden&&!n.extHidden&&!!n.position&&n.at===p&&n.settled;
const near=(n,p)=>!n.inside&&!n.hidden&&!n.extHidden&&n.position&&p&&Math.hypot(n.position.x-p.x,n.position.z-p.z)<5;
export const chatting=n=>n.onPhone||n.talkingToPlayer||n.chatWith;
const unavailable=(ctx,n)=>ctx.time.hold||ctx.time.paused||ctx.catchingUp||n.departed||n.despawned||n.life?.dead||
  n.override||n.life?.collapsed||n.life?.holiday?.away||n.carried||n.life?.health<.4||
  n.needs?.energy<.17||n.needs?.hunger>.9||ctx.justice?.isHeld?.(n.id)||ctx.commitments?.busy?.(n);

// A glance at a label during an existing visit needs no separate trip.
// Never send someone away from a job, interrupt service or reserve the slot.
export function inPassing(ctx,n){
  if(!n.at||!here(n,n.at)||chatting(n)||unavailable(ctx,n)||n._promise||n.tableRun||
    n.life?.today?.caring||n.life?.today?.sick||n.life?.hospital||n.goal?.kind==='checkout')return false;
  const b=makeU(ctx).blockAt(n,ctx.time.hour);
  return b?.place===n.at&&!b.act&&!b.amb&&!b.tag&&!b.patrol&&!b.errand&&
    (['leisure','shop','eat','pub'].includes(b.kind)||b.kind==='work'&&n.workPlace===n.at&&!!ctx.econ?.shops?.[n.at]?.player);
}

export function minutesFree(ctx,n){
  const h=ctx.time.hour;
  if(unavailable(ctx,n)||chatting(n)||!isAvailable(ctx,n))return 0;
  const window=freeWindows(n.plan,h,Math.min(22.75,h+2))[0];
  if(!window||window[0]>h)return 0;
  const limit=Math.floor((window[1]-h)*60+.001);
  for(const duration of [limit,90,60,45,30,10]){
    if(duration<=limit&&free(ctx,n,h+duration/60))return duration;
  }
  return 0;
}

// Match routine's travel scale, allowing time to cross roads, enter a building
// and look or ask. A scheduled return to work can still interrupt a check.
export function duration(ctx,n,place){
  const dest=inquiryPoint(ctx,place);
  if(!dest||!n.position)return Infinity;
  const metres=Math.hypot(n.position.x-dest.x,n.position.z-dest.z);
  const mins=metres*1.6*(ctx.time.timeScale||20)/(60*(n.walkSpeed||1.25));
  return Math.max(30,Math.ceil((mins+20)/10)*10);
}

// Public schedules give a reason to try a destination. The actual stock,
// staffing and what another person knows are deliberately absent here.
export function route(ctx,n,l,minutes){
  if(minutes<10)return;
  if(l.target){
    const person=ctx.npcs.get(l.target);
    if(person&&ctx.awareness?.sense?.(n,person,{sight:4,detail:4})==='seen')return 'here';
    return;
  }
  const p=l.place;
  if(!p&&l.local&&l.method==='look'&&n.position&&!n.hidden&&!n.extHidden)return 'here';
  if(!inquiryPlace(ctx,p))return;
  if(here(n,p))return 'here';
  if(!PLAN_PLACES.includes(p)&&!Object.hasOwn(country,p))return near(n,inquiryPoint(ctx,p))?'here':undefined;
  const wd=(ctx.time.day-1)%7;
  const cost=duration(ctx,n,p);
  if(minutes>=cost&&isOpen(p,ctx.time.hour+(cost-15)/60,wd===6,wd))return 'walk';
}

export function depart(ctx,n,j,minutes){
  const h=ctx.time.hour;
  const cost=duration(ctx,n,j.place);
  if(cost>minutes)return false;
  const end=h+cost/60;
  const freeTime=n.plan.filter(b=>b.e>h&&b.s<end).map(({s,e,kind,place})=>({s,e,kind,place}));
  if(!free(ctx,n,end)||!ctx.lives?.divert?.(n.id,{kind:'leisure',place:j.place,from:h+.02,
    until:end,reason:'inquiry'}))return false;
  j.freeTime=freeTime;
  j.until=makeU(ctx).at(ctx.time.day,end);
  j.status='travelling';
  return true;
}

// A short duty can split a journey in two. Remove just the orphaned
// remainder, leaving all new commitments in their exact slots.
export function abandon(ctx,n,j){
  if(!j.freeTime||ctx.time.worldSeconds>=j.until)return;
  const h=ctx.time.hour;
  n.plan=n.plan.flatMap(b=>{
    if(b.act!=='inquiry'||b.place!==j.place||b.e<=h)return [b];
    const slots=j.freeTime.filter(a=>a.e>b.s&&a.s<b.e)
      .map(a=>({...a,s:Math.max(b.s,a.s),e:Math.min(b.e,a.e)}));
    return slots.length?slots:[b];
  });
}

export function progress(ctx,n,j){
  const h=ctx.time.hour,U=makeU(ctx),slot=U.blockAt(n,h);
  const riding=n.onBus&&n.goal?.place===j.place&&n.goal?.block?.act==='inquiry';
  if(ctx.time.worldSeconds>=j.until||slot?.act!=='inquiry'||slot.place!==j.place||
    unavailable(ctx,n)||U.busy(riding?{...n,hidden:false}:n,h,h+.001)||ctx.town?.society?.reserved?.(n.id,h,h+.001)||
    ctx.town?.gatherings?.free?.(n.id,h,h+.001)===false)return 'interrupted';
  return !chatting(n)&&!n.onBus&&!n.driving&&here(n,j.place)?'arrived':'travelling';
}
