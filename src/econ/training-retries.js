import { workRoute } from '../town/persistence-work.js';
import { isFree } from '../lives/ambitions-plan.js';
import { JOBS } from '../npc/jobs.js';
import { DAY } from '../town/util.js';
import { available } from './trades.js';

const desk=ctx=>ctx.town?.agency?.persistence;
const lesson='vocational training';
const delays={state:'blocked',text:'I need another free slot with the library open.'};
const usable=(E,n)=>n&&n.jobKey==='jobless'&&n.age<66&&!E.simulating&&available(E,n)&&
  E.npc(n.id)===n&&n.life.health>.55&&!n.life.pensioner&&!n.life.shift&&!n.life.holiday?.away&&
  !n.life.today?.off&&!n.life.today?.holiday&&!n.life.today?.dayTrip&&!n.override&&!n.onBus&&
  !n.driving&&!n.carried&&!n.caringFor&&!E.education?.reserved?.(n.id);
export function trainingFree(n,from,end){
  return !n.life?.today?.pickup?.some(p=>p.s<end+.25&&p.s+.6>from-.25)&&
    !n.plan?.some(b=>b.s<end&&b.e>from&&!isFree(b));
}
function slots(E,n,row){
  const {ctx}=E,L=ctx.lives,a=E.trade.work.state.seekers[n.id],day=ctx.time.day;
  if(!usable(E,n)||!a||a.course!==row.data.course||a.day!==row.data.day||
     a.attended===day||a.lessons>=2||a.makeup?.day===day||a.trainingIssue!==row.id||
     a.adDay!==row.data.adDay||!L.service('library')?.open||!Array.isArray(n.plan)||
     !E.trade.hiring(JOBS[a.course].place))return [];
  if(a.adDay!=null&&!E.recruitment.ads.some(ad=>ad.job===a.course&&ad.day===a.adDay&&
      !ad.closed&&ad.until>=day&&E.recruitment.vacancy(ad.job,E.recruitment.people())?.rate>=ad.rate))return [];
  const out=[];
  for(const [action,from,label] of [['retry',13,'Try the library just after lunch'],['adapt',14.5,'Fit a full lesson in later this afternoon']]){
    if(ctx.time.hour+.35>from||(day-1)*DAY+(from+2)*3600>=row.until||!trainingFree(n,from,from+2)||
       ctx.town?.society?.reserved?.(n.id,from-.25,from+2.25))continue;
    out.push({action,from,label});
  }
  return out;
}
function vocational(E,n,row,courses){
  const a=E.trade.work.state.seekers[n.id];
  if(!usable(E,n)||!a||a.day!==row.data.day||a.searchIssue!==row.id||a.course||a.adDay!=null)return [];
  const jobs=courses.filter(job=>job!==a.job&&n.age>=JOBS[job].ages[0]&&n.age<=JOBS[job].ages[1]&&
    E.trade.hiring(JOBS[job].place)&&!E.recruitment.advertised(job));
  const options=[];
  if(jobs.includes(row.data.course))options.push({action:'retry',job:row.data.course,label:'Continue the same trade through independent training'});
  const other=jobs.find(job=>job===row.data.alternative);
  if(other)options.push({action:'adapt',job:other,label:'Retrain for '+JOBS[other].label});
  return options;
}
export function registerTraining(W,courses){
  const E=W.E,ctx=E.ctx;
  workRoute(ctx,'work',{
    options:(n,r)=>vocational(E,n,r,courses),
    attempt(n,r,action){
      const pick=vocational(E,n,r,courses).find(o=>o.action===action);
      if(!pick)return {state:'blocked',text:'That training route is no longer open.'};
      const a=W.state.seekers[n.id];
      a.course=pick.job;
      a.lessons=pick.job===r.data.course?r.data.lessons:0;
      delete a.searchIssue;
      E.trade.report('library','training',n.name+' chose to study for work as '+JOBS[pick.job].label+'.',[n]);
      return {state:'done',text:'I chose a course. I still need to qualify and find work.'};
    }
  });
  workRoute(ctx,'training',{
    options:(n,r)=>slots(E,n,r),
    attempt(n,r,action){
      const pick=slots(E,n,r).find(o=>o.action===action);
      if(!pick)return delays;
      const {from}=pick,a=W.state.seekers[n.id];
      if(!ctx.lives.divert(n.id,{from,until:from+2,kind:'leisure',place:'library',reason:lesson,tag:'desk'}))return delays;
      a.booked=ctx.time.day;
      a.makeup={day:a.booked,from,issue:r.id,minutes:0,settled:0};
      return {state:'started',text:'I set aside half an hour to get there and 90 minutes for the lesson.'};
    }
  });
}

export function expiredAdvert(E,n,a,courses){
  const P=desk(E.ctx),t=E.ctx.time.worldSeconds;
  if(!P||E.simulating||!a.course||a.adDay==null)return;
  const job=a.course,alternative=courses.find(k=>k!==job&&k!==a.job&&n.age>=JOBS[k].ages[0]&&
    n.age<=JOBS[k].ages[1]&&E.trade.hiring(JOBS[k].place)&&!E.recruitment.advertised(k));
  const id='trade/'+job+'/'+a.adDay;
  if(a.trainingIssue)P.drop(n,a.trainingIssue,'That vacancy closed.');
  delete a.trainingIssue;delete a.makeup;
  P.setback(n,{domain:'work',id,importance:4,goal:'Choose a way back into work',
    reason:'The vacancy closed before I could start.',code:'vacancy',until:t+2*DAY,
    data:{day:a.day,course:job,lessons:Math.min(2,a.lessons||0),alternative}});
  if(P.pending(n,id))a.searchIssue=id;
}

export function lessonMissed(E,n,a){
  const ctx=E.ctx,P=desk(ctx),t=ctx.time.worldSeconds;
  if(!P||E.simulating||!a.course||a.lessons>=2||a.attended===ctx.time.day)return;
  if(a.failedDay===ctx.time.day&&P.pending(n,a.trainingIssue)?.state!=='started')return;
  a.failedDay=ctx.time.day;
  const id=a.trainingIssue||'lesson/'+a.course+'/'+a.day+'/'+a.lessons;
  P.setback(n,{domain:'training',id,importance:4,goal:'Complete my vocational course',
    reason:'I missed a library lesson. I still need the full study time.',code:'lesson',until:t+2*DAY,
    data:{course:a.course,day:a.day,adDay:a.adDay}});
  if(P.pending(n,id))a.trainingIssue=id;
}
function credit(W,n,a,day){
  a.attended=day;a.lessons++;
  if(a.trainingIssue)desk(W.E.ctx)?.resolve(n,a.trainingIssue,'I finished the lesson at the library.');
  delete a.trainingIssue;delete a.makeup;
  if(a.lessons===2)W.trade.report('library','qualified',n.name+' completed both sessions for '+JOBS[a.course].label+'.',[n]);
}
const live=ctx=>!ctx.catchingUp&&!ctx.lives.inFastForward?.();

// Allow the first half hour for travel and finding a desk. Sample only the
// current minute, never fill in a gap from the timetable. Getting up briefly
// inside the class is fine, leaving the library or ending the session is not.
export function checkAttendance(W,minute,fit){
  const E=W.E,ctx=E.ctx,day=ctx.time.day;
  for(const [id,a] of Object.entries(W.state.seekers)){
    const b=a.makeup;
    if(!b||b.finished||b.day!==a.booked||a.attended===b.day||!a.course||a.lessons>=2)continue;
    const end=(b.day-1)*1440+(b.from+2)*60,start=end-90;
    if(minute<start)continue;
    const n=E.npc(id),row=desk(ctx)?.pending(n,b.issue);
    if(!n||!row||row.state!=='started'||a.trainingIssue!==b.issue||a.course!==row.data.course||
       a.adDay!==row.data.adDay||a.day!==row.data.day||row.until<=ctx.time.worldSeconds){
      b.finished=true;
      continue;
    }
    const here=day===b.day&&live(ctx)&&usable(E,n)&&fit(E,n);
    if(minute>=end){
      b.finished=true;
      if(here&&minute===end&&b.minutes===90&&b.settled>=85){
        if(a.adDay!=null&&!E.recruitment.studying(n,a))continue;
        credit(W,n,a,day);
      }else lessonMissed(E,n,a);
      continue;
    }
    if(minute===b.last)continue;
    const block=ctx.lives.currentBlock(n);
    if(!here||b.minutes!==minute-start||!n.inside||n.at!=='library'||!ctx.lives.service('library')?.open||
       block?.act!==lesson||block.place!=='library'||block.s!==b.from||block.e<b.from+2){
      b.finished=true;
      lessonMissed(E,n,a);
      continue;
    }
    b.last=minute;
    b.minutes++;
    if(n.settled)b.settled++;
  }
}
export function studySessions(W,h,fit){
  const E=W.E,ctx=E.ctx,day=E.clock.day;
  if(![9,11].includes(h))return;
  for(const [id,a] of Object.entries(W.state.seekers)){
    const n=E.npc(id);
    if(!a.course||n?.jobKey!=='jobless'||a.lessons>=2||a.attended===day)continue;
    if(a.adDay!=null&&!E.recruitment.studying(n,a))continue;
    const ready=fit(E,n)&&ctx.lives.service('library')?.open;
    if(h===9){
      if(a.booked===day)continue;
      const pending=a.trainingIssue&&desk(ctx)?.pending(n,a.trainingIssue);
      if(pending&&pending.until>ctx.time.worldSeconds)continue;
      delete a.trainingIssue;
      if(ready&&trainingFree(n,10,12)&&ctx.lives.divert(id,{from:10,until:12,kind:'leisure',place:'library',reason:lesson,tag:'desk'}))a.booked=day;
      else if(ready||n.life.today?.caring||n.life.today?.sick)lessonMissed(E,n,a);
      continue;
    }
    if(a.booked!==day||a.makeup?.day===day)continue;
    const b=ctx.lives.currentBlock(n);
    if(!ready||!live(ctx)||b?.act!==lesson||!ctx.lives.scheduledAt(n,'library')){
      lessonMissed(E,n,a);continue;
    }
    credit(W,n,a,day);
  }
}
