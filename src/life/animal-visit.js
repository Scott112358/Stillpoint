import { touching, remember, hold, near, label, species, owned } from './animal-memory.js';

const companion=a=>a.species==='dog'||a.species==='cat';
const busy=(ctx,a)=>ctx.player.controlsEnabled===false||ctx.ui?.modalOpen||ctx.voyage?.active||ctx.catchingUp||
  ctx.story?.inScene||ctx.player.sitting||ctx.player.poseOverride||a.raw?.jump||a.raw?.hop||
  a.raw?.state==='flee'||a.raw?.mode==='startle';
const still=(ctx,origin)=>Math.abs(ctx.player.speed||0)<.35&&near(ctx.player.position,origin)<.18;
const watching=(p,a)=>{
  const f=p.forward,q=a.position;
  return !f||(q.x-p.position.x)*f.x+(q.z-p.position.z)*f.z>=-.2;
};
const point=p=>({x:p.x,z:p.z});

// Only one invitation, tied to this particular animal. Nothing here survives a load.
export class AnimalVisit {
  constructor(care){this.care=care;}
  start(a) {
    const care=this.care,c=care.ctx,r=care.record(a),name=label(a);
    if(busy(c,a)||!still(c,c.player.position))return care.message(a,'Stand still first. Give '+name+' a moment.');
    if(a.homeCat&&a.raw?.goal==='bowl')return care.message(a,name+' is heading for the bowl.');
    if(this.animal===a)return this.status();
    this.stop();
    const d=near(c.player.position,a.position);
    if(d<species[a.species].space*(1-.54*r.trust)-.15&&r.trust<.5)
      return care.message(a,name+' needs more space. Take a step back first.');
    this.animal=a;this.origin=point(c.player.position);this.owner=a.owner;
    this.elapsed=0;this.blocked=0;this.best=d;this.closing=false;
    this.delay=r.trust>=.56?.65:companion(a)?1.2:1.8;
    const q=care.visit(a);
    q.invited=true;q.quiet=0;q.note=null;
    if(r.intent==='idle'||r.intent==='stay'&&d>touching(a))hold(r,care.now,'watch',40);
    return this.status();
  }
  status(){
    const a=this.animal;
    return this.care.message(a,label(a)+(this.closing?' is coming closer.':' notices you. Stay still for a moment.'),true);
  }
  prompt(a){
    if(this.animal!==a)return;
    return this.closing?'Wait for '+label(a):label(a)+' · waiting quietly';
  }
  stop(note) {
    const a=this.animal;
    if(!a)return;
    const care=this.care,q=care.visit(a),r=care.records.get(a.id);
    q.invited=false;q.quiet=0;
    // Don't immediately start the same walk again via ordinary passive trust.
    q.retryAfter=care.now+120;
    if(r&&(r.intent==='watch'||r.intent==='approach')){
      hold(r,care.now,'idle',0);
      if(a.raw&&['watch','approach'].includes(a.raw.careIntent))a.raw.careIntent='idle';
    }
    this.animal=null;
    if(note)care.message(a,label(a)+' '+note,true);
  }
  // The native walkers remain responsible for pathfinding and every step.
  update(dt) {
    const a=this.animal;
    if(!a)return;
    const care=this.care,c=care.ctx,p=c.player;
    if(!care.reachable(a,9)||a.owner!==this.owner||busy(c,a))return this.stop();
    if(!still(c,this.origin)||!watching(p,a))return this.stop('turns away as you move.');
    if(!(dt>0))return; // The renderer can submit twice at the same timestamp.
    const r=care.record(a),s=species[a.species],d=near(p.position,a.position);
    if(a.intent==='flee'||r.intent==='flee'||r.fear>=.28)return this.stop('needs a little space.');
    this.elapsed+=Math.min(.12,dt);
    if(!this.closing){
      if(this.elapsed<this.delay)return;
      // A live refusal always wins. A friend on a lead stays with its handler.
      const mood=c.animalJev?.latest?.(a);
      const declined=mood?.source==='jev'&&mood.intent!=='approach'&&a.intent===mood.intent;
      if(declined)return this.stop('looks at you but stays put.');
      if(care.now>=r.quietAfter){
        remember(r,care.now,'waited quietly',companion(a)?.09:.062,-.12);
        r.quietAfter=care.now+240;
      }
      if(a.owner&&!owned(a,c))return this.stop('looks up and stays beside its owner.');
      if(a.raw?.perch)return this.stop('watches from its perch.');
      const needed=companion(a)?s.pet:a.wild||a.species==='deer' ? .62 : Math.max(.5,s.pet-.06);
      if(!s.pet||r.trust<needed){
        if(a.species==='duck'&&d>s.offer&&!a.raw?.follow){
          hold(r,care.now,'approach',48);this.closing=true;care.message(a,label(a)+' paddles towards your bank.',true);
          return;
        }
        hold(r,care.now,'stay',44);
        const hint=d<=s.offer&&!owned(a,c)&&care.now>=r.feedAfter?' You can offer food.':'';
        return this.stop('settles a little, keeping a safe distance.'+hint);
      }
      this.closing=true;
      if(d>touching(a))this.status();
    }
    const target=a.species==='duck'?s.offer:companion(a)&&!a.homeCat?1.16:touching(a);
    if(d<=target||d<=touching(a)&&this.blocked>.48){
      hold(r,care.now,'stay',100);
      return this.stop(a.species==='duck'?'is close enough to feed.':a.homeCat?'settles beside you.':'is within reach.');
    }
    if(d<this.best-.09){this.best=d;this.blocked=0;}else this.blocked+=Math.min(.12,dt);
    if(this.blocked>1.9||this.elapsed>10){
      hold(r,care.now,'watch',30);
      this.stop('can’t get any closer. Try another spot.');
      return;
    }
    hold(r,care.now,'approach',10);
  }
}

// A brief gesture follows a confirmed interaction, never an attempted one.
export function beginGesture(care,a,kind,food) {
  const c=care.ctx;
  if(!care.reachable(a,kind==='pet'?touching(a):species[a.species].offer)||busy(c,a))return;
  const origin=point(c.player.position);
  care.gesture={animal:a,kind,food,origin,elapsed:0,duration:kind==='pet'?2:1.65};
}
export function tickGesture(care,dt){
  const g=care.gesture;
  if(!g)return;
  const a=g.animal,c=care.ctx;
  if(dt>0)g.elapsed+=dt;
  if(g.elapsed>=g.duration||busy(c,a)||!still(c,g.origin)||a.intent==='flee'||
    !care.reachable(a,g.kind==='pet'?touching(a):species[a.species].offer))care.gesture=null;
}
