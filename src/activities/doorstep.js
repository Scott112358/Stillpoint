// A knock is audible from the street. Who is in stays private unless an adult chooses to answer.
export function freeToAnswer(ctx,n) {
  const h=ctx.time.hour,L=n.life,t=L?.today;
  if(h<8 || h>=21 || n.age<18 || n.at!==n.home || !n.inside || n.doorScene || n.override ||
    n.despawned || n.departed || n.noInteract || n.talkingToPlayer || n.carried || n.driving ||
    n.onBus || L?.hospital || L?.dead || L?.collapsed || L?.collecting || L?.foodDrop ||
    t?.patient || t?.youngCare || t?.caring || ctx.justice?.isHeld?.(n.id) || n.relationshipWithPlayer < -10)return false;
  const b=n.plan?.find(b=>b.s<=h && h<b.e);
  if(b && (b.kind!=='home' || b.place!==n.home || b.escort || b.act==='hosting' ||
     b.act==='prep' || b.e-h<.06))return false;
  const a=L?.acts?.find(a=>a.s<=h && h<a.e);
  if(a?.eat || a?.cook)return false;
  const activity=a?.act||ctx.lives?.status?.(n.id)?.activity||'';
  return !/sleep|asleep|lie-in|bath|shower|bed|loo\b|dressed|making lunch|looking after|feeding|changing|having (breakfast|lunch|dinner)/i.test(activity);
}

export function installDoorsteps(A,homes) {
  const {ctx,state:S}=A;
  S.knocks={};
  let wait;
  const residents=id=>ctx.npcs.list.filter(n=>n.home===id && !n.despawned && !n.departed && !n.life?.dead);
  const nearby=p=>{
    const q=ctx.player?.position;
    return q && !ctx.world?.playerIndoors && Math.hypot(q.x-p.entrance.x,q.z-p.entrance.z)<2.3;
  };
  const available=p=>!ctx.time.paused && !wait && nearby(p) &&
    (S.knocks[p.id]||0)<=ctx.time.worldSeconds && !ctx.npcs.fireClosed?.(p.id);
  function knock(p) {
    if(!available(p))return;
    S.knocks[p.id]=ctx.time.worldSeconds+1200;
    wait={p,remaining:1.5,stamp:S.knocks};
    A.say('You knock at '+p.name+' and wait.',1.5);
  }
  A.onUpdate?.(dt=>{
    if(!wait)return;
    const {p}=wait;
    if(wait.stamp!==S.knocks || !nearby(p) || !A.free()){wait=null;return;}
    if(ctx.time.paused || (wait.remaining-=dt)>0)return;
    wait=null;
    const who=residents(p.id).find(n=>freeToAnswer(ctx,n));
    if(!who || ctx.npcs.fireClosed?.(p.id) || !ctx.npcs.answerDoor(who,who.metPlayer?'Oh, hello again!':'Hello, can I help?'))
      A.say('No answer. The door stays shut.',3);
  });
  for(const p of homes)A.reg({id:'knock_'+p.id,pos:p.entrance,radius:1.65,priority:-.75,acts:()=>{
    if(!available(p) || !residents(p.id).length)return [];
    return [{key:'E',label:'Knock at '+p.name,run:()=>knock(p)}];
  }});
}
