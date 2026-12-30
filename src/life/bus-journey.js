import {runningOffset} from './lateral.js';

// Ambient traffic is regenerated on load. Keep occupied route buses, including
// progress through a turn or a stop, and seat each passenger on their own bus.
export function saveJourneys(ctx,T,api) {
  const trips=[];
  for(const b of T.vehicles) {
    if(!b.isBus||!b.path)continue;
    const h=ctx.player?.riding;
    // A save while the picker is still open resumes as a cancellation.
    // Keep the bus until the rider can stand on the original kerb.
    const player=h?.vehicle===b && (h.to || (b.dwellT>0 && b.dwellStop?.id===h.from))
      ? {from:h.from,to:h.to,paid:h.paid,blockedStop:h.blockedStop} : null;
    const riders=api.residents?.save(b)||[];
    if(!player&&!riders.length&&!b.operator&&!b.agency&&!b.driverEmergency)continue;
    const turn=b.path.kind!=='lane', lane=turn ? b.path.inLane : b.path;
    trips.push({driver:b.operator?.id, incident:b.driverIncident, agency:b.agency, finishing:b.finishing, driverEmergency:b.driverEmergency,
      extra:b!==T.bus, lane:lane.id, turn:turn ? b.path.outLane.id : null,
      s:b.s, speed:b.speed, lat:b.lat||0, served:[...b.served],
      stop:b.dwellStop?.id, dwell:b.dwellT, player, riders});
  }
  return trips;
}

export function loadJourneys(ctx,T,api,data) {
  api.residents?.reset();
  const used=new Set();
  for(const r of Array.isArray(data)?data.slice(0,2):[]) {
    const l=T.G.laneById.get(r?.lane);
    if(!l || !Number.isFinite(r.s) || r.s<0) continue;
    const i=T.busSeq.findIndex((a,i)=>a===l.from && T.busSeq[(i+1)%T.busSeq.length]===l.to);
    if(i<0)continue;
    const turn=r.turn ? l.nexts.find(t=>t.outLane.id===r.turn) : null;
    if((r.turn&&!turn) || r.s>(turn||l).len)continue;
    const bus=r.extra ? T.vehicles.find(v=>v.isBus&&v!==T.bus)||T._free('bus') : T.bus;
    if(!bus||used.has(bus))continue;
    used.add(bus);
    bus.isBus=true;bus.route=T.busSeq;bus.routeI=(i+1)%T.busSeq.length;
    T._activate(bus,l,turn?l.len:r.s,Number.isFinite(r.speed)?Math.max(0,Math.min(14,r.speed)):0);
    if(turn) {
      bus.n1=turn;
      T._advance(bus,r.s);
    }
    bus.lat=Number.isFinite(r.lat)?Math.max(-2,Math.min(2,r.lat)):0;
    const p={};
    bus.path.sample(bus.s,p);
    const lat=runningOffset(bus,bus.path,bus.s,bus.lat);
    bus.x=p.x-p.hz*lat;bus.z=p.z+p.hx*lat;
    bus.prevYaw=bus.yaw=Math.atan2(p.hx,p.hz);
    bus.dwellStop=l.busStops?.find(st=>!turn&&st.id===r.stop);
    bus.dwellT=bus.dwellStop&&Number.isFinite(r.dwell)?Math.max(.5,Math.min(r.dwell,11)):0;
    if(Array.isArray(r.served))for(const s of l.busStops||[])if(r.served.includes(s.id))bus.served.add(s.id);
    // Clear only incidental regenerated traffic that would overlap the restored bus.
    for(const v of [...T.vehicles]) {
      if(v===bus || v.isBus || v.emergency || v.keep || v.script || v.driven)continue;
      const x=v.x-bus.x,z=v.z-bus.z;
      if(Math.abs(x*p.hx+z*p.hz)<bus.half+v.half+.5 && Math.abs(x*p.hz-z*p.hx)<bus.wid/2+v.wid/2+.3)
        T._deactivate(v);
    }
    T._sync(bus);
    if(r.extra)T.returningBus=bus;
    api.duty?.restore(bus,r);
    api.residents?.restore(bus,r.riders);
    if(r.player)api.restoreRide(bus,r.player);
  }
  api.residents?.move();
}

// The centre of a stop is usually under a shelter. Alight at its open side.
export function busLanding(ctx,st) {
  const horizontal=st.road?.startsWith('Rx');
  for(const along of [-3.15,3.15,-4,4,-5,5,-6,6,-7,7,-8,8]) {
    const x=st.x+(horizontal?along:0),z=st.z+(horizontal?0:along);
    if(ctx.layout.isOnRoad?.(x,z)||ctx.world?.blocked?.(x,z,.45)||ctx.life?.solid?.overlaps(x,z,.45))continue;
    if(ctx.npcs?.list?.some(n=>!n.hidden&&n.position&&Math.hypot(n.position.x-x,n.position.z-z)<.78))continue;
    return {x,z,id:st.id};
  }
}

// Following an emergency stop there may be no marked shelter. Try the
// nearer pavement first, using only clear ground beside this actual bus.
export function emergencyLanding(ctx,b) {
  const dx=Math.sin(b.yaw),dz=Math.cos(b.yaw);
  for(const d of [3.6,4.6,5.6,6.6,7.6,9,10,11,12])for(const side of [-1,1]){
    for(const f of [0,1,-1,2,-2,3,-3,4,-4,5,-5,6,-6,8,-8]){
      const x=b.x+f*dx-side*d*dz,z=b.z+f*dz+side*d*dx;
      if(ctx.layout.isOnRoad?.(x,z)||ctx.world?.blocked?.(x,z,.45)||ctx.life?.solid?.overlaps(x,z,.45))continue;
      if(ctx.npcs?.list?.some(n=>!n.hidden&&n.position&&Math.hypot(n.position.x-x,n.position.z-z)<.8))continue;
      const p=ctx.player;
      if(p?.position&&!p.riding&&Math.hypot(p.position.x-x,p.position.z-z)<.8)continue;
      return {x,z,id:'bus_emergency'};
    }
  }
}
