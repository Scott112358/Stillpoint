import { DAY, makeU, clamp } from './util.js';
import { sampleRoutines, learn, connect } from './attachment-patterns.js';
import { decide } from './attachment-choice.js';
import { tickContact } from './attachment-contact.js';
import { tickLoyalty } from './attachment-loyalty.js';

const id=n=>typeof n==='string'?n:n?.id;
const clean=t=>typeof t==='string'?t.trim().slice(0,170):'';
const bounded=x=>clamp(Math.round(x),0,100);
const relief=new Set(['met','replied','reunited']);
const paused=r=>['distant','grieving','away'].includes(r.phase);
const active=n=>n&&!n.life?.dead&&!n.despawned&&!n.departed;
const same=(a,b)=>a?.born!=null&&b?.born!=null?a.born===b.born:a?.name===b?.name;

// Each person owns their side. A feeling never changes the other person's
// relationship or produces a statement about the cause of an absence.
export class Attachment {
  constructor(ctx){
    this.ctx=ctx;this.U=makeU(ctx);this.load();connect(this);
  }
  identity(n){
    return {name:this.actor(n)?.name,born:this.ctx.generations?.s?.people?.[id(n)]?.born};
  }
  list(n){
    const rows=this.people.get(id(n));
    if(!rows?.length||!same(rows[0].owner,this.identity(n)))return [];
    return rows;
  }
  get(n,p){
    const r=this.list(n).find(r=>r.person===id(p));
    return r&&(r.phase==='grieving'||r.person==='player'||!this.actor(p)||same(r.peer,this.identity(p)))?r:undefined;
  }
  actor(n){return id(n)==='player'?this.ctx.player:this.U.npc(id(n));}
  current(n){return typeof n==='string'||this.actor(n)===n;}
  // Observer speeds still run real footsteps, conversations and phone reads.
  // Offline catch-up and compressed travel cannot supply absence evidence.
  running(){
    const c=this.ctx;
    return !c.time.paused&&!c.time.hold&&!c.catchingUp&&!c.time.travelRun&&!c.lives?.inFastForward?.()&&
      (!c.brain?.fastForward||c.observer?.rate>1);
  }
  load(d){
    this.people=new Map(structuredClone(d?.people||[]));
    this.day=d?.day||0;this.calls=d?.calls||0;
    this.queued=new Map();this.present=new Map();this.looks=new Map();
  }
  serialize(){return {people:structuredClone([...this.people]),day:this.day,calls:this.calls};}
  note(r,kind,text,extra={}){
    const t=this.U.now();
    r.history.unshift({t,kind,text:clean(text),...extra});
    if(r.history.length>12)r.history.pop();
  }
  start(n,p){
    const who=id(n),person=id(p),actor=this.actor(n);
    if(!who||!person||who===person||!active(actor)||actor.role!=='townsfolk'||
      !this.current(n)||!this.current(p))return;
    const found=this.get(who,person);
    if(found)return found;
    const rows=this.list(who);
    const prior=rows.findIndex(r=>r.person===person);
    if(prior>=0)rows.splice(prior,1);
    if(rows.length>=12){
      const candidate=rows.filter(r=>r.phase==='close'&&!r.contact&&!r.loyalty&&
        !r.pattern?.interval&&r.spaceUntil<=this.U.now()).sort((a,b)=>a.importance-b.importance||a.last-b.last)[0];
      if(!candidate||candidate.importance>=50)return;
      rows.splice(rows.indexOf(candidate),1);
    }
    const aff=this.U.aff(who,person),family=actor.kin?.partner===person||
      ['partner','family'].includes(actor.rel?.get(person)?.kind);
    const r={person,owner:this.identity(n),peer:this.identity(p),importance:bounded(6+clamp(aff,0,80)*.45+(family?18:0)),worry:0,misses:0,
      phase:'close',last:0,next:0,spaceUntil:0,history:[],recent:[],days:0};
    rows.push(r);this.people.set(who,rows);return r;
  }
  contact(n,p,e={}){
    const actor=this.actor(n),peer=this.actor(p);
    if(id(p)==='player'&&actor?.age<18)return;
    if(this.ctx.catchingUp||this.ctx.time.travelRun||this.ctx.lives?.inFastForward?.()||
      e.sim||!active(peer)||!active(actor))return;
    const r=this.start(n,p);
    if(!r||r.phase==='distant'||r.spaceUntil>this.U.now()||r.noContactUntil>this.U.now())return;
    if(r.phase==='grieving'){
      // A temporary loss can end in a return from St Agnes. Only this
      // person's direct evidence can change their view of what happened.
      if(r.finalLoss||!same(r.peer,this.identity(p))||!['chat','visit','together','reply','help'].includes(e.kind))return;
      if(r.loyalty)delete r.loyalty.loss;
      r.phase='close';r.relief=this.U.now();r.reason='We’re in touch again. I’m relieved they’re back.';
      this.note(r,'returned',r.reason);
    }
    const t=this.U.now(),day=this.U.day(),kind=e.kind||'met';
    const key=clean(e.id)||[kind,day,e.place||''].join('/');
    if(r.recent.includes(key))return r;
    r.recent.unshift(key);r.recent.length=Math.min(r.recent.length,6);
    const quality=clamp(e.quality||1,1,3);
    if(r.lastDay!==day){
      r.days++;r.lastDay=day;r.quality=0;
    }
    const stronger=quality>r.quality;
    const warm=this.U.has(actor,['loyal','kind','friendly','sensitive']);
    if(stronger){
      const points=quality-r.quality;
      // Sharing a desk can make a familiar face worth missing, but even
      // years of proximity cannot by themselves turn a colleague into kin.
      const ceiling=kind==='together'?Math.max(r.importance,18+clamp(this.U.aff(id(n),id(p)),0,80)*.6):100;
      r.importance=bounded(Math.min(ceiling,r.importance+points*(warm?4:3)*(r.days>10?.3:1)));
      r.quality=quality;
    }
    const missed=r.phase==='missing'||r.phase==='away';
    r.last=t;r.lastKind=kind;
    if(e.place){r.lastPlace=e.place;learn(this,actor,r,e);}
    if(kind==='reply'||kind==='welcome'&&!e.place)this.outcome(n,r,'replied',e.text||'We exchanged messages.');
    else if(missed)this.outcome(n,r,e.place?'reunited':'replied',
      kind==='welcome'?e.text:e.place?'We spent time together again.':'It was good to hear from them.');
    else if(stronger)this.note(r,'contact',e.text||'We spent some time together.',{place:e.place,context:kind});
    return r;
  }
  change(n,p,phase,text){
    const known=this.get(n,p)||this.actor(n)?.rel?.has(id(p))||this.actor(n)?.kin?.partner===id(p);
    if(!known||!this.actor(p))return;
    const r=this.start(n,p);
    if(!r||r.phase==='grieving'&&phase!=='grieving')return;
    this.queued.delete(id(n));
    r.phase=phase;r.reason=clean(text);r.worry=0;r.misses=0;r.next=this.U.now();
    if(r.pattern)r.pattern.suspended=true;
    if(r.extra)r.extra.suspended=true;
    this.note(r,phase,text);
    return r;
  }
  excuse(n,p,until,text){
    const r=this.get(n,p);
    if(!r||paused(r)||!Number.isFinite(until)||until<this.U.now())return;
    r.excusedUntil=until;
    this.outcome(n,r,'explained',text||'I know they can’t make it.');
  }
  outcome(n,r,state,text){
    if(!r||this.get(n,r.person)!==r||!this.current(n))return;
    const t=this.U.now();
    this.queued.delete(id(n));
    if(state==='space')r.spaceUntil=t+30*DAY;
    if(['blocked','silence','cancelled','space'].includes(state)){
      r.next=t+7*DAY;
      if(r.pattern)r.pattern.suspended=true;
    }
    if(relief.has(state)||state==='explained'){
      if(r.phase==='missing'||state==='reunited'&&r.phase==='away')r.phase='close';
      if(r.worry>0){
        r.relief=t;r.lastWorry=r.worry;
        const actor=this.actor(n);
        if(r.tension&&actor?.needs)actor.needs.stress=clamp(actor.needs.stress-r.tension);
        delete r.tension;
      }
      r.misses=0;r.worry=0;r.next=t+DAY;
      if(r.pattern&&state!=='reunited')r.pattern.suspended=true;
    }
    if(state==='arranged')r.next=t+DAY;
    r.reason=clean(text);this.note(r,state,text);
    return r;
  }
  miss(n,r){
    const t=this.U.now(),d=this.U.day();
    if(paused(r)||r.excusedUntil>t||r.spaceUntil>t||r.noContactUntil>t||r.contact||
      r.lastDay===d||r.lastMiss===d||r.pattern?.suspended||r.importance<22)return;
    const anxious=this.U.has(n,['anxious','sensitive','loyal','shy']);
    const reserved=this.U.has(n,['independent','aloof','guarded']);
    r.worry=bounded(r.worry+8+r.importance*.29+(anxious?11:0)-(reserved?7:0));
    r.misses++;r.lastMiss=d;r.noticed=t;r.phase='missing';
    if(r.importance<35&&['school','shift'].includes(r.pattern.kind))r.worry=Math.min(r.worry,32);
    if(r.worry>=45&&!r.tension&&r.person!=='player'&&n.age>=18&&Number.isFinite(n.needs?.stress)){
      r.tension=Math.min(.035,1-n.needs.stress);
      n.needs.stress=clamp(n.needs.stress+r.tension);
    }
    r.reason=r.worry>=45?'I miss our time together. I hope we’re not drifting apart.':
      'I didn’t see them at our usual spot. They might have other plans.';
    this.note(r,'missed',r.reason,{place:r.pattern.place,worry:r.worry});
    r.next=Math.max(t,r.next);r.tries=0;
    if(r.misses>=2)r.pattern.suspended=true;
  }
  observe(all){
    const day=this.U.day(),t=this.U.now();
    if(this.day!==day){
      this.day=day;this.calls=0;this.queued.clear();
      for(const [who,rows] of this.people){
        const owner=this.actor(who);
        if(!owner||owner.despawned||owner.departed){this.people.delete(who);continue;}
        for(const r of rows)if(r.phase==='missing'&&t-r.noticed>3*DAY){
          r.phase='close';r.misses=0;r.worry=0;
          delete r.tension;
          if(r.pattern)r.pattern.suspended=true;
          this.note(r,'letGo','Our routines may have changed. I’ll leave room for that.');
        }
      }
    }
    if(!this.running()){
      this.queued.clear();this.present.clear();this.looks.clear();
      for(const n of all)for(const r of this.list(n)){
        if(r.contact)delete r.contact.since;
        if(r.loyalty?.loss?.walk)delete r.loyalty.loss.walk.since;
      }
      return;
    }
    for(const [who,rows] of this.people){
      if(!this.list(who).length){this.people.delete(who);continue;}
      for(let i=rows.length-1;i>=0;i--){
        const r=rows[i];
        if(r.person!=='player'&&r.phase!=='grieving'&&this.actor(r.person)&&!same(r.peer,this.identity(r.person)))
          rows.splice(i,1);
      }
    }
    sampleRoutines(this,all);
    for(const n of all)for(const r of this.list(n)){
      if(r.contact)tickContact(this.ctx,n,r);
      if(r.loyalty)tickLoyalty(this.ctx,n,r);
    }
  }
  tick(n){return decide(this,n);}
}
