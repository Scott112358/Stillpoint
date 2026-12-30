// Jev may choose a route or propose a response. Physical arrival, payment,
// consent and the outcome always belong to the simulation.
const role = id => id.startsWith('residents_') ? 'neighbours' : 'wildlife';
const wait = 3000, historySize = 96;
const identity = f => typeof f === 'string' ? f : f?.id || '';
const sourceOf = s => ['jev','player','local'].includes(s) ? s : 'local';
const guidance = {
  wildlife: 'Choose one next action for this wild family. Weigh its species, young, hunger, territory, cover, journey and risks. Hunger, food and cover range from 0 to 1. Prefer feasible food and safety. A trip is an attempt and may fail. No human knowledge or assumed access.',
  neighbours: 'Choose a response for this resident based on their role, personal experience and preferences, the evidence they have, time, money and materials. Choosing no intervention is valid. Do not assume approval, spending, attendance or successful protection.'
};

export class EcologyJev {
  constructor(ctx, clock = () => performance.now()){
    this.ctx=ctx;
    this.clock=clock;
    this.serial=0;
    this.groups=new Map();
    this.load();
  }
  load(data){
    this.pending=new Map();
    this.rest=new Map();
    this.stats={asked:0,applied:0,local:0,discarded:0,unavailable:0};
    this.history=Array.isArray(data?.events)?data.events.slice(-historySize)
      .filter(e=>Number.isFinite(e?.at)&&typeof e.text==='string')
      .map(e=>({...e,source:sourceOf(e.source)})):[];
  }
  serialize(){return {events:this.history.map(e=>({...e}))};}
  record(family,kind,text,site,source){
    if(!text)return;
    const f=identity(family);
    const event={at:this.ctx.time.worldSeconds,family:f,kind:String(kind||'visit'),
      site:typeof site==='string'?site:site?.id||'',text:String(text).slice(0,320),
      source:sourceOf(source||family?.source)};
    // The physical visit and the family's route finish on the same tick.
    // Keep the actual visit (including who intervened) once, even when a
    // witness reports it before the family logs the end of the journey.
    for(let i=this.history.length-1;i>=0&&this.history[i].at===event.at;i--){
      const previous=this.history[i];
      if(previous.family===f&&previous.text===event.text)return;
    }
    this.history.push(event);
    if(this.history.length>historySize){
      // Keep disruptions and real outcomes above routine travel.
      const expendable=this.history.findIndex(x=>x.kind==='decision'&&x.source==='local');
      this.history.splice(expendable>=0?expendable:0,1);
    }
  }
  available(){
    const c=this.ctx;
    return c.life?.jev?.available&&!c.catchingUp&&!c.brain?.fastForward&&!c.brain?.loadingAway&&
      !c.time.paused&&!c.time.hold&&c.ui?.gameStarted!==false&&!c.story?.inScene;
  }
  cancel(family){
    if(this.pending.delete(identity(family)))this.stats.discarded++;
  }
  tick(){
    if(!this.pending.size)return;
    const now=this.clock(),on=this.available();
    for(const q of this.pending.values())if(!on||now>q.expires)q.expired=true;
  }
  reserve(domain,id,priority,now){
    // At most three simultaneous cases in a shared Jev batch. Keep one
    // extra opportunity for a family that has just lost its habitat.
    const day=this.ctx.time.day;
    if(this.rest.size>160)for(const [key,row] of this.rest)if(now>=row.until)this.rest.delete(key);
    const last=this.rest.get(id);
    if(last&&now<last.until&&(!priority||last.priority))return false;
    let b=this.groups.get(domain);
    if(!b)this.groups.set(domain,b={at:-Infinity,count:0});
    if(b.day!==day){b.day=day;b.batches=0;}
    if(now-b.at>60){
      if(now-b.at<15000||b.batches>=(domain==='wildlife'?(priority?5:4):3))return false;
      b.at=now;b.count=0;b.batches++;
    }
    if(b.count>=3)return false;
    b.count++;
    this.rest.set(id,{until:now+60000,priority});
    return true;
  }
  select(family,facts,options,fallback){
    const id=identity(family),domain=role(id),pending=this.pending.get(id);
    const J=this.ctx.life?.jev, now=this.clock(), t=this.ctx.time;
    const report=(choice,source='local')=>{
      this.stats[source==='jev'?'applied':'local']++;
      J?.count?.(domain,source==='jev'?'jev':'fallback',choice);
      return {choice,source};
    };
    const keys=Object.keys(options);
    const safe=keys.includes(fallback)?fallback:keys[0];
    if(!this.available()||keys.length<2||!id){
      this.cancel(family);return report(safe);
    }
    const state={...facts,day:t.day};
    if(domain==='wildlife')state.species=family.species;
    const signature=JSON.stringify([state,options,family.home,family.leader]);
    if(pending){
      if(pending.expired||pending.signature!==signature||now>pending.expires||
         t.worldSeconds<pending.at||t.worldSeconds-pending.at>120){
        this.cancel(family);return report(safe);
      }
      if(!pending.done)return null;
      this.pending.delete(id);
      if(!keys.includes(pending.choice)){
        this.stats.unavailable++;
        return report(safe);
      }
      return report(pending.choice,'jev');
    }
    if(!this.reserve(domain,id,!!facts.displaced,now))return report(safe);
    const q={expires:now+wait,at:t.worldSeconds,signature};
    this.pending.set(id,q);
    this.stats.asked++;
    const reply=result=>{
      if(this.pending.get(id)!==q)return;
      q.done=true;
      q.choice=result?.route?.choice;
    };
    try{
      const task={route:{type:'choice',instructions:guidance[domain],criteria:{...options}}};
      J.ask(domain,domain+'_'+(++this.serial),state,task,{maxCases:3,waitMs:100})
        .then(reply,()=>reply(null));
    }catch{reply(null);}
    return null;
  }
}
