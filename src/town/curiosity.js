import { investigate } from '../minds/investigate.js';
import { decision, question, recall, routes } from './inquiry-motives.js';
import { abandon, chatting, depart, duration, inPassing, minutesFree, progress, route } from './inquiry-route.js';
import { DAY, hash, makeU } from './util.js';
import { interruption } from './persistence-choice.js';

const record=(j,t,text)=>{
  j.history.push({t,text});
  if(j.history.length>9)j.history.shift();
};
function finish(j,t,status,text){
  j.status=status;
  j.finished=t;
  if(text)record(j,t,text);
  delete j.next;
  delete j.until;
  delete j.freeTime;
}
function postpone(j,t,why){
  if(j.attempts>=2||j.deferred>=2||t-j.started>DAY){
    finish(j,t,'unresolved',why+' I’ll leave it there.');return;
  }
  j.status='deferred';
  j.next=t+(j.attempts?3600:5400);
  j.deferred=(j.deferred||0)+1;
  delete j.until;
  delete j.freeTime;
  record(j,t,why);
}
const fresh=(j,t)=>j.started<=t&&t-j.started<=DAY;
function availableTime(ctx,n,j){
  if(j.glance&&inPassing(ctx,n))return 10;
  // A question for the counter can fit inside the original visit. No new
  // diversion is possible until a fresh window of free time opens.
  if(j.followup&&j.until>ctx.time.worldSeconds&&progress(ctx,n,j)==='arrived')return 10;
  return minutesFree(ctx,n);
}
function select(j,l){
  // No private notes or references to live people in saved leads.
  j.method=l.method;j.question=l.question;j.place=l.place;j.target=l.target;
}

export class Curiosity {
  constructor(agency){
    this.agency=agency;
    this.ctx=agency.ctx;
    this.pending=new WeakMap();
  }
  options(ctx,n,row){
    const j=this.agency.of(n.id)?.inquiry;
    if(!j||j.obstacle!==row.id||j.finished!=null||!fresh(j,ctx.time.worldSeconds)||j.attempts>=2)return [];
    const a=recall(ctx,n,j),minutes=minutesFree(ctx,n);
    if(!a)return [];
    const out=[];
    for(const l of routes(ctx,n,a,j)){
      if(!route(ctx,n,l,minutes))continue;
      const action=l.method===j.method?'retry':l.method==='ask'?'help':'adapt';
      if(!out.some(x=>x.action===action))out.push({action,lead:l,key:l.target||l.place,
        label:l.method==='ask'?'Ask someone who might know.':'Check what I can see myself.'});
    }
    return out;
  }
  attempt(ctx,n,row,action){
    const l=this.options(ctx,n,row).find(a=>a.action===action)?.lead;
    if(!l)return {state:'drop',text:'I no longer have that lead.'};
    const j=this.agency.of(n.id).inquiry;
    this.apply(n,j,[l],{key:l.method,src:row.source,conf:row.confidence});
    if(j.status!=='travelling')return {state:'drop',text:j.history.at(-1)?.text||'I couldn’t make the trip.'};
    return {state:'started',text:'I’ve set off to follow that lead.'};
  }
  stop(ctx,n,row){
    const j=this.agency.of(n.id)?.inquiry;
    if(j?.obstacle===row.id&&j.finished==null)
      finish(j,ctx.time.worldSeconds,'unresolved','I’ll leave this question open.');
  }
  conversation(n,other){
    const ctx=this.ctx,t=ctx.time.worldSeconds;
    if(!n||n.role!=='townsfolk'||!other||n.age<18||!ctx.minds?.knowledge?.list||
      !n.plan||ctx.catchingUp||n===this.agency.pending?.n)return;
    const r=this.agency.person(n.id),j=r.inquiry;
    if(j&&(j.finished==null||t-j.started<DAY)||minutesFree(ctx,n)<10)return;
    // Only respond to an actual recent remark. A speaker repeating a
    // claim in reply is still the same source, never corroboration.
    const result=question(ctx,n,r,(l,a)=>l.target===other.id&&a.source===other.id&&
      a.mode==='heard'&&t-a.t<=600&&['gossip','street'].includes(a.channel)&&
      (a.conflict||a.partial||a.uncertain||a.confidence<.55)&&route(ctx,n,l,10));
    if(!result)return;
    if(j)r.inquiries=[j,...(r.inquiries||[])].slice(0,3);
    r.inquiry=result.job;
    r.inquiry.conversation=true;
    this.choose(n,r.inquiry,result.choices);
  }
  tick(n,r,slot){
    const ctx=this.ctx,{worldSeconds:t,hour}=ctx.time;
    if(!ctx.minds?.knowledge?.list||n.age<18||!n.plan||n.departed)return;
    const j=r.inquiry;
    if(j&&j.finished==null){
      if(!fresh(j,t)){
        finish(j,t,'unresolved','Too much time has passed to check this.');
        if(j.obstacle)this.agency.persistence.drop(n,j.obstacle,j.history.at(-1).text);
        return;
      }
      if(j.status==='travelling'){
        const where=progress(ctx,n,j);
        if(where==='travelling')return true;
        if(where==='interrupted'){
          const [code,reason]=interruption(ctx,n,j,'inquiry');
          abandon(ctx,n,j);
          postpone(j,t,'My trip was interrupted. '+reason);
          if(j.finished!=null){
            if(j.obstacle)this.agency.persistence.drop(n,j.obstacle,reason);
          }else if(!ctx.catchingUp){
            j.obstacle='inquiry/'+j.started;
            this.agency.persistence.setback(n,{id:j.obstacle,domain:'inquiry',
              goal:'Follow up a question about '+j.topic,code,reason,next:j.next,
              until:j.started+DAY,importance:j.kind==='rumour'?4:3});
          }
          return;
        }
        record(j,t,'Reached '+makeU(ctx).placeName(j.place)+'.');
        this.check(n,j);
        return;
      }
      if(j.status==='considering')return this.settle(n,j);
      if(t<j.next||r.plan?.status==='active'||ctx.catchingUp)return;
      // The existing one-extra-attempt limit still applies. When attached
      // to a setback, use the resident's shared decision instead of two.
      if(j.obstacle&&this.agency.persistence.pending(n,j.obstacle)){
        if(!recall(ctx,n,j)){
          finish(j,t,'unresolved','I no longer have that lead.');
          this.agency.persistence.drop(n,j.obstacle,j.history.at(-1).text);return;
        }
        return this.agency.persistence.tick(n,r);
      }
      if(j.glance&&(!inPassing(ctx,n)||n.at!==j.place)){
        finish(j,t,'unresolved','The chance to check in passing has gone.');return;
      }
      if(availableTime(ctx,n,j)<10){j.next=t+1800;return;}
      const a=recall(ctx,n,j);
      if(!a){finish(j,t,'unresolved','I no longer have a reason to follow that lead.');return;}
      const choices=routes(ctx,n,a,j).filter(l=>!j.glance||l.method==='look'&&l.place===j.place);
      if(!choices.length){finish(j,t,'unresolved','No other lead came up.');return;}
      return this.choose(n,j,choices);
    }
    // Sample opportunities across the hour. Do not spend the one new
    // question per day on an inaccessible lead when another is nearby.
    if(ctx.catchingUp||hour<7||hour>=21.5||j&&t-j.started<DAY||
      slot%3!==hash(n.id+'/inquiry')%3||n.hidden||n.extHidden)return;
    const minutes=r.plan?.status==='active'?0:minutesFree(ctx,n);
    const glance=minutes<10;
    if(glance&&!inPassing(ctx,n))return;
    const result=question(ctx,n,r,(l,a)=>glance?
      l.method==='look'&&(l.place===n.at||l.local)&&a.kind!=='rumour'&&t-a.t<3600:
      route(ctx,n,l,minutes));
    if(!result)return;
    if(glance)result.job.glance=true;
    if(j)r.inquiries=[j,...(r.inquiries||[])].slice(0,3);
    r.inquiry=result.job;
    return this.choose(n,result.job,result.choices);
  }
  choose(n,j,choices){
    const ctx=this.ctx,t=ctx.time.worldSeconds,minutes=availableTime(ctx,n,j);
    const available=choices.filter(l=>route(ctx,n,l,minutes));
    select(j,available[0]||choices[0]);
    if(!available.length){postpone(j,t,'I can’t check that here or fit in a trip yet.');return;}
    const query=decision(n,j,available,minutes);
    query.state.leads=['ask','look'].flatMap(method=>{
      const l=available.find(lead=>lead.method===method);
      return l?[{method,question:l.question,journey_and_check_minutes:
        route(ctx,n,l,minutes)==='walk'?duration(ctx,n,l.place):0}]:[];
    });
    const counters=this.agency.counters;
    if(!j.glance&&!(j.conversation&&!j.attempts)&&ctx.life?.jev?.available&&ctx.npcs.choose&&!ctx.brain?.fastForward&&!ctx.catchingUp&&
      ctx.qp?.('townai','1')!=='0'&&(counters.inquiryCalls||0)<8){
      counters.inquiryCalls=(counters.inquiryCalls||0)+1;
      j.status='considering';
      const pending={n,available,t,query};
      this.pending.set(j,pending);
      // Like Agency reviews, never alter the world in a promise callback.
      const accept=a=>{pending.answer=a||{key:query.fallback};};
      try{Promise.resolve(ctx.npcs.choose(n,'curiosity',query)).then(accept,()=>accept(null));}
      catch{accept(null);}
      return true;
    }
    return this.apply(n,j,available,{key:query.fallback});
  }
  settle(n,j){
    const q=this.pending.get(j),t=this.ctx.time.worldSeconds;
    if(!q||q.n!==n||t-q.t>1200||this.ctx.catchingUp||!recall(this.ctx,n,j)){
      this.pending.delete(j);postpone(j,t,'I lost the chance to decide.');return;
    }
    if(!q.answer||chatting(n))return true;
    this.pending.delete(j);
    return this.apply(n,j,q.available,q.answer);
  }
  apply(n,j,choices,{key,src,conf}){
    const ctx=this.ctx,t=ctx.time.worldSeconds;
    const lead=choices.find(l=>l.method===key),minutes=availableTime(ctx,n,j);
    const where=lead&&route(ctx,n,lead,minutes);
    if(!minutes||(!where&&key!=='pass'&&key!=='defer')){
      postpone(j,t,'My circumstances changed before I could follow this up.');return;
    }
    j.source=src==='jev'?'jev':'local';
    j.decision=key;
    if(j.source==='jev'&&Number.isFinite(conf))j.modelConfidence=conf;else delete j.modelConfidence;
    if(lead)select(j,lead);
    const line={look:'I want to check for myself.',ask:'I’ll ask rather than guess.',
      defer:'I’ll think about it later.',pass:'I have other things to do.'}[key];
    ctx.npcs.recordDecision?.(n,'curiosity',key,j.source==='jev'?'jev':'fallback',line,
      {memory:false,think:true,line});
    if(key==='pass'){finish(j,t,'passed',line);return;}
    if(key==='defer'){postpone(j,t,line);return;}
    j.attempts++;
    record(j,t,line);
    if(where==='here'){this.check(n,j);return;}
    if(!depart(ctx,n,j,minutes)){postpone(j,t,'I couldn’t make the journey.');return;}
    record(j,t,'Set off for '+makeU(ctx).placeName(j.place)+'.');
    return true;
  }
  check(n,j){
    const ctx=this.ctx,t=ctx.time.worldSeconds;
    if(!recall(ctx,n,j)){
      finish(j,t,'unresolved','The original lead had gone stale.');
      if(j.obstacle)this.agency.persistence.drop(n,j.obstacle,j.history.at(-1).text);
      return;
    }
    j.status='checking';
    const result=investigate(ctx,n,j);
    j.result=result;
    if(result.state==='declined')j.refused=result.source||j.target;
    if(j.kind==='rumour'&&j.method==='look'&&result.state==='observed'){
      record(j,t,result.text);
      j.initial={...result,t,question:j.question,reasonForCheck:j.reason};
      j.reason='A look around can’t settle that story.';
      if(j.attempts<2){
        j.followup='ask';
        j.status='deferred';j.next=t+300;
        record(j,t,'I could ask someone who works here.');
      }else finish(j,t,'unresolved',j.reason);
    }
    else if(['declined','unknown'].includes(result.state))postpone(j,t,result.text);
    else {
      const settled=['observed','confirmed'].includes(result.state)||
        result.state==='conflict'&&result.version==='correction';
      finish(j,t,settled?'resolved':'unresolved',result.text);
    }
    if(j.obstacle&&j.finished!=null){
      const P=this.agency.persistence;
      if(j.status==='resolved')P.resolve(n,j.obstacle,result.text);
      else P.drop(n,j.obstacle,j.history.at(-1).text);
    }
    ctx.bus.emit('town:inquiry',{npc:n,job:j,result});
  }
}
