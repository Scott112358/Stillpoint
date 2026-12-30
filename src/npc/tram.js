import { railStops } from '../core/rail-line.js';

// Do both walks fit the trip? No detours for short journeys or timed visits.
// Use the same eligibility for the hourly Jev choice and unscheduled trips.
export function tramTrip(a,b,block) {
  if (!a || !b || block.kind==='sleep' || block.act==='guest' || Number.isFinite(block.arrive)) return null;
  const distance = Math.hypot(b.x-a.x,b.z-a.z);
  if (distance<140) return null;
  const near = p => railStops.reduce((best,s)=>{
    const d = Math.hypot(p.x-s.x,p.z-s.z);
    return d < best.d ? {stop:s,d} : best;
  },{d:145});
  const left = near(a), right = near(b);
  if (!left.stop || !right.stop || left.stop===right.stop) return null;
  const ride = Math.abs(left.stop.s-right.stop.s);
  if (left.d+right.d+ride*.14+22 > distance*.93) return null;
  return {from:left.stop,to:right.stop};
}

// Reuse the existing queue, hidden-passenger and final walking leg lifecycle.
// Tram stops have distinct IDs and can only board from a real platform.
export function setupResidents(B) {
  const {sys,ctx,riders} = B, t = ctx.life?.train;
  if (!t?.stops) return;
  const riding = n => n.onBus && n.goal?.tram;
  const valid = n => n && !n.despawned && !n.carried && !n.override && !n.life?.dead && !n.life?.hospital;
  const board = n => {
    const g = n.goal;
    if (!valid(n) || !g?.tram || n.talkingToPlayer || n.onBus || g.from!==t.at) return false;
    if (Math.hypot(n.position.x-g.from.x,n.position.z-g.from.z)>6) return false;
    B.board(n); n.onPhone=false;
    ctx.bus.emit('npc:trainBoarded',{npc:n,from:g.from.id,to:g.to.id});
    return true;
  };
  B.tram = (n,final,block) => {
    if (n.age<10 || n.role==='story' || t.delayed) return false;
    const leg = tramTrip(n.position,final,block); if (!leg) return false;
    n.goal = {kind:'bus', tram:true, place:block.place,block,final,...leg};
    sys.walker.go(n,leg.from.x,leg.from.z);
    return true;
  };
  B.tramAt = n => {
    if (board(n)) return;
    const p = n.goal.from;
    if (Math.hypot(n.position.x-p.x,n.position.z-p.z)>6) {
      // A blocked walk may have ended short of the platform.
      B.alight(n,n.position,n.position); return;
    }
    sys.routine.joinQueue(n,p);
    n.settled=true; n.animMode='idle'; n.queueSince=ctx.time.worldSeconds;
    n.yaw=p.east?Math.PI/2:Math.PI;
  };
  B.tramThink = n => {
    if (n.onBus) {
      if (n.goal.to===t.at || (t.delayed && !t.speed && ctx.time.worldSeconds-n.boardedAt>2400)) {
        const spot=t.landing(t.at);
        if (spot) B.alight(n,t.at,spot);
      }
      return true;
    }
    if (!n.queueStop) return false;
    if (board(n)) return true;
    const wait=(ctx.time.worldSeconds-n.queueSince)/(ctx.time.timeScale || 20);
    if (wait>260 || (t.delayed && wait>20)) {
      ctx.bus.emit('npc:tramWaitEnded',{npc:n,from:n.goal.from.id});
      sys.routine.leaveQueue(n);
      B.alight(n,n.position,n.position);
    }
    return true;
  };
  ctx.bus.on('life:trainArrived',({stop})=>{
    for (const n of [...riders]) if (riding(n) && n.goal.to===stop) B.tramThink(n);
    for (const n of [...(sys.routine.queues.get(stop.id)||[])]) board(n);
  });
  t.residents = {
    count() { let count=0; for (const n of riders) if (riding(n)) count++; return count; },
    move() { for (const n of riders) if (riding(n)) n.position.set(t.x,.6,t.z); },
    save() {
      return [...riders].filter(riding).map(n=>({
        id:n.id,from:n.goal.from.id,to:n.goal.to.id,place:n.goal.place,kind:n.goal.block.kind,
      }));
    },
    load(saved) {
      // The roster and plans are restored before game:loaded. Respect changes
      // to a resident's schedule, hospital admission or other override.
      for (const n of [...riders]) if (riding(n)) sys.routine.resync(n,false);
      for (const r of saved||[]) {
        const n=sys.byId.get(r.id);
        if (!valid(n) || n.onBus || n.driving) continue;
        const block=n.plan?.find(b=>b.kind===r.kind && b.place===r.place);
        const from=railStops.find(s=>s.id===r.from), to=railStops.find(s=>s.id===r.to);
        if (!block || !from || !to || from===to) continue;
        sys.routine.leave(n);
        n.goalBlock=block;
        n.goal={kind:'bus',tram:true,place:block.place,block,from,to,final:sys.routine.targetFor(n,block.place,block)};
        B.board(n);
      }
      this.move();
    },
  };
}
