// Only a purposeful visit uses this time. Browsing, regular staff shifts
// and general leisure in the building keep their usual routines.
const visits=new Set(['reading','publishing my book','return library book']);
const purposeful=b=>b?.kind==='leisure' && b.place==='library' && visits.has(b.act);
export function libraryTime(n,from,to){
  return !!n.plan?.some(b=>b.e>from && b.s<to && purposeful(b));
}
export function finishingLibraryVisit(cur,next){
  return purposeful(cur) && next && !next.act && !next.tag && !next.amb && !next.errand &&
    !next.nudged && ['leisure','stroll','browse','home'].includes(next.kind);
}
export function walkHours(L,n){
  const door=L.presence.lib?.door;
  return door && n.position ? Math.hypot(n.position.x-door.x,n.position.z-door.z)*1.4*
    (L.ctx.time.timeScale||20)/((n.walkSpeed||1.3)*3600) : 0;
}
