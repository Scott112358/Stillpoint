import { SERVICES, ROLE_OF } from '../lives/data.js';
import { JOBS, worksToday } from '../npc/jobs.js';
import { hashString } from '../core/rng.js';
import { available } from './trades.js';

// Short spells within the existing shift. Night cover ends before midnight.
// Only people already doing that specific job can offer cover.
const starts={nurse:10,nurseNight:19.5,firefighter:10,firefighterNight:18,police:10,policeLate:15};
export const reliefSlot=job=>Object.hasOwn(starts,job)?starts[job]:null;

function free(R,n,ad,from,to){
  const E=R.E,t=n.life?.today,j=JOBS[ad.job];
  if(n.jobKey!==ad.job||!t||!n.plan||!available(E,n)||!(n.life.health>=.75)||n.life.ill||
    n.life.shift||n.life.holiday?.away||t.off||t.holiday||t.dayTrip||n.caringFor||
    n.onBus||n.override||n.needs?.energy<.45||worksToday(j,(R.day-1)%7,n))return false;
  if(t.pickup?.some(p=>p.s<to+.25&&p.s+.6>from-.25))return false;
  if(R.ads.some(a=>a.shifts?.some(b=>b.id===n.id&&R.day-b.day<7)))return false;
  return !n.plan.some(b=>b.kind==='work'||(b.s<to+.25&&b.e>from-.25&&
    (!['home','stroll','leisure','eat','browse'].includes(b.kind)||b.with||b.host||b.act?.includes('lesson')||['collect','caring','childcare'].includes(b.act))));
}

function short(R,ad,from,to){
  const staff=R.people().filter(n=>n.jobKey===ad.job);
  const [place,role]=ROLE_OF[ad.job];
  const target=SERVICES[place].roles((from+to)/2,(R.day-1)%7).find(([key])=>key===role)?.[1]||0;
  // Fill a gap below normal staffing rather than asking for an extra
  // shift when the whole watch is already due in.
  const due=staff.filter(n=>n.plan?.some(b=>b.kind==='work'&&b.place===JOBS[ad.job].place&&b.s<to&&b.e>from));
  return due.length<target;
}

// Fit around plans and sleep. Try a shorter spell if a full one clashes.
function findSlot(R,ad,people){
  const h=reliefSlot(ad.job);
  if(h==null)return;
  const candidates=people.filter(n=>n.jobKey===ad.job&&!ad.seen.includes(n.id)&&!R.pending.has(n.id));
  const end=Math.min(JOBS[ad.job].shift[1],23.5);
  for(const hours of [4,3,2])for(let from=h;from+hours<=end;from+=.5){
    const to=from+hours;
    if(R.E.ctx.time.hour>=from-.25)continue;
    const n=candidates.find(x=>free(R,x,ad,from,to));
    if(n&&short(R,ad,from,to))return {n,from,to,hours};
  }
}

export function invite(R,ad,people){
  const E=R.E,day=R.day;
  if(!E.ctx.lives?.divert||ad.shifts.some(b=>b.day===day))return;
  const slot=findSlot(R,ad,people);
  if(!slot)return;
  const {n,from,to,hours}=slot;
  const pending=R.pending;
  pending.add(n.id);
  const children=E.ctx.lives.dependants?.(n.id)?.length||0;
  const chance=.74+(E.households.of(n.id)?.arrears>0 ? .1:0)-(children ? .2:0);
  const yes=hashString([n.id,n.rngSeed,ad.job,day,'cover'].join('|'))%100<chance*100;
  return {n,question:'Your team is short today. Offer '+hours+' hours of paid relief on your day off?',
    details:{job:ad.job,from,to,day,hourlyPay:E.payroll.rate(ad.job),children},
    options:{cover:'Volunteer for this shift',pass:'Keep the day off'},
    reasons:['pay','family','rest','colleagues'],fallback:yes?'cover':'pass',reason:yes?'colleagues':'rest',
    apply:(key,source)=>{
      pending.delete(n.id);
      if(R.day!==day||E.ctx.time.day!==day||E.ctx.time.hour>=from-.25||E.npc(n.id)!==n||
        !R.current(ad)||!free(R,n,ad,from,to)||!short(R,ad,from,to))return;
      ad.seen.push(n.id);
      if(key!=='cover'){ad.declined++;return;}
      const place=JOBS[ad.job].place;
      if(!E.ctx.lives.divert(n.id,{kind:'work',place,from,until:to,reason:'covering'}))return;
      ad.shifts.push({id:n.id,day,from,to,source,worked:0});
      E.ctx.lives.tradeChanged?.();
      E.ctx.minds?.add?.(n.id,{kind:'career',priority:'low',text:'I volunteered to cover '+hours+' hours at work when our team was short.'});
      E.trade.report(place,'cover',n.name+' volunteered for four hours of relief cover.',[n]);
    }};
}

// Payroll remains the sole payer. Count overlap with actual shift events,
// including interruptions, without crediting time spent travelling to work.
export function recordCover(R,{npc,placeId,hours}){
  const {day,hour}=R.E.ctx.time;
  for(const ad of R.ads){
    if(!ad.shifts||JOBS[ad.job].place!==placeId)continue;
    const b=ad.shifts.find(x=>x.id===npc&&x.day===day);
    if(!b)continue;
    const overlap=Math.max(0,Math.min(b.to,hour)-Math.max(b.from,hour-hours,b.last||0));
    b.last=hour;
    b.worked=+(b.worked+overlap).toFixed(2);
  }
}
