// Call about this casualty, not the first incident in a 60 m radius.
export function ambulanceAction(ctx,n) {
  const em=ctx.phones?.emergency;
  const incident=em?.incidents.find(i=>!i.closed && i.npc===n.id && i.services.includes('ambulance'));
  if (!incident) return;
  const requested=()=>incident.called.includes('ambulance');
  const valid=()=>!n.hidden && !n.carried && !n.life.dead && n.life.collapsed && !n.life.hospital &&
    !n.life.collapsed.job && !incident.closed && em.incidents.includes(incident) &&
    Math.hypot(ctx.player.position.x-n.position.x,ctx.player.position.z-n.position.z)<=2.5;
  if (!valid()) return;
  return {
    key:'E',
    label:requested() ? 'Check ambulance for '+n.first : 'Call 999 for '+n.first,
    run:()=>{
      if (!valid() || ctx.time.paused) return;
      const reply=requested() ? null : em.call999('player',{incident,service:'ambulance'});
      const job=em.D?.jobs.find(j=>j.patient===n.id && j.service==='ambulance');
      const status=job?.stage==='onscene' ? 'The crew are here.' :
        job?.stage==='queued' ? 'The call is queued. No crew free yet.' :
        job ? 'An ambulance is on the way for '+n.first+'.' :
        reply?.queued ? 'The call will connect when time moves.' : 'No ambulance has been assigned yet.';
      ctx.ui?.toast?.(status,{secs:4});
    }
  };
}
