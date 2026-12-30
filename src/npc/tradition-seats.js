// A booking is a reason to look for room together. Only reserve the chair
// being walked to. The other visitor must check availability again on arrival.
const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const centre = s => ({x:s.x+.8*Math.sin(s.rotY), z:s.z+.8*Math.cos(s.rotY)});
const sameTable = (a,b) => a.table && b.table && distance(a,b)<2.2 && distance(centre(a),centre(b))<.6;

// Undefined leaves ordinary seating alone. Null means no suitable public spot.
export function traditionSpot(R,n,place,spots,order) {
  const {ctx} = R, {hour,day} = ctx.time, block = n.goal.block;
  if (block.place!==place || !(block.s<=hour && hour<block.e)) return;
  const meeting = ctx.town?.society?.state?.sessions?.find(m =>
    m.event==='tradition' && !m.credited && m.day===day && m.place===place &&
    m.start+1.5===block.e && m.ids.length===2 && m.ids.includes(n.id) && m.routed.includes(n.id));
  if (!meeting) return;
  const peer = ctx.npcs.get(meeting.ids.find(id=>id!==n.id));
  if (!peer || peer.despawned || peer.life?.dead) return;

  const occupied = [ctx.player?.position];
  for (const p of R.sys.list) {
    if (p===n) continue;
    if (p.spot?.place===place) occupied.push(p.spot);
    if (p.inside && p.at===place && !p.hidden && !p.despawned) occupied.push(p.position);
  }
  const free = order.filter(i=>{
    const s = spots[i];
    return !s.outdoor && (s.kind==='seat' && s.tag!=='computer' || s.kind==='stand' && (!s.tag || s.tag==='bar')) &&
      !occupied.some(p=>p && distance(p,s)<.55);
  });
  if (!free.length) return null;
  const target = peer.spot?.place===place ? peer.spot :
    peer.inside && peer.at===place && peer.settled && !peer.hidden ? peer.position : null;
  const usual = place==='pub' && spots[n.pubSeat];
  const origin = target || usual || n.position;
  free.sort((i,j)=>distance(spots[i],origin)-distance(spots[j],origin));

  // Prefer opposite chairs at one table, then nearby seats or standing room.
  // Projected sight only helps choose a destination. Meetings checks real
  // positions, mutual visibility and time spent together after both settle.
  const options = target ? [target] : free.map(i=>spots[i]);
  let best, score = Infinity;
  for (const i of free) {
    const a = spots[i];
    for (const b of options) {
      const d = distance(a,b);
      if (d<.55 || d>7) continue;
      const cost = d + (sameTable(a,b) ? -8 : 0) + (a.kind==='stand' ? 3 : 0) + (b.kind==='stand' ? 3 : 0);
      if (cost>=score) continue;
      const p = {at:place,inside:true,position:a}, q = {at:place,inside:true,position:b};
      if (ctx.awareness?.canSee?.(p,q)===false || ctx.awareness?.canSee?.(q,p)===false) continue;
      best = i;
      score = cost;
    }
  }
  return best ?? free[0];
}
