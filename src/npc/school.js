const range = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);

// Give each class a teacher before putting a second teacher in either room.
// At break, head for a friend if there is a space in their group. Pupils
// can also meet somebody new or spend a break on their own.
export function schoolSpot(R,n,spots,free,tag) {
  if (tag === 'teacher') {
    for (const room of ['A','B']) {
      const first = spots.findIndex(s=>s.tag===tag && s.room===room);
      if (free.includes(first)) return first;
    }
  }
  if (tag === 'desk') {
    const own = n.age < 11 ? 'A' : 'B';
    const room = free.filter(i=>spots[i].room===own);
    if (room.length) free=room;
  }
  if (tag === 'playground') {
    const escort = n.life?.today?.collected;
    const collect = n.goalBlock?.act==='collect' ? n.id : n.goalBlock?.act==='waiting' ? escort : null;
    // Give one family a common meeting point whether the child or the
    // adult reaches the gate first. Keep groups stable for siblings.
    if (collect && R.sys.list) {
      const list=[...new Set(R.sys.list.map(m=>m.life?.today?.collected).filter(Boolean))];
      const i=list.indexOf(collect);
      const own=free.filter(k=>spots[k].group===i);
      if (own.length) return own[0];
    }
    const preferred = [escort, n.goalBlock?.child, n.development?.friend?.who,
      ...(n.friends||[]).map(f=>f.id), ...(n.kin?.siblings||[])];
    for (const id of preferred) {
      const s = id && R.sys.byId?.get(id)?.spot;
      if (s?.place !== 'school' || s.group == null) continue;
      const near = free.filter(i=>spots[i].group===s.group);
      if (near.length) return near[Math.floor(R.rng()*near.length)];
      if (id === escort) return free.reduce((a,b)=>range(s,spots[a])<range(s,spots[b])?a:b);
    }
  }
  return free[Math.floor(R.rng()*free.length)];
}

// These short aisle paths are made alongside the physical desks.
// Use them both ways so the bell never sends a class through a wall.
export function schoolWalk(n,old,next) {
  if (!n.nav?.path || !(old?.route || next?.route)) return;
  const path = [...(old?.route || [])].reverse().concat(next?.route || []);
  n.nav.path = [...path.map(({x,z})=>({x,z,aisle:true,via:true})),{x:next.x,z:next.z}];
}

export function playground(R,n) {
  const s=n.spot;
  if (!s?.play || n.goalBlock?.act!=='lunch' || !n.settled || n.chatWith || n.talkingToPlayer) return;
  const now = R.ctx.time.worldSeconds;
  if (now < s.nextPlay) return;
  const active = n.development?.lead==='sport' || n.traits?.includes('sporty');
  s.nextPlay = now + (active ? 55 : 125) + R.rng()*170;
  const friend = R.sys.byId?.get(n.development?.friend?.who);
  if (friend?.spot?.group === s.group && friend.settled) {
    n.yaw = Math.atan2(friend.position.x-n.position.x,friend.position.z-n.position.z);
    n._dirty = true;
    if (!active && R.rng()<.55) return;
  }
  const base = R.ctx.world.interiors.school.spots[s.i];
  const turn = (R.rng()-.5)*(active ? 1.45 : .98);
  const angle = Math.atan2(base.x-s.play.x,base.z-s.play.z)+turn;
  const r = .72+R.rng()*(active?1.02:.6);
  const x=s.play.x+r*Math.sin(angle), z=s.play.z+r*Math.cos(angle);
  if (Math.hypot(n.position.x-x,n.position.z-z)<.32 || R.ctx.world.blocked?.(x,z,.34)) return;
  if (R.sys.list.some(m=>m!==n && m.at==='school' && !m.hidden && range(m.spot||m.position,{x,z})<.75)) return;
  Object.assign(s,{x,z,rotY:angle+Math.PI});
  n.settled=false; n.animMode='walk';
  R.sys.walker.go(n,x,z,{direct:true,run:active});
}

// Use a shared destination and ordinary pedestrian routes. Slow down for
// the family member furthest back, except while actually crossing a road.
export function familyPace(ctx,n,group,walker) {
  const ids=[group.leader,...group.children];
  let pace=n.walkSpeed, distance, lead=0;
  for (const id of ids) {
    if (id===n.id) continue;
    const m=ctx.npcs?.get(id);
    if (!m || m.goalBlock?.escort?.leader!==group.leader || m.settled || m.override ||
        m.carried || m.hidden || !m.nav.dest || m.nav.arrived || m.life?.collapsed || m.life?.dead ||
        m.life?.hospital || m.despawned || m.departed || range(m.nav.dest,n.nav.dest)>2) continue;
    pace=Math.min(pace,m.walkSpeed);
    // Distance as the crow flies gets the order backwards when a street
    // bends away from home. Compare the walk left on the shared route.
    if(!n.nav.crossing && m.nav.path){
      distance??=walker.remaining(n);
      lead=Math.max(lead,walker.remaining(m)-distance);
    }
  }
  return lead>3.5 ? 0 : lead>1.8 ? pace*.55 : pace;
}
