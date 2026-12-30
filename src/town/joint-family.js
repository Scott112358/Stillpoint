import { adult } from './circles.js';
import { isAvailable, together } from './agency-actions.js';
import { interested, share, spec } from './joint-assets.js';
import { clamp, hash } from './util.js';

// Lessons are about the particular object. A new owner doesn't acquire the
// previous owner's practice or their memories along with the share.
const crafts={
  skiff:['tying a bowline','reading tide tables','planning a fishing trip'],
  press:['laying out type','mixing inks','proofreading a page'],
  glasshouse:['taking cuttings','saving seeds','raising seedlings'],
  orchard:['identifying fruit buds','grafting a branch','planning a harvest'],
  loom:['winding a bobbin','matching yarns','drawing a weaving pattern']
};
export const ties=(p,id)=>p.ties?.find(x=>x.id===id);
export function recollect(B,p,n,kind,text){
  if(n&&!n.despawned&&!n.life?.dead)B.ctx.town?.possessions?.remember?.(n,'asset/'+p.id,kind,text);
}

// Reconsider on each decision. A cash shortage can pass, and a first
// repair can give a previously indifferent heir a reason to stay.
export function legacy(B,p,n){
  const t=ties(p,n.id);
  if(!t?.inherited||!share(p,n.id))return;
  const origin='I inherited my stake in '+p.title+' from '+t.inherited+'. ';
  const close=t.attachment>=5||t.skill>0||interested(n,p,n.lifeStory?.interest?.lead);
  if(B.U.balance(n.id)<(close?40:80))
    return {wish:'sell',reason:origin+(close?'It’s hard to let go, but I need cash for essentials.':'I need money for everyday costs.')};
  if(!close)return {wish:'hold',reason:origin+'I’m still deciding what to do with it.'};
  const why=t.teacher?t.teacher+' taught me the craft. ':'';
  if(p.stage==='repair'||p.stage==='service')
    return {wish:'restore',reason:origin+why+'I want to get the '+spec(p).label+' working again myself.'};
  return {wish:'keep',reason:origin+why+'I want to keep the '+spec(p).label+' in the family.'};
}
export function touch(B,p,id,delta,why){
  let t=ties(p,id);
  if(!t){
    t={id,skill:0,attachment:p.former===id?5:0};
    (p.ties??=[]).push(t);
  }
  t.attachment=clamp(t.attachment+delta,0,10);
  t.why=why;t.day=B.U.day();
  return t;
}
export function milestone(B,p,text,ids,source='local',actor,feeling=.45){
  const day=B.U.day();
  B.note(p,text,source,actor);
  // Keep turning points after routine orders disappear from the daybook.
  (p.history??=[]).unshift({text,day,source,ids});
  if(p.history.length>24)p.history.pop();
  for(const id of new Set(ids)){
    const n=B.U.npc(id);
    if(!n||n.despawned||n.life?.dead)continue;
    B.record(id,text,{kind:'legacy',link:p.id,person:ids.find(x=>x!==id),source});
    B.U.remember(id,text,{kind:'project',priority:'high',valence:feeling,about:ids.filter(x=>x!==id),
      key:p.id+'/legacy/'+day+'/'+hash(text)});
  }
}

export function familyJob(B,n,jobs){
  const options=B.rows.filter(p=>ties(p,n.id)?.skill>=2 && ties(p,n.id).attachment>=4)
    .sort((a,b)=>ties(b,n.id).attachment-ties(a,n.id).attachment);
  for(const p of options){
    const job=spec(p).trades.find(k=>jobs.includes(k));
    if(job)return job;
  }
}

// Use actual time together, including homes hidden by the distance filter.
// No work, shift or wages for children. They can lose interest or say no.
function lessonPair(B,p,parent,child){
  if(!child || child.age<6 || child.age>=18 || child===parent || !child.kin?.parents?.includes(parent.id))return;
  const {U,ctx}=B,day=U.day(),t=ties(p,child.id),level=t?.skill||0;
  if(level>=3 || day-(t?.lesson||-10)<4 || (child.needs?.stress||0)>.75)return;
  const home=parent.home && parent.at===parent.home && child.at===parent.home && parent.inside && child.inside;
  const site=parent.at===spec(p).site && together(ctx,parent,child);
  if(!(home||site)||!isAvailable(ctx,child)||child.speed>.2)return;
  const trust=child.rel?.get(parent.id)?.aff??U.aff(child.id,parent.id);
  if(trust<0 || (parent.rel?.get(child.id)?.aff??0)<0)return;
  const interest=interested(child,p,child.lifeStory?.interest?.lead);
  // Some children enjoy a first lesson but prefer their own pursuits.
  const inclination=hash([child.id,p.id,child.persona?.want,'trade'])%100;
  if(level>0&&!interest&&inclination+trust/2<40)return;
  const roll=hash([child.id,p.id,day,'curious'])%100;
  const appetite=25+Number(interest)*30+Math.min(20,trust/3)+level*8;
  if(roll>=appetite)return;
  return {parent:parent.id,child:child.id,where:parent.at,level};
}
export function lessons(B){
  const {U,ctx}=B,now=U.now(),day=U.day(),hour=U.hour();
  if(ctx.time.hold||ctx.time.paused||hour<7||hour>=21)return;
  const occupied=new Set();
  const committed=id=>{
    const plan=ctx.town?.agency?.of?.(id)?.plan;
    return plan?.status==='active' && plan.steps[plan.index]?.since!=null;
  };
  for(const p of B.rows){
    if(!p.finished||p.stage==='closed'||p.lastLesson===day)continue;
    let pair;
    for(const s of p.shares){
      const n=U.npc(s.id);
      if(!adult(n)||!n.kin?.children?.length||occupied.has(n.id)||committed(n.id)||n.speed>.2||
          !isAvailable(ctx,n)||p.slot?.id===s.id&&p.slot.until>now)continue;
      if(!ties(p,s.id)?.skill && !p.jobs.some(j=>j.id===s.id) && !spec(p).trades.includes(n.jobKey))continue;
      if(hash([p.id,n.id,day,'teach'])%100>=40+4*(ties(p,s.id)?.attachment||0))continue;
      for(const id of n.kin.children){
        if(occupied.has(id)||committed(id))continue;
        pair=lessonPair(B,p,n,U.npc(id));
        if(pair)break;
      }
      if(pair)break;
    }
    if(!pair){delete p.lesson;continue;}
    const {parent,child,where,level}=pair,old=p.lesson;
    occupied.add(parent);occupied.add(child);
    if(old?.parent!==parent||old.child!==child||old.where!==where||now-old.last>650){
      p.lesson={...pair,since:now,last:now};
      continue;
    }
    old.last=now;
    if(now-old.since<1200)continue;
    p.lastLesson=day;delete p.lesson;
    const topic=(spec(p).lessons||crafts[p.type])[level];
    const learner=touch(B,p,child,2,'Learnt about '+topic+' from '+U.name(parent));
    learner.skill++;learner.lesson=day;learner.teacher=U.name(parent);
    touch(B,p,parent,1,'Taught '+U.name(child)+' about '+topic);
    U.bond(parent,child,2);
    milestone(B,p,U.name(parent)+' spent twenty minutes with '+U.name(child)+' on '+topic+' for '+p.title+'.',[parent,child]);
  }
}

// The sale price never changes the original capital. Past distributions
// stay with their recipient, even if the last share changes hands.
export function transfer(B,p,from,to,units){
  const s=share(p,from);
  let next=share(p,to);
  if(!next){next={id:to,pence:0,income:0};p.shares.push(next);}
  s.pence-=units;next.pence+=units;
  if(!s.pence){
    p.pastIncome=(p.pastIncome||0)+s.income;
    p.shares.splice(p.shares.indexOf(s),1);
    if(p.lead===from)p.lead=to;
    if(p.slot?.id===from)delete p.slot;
    if(p.lesson?.parent===from)delete p.lesson;
  }
}
export function succession(B,p,id,heir){
  const wasLead=p.lead===id;
  const {U,ctx}=B,young=ctx.generations?.s?.young||[];
  const children=[...new Set(U.npc(id)?.kin?.children||[])].filter(k=>{
    const n=U.npc(k);
    return k!==id&&((n&&!n.life?.dead&&!n.despawned&&n.role==='townsfolk')||young.some(b=>b.id===k));
  });
  const name=k=>young.find(b=>b.id===k)?.first||U.name(k);
  // A funding appeal is still refundable cash in the ordinary estate.
  const owners=children.length&&p.acquired?children:[heir];
  const units=share(p,id).pence;
  const ids=owners.slice(0,units);
  const from=U.name(id);
  const successors=[];
  for(const [i,k] of ids.entries()){
    const amount=Math.floor(units/ids.length)+Number(i<units%ids.length);
    transfer(B,p,id,k,amount);
    const n=U.npc(k);
    const bond=n?.rel?.get(id)?.aff??0;
    const t=touch(B,p,k,bond<0?0:bond>=35?5:2,'Inherited from '+from);
    t.inherited=from;
    t.inheritedFrom=id;
    if(p.acquired&&n)recollect(B,p,n,'inherited',legacy(B,p,n).reason);
    successors.push(name(k));
  }
  if(wasLead&&ids.length>1)
    p.lead=ids.find(k=>adult(U.npc(k)))||ids[0];
  if(p.acquired)milestone(B,p,successors.join(' and ')+' inherited '+from+'’s stake in '+p.title+'.',ids);
}
