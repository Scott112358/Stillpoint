import { DAY, makeU, clamp } from './util.js';
import { isFree } from '../lives/ambitions-plan.js';
import { isAvailable } from './agency-actions.js';
import { decide } from './persistence-choice.js';
import { workOptions, workTry, workStop } from './persistence-work.js';
import { socialOptions, socialTry, socialStop } from './persistence-social.js';

const active=x=>x.state==='waiting'||x.state==='started';
const work={options:workOptions,attempt:workTry,stop:workStop};
const social={options:socialOptions,attempt:socialTry,stop:socialStop};
const domains=new Map(Object.entries({training:work,enterprise:work,ambition:work,joint:work,work,
  social,groceries:social,promise:social}));
const idOf=n=>typeof n==='string'?n:n?.id;
const text=t=>String(t||'').trim().slice(0,220);
const live=(ctx,n)=>n?.role==='townsfolk'&&n.age>=18&&!n.despawned&&!n.departed&&
  !n.life?.dead&&ctx.npcs.get(n.id)===n;
const limit=4;
const untilNext=(row,t)=>t+1800*(1+row.attempts);

// Each entry refers to one actual setback. Domain modules own permissions,
// bookings and receipts. Deciding to try never awards the result.
export class Persistence {
  constructor(agency){
    this.agency=agency;
    this.ctx=agency.ctx;
    this.queued=new Map();
  }
  handler(row){
    return row.domain==='research'?this.agency.research:
      row.domain==='inquiry'?this.agency.curiosity:domains.get(row.domain);
  }
  pending(n,id){
    return this.agency.of(idOf(n))?.setbacks?.find(x=>x.id===id&&active(x));
  }
  log(n,row,message,extra={}){
    const r=this.agency.of(n.id),t=this.ctx.time.worldSeconds;
    row.updated=t;
    const item={t,state:row.state,text:text(message),...extra};
    row.history.push(item);
    if(row.history.length>10)row.history.splice(1,1);
    r.setbacks=[row,...r.setbacks.filter(x=>x!==row)].slice(0,8);
    this.ctx.bus?.emit?.('town:persistence',{npc:n,row,item});
    return row;
  }
  end(n,id,message,state,cleanup=false){
    const row=this.pending(n,id);
    if(!row)return;
    if(typeof n==='string')n=this.ctx.npcs.get(n);
    if(!n||this.ctx.npcs.get(n.id)!==n)return;
    row.state=state;
    delete row.next;
    if(this.queued.get(n.id)?.row===row)this.queued.delete(n.id);
    if(cleanup)this.handler(row)?.stop?.(this.ctx,n,row);
    return this.log(n,row,message);
  }
  resolve(n,id,message){
    if(this.pending(n,id)?.until<=this.ctx.time.worldSeconds)
      return this.end(n,id,'The opportunity had already passed.','expired',true);
    return this.end(n,id,message,'done');
  }
  drop(n,id,message){return this.end(n,id,message,'dropped');}
  setback(n,event){
    const ctx=this.ctx,t=ctx.time.worldSeconds;
    if(typeof n==='string')n=ctx.npcs.get(n);
    if(!live(ctx,n)||!event?.id||!this.handler(event)||event.until<=t)return;
    const r=this.agency.person(n.id),rows=r.setbacks??=[];
    const old=rows.find(x=>x.id===event.id);
    if(old){
      if(!active(old)||old.domain!==event.domain||old.updated===t&&old.reason===event.reason)return;
      if(old.until<=t)return this.end(n,old.id,'The opportunity has passed.','expired',true);
      if(old.state==='waiting'&&old.reason===event.reason)return old;
      if(old.attempts>=limit)return this.end(n,old.id,event.reason,'dropped',true);
    }else{
      if(rows.filter(active).length>=5)return;
      if(rows.length===8)rows.splice(rows.findLastIndex(x=>!active(x)),1);
    }
    const row=old||{id:event.id,domain:event.domain,goal:text(event.goal),since:t,
      until:Math.min(t+30*DAY,event.until||t+3*DAY),attempts:0,deferrals:0,history:[],
      importance:clamp(event.importance||3,1,5),data:{}};
    row.state='waiting';
    row.reason=text(event.reason);
    row.code=/^[a-z_]{1,30}$/.test(event.code||'')?event.code:'setback';
    if(event.data)row.data=structuredClone(event.data);
    row.next=Math.max(t+600,event.next??untilNext(row,t));
    return this.log(n,row,row.reason,{code:row.code});
  }
  options(n,row){
    const ctx=this.ctx,U=makeU(ctx),b=U.blockAt(n,ctx.time.hour);
    if(!live(ctx,n)||ctx.catchingUp||n.carried||n.override||n.tableRun||n.onBus||n.driving||
      n.life?.collapsed||n.life?.hospital||n.life?.holiday?.away||n.onPhone||n.chatWith||
      n.talkingToPlayer||ctx.justice?.isHeld?.(n.id)||U.asleep(n)||n.extHidden)return [];
    const homeHelp=row.domain==='groceries'&&n.inside&&n.at===n.home&&!n._promise&&
      !['work','school','away'].includes(b?.kind);
    const free=isFree(b)&&isAvailable(ctx,n)&&!ctx.commitments?.busy?.(n);
    if(!homeHelp&&!free)return [];
    const urgent=n.needs?.energy<.18||n.needs?.hunger>.88;
    const options=this.handler(row)?.options?.(ctx,n,row)||[];
    return options.filter(a=>['retry','adapt','help'].includes(a.action)&&a.label&&
      (free&&!urgent||homeHelp&&a.action==='help'));
  }
  // A stale answer cannot replace an existing plan or reserve a different
  // opportunity sharing the same action name.
  apply(n,row,choices,answer,query){
    const ctx=this.ctx,t=ctx.time.worldSeconds,key=answer.key;
    if(ctx.time.paused||ctx.time.hold||ctx.catchingUp||row.state!=='waiting'||row.until<=t||
      !live(ctx,n)||this.pending(n,row.id)!==row)return;
    query??=decide(ctx,n,this.agency.of(n.id),row,choices);
    if(!Object.hasOwn(query.options,key))return;
    const choice=choices.find(a=>a.action===key);
    if(choice&&!this.options(n,row).some(a=>a.action===key&&a.label===choice.label&&a.key===choice.key)){
      row.next=t+1200;
      this.log(n,row,'That opportunity passed before I could act.');return;
    }
    row.source=answer.src==='jev'?'jev':'local';
    row.determination=query.state.determination;
    if(row.source==='jev'&&Number.isFinite(answer.conf))row.confidence=answer.conf;
    else delete row.confidence;
    row.action=key;
    const message=choice?.label||{rest:'I need time to recover.',defer:'I’ll think it over later.',
      drop:'I’ve decided to let this go.'}[key];
    this.log(n,row,message,{action:key,source:row.source,determination:row.determination});
    if(key==='drop')return this.end(n,row.id,message,'dropped',true);
    if(!choice){
      row.deferrals++;
      row.next=t+(key==='rest'?7200:3600)*(1+row.deferrals);
      if(row.deferrals>=3)this.end(n,row.id,'I’ve put this aside for now.','dropped',true);
      return;
    }
    row.attempts++;
    row.state='started';
    const result=this.handler(row).attempt(ctx,n,row,key);
    if(row.state!=='started')return true; // synchronous domain receipt
    if(result.state==='done')this.resolve(n,row.id,result.text);
    else if(result.state==='drop'||result.state==='blocked'&&row.attempts>=limit)
      this.end(n,row.id,result.text,'dropped',true);
    else{
      if(result.state!=='started')row.state='waiting';
      row.next=Math.max(t+600,result.next??untilNext(row,t));
      this.log(n,row,result.text);
    }
    return true;
  }
  tick(n,r){
    const rows=r.setbacks,ctx=this.ctx,{worldSeconds:t,day}=ctx.time;
    if(!rows?.length||ctx.time.paused||ctx.time.hold)return;
    for(const row of rows){
      if(active(row)&&row.until<=t)this.end(n,row.id,'The opportunity has passed.','expired',true);
    }
    const pending=this.queued.get(n.id);
    const s=r.plan?.status==='active'&&r.plan.steps[r.plan.index];
    const busy=ctx.catchingUp||r.research?.some(a=>a.plan?.until!=null)||
      this.agency.research.pending.has(n.id)||['travelling','considering'].includes(r.inquiry?.status)||
      s&&(s.sent!=null||s.until!=null||s.since!=null);
    if(pending){
      const {row,choices,query,answer,start}=pending;
      if(busy||!live(ctx,n)||n!==pending.n||t-start>1200||day!==pending.day||t<start||
        row.state!=='waiting'||row.updated!==pending.updated||!rows.includes(row)){
        this.queued.delete(n.id);return;
      }
      if(!answer)return true;
      this.queued.delete(n.id);
      if(!this.options(n,row).length)return;
      return this.apply(n,row,choices,Object.hasOwn(query.options,answer.key)?answer:{key:query.fallback},query);
    }
    if(busy||!live(ctx,n)||r.reconsiderAt>t)return;
    const urgency=row=>row.importance*3+(row.until-t<7200?6:0)+Math.min(4,(t-row.updated)/DAY);
    const due=rows.filter(x=>x.state==='waiting'&&x.next<=t).sort((a,b)=>urgency(b)-urgency(a));
    for(const row of due){
      const choices=this.options(n,row);
      if(!choices.length){row.next=t+600;continue;}
      const query=decide(ctx,n,r,row,choices);
      r.reconsiderAt=t+1800;
      const counters=this.agency.counters;
      if(!ctx.life?.jev?.available||!ctx.npcs.choose||ctx.brain?.fastForward||
        ctx.qp?.('townai','1')==='0'||(counters.persistenceCalls||0)>=6)
        return this.apply(n,row,choices,{key:query.fallback},query);
      counters.persistenceCalls=(counters.persistenceCalls||0)+1;
      const q={row,choices,query,n,day,start:t,updated:row.updated};
      this.queued.set(n.id,q);
      const accept=a=>{q.answer=a||{key:query.fallback};};
      try{Promise.resolve(ctx.npcs.choose(n,'persistence',query)).then(accept,()=>accept(null));}
      catch{accept(null);}
      return true;
    }
  }
}
