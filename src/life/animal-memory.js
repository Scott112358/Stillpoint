// Distances are metres. Times stored in the save use the village clock.
// A feed is one whole inventory unit. No automatic substitutions.
export const species = {
  deer:   { base:.16, space:3.4, offer:4.7, pet:.75, food:['apple','pear'], sign:'lowers its head to graze' },
  hare:   { base:.10, space:3.1, offer:4.4, food:['groceries','apple'], sign:'settles back on its haunches' },
  fox:    { base:.12, space:3.6, offer:4.9, food:['eggs'], sign:'sniffs the air, ears pricked' },
  cow:    { base:.36, space:1.6, offer:2.6, pet:.54, food:['apple','pear'], sign:'chews steadily' },
  sheep:  { base:.29, space:1.9, offer:2.8, pet:.57, food:['apple','pear'], sign:'goes back to grazing' },
  hen:    { base:.28, space:1.5, offer:2.9, pet:.65, food:['groceries','apple'], sign:'scratches at the ground' },
  pigeon: { base:.26, space:1.9, offer:3.9, food:['bread'], sign:'bobs its head' },
  duck:   { base:.29, space:2.2, offer:4.2, food:['bread'], sign:'preens a wing' },
  gull:   { base:.21, space:2.4, offer:4.1, food:['eggs'], sign:'tilts its head' },
  dog:    { base:.44, space:1.2, offer:2.2, pet:.37, food:['eggs'], sign:'wags its tail' },
  cat:    { base:.37, space:1.2, offer:2.2, pet:.34, food:['cat_treats','catfood'], sign:'blinks slowly' },
};
export const clamp=x=>Math.max(0,Math.min(1,x));
export const near=(p,q)=>p&&q?Math.hypot(p.x-q.x,p.z-q.z):Infinity;
export const alive=a=>a&&species[a.species]&&a.alive!==false&&!a.hidden&&!a.flying&&!a.raw?.carried&&!a.raw?.jump;
export const owned=(a,ctx)=>a.id==='miggles'||a.owner==='player'||a.raw?.owner===ctx.player&&!!ctx.player;
export const label=a=>a.name||'The '+a.species;
export const room=(ctx,p)=>ctx.world?.isIndoors?.(p.x,p.z,p.y)??ctx.world?.playerIndoors??null;
export function visible(ctx,a,d){
  const p=ctx.player?.position,q=a?.position;
  if(!p||!q||!alive(a)||!(d<=9)||Math.abs((p.y||0)-(q.y||0))>1.4)return false;
  if((a.inside||null)!==room(ctx,p))return false;
  return !ctx.awareness?.canSee||ctx.awareness.canSee(a,ctx.player);
}
export const touching=a=>Math.max(1.18+Math.min(.85,a.radius||.3),(a.half||0)+(a.radius||.3)+.62);
export function feeling(r){
  return r.fear>.52?'frightened':r.fear>.2||r.trust<.15?'wary':r.trust<.36?'watchful':
    r.trust<.56?'curious':r.trust<.76?'relaxed':'trusting';
}
export function remember(r,now,event,change,stress=0){
  r.trust=clamp(r.trust+change);
  r.fear=clamp(r.fear+stress);
  r.last=event;
  r.history.push({at:now,event});
  if(r.history.length>6)r.history.shift();
}
export function memory(ctx,a){
  const spec=species[a.species];
  // Use existing pet familiarity the first time, without resetting learned
  // distrust every frame a loyal companion is beside its owner.
  const trust=owned(a,ctx) ? .72 : Math.min(.76,(spec?.base||.1)+Math.min(a.raw?.friendship||0,4)*.05);
  return {species:a.species,trust,fear:0,at:ctx.time.worldSeconds,last:'',history:[],
    quietAfter:0,feedAfter:0,petAfter:0,scareAfter:0,intent:'idle',until:0};
}
export function relax(r,now){
  const delta=Math.max(0,now-r.at);
  if(!delta)return;
  r.fear=Math.max(0,r.fear-delta/950);
  if(now>=r.until)r.intent='idle';
  r.at=now;
}
export function hold(r,now,intent,seconds){
  r.intent=intent;r.until=now+seconds;
}
export function scare(r,now,reason){
  if(now>=r.scareAfter){
    remember(r,now,reason,-.13,.62);
    r.scareAfter=now+240;
  }
  hold(r,now,'flee',85);
}

// Short-term movement evidence is deliberately transient. Saving, pausing
// or walking out of view cannot finish an unfinished approach.
export function encounter(ctx,a,r,q,d,dt){
  const p=ctx.player.position,now=ctx.time.worldSeconds,s=species[a.species];
  const fresh=q.at==null||now-q.at>10||now<q.at;
  const moved=fresh?0:near(p,q);
  const speed=moved>2?0:moved/Math.max(.001,dt);
  const closing=!fresh&&moved>.01&&near(q,a.position)-d>moved*.42;
  const space=s.space*(1-.54*r.trust);
  if(fresh){q.quiet=0;q.push=0;}
  Object.assign(q,{x:p.x,z:p.z,at:now});
  const rushed=closing&&speed>3.25&&d<s.space+2.6;
  const crowded=closing&&d<space+.22;
  q.push=rushed||crowded?q.push+dt:Math.max(0,q.push-2*dt);
  if(q.push>=(rushed?.14:.34)){
    scare(r,now,rushed?'chased':'crowded');q.quiet=0;
  }
  if(r.intent==='flee'||r.fear>.53||r.intent==='stay'||q.invited)return;
  const still=speed<.25&&Math.abs(ctx.player.speed||0)<.35;
  const comfortable=d>=space-.15||r.trust>.55;
  if(still&&comfortable&&d<7.5&&r.fear<.33){
    q.quiet+=dt;
    if(q.quiet>=6&&now>=r.quietAfter){
      if(r.trust<.5){
        remember(r,now,'kept a respectful distance',.022,-.12);
        r.quietAfter=now+240;
      }
      q.quiet=0;
    }
  }else q.quiet=0;
  if(r.fear>.25||d<space-.2&&r.trust<.5){
    hold(r,now,'flee',48);return;
  }
  if(still&&d>touching(a)&&d<6.6&&r.trust>=.62&&s.pet&&!a.owner&&now>=(q.retryAfter||0)){
    hold(r,now,'approach',60);return;
  }
  if(r.intent==='approach'&&d<=touching(a)){hold(r,now,'stay',70);return;}
  if(r.intent==='idle'&&d<space+2)hold(r,now,'watch',40);
}
