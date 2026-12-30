import { DAY, hash, makeU } from './util.js';
import { affinity, append, begin, fade } from './research-journal.js';
import { available, options, progress, proposal, release, reserve } from './research-plan.js';
import { canRead, discover, observe, readResearch, publishResearch } from './research-evidence.js';
import { meetingPlace, recogniseMentor, researchAmbition, socialResearch } from './research-community.js';
import { interruption } from './persistence-choice.js';

const researchable=(ctx,n)=>n.age>=5&&n.role==='townsfolk'&&!n.life?.dead&&
  !n.departed&&!n.despawned&&ctx.npcs.get(n.id)===n;
const able=(ctx,n)=>n.position&&!n.life?.collapsed&&!n.life?.hospital&&!n.life?.holiday?.away&&
  !n.life?.today?.sick&&!n.carried&&!n.hidden&&!n.extHidden&&!n.onBus&&!n.driving&&!n.override&&
  !n.talkingToPlayer&&!n.onPhone&&!makeU(ctx).asleep(n)&&!ctx.justice?.isHeld?.(n.id);

export class Research {
  constructor(agency){
    this.agency=agency;
    this.ctx=agency.ctx;
    this.pending=new Map();
  }
  solved=(ctx,n,s,note)=>{
    if(!researchable(ctx,n)||!this.agency.of(n.id)?.research?.includes(s))return;
    const a=append(ctx,s,note);
    if(!a)return;
    a.age=n.age;
    if(n.age<18)a.private=true;
    else if(a.mode==='discussed')recogniseMentor(ctx,n,s,a);
    if(a.mode==='read'&&s.bookmark&&!s.bookmark.finished)s.bookmark.finished=a.t;
    if(s.plan?.obstacle&&note.mode==='published')
      this.agency.persistence.resolve(n,s.plan.obstacle,'The library confirmed my work is on the shelf.');
    if(n.age>=18)researchAmbition(ctx,n,s);
    if(n.age>=18 && !a.private && a.mode==='published')
      ctx.bus?.emit?.('research:published',{id:n.id,topic:s.topic});
    return a;
  };
  notice(n,r){
    const ctx=this.ctx;
    const candidates=discover(ctx,n,r.research||[]).filter(c=>
      c?.id&&c.title&&c.topic&&c.note?.event&&c.note.text&&!c.note.private&&
      !c.note.doubted&&!c.note.corrected&&!(c.note.t>ctx.time.worldSeconds));
    candidates.sort((a,b)=>affinity(n,r,b).score-affinity(n,r,a).score);
    for(const c of candidates){
      if(n.age<18&&c.note.mode!=='seen')continue;
      const s=r.research?.find(p=>p.id===c.id)||begin(ctx,n,r,c);
      if(s)this.solved(ctx,n,s,c.note);
    }
  }
  // Children never divert a trip, take a job, seek out another person or
  // publish. They can read during an existing, uninterrupted library visit.
  youngReader(n,r){
    const {ctx}=this,{worldSeconds:t,day}=ctx.time;
    const b=makeU(ctx).blockAt(n,ctx.time.hour);
    const here=r.research?.length&&n.at==='library'&&n.inside&&n.settled&&able(ctx,n)&&
      !n.chatWith&&!n._promise&&!n.life?.today?.caring&&!ctx.commitments?.busy?.(n)&&
      b?.place==='library'&&['reading','leisure','study'].includes(b.kind)&&
      ctx.library?.loans?.open?.()&&ctx.world?.isIndoors?.(n.position.x,n.position.z,n.position.y)==='library';
    const visit=r.readingVisit;
    let s=visit&&r.research?.find(a=>a.id===visit.subject);
    if(visit&&(!here||t-visit.last>650||!s||!canRead(ctx,n,s))){
      if(s&&t>visit.since&&t-visit.last<DAY&&(!s.study||s.study.t<visit.since))
        s.bookmark={private:true,stopped:visit.last};
      delete r.readingVisit;s=null;
    }
    if(!here||r.researchDay===day)return;
    if(!s){
      // Keep only the subject. A new visit needs the whole reading period,
      // even after loading a save or changing age.
      s=r.research.find(a=>a.bookmark&&!a.bookmark.finished&&canRead(ctx,n,a))||
        r.research.find(a=>canRead(ctx,n,a));
      if(!s)return;
      r.readingVisit={subject:s.id,since:t};
    }
    r.readingVisit.last=t;
    if(t-r.readingVisit.since<1200)return;
    r.researchDay=day;
    if(!this.solved(ctx,n,s,readResearch(ctx,n,s)))s.bookmark={private:true,stopped:t};
    delete r.readingVisit;
  }
  setback(n,s,code){
    const p=s.plan, t=this.ctx.time.worldSeconds;
    const id=p.obstacle||'research/'+s.id+'/'+p.started;
    p.obstacle=id;
    p.code=code;
    this.agency.persistence?.setback(n,{id,domain:'research',goal:'Learn more about '+s.title,
      reason:p.text,code,importance:s.risk?.threat?5:s.interest>=55?4:3,until:t+2*DAY,
      data:{subject:s.id,method:p.action}});
  }
  options(ctx,n,row){
    const s=this.agency.person(n.id).research?.find(a=>a.id===row.data.subject);
    if(!s||s.phase==='dormant'||s.plan?.obstacle!==row.id||s.plan.until!=null||
      ctx.time.hour<7||ctx.time.hour>=22||s.submission&&!s.publication&&!s.submission.failed)return [];
    const choices=options(ctx,n,s,available(ctx,n)),seen=new Set();
    const out=[];
    for(const c of choices){
      const action=c.action===row.data.method?'retry':c.action==='meet'?'help':'adapt';
      if(seen.has(action))continue;
      seen.add(action);
      out.push({action,key:c.action,label:c.reason+' ('+c.cost+' minutes)',choice:c,
        priority:action==='retry'&&!['unseen','no_peer','no_page'].includes(row.code)?5:0});
    }
    return out;
  }
  attempt(ctx,n,row,action){
    const c=this.options(ctx,n,row).find(a=>a.action===action)?.choice;
    const r=this.agency.person(n.id),s=r.research?.find(a=>a.id===row.data.subject);
    if(!c||!reserve(ctx,n,s,c,row.source))
      return {state:'blocked',text:'The free time I needed was no longer available.'};
    s.plan.obstacle=row.id;
    r.researchDay=ctx.time.day;
    return {state:'started',text:'I’ve set time aside. I still need to get there and do the work.'};
  }
  complete(n,s){
    const ctx=this.ctx,p=s.plan;
    const state=progress(ctx,n,p);
    if(!state)return;
    if(state==='interrupted'){
      const [code,text]=interruption(ctx,n,p,'research');
      release(ctx,n,p,'interrupted',text);
      if(!ctx.catchingUp||p.obstacle&&this.agency.persistence?.pending(n,p.obstacle))
        this.setback(n,s,code);
      return;
    }
    const action={field:observe,study:readResearch,meet:socialResearch,publish:publishResearch}[p.action];
    const note=this.solved(ctx,n,s,action(ctx,n,s,this.solved));
    if(note){
      release(ctx,n,p,'done',note.text);
      p.event=note.event;
      if(p.obstacle&&note.mode!=='submitted')this.agency.persistence.resolve(n,p.obstacle,note.text);
    }else{
      release(ctx,n,p,'inconclusive',p.action==='meet'?'We didn’t manage to exchange notes.':
        p.action==='publish'?'I couldn’t submit my work.':p.action==='study'?
        'I couldn’t find anything new to read.':'I didn’t see anything new this time.');
      this.setback(n,s,({field:'unseen',meet:'no_peer',publish:'press',study:'no_page'})[p.action]);
    }
  }
  choose(n,r,s,choices,minutes){
    const {ctx,agency}=this, q=proposal(ctx,n,s,choices,minutes);
    const {day,worldSeconds:t}=ctx.time;
    r.researchDay=day;
    const live=ctx.life?.jev?.available&&ctx.npcs.choose&&!ctx.brain?.fastForward&&
      ctx.qp?.('townai','1')!=='0'&&(agency.counters.researchCalls||0)<4;
    if(!live)return this.apply(n,s,choices,{key:q.fallback});
    agency.counters.researchCalls=(agency.counters.researchCalls||0)+1;
    const item={n,s,day,t,choices};
    this.pending.set(n.id,item);
    const accept=answer=>{item.answer=answer||{key:q.fallback};};
    try{Promise.resolve(ctx.npcs.choose(n,'research',q)).then(accept,()=>accept(null));}
    catch{accept(null);}
    return true;
  }
  apply(n,s,choices,answer){
    const {ctx}=this,{day,worldSeconds:t}=ctx.time;
    const source=answer.src==='jev'?'jev':'local';
    const choice=choices.find(c=>c.action===answer.key);
    if(!choice||!reserve(ctx,n,s,choice,source)){
      s.plan={action:answer.key,source,day,started:t,finished:t,status:'deferred',
        reason:choice?'I no longer have time for that visit.':'Other things matter more today.'};
      return;
    }
    if(source==='jev'&&Number.isFinite(answer.conf))s.plan.confidence=answer.conf;
    ctx.npcs.recordDecision?.(n,'research',choice.action,source==='jev'?'jev':'fallback',
      choice.reason,{memory:false,think:true,line:choice.reason});
    return true;
  }
  tick(n,r,slot){
    const {ctx}=this,{day,worldSeconds:t,hour}=ctx.time;
    if(!ctx.minds?.knowledge||!researchable(ctx,n)||ctx.time.paused||ctx.time.hold)return;
    const pending=this.pending.get(n.id);
    if(pending){
      const {s,day:asked,choices}=pending;
      const valid=pending.n===n&&asked===day&&!ctx.catchingUp&&t-pending.t<=1200&&r.research?.includes(s);
      if(valid&&!pending.answer)return true;
      this.pending.delete(n.id);
      if(valid)return this.apply(n,s,choices,pending.answer);
    }
    const working=r.research?.find(s=>s.plan?.until!=null);
    if(working){this.complete(n,working);return true;}
    if(!ctx.catchingUp&&n.age<18)this.youngReader(n,r);
    if(ctx.catchingUp||!n.plan||slot%3!==hash(n.id+'/research')%3)return;
    for(const s of r.research||[])fade(s,t);
    if(able(ctx,n))this.notice(n,r);
    const underway=r.plan?.status==='active'&&r.plan.steps[r.plan.index];
    if(n.age<18||!r.research?.length||r.researchDay===day||hour<7||hour>=22||
      ['travelling','considering'].includes(r.inquiry?.status)||
      underway&&(underway.sent!=null||underway.until!=null||underway.since!=null))return;
    const minutes=available(ctx,n);
    if(minutes<10)return;
    const priorities=r.research.filter(s=>s.phase!=='dormant').map(s=>({s,
      priority:s.interest+(s.risk?.threat?12:0)+hash([day,s.id,n.id])%28}));
    for(const {s} of priorities.sort((a,b)=>b.priority-a.priority)){
      if(s.plan?.obstacle&&this.agency.persistence.pending(n,s.plan.obstacle))continue;
      if(n.settled&&!n.hidden&&n.at&&s.socialDay!==day&&meetingPlace(ctx,n,s)===n.at){
        const a=this.solved(ctx,n,s,socialResearch(ctx,n,s,this.solved));
        if(a)return;
      }
      // Avoid dedicating every free moment to the first subject that came
      // along. Give different residents different parts of the day to try.
      if(minutes<40||t-s.started<1800||hour<7+hash([n.id,day,'hour'])%9)continue;
      const choices=options(ctx,n,s,minutes);
      if(choices.length)return this.choose(n,r,s,choices,minutes);
    }
  }
}
