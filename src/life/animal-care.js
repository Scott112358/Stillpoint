import { ITEMS } from '../player/needs.js';
import { AnimalVisit, beginGesture, tickGesture } from './animal-visit.js';
import { alive, clamp, encounter, feeling, hold, label, memory, near, owned, relax, remember,
  scare, species, touching, visible } from './animal-memory.js';

const own=(o,key)=>Object.prototype.hasOwnProperty.call(o,key);
const allowed=(c,a)=>alive(a)&&!c.observer?.active&&!c.time.paused&&!c.time.hold&&
  !c.player?.carrying&&!c.player?.driving&&!c.player?.riding&&c.player?.state!=='down';
const foodName=id=>ITEMS[id]?.name.toLowerCase()||id;
const safe=r=>r.fear<.28&&r.intent!=='flee';
const mobile=a=>a.species==='cat'||a.species==='dog';
const waitLine=(when,now)=>Math.max(1,Math.ceil((when-now)/60))+' game min';

export class AnimalCare {
  constructor(ctx){
    this.ctx=ctx;
    this.load();
    ctx.bus?.on?.('life:pickup',({animal})=>this.frighten(this.find(animal),'picked up unexpectedly'));
    // One dynamic target, not an interaction per member of a flock.
    this.item={id:'animal_care',kind:'animal',radius:9,priority:0,height:.9,
      getPosition:out=>this.focus?out.copy(this.focus.position):out.set(-9999,0,-9999),
      actions:()=>this.actions(this.focus)};
    ctx.interact?.register(this.item);
  }
  get now(){return this.ctx.time.worldSeconds;}
  find(raw){return this.ctx.animals?.list?.find(a=>a.raw===raw);}
  load(data){
    this.invitation?.stop();
    this.invitation=new AnimalVisit(this);
    this.gesture=null;
    this.visitStep=0;
    this.records=new Map();
    this.visits=new Map();
    this.focus=null;
    if(!Array.isArray(data))return;
    for(const entry of data){
      if(!Array.isArray(entry))continue;
      const [id,r]=entry;
      if(typeof id!=='string'||!r||!own(species,r.species)||!Number.isFinite(r.trust)||!Number.isFinite(r.fear))continue;
      const m=memory(this.ctx,{id,species:r.species});
      for(const k of Object.keys(m))if(typeof m[k]==='number'&&Number.isFinite(r[k]))m[k]=r[k];
      m.trust=clamp(m.trust);m.fear=clamp(m.fear);
      m.history=Array.isArray(r.history)?r.history.slice(-6).filter(h=>Number.isFinite(h?.at)&&typeof h.event==='string'):[];
      m.last=m.history.at(-1)?.event||'';
      if(['flee','stay','watch'].includes(r.intent))m.intent=r.intent;
      this.records.set(id,m);
    }
  }
  serialize(){return structuredClone([...this.records.entries()].filter(([,r])=>r.history.length||r.fear>0));}
  record(a){
    let r=this.records.get(a.id);
    if(r?.species!==a.species){r=memory(this.ctx,a);this.records.set(a.id,r);}
    relax(r,this.now);return r;
  }
  info(a){
    const r=this.record(a);
    return {trust:r.trust,fear:r.fear,feeling:feeling(r),last:r.last,intent:r.intent,until:r.until,
      encounters:r.history.length,fed:this.now<r.feedAfter};
  }
  visit(a){
    if(!this.visits.has(a.id))this.visits.set(a.id,{});
    return this.visits.get(a.id);
  }
  observe(a,dt){
    if(this.invitation.animal===a)this.visitStep=dt;
    const c=this.ctx,d=near(a.position,c.player?.position);
    if(!dt||!allowed(c,a)||!visible(c,a,d))return {...this.info(a),intent:'idle',visible:false};
    encounter(c,a,this.record(a),this.visit(a),d,dt);
    return this.info(a);
  }
  frighten(a,why='startled'){
    if(a&&own(species,a.species))scare(this.record(a),this.now,why);
  }
  update(dt=this.visitStep){
    this.invitation.update(dt);
    this.visitStep=0;
    tickGesture(this,dt);
    const c=this.ctx,p=c.player?.position,forward=c.player?.forward;
    this.focus=null;
    if(!p||c.time.paused||c.time.hold||c.observer?.active)return;
    let best=Infinity;
    for(const a of c.animals?.list||[]){
      const q=a.position;
      if(!q||Math.abs(q.x-p.x)>9||Math.abs(q.z-p.z)>9||!allowed(c,a))continue;
      const d=near(p,q),face=d>.25&&forward?((q.x-p.x)*forward.x+(q.z-p.z)*forward.z)/d:1;
      if(d>9||face<-.2||d>3&&face<.55)continue;
      const score=d-face*1.4-(this.invitation.animal===a?12:0);
      if(score>=best||!visible(c,a,d))continue;
      best=score;this.focus=a;
      this.item.height=Math.max(.5,Math.min(1.5,(a.radius||.35)*2));
      this.item.priority=d>2.3?-1:0;
    }
    // A wait can begin between simulation frames, before its first observation.
    // Losing it here lets passive behaviour stop an invited pet too far away.
    for(const [id,q] of this.visits)if(!q.invited&&this.now-(q.at??0)>120)this.visits.delete(id);
  }
  message(a,text,ok=false){
    const q=this.visit(a);
    if(q.note===text&&this.now-q.noted<40)return ok;
    q.note=text;q.noted=this.now;
    if(!this.ctx.ui?.animalResponse?.(a,text))this.ctx.ui?.toast?.(text,{secs:3.2,kind:ok?'good':'info'});
    return ok;
  }
  // Recheck the actor and its position on keypress, including stale touch controls.
  reachable(a,range){
    const c=this.ctx,d=near(a?.position,c.player?.position);
    return allowed(c,a)&&(!c.animals?.get||c.animals.get(a.id)===a)&&d<=range&&visible(c,a,d);
  }
  watch(a){
    if(!this.reachable(a,9))return false;
    const r=this.record(a);
    if(!safe(r))return this.message(a,label(a)+' is uneasy. Step back and give it time.');
    return this.invitation.start(a);
  }
  acting(action){
    // A passing resident may briefly take over the prompt. Cancel on an
    // actual new interaction, not simply because another prompt appeared.
    if(this.invitation.animal&&this.invitation.animal!==action.animal)this.invitation.stop();
    if(this.gesture&&this.gesture.animal!==action.animal)this.gesture=null;
  }
  actions(a){
    if(!this.reachable(a,9))return [];
    const d=near(a.position,this.ctx.player.position),s=species[a.species],r=this.record(a);
    const name=a.name?.toLowerCase()===a.species?'the '+a.species:a.name||a.species;
    const watch={key:'E',label:this.invitation.prompt(a)||'Wait quietly · '+(a.name||a.species)+' ('+feeling(r)+')',run:()=>this.watch(a)};
    const acts=[watch];
    if(d<=s.offer&&!owned(a,this.ctx)&&!(a.species==='dog'&&a.owner)){
      const id=s.food.find(i=>this.ctx.player.inventory?.has?.(i))||s.food[0];
      acts.push({key:'F',label:this.now<r.feedAfter?'Already fed':'Offer '+foodName(id),run:()=>this.feed(a,id)});
    }
    if(s.pet&&d<=touching(a)&&!owned(a,this.ctx)){
      const familiar=s.pet<=r.trust&&safe(r);
      acts.push({key:'G',label:familiar?'Pet '+name:'Offer a hand',run:()=>this.pet(a)});
      if(mobile(a)&&familiar&&this.invitation.animal!==a){watch.key='G';acts.at(-1).key='E';}
    }
    if(watch.key==='G'){
      watch.label='Wait · '+feeling(r);
      acts.reverse();
    }
    for(const act of acts){act.animal=a;act.wait=act===watch;}
    return acts;
  }
  feed(a,id){
    const s=species[a?.species],ctx=this.ctx;
    if(!s?.food.includes(id)||!this.reachable(a,s.offer)||owned(a,ctx)||a.species==='dog'&&a.owner)return false;
    const r=this.record(a),inv=ctx.player.inventory;
    if(!safe(r)||a.intent==='flee'||a.raw?.state==='flee'||r.trust<.12||near(a.position,ctx.player.position)<s.space*(1-.54*r.trust)-.2&&r.trust<.5)
      return this.message(a,label(a)+' keeps its distance. Wait quietly a little further back.');
    if(this.now<r.feedAfter)return this.message(a,label(a)+' has eaten. Try again in '+waitLine(r.feedAfter,this.now)+'.');
    if(!inv?.has?.(id,1)||inv.get?.(id)?.revealing)return this.message(a,'Nothing suitable in your bag. Try '+s.food.map(foodName).join(' or ')+'.');
    // The inventory emits synchronous notifications. Keep even a second
    // handler in that event from acting on the same portion.
    if(this.serving)return false;
    this.serving=true;
    try{
      if(!inv.remove(id,1))return false;
      this.meal(a,id,true);
      if(a.raw&&mobile(a)){a.raw.petT=2.5;a.raw.goal=null;}
      ctx.bus?.emit('life:feed',{kind:a.species,animal:a.raw,item:id});
      return this.message(a,label(a)+' takes the '+foodName(id)+' and '+s.sign+'.',true);
    }finally{this.serving=false;}
  }
  meal(a,id,byHand=false){
    if(!a)return;
    const r=this.record(a);
    if(this.now<r.feedAfter)return;
    if(byHand||this.invitation.animal===a)this.invitation.stop();
    r.feedAfter=this.now+2700;
    this.ctx.ecology?.feed?.(a);
    remember(r,this.now,'accepted '+foodName(id),.12,-.18);
    hold(r,this.now,'stay',70);
    if(byHand)beginGesture(this,a,'feed',id);
  }
  pet(a,stroke){
    if(!a)return false;
    if(!this.reachable(a,touching(a)))return this.message(a,'Wait until you are close enough to reach.');
    const r=this.record(a),s=species[a.species];
    if(!s.pet)return false;
    if(this.now<r.petAfter)return this.message(a,label(a)+' wants a little space.');
    if(!safe(r)||a.intent==='flee'||a.raw?.state==='flee'||r.trust<s.pet||this.ctx.player.speed>1.4){
      r.petAfter=this.now+180;
      remember(r,this.now,'pulled away',-.025,.08);
      hold(r,this.now,'flee',48);
      return this.message(a,label(a)+' pulls away. Let it come to you.');
    }
    r.petAfter=this.now+220;
    this.invitation.stop();
    if(stroke)stroke();
    else if(mobile(a)&&a.raw&&this.ctx.life?.pets){
      const prior=a.raw.friendship;
      this.ctx.life.pets.pet(a.raw);
      if(a.raw.friendship===prior){remember(r,this.now,'declined a stroke',0,.08);hold(r,this.now,'flee',40);return false;}
    }
    remember(r,this.now,'accepted a stroke',.075,-.14);
    hold(r,this.now,'stay',74);
    beginGesture(this,a,'pet');
    if(!stroke)this.message(a,label(a)+' leans into your hand.',true);
    return true;
  }
}
