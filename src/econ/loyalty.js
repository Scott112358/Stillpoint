import { JOBS,worksToday } from '../npc/jobs.js';
import { hash,fmtH } from '../town/util.js';

function overlaps(job,n,day,hour){
  const on=d=>worksToday(job,(d-1)%7,n);
  return !!job?.shift&&(on(day)&&job.shift[0]<=hour&&hour<job.shift[1]||
    job.shift[1]>24&&on(day-1)&&hour<job.shift[1]-24);
}

// Compare one real rota with the next. Only the worker's own learned
// routine is known. There is no access to the other person's diary.
export function lostTime(E,n,job,rate,rotaOff=n.rotaOff){
  const A=E.ctx.town?.attachment,j=JOBS[job],day=E.clock.day;
  if(!A||E.simulating||E.ctx.catchingUp||!j?.shift||n.age<18||!(rate>0))return;
  const old=JOBS[n.jobKey],oldRate=old?.shift?E.payroll.rate(n.jobKey):0;
  if(rate<=oldRate)return;
  let found;
  for(const r of A.list(n)){
    const p=r.pattern;
    if(!p?.interval||p.suspended||p.kind!=='regular'||r.phase!=='close'||r.importance<40||
       r.spaceUntil>E.ctx.time.worldSeconds||r.noContactUntil>E.ctx.time.worldSeconds||
       r.person==='player'||found&&found.r.importance>=r.importance)continue;
    const last=p.days.at(-1),peer=A.actor(r.person);
    if(day-last>Math.max(10,p.interval*2)||!peer||peer.age<18||peer.life?.dead||peer.despawned||
       peer.departed||!(n.rel?.get(peer.id)?.aff>0))continue;
    for(let d=day+1;d<=day+7;d++){
      if((d-last)%p.interval||p.weekdays&&(d-1)%7>=5)continue;
      if(!overlaps(j,{rotaOff},d,p.hour)||overlaps(old,n,d,p.hour))continue;
      found={r,job,rate,oldRate,day:d,hour:p.hour};
      break;
    }
  }
  if(!found)return;
  const tight=!!(E.households.of(n.id)?.arrears>0||E.payroll.owed?.get(n.id)>0||
    E.ledger.balance(n.id)<80||E.market?.afford?.(n)?.tight);
  const loyalty=found.r.importance*.006+(n.traits?.includes('loyal')?.16:0);
  const gain=Math.min(.22,(rate-oldRate)*.036);
  found.weight=Math.max(.02,loyalty-gain-(tight?.38:0));
  found.tight=tight;
  return found;
}

export function rememberChoice(E,n,c,applied,via='local'){
  const A=E.ctx.town.attachment;
  const choice=applied?'I went for':'I decided against';
  const pay=c.oldRate>0?'£'+c.rate.toFixed(2)+' instead of £'+c.oldRate.toFixed(2):'£'+c.rate.toFixed(2);
  const text=choice+' the post paying '+pay+' an hour. The shift clashes with our usual time together at '+fmtH(c.hour)+'.';
  c.r.jobChoice={job:c.job,rate:c.rate,oldRate:c.oldRate,day:E.clock.day,via,applied,hour:c.hour};
  A.note(c.r,applied?'work':'loyalty',text,{source:via});
}

// Reopened shops invite applicants in rank order. Declining leaves the
// vacancy open to the next candidate. A financial change can reopen a choice.
export function considerMove(E,n,job){
  if(!E.ctx.town?.attachment||!JOBS[n.jobKey]?.shift)return true;
  const c=lostTime(E,n,job,E.payroll.rate(job));
  if(!c)return true;
  const key=[n.id,n.jobKey,job,c.rate,c.oldRate,c.tight,c.hour,c.r.person].join('/');
  const prev=c.r.jobChoice;
  if(prev?.key===key&&E.clock.day-prev.day<14)return prev.applied;
  const applied=hash([key,E.clock.day])%100>=c.weight*100;
  rememberChoice(E,n,c,applied);
  c.r.jobChoice.key=key;
  return applied;
}
