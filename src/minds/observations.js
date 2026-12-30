// Domain handlers describe the evidence that was actually available.
// They never need a global log of who attended or what everyone knows.
export function observations(M) {
  const ctx=M.ctx, K=M.knowledge;
  function on(name,fn){
    return ctx.bus.on(name,e=>{
      if(!ctx.time.paused)fn(e);
    });
  }
  function record(person,card,{interval=1800,limit=3,key=card?.topic}={}){
    if(!card||ctx.time.paused)return null;
    const id=typeof person==='string'?person:person?.id;
    if(!id||!K.active(id))return null;
    const n=M.npc(id);
    if(n&&typeof person==='object'&&n!==person)return null;
    const now=M.now(),f=K.file(id);
    if(!f)return null;
    const bucket=String(key||card.kind||'event').slice(0,80);
    if(card.corrects&&f.accounts.some(a=>a.event===card.event&&a.version===card.corrects&&!a.corrected))
      return K.record(id,{mode:'seen',...card,bucket})||null;
    let count=0;
    for(const old of f.accounts){
      if(old.source!==(card.source||'self')||(old.bucket||old.topic)!==bucket)continue;
      if(now.t-old.t<interval)return null;
      if(old.day===now.day)count++;
    }
    if(count>=limit)return null;
    return K.record(id,{mode:'seen',...card,...(bucket===card.topic?{}:{bucket})})||null;
  }
  function near(target,opts,make){
    const out=[], {exclude=[],sight=9,hearing=0}=opts;
    if(ctx.time.paused||ctx.time.hold||M.vclock||!ctx.awareness?.sense)return out;
    const p=target?.position||target;
    if(!Number.isFinite(p?.x)||!Number.isFinite(p?.z))return out;
    const radius=Math.max(sight,hearing),point=target.position?target:{position:p};
    const boxes=opts.boxes||ctx.world?.nearColliders?.(p.x,p.z,radius+.2);
    for(const n of ctx.npcs?.list||M.sys?.list||[]){
      if(n===target||!n.position||exclude.includes(n.id))continue;
      if(n.role==='story'&&!(opts.includeNell&&n.id==='nell'))continue;
      if(Math.abs(p.x-n.position.x)>radius||Math.abs(p.z-n.position.z)>radius)continue;
      const sense=ctx.awareness.sense(n,point,{...opts,boxes});
      if(!sense)continue;
      const card=make(n,sense);
      if(!card)continue;
      const partial=sense!=='seen';
      const a=record(n,{...card,mode:card.mode==='inferred'?'inferred':sense==='heard'?'heard':'seen',
        source:'self',partial:partial||card.partial,...(partial?{about:[],sharedAbout:[]}: {})},opts);
      if(a)out.push(a);
    }
    return out;
  }
  return {on,record,near};
}
