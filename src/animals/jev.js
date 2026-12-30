// One shared Jev batch at a time. The sim never waits for a reply. A
// movement profile is the only thing a reply can change, never permission
// to touch, an animal's memory, a collision, an inventory or a destination.
const profiles={
  deer:'Alert grazing prey. Give people space, particularly sudden movement.',
  hare:'Skittish. Freeze to assess distant movement or escape a closer threat.',
  fox:'Cautious and observant. Avoid people and keep an escape route.',
  dog:'A companion may seek company. Respect a lead, fear and past handling.',
  cat:'Independent. A friendly cat can still choose quiet over company.',
  cow:'Grazing herd animal. Avoid sudden approaches and stay within the field.',
  sheep:'Stay with the flock. Prefer distance from quick movement.',
  hen:'Foraging bird. Watch for sudden movement or a familiar keeper.',
  duck:'Stay near water. Keep the flock and young safe.',
  gull:'An opportunistic coastal bird. Keep a safe gap on the ground.',
  pigeon:'Urban flock bird. Peck in peace or move clear of approaching feet.'
};
const choices={
  idle:'Carry on with normal activity if untroubled.',
  stay:'Settle in place if calm.',
  watch:'Pause and pay attention to the person.',
  flee:'Move away from pressure, staying within safe bounds.',
  approach:'Move a little closer to familiar, calm company.'
};
const pets=new Set(['cat','dog']);
const farm=new Set(['cow','sheep','hen']);
const limit=3600,spacing=15000,rest=75000;
const valid=(a,p)=>a?.alive!==false&&!a.hidden&&!a.flying&&!a.raw?.carried&&
  Object.hasOwn(profiles,a.species)&&p&&Number.isFinite(a.position?.x)&&Number.isFinite(a.position?.z);
const gap=(a,p)=>Math.hypot(a.position.x-p.x,a.position.z-p.z);
const rounding=n=>Math.round((n||0)*100)/100;
const active=c=>c.intent==='stay'||c.intent==='approach';
const danger=(d,s,c)=>c.intent==='flee'||c.fear>=.68||d<.7||s>3.3&&d<3;
const reason=(a,c,s,d)=>c.danger?'Avoiding a nearby threat':c.last&&c.until>0?c.last:c.fear>.35?'Wary of the player':
  s>3.3?'Player running':d<1.6?'Player close by':c.trust>.55?'Familiar company':
  a.owner?'With a handler':'Player in view';

function options(a,c,s,d){
  const allowed=['watch','idle'];
  if(s<3.3&&c.fear<.5)allowed.push('stay');
  if(!a.owner&&(c.fear>.15||d<4||s>2||a.wild))allowed.push('flee');
  if(!a.owner&&s<1.6&&d>1.8&&c.fear<.25&&
    ((pets.has(a.species)&&c.trust>=.35)||(farm.has(a.species)&&c.trust>=.5)))allowed.push('approach');
  return allowed;
}

export class AnimalJev {
  constructor(ctx,clock=()=>performance.now()){
    this.ctx=ctx;this.clock=clock;this.next=0;this.seq=0;
    this.reset();
  }
  reset(){
    this.frame=0;this.states=new Map();this.recent=[];this.queue=[];
    this.stats={batches:0,cases:0,applied:0,discarded:0,unavailable:0};
    this.enabled=false;this.running=false;this.previous=null;
  }
  latest(a){return this.states.get(a.id)?.last||null;}
  begin(dt){
    const {ctx}=this,p=ctx.player?.position,t=ctx.time;
    const now=this.now=this.clock();
    this.frame++;
    this.queue.length=0;this.visible=0;
    this.running=!!(p&&dt>0&&!t.paused&&!t.hold&&!ctx.catchingUp&&!ctx.brain?.loadingAway&&
      ctx.ui?.gameStarted!==false&&!ctx.story?.inScene&&!ctx.player.driving&&!ctx.player.riding);
    const moving=this.running&&this.previous;
    this.speed=moving?Math.min(12,Math.hypot(p.x-moving.x,p.z-moving.z)/dt):0;
    this.previous=this.running?{x:p.x,z:p.z}:null;
    this.enabled=this.running&&!!ctx.life?.jev?.available&&!ctx.brain?.fastForward&&!ctx.observer?.active;
    this.scan=this.enabled&&now>=this.next;
    if(this.frame%300===0)for(const [id,r] of this.states)if(now-r.seen>180000)this.states.delete(id);
  }
  record(a,r,c,source,intent,d){
    const t=this.ctx.time.worldSeconds;
    if(r.last?.intent===intent&&r.last.source===source&&r.memory===c.last&&this.now-r.recorded<15000)return;
    r.memory=c.last;
    r.recorded=this.now;
    r.last={id:a.id,name:a.name||a.species,species:a.species,source,intent,at:t,
      reason:reason(a,c,this.speed,d),metres:rounding(d),trust:rounding(c.trust),fear:rounding(c.fear)};
    this.ctx.life?.jev?.count?.('animal encounter',source==='jev'?'jev':'fallback',intent);
    this.recent.unshift(r.last);
    if(this.recent.length>16)this.recent.length=16;
  }
  choose(a,c={}){
    // The pet or flock may already have started escaping in its native update.
    if(a.raw?.state==='flee'||a.raw?.mode==='startle')c={...c,intent:'flee',danger:true};
    const fallback=c.intent||'idle',p=this.ctx.player?.position;
    if(!this.running||!valid(a,p)||c.visible===false||this.ctx.observer?.active)return fallback;
    const d=gap(a,p);
    if(!(d<=9))return fallback;
    this.visible++;
    let r=this.states.get(a.id);
    if(!r||r.animal!==a){
      r={animal:a,next:0};this.states.set(a.id,r);
    }
    const broken=r.frame!==this.frame-1||this.now-r.seen>900;
    if(this.now-r.seen>5000)r.asked=false;
    r.frame=this.frame;r.seen=this.now;
    const locked=danger(d,this.speed,c)||active(c);
    let q=r.ask;
    if(q){
      // Recheck once more on the frame that actually consumes the answer.
      const stale=broken||locked||!this.enabled||a.owner!==q.owner||a.inside!==q.room||
        Math.abs(d-q.d)>2||c.last!==q.last||Math.abs((c.fear||0)-q.fear)>.12||
        Math.abs((c.trust||0)-q.trust)>.12||this.now>q.expiry;
      if(stale||q.choice&&!options(a,c,this.speed,d).includes(q.choice)){
        if(!q.used)this.stats.discarded++;
        r.ask=null;
      }else if(q.choice){
        if(!q.used){q.used=true;this.stats.applied++;q.expiry=this.now+3000;}
        this.record(a,r,c,'jev',q.choice,d);
        return q.choice;
      }
    }
    this.record(a,r,c,'local',fallback,d);
    if(this.scan&&!locked&&!r.ask&&this.now>=r.next&&d<=8&&(!r.asked||c.last!==r.askedMemory)){
      const priority=d-(c.last?2:0)-(a.wild?1:0);
      this.queue.push({a,c,r,d,priority});
    }
    return fallback;
  }
  flush(){
    if(!this.queue.length)return;
    const J=this.ctx.life.jev;
    this.queue.sort((a,b)=>a.priority-b.priority);
    // Give another species a turn before sending several flock mates.
    const seen=new Set(),batch=[];
    for(const row of this.queue){
      if(seen.has(row.a.species))continue;
      seen.add(row.a.species);batch.push(row);
      if(batch.length===3)break;
    }
    this.next=this.now+spacing;
    this.stats.batches++;
    for(const {a,c,r,d} of batch){
      const criteria=Object.fromEntries(options(a,c,this.speed,d).map(k=>[k,choices[k]]));
      const state={species:a.species,animal:profiles[a.species],metres:rounding(d),
        speed_mps:rounding(this.speed),with_handler:!!a.owner,activity:a.mode||'idle',
        feeling:c.feeling,trust:rounding(c.trust),fear:rounding(c.fear),
        last_encounter:c.last||'none',nearby_animals:Math.min(12,this.visible-1)};
      const task={response:{type:'choice',criteria,
        instructions:'Choose this animal’s next brief response to the player. Balance its species, their past encounters, trust and fear (0 low to 1 high), distance and the player’s speed. Never infer feeding, petting or consent.'}};
      const q=r.ask={d,owner:a.owner,room:a.inside,last:c.last,trust:c.trust||0,fear:c.fear||0,expiry:this.now+limit};
      r.next=this.now+rest;r.asked=true;r.askedMemory=c.last;
      this.stats.cases++;
      const receive=answer=>{
        if(this.states.get(a.id)!==r||r.ask!==q)return;
        const choice=answer?.response?.choice;
        if(typeof choice==='string'&&Object.hasOwn(criteria,choice))q.choice=choice;
        else{this.stats.unavailable++;r.ask=null;}
      };
      try{
        J.ask('animals','animal_'+(++this.seq),state,task,{maxCases:batch.length,waitMs:100})
          .then(receive,()=>receive(null));
      }catch{receive(null);}
    }
  }
}
