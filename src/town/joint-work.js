import { blockedShift } from './shift-retries.js';
import { milestone, recollect, touch, ties } from './joint-family.js';
import { adult } from './circles.js';
import { uses, produce } from './joint-uses.js';
import { runAction, travel, homeVisit, isAvailable } from './agency-actions.js';
import { open } from './agency-commerce.js';
import { divide, pounds, priceInPence, share, spec, wage } from './joint-assets.js';
import { money, OUTDOOR } from './util.js';

export const done=text=>({status:'done',text});
export const wait=text=>({status:'wait',text});
export const fail=text=>({status:'failed',text});

// Release only amounts actually received. An interrupted distribution
// remains a liability of this project until the recipient has been paid.
export function settle(B,p){
  const U=B.U;
  for(const debt of [...p.due]){
    const amount=pounds(debt.pence);
    if(U.pay(p.id,debt.id,amount,debt.refund?'project refund':'project proceeds')!==amount)continue;
    p.due.splice(p.due.indexOf(debt),1);
    const member=share(p,debt.id);
    if(debt.refund)p.returned+=debt.pence;
    else {
      p.distributed+=debt.pence;
      if(member)member.income+=debt.pence;
      else p.pastIncome=(p.pastIncome||0)+debt.pence;
    }
    if(adult(U.npc(debt.id)))B.record(debt.id,
      (debt.refund?'Refunded ':'Received ')+money(amount)+' from '+p.title+'.',{kind:'settled',link:p.id});
  }
}

// The workshop pays only after the worker shows up and stays on site.
// One slot per project per day. The same person cannot sign off every job.
export function canWork(p,n,day){
  if(p.lastJob===day || p.due.length)return false;
  if(p.stage==='ready')return !p.event&&(!!share(p,n.id)||spec(p).mode==='care');
  if(p.stage==='service')return true;
  if(p.stage!=='repair')return false;
  return p.jobs.length!==spec(p).tasks.length-1 || p.jobs.some(j=>j.id!==n.id);
}

// Once wear requires a service, the co-owners retain just the next
// labour fee from actual receipts. Unsold output does not fund repairs.
export const taskName=p=>p.stage==='service'?'Service and safety check':spec(p).tasks[p.jobs.length];

function familyWork(B,p,n,source,job){
  const t=ties(p,n.id);
  if(!t?.inherited||!share(p,n.id))return;
  if(p.lastService?.day===B.U.day())touch(B,p,n.id,1,'Serviced '+p.title);
  const text=n.name+' worked on '+p.title+' after inheriting a stake from '+t.inherited+' · '+job+'.';
  recollect(B,p,n,'repair',text);
  milestone(B,p,text,p.shares.map(s=>s.id),source,n.id);
}

function finishJob(B,p,n,source){
  if(p.stage==='service'){
    if(p.reserve!==priceInPence(wage)||B.U.pay(p.id,n.id,wage,'project maintenance')!==wage)
      return fail('The service fee is still outstanding.');
    p.reserve=0;
    p.serviced=(p.serviced||0)+1;
    p.lastService={id:n.id,day:B.U.day(),name:n.name};
    p.lastJob=B.U.day();
    p.stage='ready';
    const result=n.name+' serviced the '+spec(p).label+' for '+money(wage)+'.';
    B.note(p,result,source,n.id);
    familyWork(B,p,n,source,'Service and safety check');
    return done(p.title+' · '+result);
  }
  const U=B.U,d=spec(p),job=d.tasks[p.jobs.length];
  if(U.pay(p.id,n.id,wage,'project labour')!==wage)return fail('The fee was unavailable. Work has stopped.');
  const craft=touch(B,p,n.id,2,'Helped with repairs · '+job);
  craft.skill=Math.max(1,craft.skill);
  p.jobs.push({id:n.id,name:n.name,day:U.day(),job,source});
  p.lastJob=U.day();
  const text=n.name+' earned '+money(wage)+' · '+job+'.';
  B.note(p,text,source,n.id);
  familyWork(B,p,n,source,job);
  if(p.jobs.length===d.tasks.length){
    p.stage='ready';p.finished=U.day();
    const result=p.title+' is ready. '+p.shares.map(s=>U.name(s.id)).join(', ')+' now share a working '+d.label+'.';
    B.announce(p,result,'ready');
    for(const s of p.shares)for(const w of new Set(p.jobs.map(j=>j.id))){
      if(s.id!==w&&adult(U.npc(s.id))&&adult(U.npc(w)))U.bond(s.id,w,1);
    }
  }
  return done(p.title+' · '+text);
}

function operate(B,p,n,source,choice){
  const extra=(p.upgrade?Math.ceil(spec(p).batch/2):0)+(ties(p,n.id)?.skill>=2?1:0);
  const result=produce(B,p,n,choice,source,extra);
  if(result.status!=='done'||!result.paid)return result;
  const {text}=result,gross=priceInPence(result.paid);
  p.sales++;p.revenue+=gross;
  const needed=p.sales>=6*((p.serviced||0)+1);
  const held=needed?Math.min(gross,priceInPence(wage)-(p.reserve||0)):0;
  p.reserve=(p.reserve||0)+held;
  if(p.reserve===priceInPence(wage))p.stage='service';
  p.due=divide(gross-held,p.shares).filter(s=>s.pence);
  settle(B,p);
  if(held)B.note(p,money(pounds(held))+' set aside from this sale for servicing.');
  if(p.stage==='service')B.announce(p,p.title+' needs a service before the next delivery. The fee has been set aside.','service');
  if(p.sales===1)B.announce(p,p.title+' made its first sale. '+text,'sale');
  return done(text);
}

export function shift(B,p,n,step,plan){
  const {U,ctx}=B, d=spec(p),now=U.now();
  if(!canWork(p,n,U.day()) || (step.kind==='restore')!==(p.stage!=='ready'))
    return fail('That shift is no longer available.');
  if(p.slot?.until>now && p.slot.link!==plan.link)return fail('Someone else has taken this shift.');
  const options=step.kind==='operate'?uses(B,p,n):undefined;
  const choice=options?.find(x=>x.id===step.choice);
  if(options&&!choice)return fail('That option is no longer available.');
  const site=choice?.site||d.site;
  const slot={link:plan.link,id:n.id,site,choice:choice?.id,label:choice?.label};
  if(!open(ctx,site) || (OUTDOOR.has(site)&&U.weather()==='storm')){
    if(p.slot?.link===plan.link)delete p.slot;
    if(p.closedDay!==U.day()){
      p.closedDay=U.day();B.note(p,'Site unavailable. The next shift has been postponed.','local',n.id);
    }
    blockedShift(B,p,n,step,'The work site was closed.');
    return fail('The site is closed. No work was charged.');
  }
  const visit=d.mode==='care'&&choice?.person;
  if(step.until!=null && step.until<=now){
    if(p.slot?.link===plan.link)delete p.slot;
    blockedShift(B,p,n,step,'I missed the start of the shift.');
    return fail('I didn’t reach the site in time.');
  }
  const onSite=n.at===site && (!n.hidden||visit&&homeVisit(ctx,n)) && (OUTDOOR.has(site)?!n.inside:!!n.inside);
  if(!onSite){
    delete step.since;
    const trip={kind:'travel',place:site,until:step.until};
    const r=visit?travel(U,n,trip,'visit'):runAction(ctx,n,trip,plan);
    if(r.status==='wait'){
      step.until=trip.until;
      p.slot={...slot,until:trip.until};
    }else if(p.slot?.link===plan.link)delete p.slot;
    return r.status==='done'?wait('Checking in at the site.'):r;
  }
  if(!OUTDOOR.has(site)&&!n.settled){
    delete step.since;
    return wait('Getting to the work area at '+U.placeName(site)+'.');
  }
  delete step.until;
  if(!isAvailable(ctx,n))return wait('Waiting for time to work.');
  if(!step.since || now-step.last>650){
    step.since=now;
    U.say(n.id,p.stage!=='ready'?taskName(p)+' today.':'Time to '+d.activity+'.',5);
  }
  step.last=now;
  p.slot={...slot,until:now+650};
  if(now-step.since<1800)return wait('Working on '+p.title+' at '+U.placeName(site)+'.');
  const result=p.stage!=='ready'?finishJob(B,p,n,plan.source):operate(B,p,n,plan.source,choice);
  delete p.slot;
  return result;
}
