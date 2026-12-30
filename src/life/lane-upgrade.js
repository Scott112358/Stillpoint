// One-off transfer from the old street plan. Applied to deserialised data,
// before restoring bodies. No live clocks, plans or payments are changed.
import {oldLength,oldBay,oldStart,oldPoint,formerNodes,key} from './legacy-lanes.js';

const valid=p=>Number.isFinite(p?.x)&&Number.isFinite(p.z);
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const put=(p,q)=>{p.x=q.x;p.z=q.z;};
const list=a=>Array.isArray(a)?a:[];
const unit=t=>Math.max(0,Math.min(1,t));

function progress(T,data) {
  const lane=T.G.laneById.get(data?.lane);
  if(!lane||!Number.isFinite(data.s))return;
  const turn=data.turn&&lane.nexts.find(t=>t.outLane.id===data.turn);
  if(data.turn&&!turn)return;
  // The original quadratic used ten equal time steps around a 6m box.
  const old=turn?(turn.junction?.node.radius?(turn.turn==='left'?4.86467:14.594):null):oldLength(lane.id);
  const track=turn||lane;
  if(old&&Math.abs(old-track.len)>.001&&data.s>=0&&data.s<=old+.01) {
    data.s=unit(data.s/old)*track.len;
    if(Number.isFinite(data.move?.sB))data.move.sB=data.move.sB/old*track.len;
    const stop=!turn&&data.dwell>0&&lane.busStops?.find(st=>st.id===data.stop);
    if(stop)data.s=Math.max(0,stop.front-T.bus.half-.45);
  }
  const end=T.G.laneById.get(data.goal),len=oldLength(data.goal);
  if(end&&len&&Number.isFinite(data.stopAt)&&end.len!==len)data.stopAt*=end.len/len;
}

// An index was the ordinal of an available slot in the old parking list.
// Keep each household in the same lane where possible, without double booking.
function parking(K,roads) {
  if(!roads||!K)return;
  const assigned=new Map(),used=new Set();
  function slot(index,pickup=false){
    if(assigned.has(index))return assigned.get(index);
    const before=oldBay(index),l=K.T.G.laneById.get(before?.lane);
    if(!l)return index;
    const s=l.len*before.s/oldLength(before.lane),near=l.sample(s,{});
    let best,cost=Infinity;
    for(const b of K.bays) {
      if((b.short&&!pickup)||used.has(b.index))continue;
      const score=b.lane===l?Math.abs(b.s-s):90+dist(near,b);
      if(score>=cost||K.T.parked.some(v=>v.active!==false&&!v.home&&dist(v,b)<5.4))continue;
      best=b;cost=score;
    }
    if(!best)return index;
    assigned.set(index,best.index);
    used.add(best.index);
    return best.index;
  }
  for(const c of list(roads.cars))if(Array.isArray(c))c[1]=slot(c[1]);
  for(const j of list(roads.trips))if(j) {
    j.from=slot(j.from);j.end=slot(j.end);
    if(j.pickup!=null)j.pickup=slot(j.pickup,true);
  }
}

function historicStreet(L,p) {
  let near;
  for(const r of L.ROADS) {
    const s=p[r.axis]-oldStart(r);
    if(s<0||s>90)continue;
    const b=r.axis==='x'?'z':'x',side=p[b]-oldPoint(r,s)[b];
    if(Math.abs(side)<=6.001&&(!near||Math.abs(side)<Math.abs(near.side)))near={r,s,side};
  }
  return near;
}

function car(ctx,p) {
  if(!valid(p))return;
  const L=ctx.layout;
  for(const I of L.INTERSECTIONS)if(I.radius){
    const sx=I.arms.east?1:-1,sz=I.arms.south?1:-1;
    const x=sx*(p.x-L.XS[I.k]),z=sz*(p.z-L.ZS[I.l]);
    if(Math.abs(x)>6||Math.abs(z)>6)continue;
    // Retain angle around the old turn and signed distance to its centreline.
    const a=Math.atan2(6-x,6-z),r=I.radius;
    const radius=r+Math.max(-4.9,Math.min(4.9,Math.hypot(6-x,6-z)-6));
    p.x=I.x+sx*(r-radius*Math.sin(a));p.z=I.z+sz*(r-radius*Math.cos(a));
    return;
  }
  for(const I of L.INTERSECTIONS)if(I.degree) {
    const dx=p.x-L.XS[I.k],dz=p.z-L.ZS[I.l];
    if(Math.abs(dx)<=6&&Math.abs(dz)<=6){
      p.x=I.x+dx;p.z=I.z+dz;return;
    }
  }
  const match=historicStreet(L,p);
  if(!match)return;
  const {r,s,side}=match,h=r.axis==='x',a=r.start+(r.radiusA||6),b=r.end-(r.radiusB||6);
  // A longer taper at the far end need not move a car already parked by
  // the same house at this end of the street.
  if(p[r.axis]>=a&&p[r.axis]<=b&&Math.abs(L.centre(r,p[r.axis])-oldPoint(r,s)[h?'z':'x'])<.001)return;
  const t=p[r.axis]>=a&&p[r.axis]<=b?p[r.axis]:a+unit((s-6)/78)*(b-a);
  const q=L.point(r,t,side);
  if(dist(p,q)<.01)return;
  const axis=h?'z':'x';
  const prev=oldPoint(r,s+.5)[axis]-oldPoint(r,s-.5)[axis];
  const now=L.centre(r,t+.5)-L.centre(r,t-.5);
  if(Number.isFinite(p.yaw))p.yaw+=(h?-1:1)*(Math.atan(now)-Math.atan(prev));
  put(p,q);
}

function foot(ctx,p) {
  // A shifted road can put an old pavement position straight into traffic.
  // Only rescue pedestrians on newly occupied tarmac, never indoor spawns.
  const L=ctx.layout;
  if(!valid(p)||!L.isOnRoad(p.x,p.z,.25)||historicStreet(L,p))return;
  let best,score=Infinity;
  for(const q of L.NAV.nodes) {
    if(q.tag&&q.tag!=='corner')continue;
    const d=dist(p,q);
    if(d>=score||L.isOnRoad(q.x,q.z,.5)||ctx.world?.blocked?.(q.x,q.z,.35))continue;
    best=q;score=d;
  }
  if(best&&score<18)put(p,best);
}

function stops(L) {
  const moved=new Map();
  for(const st of L.BUS_STOPS){
    const r=L.ROADS.find(a=>a.id===st.road), h=r.axis==='x';
    const delta=oldPoint(r,st[r.axis]-oldStart(r))[h?'z':'x']-L.centre(r,st[r.axis]);
    if(Math.abs(delta)>.001)moved.set(st.id,{x:st.x+(h?0:delta),z:st.z+(h?delta:0),st});
  }
  return moved;
}

function shelterSeat(ctx,moved,p) {
  if(!valid(p))return;
  const L=ctx.layout;
  for(const b of ctx.world?.benches||[])if(b.busStop){
    const st=L.BUS_STOPS.find(s=>s.id===b.busStop)||L.COACH;
    const centre=moved.get(st.id)||st;
    const r=L.ROADS.find(a=>a.id===st.road),across=r.axis==='x'?'z':'x';
    const old=centre[across]+Math.sign(centre[across]-r.fixed)*.7;
    if(Math.abs(p[across]-old)>.05||Math.abs(p[r.axis]-centre[r.axis])>.7)continue;
    p[across]=b[across];
    p[r.axis]+=b[r.axis]-centre[r.axis];
    return;
  }
}

function crossings(L,path,j) {
  const anchored=new Map();
  for(const [i,q] of path.entries()){
    const e=q?.edge;
    if(!e?.crossing||!valid(q))continue;
    const I=L.INTERSECTIONS.find(t=>t.id===e.intersection);
    if(!I)continue;
    const axis=e.crossesAxis,across=axis==='x'?'z':'x';
    const base={x:L.XS[I.k],z:L.ZS[I.l]};
    if(base.x===I.x&&base.z===I.z&&!I.radius)continue;
    const cross=L.NAV.edges.find(a=>a.crossing&&a.intersection===I.id&&a.crossesAxis===axis&&
      (L.NAV.nodes[a.a][axis]-I[axis])*(q[axis]-base[axis])>0);
    if(!cross)continue;
    const a=L.NAV.nodes[cross.a],b=L.NAV.nodes[cross.b];
    const [from,to]=(b[across]-a[across])*(q[across]-base[across])>0?[a,b]:[b,a];
    // Both approaches to a swept corner have new zebra endpoints. Never
    // replace these with the old corner id, which is now mid-arc.
    anchored.set(i,to);
    if(i&&!path[i-1].edge?.crossing)anchored.set(i-1,from);
    if(!i){
      if(j.waiting||j.crossing) {
        const p=j.position,t=j.waiting?0:unit(1-Math.abs(q[across]-p[across])/17);
        p.x=from.x+(to.x-from.x)*t;p.z=from.z+(to.z-from.z)*t;
      }else if(dist(j.position,from)>.4)anchored.set(-1,from);
    }
  }
  return anchored;
}

function walkers(ctx,npcs,moved) {
  const L=ctx.layout,old=formerNodes(L);
  for(const st of moved.values())old.set(key(st),L.NAV.nodes[st.st.navNode]);
  for(const row of list(npcs)) {
    const j=row?.walk,p=j?.position;
    if(!valid(p)||j.state?.inside||j.state?.hidden)continue;
    const shift=moved.get(j.queue);
    if(shift&&dist(p,shift)<8){p.x+=shift.st.x-shift.x;p.z+=shift.st.z-shift.z;}
    if(j.bench!=null){
      shelterSeat(ctx,moved,p);shelterSeat(ctx,moved,j.walk);shelterSeat(ctx,moved,j.goal);
    }
    if(!valid(j.walk)||j.walk.room||j.walk.direct){foot(ctx,p);continue;}
    const path=list(j.path);
    const anchored=crossings(L,path,j);
    if(!j.crossing&&!j.waiting)foot(ctx,p);
    const dest=old.get(key(j.walk));
    if(dest&&dist(dest,j.walk)>.01){
      if(valid(j.goal)&&dist(j.goal,j.walk)<.01)put(j.goal,dest);
      put(j.walk,dest);
    }
    if(!path.length||!path.every(valid))continue;
    const updated=[];
    let last=null;
    const initial=anchored.get(-1);
    if(initial)updated.push(...L.findPath(p.x,p.z,initial.x,initial.z).slice(0,-1));
    for(const [i,q] of path.entries()) {
      const next=anchored.get(i)||old.get(key(q));
      if(next&&dist(next,q)>.01)put(q,next);
      // Join across newly rounded corners along the two public footways,
      // retaining bespoke entrance, school and indoor approach waypoints.
      if(last&&next&&last!==next&&!q.edge&&!q.via&&!q.aisle&&
        !last.adj.some(i=>{const a=L.NAV.edges[i];return a.a===next.id||a.b===next.id;})){
        const links=L.findPath(last.x,last.z,next.x,next.z).slice(1,-1);
        if(links.at(-1)?.edge?.crossing)q.edge=links.at(-1).edge;
        updated.push(...links.slice(0,-1));
      }
      updated.push(q);last=next||null;
    }
    j.path=updated;
  }
}

export function upgradeJourneys(ctx,d) {
  const T=ctx.life?.traffic;
  if(!d||d.lanePlan||!T?.G?.laneById||!ctx.layout?.NAV)return;
  const life=d.life||{},p=d.player,v=p?.vehicles;
  car(ctx,v?.car);
  for(const b of list(v?.borrowed))car(ctx,b);
  const driven=v?.inCar?v.car:list(v?.borrowed).find(b=>b?.id===v?.drivingId);
  if(driven&&valid(p))put(p,driven);
  else if(!p?.seat&&!list(life.bus).some(b=>b?.player))foot(ctx,p);
  for(const b of list(life.bus))progress(T,b);
  for(const j of list(life.roads?.trips))progress(T,j?.route);
  for(const service of [life.ambulances,life.police])for(const j of list(service?.calls))progress(T,j?.unit);
  parking(ctx.life.roadTrips?.K,life.roads);
  const moved=stops(ctx.layout);
  if(p?.seat?.kind==='busstop')shelterSeat(ctx,moved,p.seat);
  walkers(ctx,d.npcs,moved);
  d.lanePlan=1;
}
