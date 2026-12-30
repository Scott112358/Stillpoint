// Keep a yielding step on the same walkable surface. People on the
// floor above or below must never push the player through a wall.
const gap=.62;
function here(n,y) {
  return n.position&&!n.hidden&&!n.despawned&&!n.carried&&!n.life?.dead&&
    !n.onBus&&!n.driving&&n.object3D?.visible!==false&&Math.abs((n.position.y??y)-y)<1.2;
}

export function separate(ctx,step,from) {
  for(const n of ctx.npcs?.list||[]) {
    const p=n.position;
    if(!p||Math.abs(step.x-p.x)>=gap||Math.abs(step.z-p.z)>=gap||!here(n,from.y))continue;
    const dx=step.x-p.x,dz=step.z-p.z,d=Math.hypot(dx,dz);
    if(d>=gap||d<1e-5)continue;
    // A patron can walk up while the player is blocked or loading.
    // Don't propel either body across a table in a single frame.
    const push=Math.min(.12,gap-d)/d;
    const x=step.x+dx*push,z=step.z+dz*push;
    const q=ctx.world?.collide?.(x,z,.4,undefined,from.y)??{x,z};
    if(Math.hypot(q.x-step.x,q.z-step.z)>.121||ctx.life?.solid?.overlaps(q.x,q.z,.4))continue;
    step.x=q.x;step.z=q.z;
  }
  return step;
}

export function free(ctx,x,z,y){
  if(ctx.life?.solid?.overlaps(x,z,.4))return false;
  for(const n of ctx.npcs?.list||[])if(here(n,y)&&Math.hypot(n.position.x-x,n.position.z-z)<gap)return false;
  for(const a of ctx.animals?.list||[]) {
    const p=a.position;
    if(!p||a.hidden||!a.alive||a.flying||a.raw?.carried||Math.abs(p.y-y)>1.35)continue;
    const dx=Math.max(0,Math.abs(p.x-x)-(a.half||0));
    if(Math.hypot(dx,p.z-z)<.4+(a.radius||.15))return false;
  }
  return true;
}

// Start at the original approach, then try small adjacent steps. Sweep
// the whole route with the player's radius so a wall, a locked threshold,
// or a table cannot make an otherwise clear landing look reachable.
export function beside(ctx,s,from){
  const W=ctx.world, y=from.y??s.y??ctx.player?.position?.y??0;
  const clear=(x,z)=>{
    if(W?.collide){
      const p=W.collide(x,z,.4,undefined,y);
      if(Math.hypot(p.x-x,p.z-z)>1e-6)return false;
    }else if(W?.blocked?.(x,z,.4))return false;
    return !W?.groundHeight||Math.abs(W.groundHeight(x,z,y)-y)<.4;
  };
  if(!clear(from.x,from.z))return;
  const origin={x:from.x,z:from.z};
  if(free(ctx,from.x,from.z,y))return origin;
  const room=W?.isIndoors?.(from.x,from.z,y);
  const angle=Math.atan2(from.z-s.z,from.x-s.x);
  // The street camera faces north. Prefer a side-by-side silhouette if
  // there is space, then a more distant spot along the same aisle.
  const directions=[0,1,-1,2,-2,3,-3,4].map(offset=>angle+offset*Math.PI/4)
    .sort((a,b)=>Math.abs(Math.cos(b))-Math.abs(Math.cos(a)));
  for(const radius of [.87,1.06]){
    next:for(const a of directions){
      const dx=Math.cos(a)*radius,dz=Math.sin(a)*radius;
      const x=from.x+dx,z=from.z+dz,d=Math.hypot(x-s.x,z-s.z);
      if(d<.5||d>1.9||!free(ctx,x,z,y))continue;
      for(let i=1;i<=8;i++){
        const u=from.x+dx*i/8,v=from.z+dz*i/8;
        if(W?.isIndoors?.(u,v,y)!==room||!clear(u,v))continue next;
      }
      return {x,z};
    }
  }
  // Standing is never locked by a crowd. Stay on the original side.
  return origin;
}
