import { JOBS, worksToday } from '../npc/jobs.js';
import { researchJob } from '../town/research-goals.js';
import { ROLE_OF } from '../lives/data.js';
import { interests, inclination } from '../generations/development.js';
import { available } from './trades.js';
import { OWNERS, WAGES } from './catalog.js';

// Placement windows follow the supervisor's watch, including police briefings.
// Related trades may supervise, but certificates name the exact post studied.
const nursing=['nurse','nurseNight'],fire=['firefighter','firefighterNight'];
const police=['policeLate','policeNight'];
export const placements={
  nurse:nursing,nurseNight:nursing,hca:['hca',...nursing],vetnurse:['vetnurse','vet'],
  teacher:['teacher','headteacher'],librarian:['librarian'],
  firefighter:fire,firefighterNight:fire,police,policeLate:police
};
export const grant=20;
export const lessons=2;
export const duration=job=>['hca','librarian'].includes(job)?4:6;
export const live=n=>n?.role==='townsfolk'&&!n.despawned&&!n.departed&&!n.life?.dead;
const ready=(E,n)=>live(n)&&available(E,n)&&n.life?.health>.6&&!n.life.pensioner&&
  !n.life.today?.off&&!n.life.today?.holiday&&!n.life.holiday?.away&&!n.life.today?.dayTrip&&!n.caringFor;
export const mentorFit=(E,n,job)=>ready(E,n)&&placements[job].includes(n.jobKey);
export function ambition(E,n){
  return [E.ctx.lives.ambitions?.of?.(n.id)?.title,n.persona?.want,
    E.ctx.town?.agency?.of?.(n.id)?.project?.aim].filter(Boolean).join(' ').slice(0,260);
}
export function interest(E,n,job){
  const goal=ambition(E,n);
  const terms={hospital:/nurs|hospital|patient|healthcare|care for/i,vet:/vet|animal/i,
    library:/librar|book/i,school:/teach|school/i,firestation:/firefight|fire brigade/i,police:/polic|constable/i};
  if(terms[JOBS[job].place]?.test(goal)||researchJob(E.ctx,n,job))return 3;
  // A finished occupational volume can prompt a change of direction. It
  // never substitutes for attending the course or earning a qualification.
  const reading=E.ctx.library?.occupation?.(n.id,job);
  if(interests[inclination(n)]?.jobs.includes(job))return reading?3:2;
  if(reading)return 2;
  if(n.kin?.parents?.some(id=>placements[job].includes(E.npc(id)?.jobKey)))return 1;
  return 0;
}

// Changing jobs must leave the census minimum and cover for each working day.
// Restrict transfers to surplus entry-level workers or independent illustrators.
const flexible=new Set(['office','freelance','barista','smcashier','shopassist','barstaff','bakeshop',
  'outfitassist','fashassist','gymdesk','newsagent','cleaner','smlate','builder']);
export function canLeave(E,n,people){
  const k=n.jobKey;
  if(k==='student'||k==='jobless')return true;
  if(!flexible.has(k)||OWNERS[k]||!WAGES[k])return false;
  const others=people.filter(p=>p!==n&&p.jobKey===k&&live(p)&&!p.life.hospital);
  if(others.length<E.recruitment.target(k))return false;
  if(ROLE_OF[k])for(let wd=0;wd<7;wd++){
    if(worksToday(JOBS[k],wd,n)&&!others.some(p=>worksToday(JOBS[k],wd,p)))return false;
  }
  return true;
}
export function eligible(R,n,job,people,hiring=false){
  const E=R.E,j=JOBS[job],a=E.trade.work.state.seekers[n.id];
  if(!ready(E,n)||!n.plan||n.age<Math.max(18,j.ages[0]-(hiring?0:2))||n.age>j.ages[1]||
     n.age>=66||j.sex&&n.sex!==j.sex||n.jobKey===job||R.studying(n.id)||
     a?.adDay!=null||a?.lessons>0||a?.booked===R.day||
     E.ctx.econ?.ownedBy?.(n.id)||E.ventures?.firms().some(f=>f.owner===n.id||f.staff.includes(n.id)))return false;
  if(!hiring&&(R.qualified(n.id,job)||a?.job===job))return false;
  if(hiring){
    if(n.life.shift||n.onBus||n.override||n.jobKey==='student'&&n.age<21)return false;
    const [s,e]=j.shift;
    const overlaps=(start,end)=>start<e&&end>s||e>24&&start<e-24;
    if(n.life.today?.pickup?.some(p=>overlaps(p.s,p.s+.6))||
      n.plan.some(b=>overlaps(b.s,b.e)&&(['school','patient','visit','away','work'].includes(b.kind)||
        ['childcare','caring','collect'].includes(b.act))))return false;
  }
  return canLeave(E,n,people);
}

function free(n,s,e){
  if(n.life.today?.pickup?.some(p=>p.s<e+.25&&p.s+.6>s-.25))return false;
  return !n.plan.some(b=>b.s<e+.25&&b.e>s-.25&&(!['home','stroll','leisure','eat','browse'].includes(b.kind)||
    b.with||b.host||/collect|childcare|caring|lesson|training|placement|study/i.test(b.act||'')));
}
const windows=[10,13,15.5,17,20];
const starts=place=>place==='police'?[14.5,22]:windows;
const end=(place,from)=>from+(place==='police'?1.25:from===15.5?1.5:2);
// Confirm there is a recurring free window before agreeing to a mentor.
// Actual plans and attendance are checked separately on the day.
export function compatible(n,m){
  const job=JOBS[n.jobKey],mentor=JOBS[m.jobKey];
  const freeDay=(wd,from,until)=>!worksToday(job,wd,n)||job.shift[0]>=until+.25||job.shift[1]<=from-.25;
  let library=false,practice=false;
  for(let wd=0;wd<7;wd++){
    if(wd<6&&windows.some(h=>h<17&&freeDay(wd,h,end('library',h))))library=true;
    if(!worksToday(mentor,wd,m))continue;
    if(starts(mentor.place).some(h=>{
      const check=Math.floor(h)+1;
      return check>=mentor.shift[0]&&check<mentor.shift[1]&&freeDay(wd,h,end(mentor.place,h));
    }))practice=true;
  }
  return library&&practice;
}
export function session(R,p,h){
  const E=R.E,L=E.ctx.lives,n=E.npc(p.id),m=E.npc(p.supervisor),day=R.day;
  if(!ready(E,n)||!n.plan||n.onBus||n.override||p.last===day)return;
  const practice=p.lessons>=lessons,place=practice?JOBS[p.job].place:'library';
  const act=practice?'supervised placement':'apprenticeship study';
  const supervised=()=>mentorFit(E,m,p.job)&&m.id!==n.id;
  const b=p.booking;
  if(b?.day===day){
    if(b.check!==h||n.life.shift||!L.service(place)?.open||L.currentBlock(n)?.act!==act||
       !L.scheduledAt(n,place))return;
    if(practice&&(!supervised()||L.currentBlock(m)?.kind!=='work'||!L.scheduledAt(m,place)||
        !L.staff(place).includes(m)))return;
    if(p.sponsored&&(!E.ledger.hasAccount(n.id)||E.trade.debt('council')||
        !E.ledger.pay('council',n.id,grant,'apprenticeship bursary')))return;
    p.last=day;
    if(practice){
      p.placements++;
      E.ctx.minds?.add?.(m.id,{kind:'career',priority:'low',text:'I supervised '+n.name+' on placement as '+JOBS[p.job].label+'.'});
    }else p.lessons++;
    R.note(n,practice?'I trained with '+m.name+' at work.':'I studied at the library for my '+JOBS[p.job].label+' course.');
    if(p.lessons+p.placements===duration(p.job))R.graduate(p,n);
    return;
  }
  if(practice&&!supervised())return;
  if(p.sponsored&&(E.trade.debt('council')||E.ledger.balance('council')<grant))return;
  for(const from of starts(place)){
    const until=end(place,from),check=Math.floor(from)+1;
    if(h!==Math.floor(from)-1||E.ctx.time.hour>=from||!free(n,from,until))continue;
    if(!practice&&(until>17||!L.service(place)?.open))continue;
    if(practice&&!m.plan?.some(b=>b.kind==='work'&&b.place===place&&!b.patrol&&b.s<=check&&b.e>check))continue;
    if(L.divert(n.id,{kind:'leisure',place,from,until,reason:act,...(!practice?{tag:'desk'}:{})})){
      p.booking={day,check};
      return;
    }
  }
}

