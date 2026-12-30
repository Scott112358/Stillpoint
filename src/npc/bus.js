// Bus rides: people bound for somewhere far walk to a stop, queue along the kerb, board when
// the life module's bus pulls in (life:busArrived), ride (hidden) and alight at the stop nearest
// their destination. No bus after ~30 game minutes and they give up and walk.

import { busLanding } from '../life/bus-journey.js';
import { setupResidents } from './tram.js';
import { busPreference, noticeBus } from './bus-experience.js';
import { patchPlan } from './schedule.js';
const patchPlanHome = (npc, h) => { const b = npc.plan.find((x) => h >= x.s && h < x.e); return b ? patchPlan(npc.plan, h, b.e, 'home', npc.home) : npc.plan; };

export class BusRides {
  constructor(sys) {
    this.sys = sys; this.ctx = sys.ctx; this.riders = new Set();
    this.stops = this.ctx.layout.BUS_STOPS;
    this.atStop = new Map();
    this.seats = new WeakMap();
    const bus=this.ctx.life?.bus;
    if(bus)bus.residents={
      evacuate:(b,landing)=>{
        for(const n of [...this.riders])if(this.travelling(n)===b){
          const p=landing();if(!p)return;
          this.alight(n,p,p);
        }
      },
      occupied:b=>[...this.riders].some(n=>this.travelling(n)===b),
      move:()=>{
        for(const n of this.riders){
          const b=this.travelling(n);
          if(b?.active)n.position.set(b.x,.6,b.z);
        }
      },
      save:b=>[...this.riders].filter(n=>this.travelling(n)===b&&n.goal?.final).map(n=>({
        id:n.id,from:n.goal.from.id,to:n.goal.to.id,place:n.goal.place,kind:n.goal.block.kind,at:n.boardedAt
      })),
      reset:()=>{
        this.atStop.clear();
        for(const n of [...this.riders])if(!n.goal?.tram&&!n.goal?.away)sys.routine.resync(n,false);
      },
      restore:(b,rows)=>{
        if(b.dwellStop&&b.dwellT>0)this.atStop.set(b.dwellStop.id,b);
        for(const row of Array.isArray(rows)?rows:[]){
          const n=sys.byId.get(row?.id),block=n?.plan?.find(p=>p.place===row.place&&p.kind===row.kind);
          const from=this.stopById(row?.from),to=this.stopById(row?.to);
          if(!block||!from||!to||from===to||n.despawned||n.onBus||n.override||n.life?.dead||n.life?.hospital||n.driving||n.carried)continue;
          sys.routine.leave(n);n.goalBlock=block;
          n.goal={kind:'bus',place:row.place,block,from,to,final:sys.routine.targetFor(n,block.place,block)};
          this.board(n,b,true);if(Number.isFinite(row.at))n.boardedAt=row.at;
        }
      }
    };
    setupResidents(this);
    this.ctx.bus.on('life:busArrived', (p) => this.onArrived(p));
    this.ctx.bus.on('life:busDeparted', p => this.onDeparted(p));
  }
  travelling(n) { return n.onBus&&!n.goal?.tram&&!n.goal?.away?this.seats.get(n):null; }
  stopById(id, x, z) {
    let s = this.stops.find((q) => q.id === id);
    if (!s && Number.isFinite(x)) { let bd = 40; for (const q of this.stops) { const d = Math.hypot(q.x - x, q.z - z); if (d < bd) { bd = d; s = q; } } }
    return s || null;
  }
  nearestStop(x, z, exclude) { let best = null, bd = Infinity; for (const s of this.stops) { if (s === exclude) continue; const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; best = s; } } return { stop: best, d: bd }; }
  // Decide whether this trip is worth the bus. Returns true if the npc is now heading for a stop.
  maybe(npc, tgt, block, chosen = false) { // chosen: they decided on the bus (choices.js), so no coin toss
    if (this.ctx.life?.bus?.duty?.running===0 || block.place==='@depot')return false;
    if (npc.age < 10 || npc.role === 'story' || block.kind === 'sleep') return false;
    const p = npc.position; const far = Math.hypot(tgt.x - p.x, tgt.z - p.z);
    if (far < 180) return false;
    const a = this.nearestStop(p.x, p.z); if (!a.stop || a.d > 160) return false;
    const b = this.nearestStop(tgt.x, tgt.z, a.stop); if (!b.stop || b.d > far * 0.55) return false;
    if (!chosen && this.sys.rnd() > (npc.age > 65 ? 0.8 : 0.55)+(busPreference(this.ctx,npc,a.stop)?.shift||0)) return false;
    npc.goal = { kind: 'bus', place: block.place, block, final: tgt, from: a.stop, to: b.stop };
    this.sys.walker.go(npc, a.stop.x, a.stop.z);
    return true;
  }
  // A trip out of town: queue at the stop nearest home, ride away, come back later.
  away(npc, block) {
    const p = npc.position; const a = this.nearestStop(p.x, p.z);
    if (!a.stop) return false;
    npc.goal = { kind: 'bus', place: '@bus', block, final: null, from: a.stop, to: null, away: true };
    this.sys.walker.go(npc, a.stop.x, a.stop.z);
    return true;
  }
  arrive(npc) {
    const g = npc.goal; const R = this.sys.routine;
    if (g.tram) return this.tramAt(npc);
    // Someone reaching the stop while the doors are still open can get on too.
    const bus=this.atStop.get(g.from.id);
    if (bus?.dwellT>0 && !bus.finishing && !bus.notInService) { this.board(npc,bus); return; }
    R.joinQueue(npc, g.from);
    const q = R.queues.get(g.from.id); const i = q.indexOf(npc);
    const qp = R.queuePos(g.from, i);
    npc.position.x = qp.x; npc.position.z = qp.z;
    // face the road
    const L = this.ctx.layout;
    const road=L.ROADS?.find(r=>r.id===g.from.road);
    if (road) {
      const centre=L.point(road,g.from[road.axis]);
      npc.yaw=Math.atan2(centre.x-g.from.x,centre.z-g.from.z);
    }
    npc.settled = true; npc.animMode = 'idle'; npc.queueSince = this.ctx.time.worldSeconds;
    // the first couple in the queue take the shelter bench if there is one
    if (i < 3 && !npc.bench && R.claimBench(npc, g.from, 8, g.from.id)) { R.settleAtSpot(npc); }
    if (this.sys.rnd() < 0.5) { npc.onPhone = true; npc.phoneT = 30; }
  }
  onArrived(p) {
    const stop = this.stopById(p?.stopId || p?.stop?.id, p?.stop?.x, p?.stop?.z); if (!stop) return;
    if (p.bus) this.atStop.set(stop.id, p.bus);
    const R = this.sys.routine;
    // off first
    for (const npc of [...this.riders]) {
      // Older journeys may be attached to the line without a vehicle.
      // Once a seat is known only that specific bus can deliver its rider.
      const seat=this.travelling(npc);
      if (!p.bus || npc.goal?.tram || npc.goal?.away || seat && seat!==p.bus || npc.goal?.to!==stop) continue;
      this.alight(npc, stop, busLanding(this.ctx,stop));
    }
    // then on
    if (!p.bus||p.bus.notInService||p.bus.finishing) return;
    const A=this.ctx.awareness;
    if(A?.sense&&this.ctx.minds?.knowledge&&p.bus.dwellT>0&&p.bus.active!==false){
      for(const n of this.sys.list){
        if(n.goal?.kind==='bus'||n.queueStop||!n.position||Math.abs(n.position.x-stop.x)>12||Math.abs(n.position.z-stop.z)>12)continue;
        if(A.sense(n,{position:p.bus},{sight:12,detail:12})==='seen')noticeBus(this.ctx,n,stop,'arrived');
      }
    }
    const q = R.queues.get(stop.id); if (!q?.length) return;
    let k = 0;
    for (const npc of [...q]) {
      // Hold the place in the queue until the doors are actually reached.
      const trip = npc.goal;
      this.sys.later(Math.min(p.bus.dwellT * 0.8, 0.4 + k++ * 0.7), () => {
        if (this.atStop.get(stop.id) !== p.bus || !(p.bus.dwellT > 0) || p.bus.notInService || p.bus.finishing) return;
        if (npc.goal === trip && npc.queueStop === stop && !npc.override && !npc.onBus &&
            !npc.despawned && !npc.carried && !npc.life?.dead && !npc.talkingToPlayer) this.board(npc,p.bus);
      });
    }
  }
  alight(npc, stop, spot) {
    this.riders.delete(npc); npc.onBus = false; npc.hidden = false; npc.inside = false;
    if (spot) npc.position.set(spot.x,npc.position.y,spot.z);
    else npc.position.set(stop.x + (this.sys.rnd() - 0.5) * 2, npc.position.y, stop.z + (this.sys.rnd() - 0.5) * 1.5);
    npc.floorY = null; this.sys.snapY(npc);
    const f = npc.goal.final;
    npc.goal = { kind: 'place', place: npc.goal.place, block: npc.goal.block, ...f };
    npc.settled = false; npc.animMode = 'walk'; this.sys.walker.go(npc, f.x, f.z);
  }
  board(npc,bus,restoring=false) {
    if(!restoring&&bus&&bus.dwellT>0&&!bus.notInService&&!bus.finishing&&
      this.atStop.get(npc.goal?.from?.id)===bus)noticeBus(this.ctx,npc,npc.goal.from,'boarded');
    if(bus)this.seats.set(npc,bus);else this.seats.delete(npc);
    this.sys.routine.leaveQueue(npc);
    this.sys.walker.stop(npc);
    npc.animMode = 'idle'; npc.floorY = null; npc.hidden = true; npc.onBus = true;
    npc.settled = false; npc.boardedAt = this.ctx.time.worldSeconds; this.riders.add(npc);
  }
  onDeparted({ stopId, bus }) {
    if (this.atStop.get(stopId) !== bus) return;
    this.atStop.delete(stopId);
    for (const n of this.sys.list) {
      const g = n.goal;
      if (g?.kind !== 'bus' || !g.final || g.from.id !== stopId || n.onBus || n.override ||
          n.hidden || n.carried || n.settled || n.queueStop || !n.nav.dest ||
          Math.hypot(n.position.x - g.from.x, n.position.z - g.from.z) > 16) continue;
      const A=this.ctx.awareness;
      if(A?.sense&&A.sense(n,{position:bus},{sight:20,detail:20})!=='seen')continue;
      noticeBus(this.ctx,n,g.from,'missed');
      n.goal = { kind: 'place', place: g.place, block: g.block, ...g.final };
      n.hurry = g.block.kind === 'work' || g.block.kind === 'school';
      this.sys.walker.go(n, g.final.x, g.final.z);
      if(!this.ctx.minds?.knowledge)n.remember(`Just missed the bus at ${g.from.name || 'the stop'} and set off on foot.`, { kind: 'travel', priority: 'low' });
      if (n.distCam < 26) n.say('Oh, missed it. I’ll walk.', 2.5);
      this.ctx.bus.emit('npc:missedBus', { npc: n, stopId, place: g.place });
    }
  }
  think(npc) {
    if (npc.goal?.tram) return this.tramThink(npc);
    const t = this.ctx.time.worldSeconds;
    if (npc.onBus) {
      if (npc.goal?.away) {
        // back from the city once the trip's over: step off at a stop and carry on
        const b = this.sys.routine.blockNow(npc);
        if (b && b.kind !== 'away') { this.riders.delete(npc); npc.onBus = false; npc.hidden = false; const s = npc.goal.from; npc.position.set(s.x, npc.position.y, s.z); npc.animMode = 'idle'; npc.floorY = null; this.sys.snapY(npc); npc.goal = null; npc.goalBlock = null; return false; }
        return true;
      }
      // If a vehicle disappears, walk the rest from the closest stop.
      // A long wait alone must never deliver a passenger to an unreached stop.
      const b=this.travelling(npc);
      if(npc.goal?.to && (!b?.active || t-(npc.boardedAt??t)>5400 && b.dwellStop&&b.dwellT>0)){
        const at=this.nearestStop(npc.position.x,npc.position.z).stop;
        if(at)this.alight(npc,at,busLanding(this.ctx,at));
      }
      return true;
    }
    if (npc.queueStop && (this.ctx.life?.bus?.duty?.running===0 || t - (npc.queueSince ?? t) > 1800)) {
      // given up on the bus: walk it
      const g=npc.goal;
      if(t-npc.queueSince>1800&&g?.from===npc.queueStop)noticeBus(this.ctx,npc,g.from,'waited');
      this.sys.routine.leaveQueue(npc); npc.settled = false;
      if (g?.away) { npc.goal = null; npc.goalBlock = null; npc.plan = patchPlanHome(npc, this.ctx.time.hour); npc.onPhone = false; return false; }
      if (g?.final) { npc.goal = { kind: 'place', place: g.place, block: g.block, ...g.final }; this.sys.walker.go(npc, g.final.x, g.final.z); }
      npc.onPhone = false;
      return true;
    }
    return false;
  }
}
