// Meeting messages must distinguish a burning building from smoke nearby
// and from the person having to evacuate somewhere else.
export function meetingHazard(ctx,place,n){
  const fx=ctx.life?.dispatch?.fx;
  const active=fx?.fires||[];
  if(place.id&&active.some(f=>!f.out&&f.placeId===place.id))return 'fire';
  if(fx?.closed?.(place.id))return 'closed';
  if(n?.hazard||n?._hzHold||n?.override?.hazard||n?.override?.type==='hazard')return 'emergency';
  if(active.some(f=>!f.out&&Math.hypot(f.x-place.x,f.z-place.z)<60))return 'nearby';
}

// The open invitation can resume another evening. A fresh confirmed
// booking takes precedence over a previous cancellation.
export function deferredPub(ctx){
  const P=ctx.phones?.plans;
  if(!P?.past?.length||P.openFor?.('nell')?.some(r=>r.kind==='meet'&&r.place.id==='pub'))return false;
  const r=P.past.findLast(r=>r.npc==='nell'&&r.kind==='meet'&&r.place?.id==='pub');
  return ['cancelled','playerCancelled'].includes(r?.result)&&Math.floor(r.at/86400)===Math.floor(ctx.time.worldSeconds/86400);
}
