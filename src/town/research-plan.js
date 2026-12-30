import { country } from '../core/countryside.js';
import { parcels } from '../core/woodland.js';
import { freeWindows, isFree } from '../lives/ambitions-plan.js';
import { isOpen, PLAN_PLACES } from '../npc/schedule.js';
import { free, isAvailable } from './agency-actions.js';
import { chatting } from './inquiry-route.js';
import { canRead, canPublish, destination } from './research-evidence.js';
import { meetingPlace } from './research-community.js';
import { hash, makeU } from './util.js';

const gates=new Map(parcels.map(p=>[p.id,p.gate]));
const publicPlaces=new Set([...PLAN_PLACES,'hall',...Object.keys(country)]);
const stop=(ctx,n)=>ctx.catchingUp||n.override||n.life?.dead||n.life?.collapsed||n.life?.hospital||
  n.life?.holiday?.away||n.life?.health<.4||n.carried||n.tableRun||n.departed||
  ctx.justice?.isHeld?.(n.id)||ctx.commitments?.busy?.(n)||n.needs?.energy<.18||n.needs?.hunger>.87;
const safe=(ctx,p)=>gates.has(p)?!ctx.town?.land?.home?.(p):
  publicPlaces.has(p)&&!['school','home','hospital','vet'].includes(p);

export function available(ctx,n){
  if(!n.plan||!n.position||chatting(n)||stop(ctx,n)||!isAvailable(ctx,n))return 0;
  const h=ctx.time.hour,window=freeWindows(n.plan,h,Math.min(22.75,h+3.5))[0];
  return window&&window[0]<=h?Math.floor((window[1]-h)*60):0;
}

function journey(ctx,n,p,minutes){
  if(!safe(ctx,p))return;
  const pos=gates.get(p)||ctx.layout?.placePos?.(p);
  if(!pos)return;
  const m=Math.hypot(n.position.x-pos.x,n.position.z-pos.z);
  const travel=m*1.55*(ctx.time.timeScale||20)/(60*(n.walkSpeed||1.25));
  // Tick every ten game minutes. Allow for entering, settling, and the
  // entire study period. Only reserve time which is genuinely free now.
  const cost=Math.ceil(travel/10)*10+(p==='library'?50:40);
  const {hour:h,day}=ctx.time,wd=(day-1)%7;
  const end=h+cost/60;
  if(cost>minutes||!isOpen(p,end-.35,wd===6,wd)||!isOpen(p,h+travel/60,wd===6,wd))return;
  if(free(ctx,n,end))return cost;
}

const motives={
  field:'I want to see what has changed on another visit.',
  study:'A book might help me make sense of what I saw.',
  meet:'I’d like to compare notes with somebody interested.',
  publish:'I’d like to put my evidence together for other readers.'
};
export function options(ctx,n,s,minutes){
  const {hour,day}=ctx.time;
  const out=[];
  function add(action,weight){
    const place=action==='meet'?meetingPlace(ctx,n,s):destination(ctx,n,s,action);
    if(!place)return;
    const cost=journey(ctx,n,place,minutes);
    if(!cost)return;
    const score=weight+hash([s.id,n.id,action,day])%8+
      (place===n.at?2:0)-(s.plan?.action===action&&s.plan.status==='inconclusive'?4:0);
    out.push({action,place,cost,score,reason:motives[action]});
  }
  const social=n.persona?.social==='extrovert'||n.traits?.includes('chatty');
  if(s.fieldDay!==day&&(!['birds','wildlife'].includes(s.topic)||ctx.time.daylight>=.15))
    add('field',s.risk?.threat?10:6);
  if(s.study?.day!==day&&canRead(ctx,n,s))add('study',!s.readings?10:4);
  if(s.socialDay!==day)add('meet',(social?6:3)+(hour>=14&&hour<16?6:0));
  if(!s.publication&&s.readings&&s.visits>=2&&ctx.library?.isAware?.(n.id)&&canPublish(ctx,n,s))add('publish',11);
  return out.sort((a,b)=>b.score-a.score);
}

export function proposal(ctx,n,s,choices,minutes){
  const asks=Object.fromEntries(choices.map(c=>[c.action,c.reason+' ('+c.cost+' minutes)']));
  const tired=n.needs?.stress>.7||n.needs?.energy<.35;
  const wait=hash([n.id,s.id,ctx.time.day,'wait'])%100>60+s.interest/2-(tired?38:0);
  return {options:{...asks,defer:'Keep my free time today.'},fallback:wait?'defer':choices[0].action,
    instructions:'Choose how to pursue your own developing interest, or leave it for another day. No outcome is guaranteed.',
    state:{subject:s.title,interest:s.interest,experience:s.expertise,days:s.days,
      visits:s.visits,readings:s.readings,minutes_free:minutes,reason:s.reason}};
}

export function reserve(ctx,n,s,c,source){
  const {day,hour:h,worldSeconds:t}=ctx.time;
  const cost=journey(ctx,n,c.place,available(ctx,n));
  if(!cost)return;
  const end=h+cost/60;
  const displaced=n.plan.filter(b=>b.e>h&&b.s<end);
  if(!displaced.length||!displaced.every(isFree)||displaced.length>8)return;
  const original=displaced.map(b=>({...b}));
  const tag=c.action==='publish'?'computer':undefined;
  if(!ctx.lives?.divert?.(n.id,{kind:'leisure',place:c.place,from:h+.02,until:end,reason:'research',tag}))return;
  s.plan={action:c.action,place:c.place,reason:c.reason,source,status:'travelling',day,started:t,original,
    until:makeU(ctx).at(day,end)};
  return true;
}

export function release(ctx,n,p,status,text){
  const {hour:h,worldSeconds:t}=ctx.time;
  if(t<p.until&&p.original&&n.plan){
    n.plan=n.plan.flatMap(b=>{
      if(b.act!=='research'||b.place!==p.place||b.e<=h)return [b];
      const saved=p.original.filter(a=>a.e>Math.max(h,b.s)&&a.s<b.e)
        .map(a=>({...a,s:Math.max(b.s,a.s,h),e:Math.min(b.e,a.e)}));
      return [...(b.s<h?[{...b,e:h}]:[]),...saved];
    });
  }
  delete p.original;
  delete p.until;
  Object.assign(p,{status,text,finished:t});
}

export function progress(ctx,n,p){
  const u=makeU(ctx),{hour:h,worldSeconds:t,day}=ctx.time,b=u.blockAt(n,h);
  if(t>=p.started&&t-p.started<72)return;
  // A seated passenger is hidden from the street. When this is the booked
  // research journey it is still in progress. Never count it as time on site.
  const riding=n.onBus&&n.goal?.block?.act==='research'&&n.goal.place===p.place;
  const conflict=u.busy(riding?{...n,hidden:false}:n,h,h+.01);
  if(t>=p.until||day!==p.day||stop(ctx,n)||!safe(ctx,p.place)||b?.act!=='research'||b.place!==p.place||
    conflict||ctx.town?.society?.reserved?.(n.id,h,h+.01)||
    ctx.town?.gatherings?.free?.(n.id,h,h+.01)===false)return 'interrupted';
  // People check their phones on buses too. Pause the continuous study
  // clock during a conversation, without cancelling the booked trip.
  const present=n.at===p.place&&n.settled&&!n.hidden&&!n.extHidden&&!n.onBus&&!n.driving&&!chatting(n);
  const library=p.place==='library';
  const ready=present&&(!library||n.inside&&(!ctx.world?.isIndoors||
    ctx.world.isIndoors(n.position.x,n.position.z,n.position.y)==='library'));
  if(!ready||t-p.checked>650){
    delete p.since;
    p.status='travelling';
    if(!ready)return;
  }
  p.status='working';
  p.since??=t;
  p.checked=t;
  if(t-p.since>=(library?1200:600))return 'ready';
}
