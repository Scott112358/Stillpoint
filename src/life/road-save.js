// Ambient traffic and routine walkers are rebuilt on slot load. Restore only
// active journeys and the household's actual last bay. Never replay a sale.
import {moveLat} from './lateral.js';

const xy=p=>({x:p.x,z:p.z});
function progress(v) {
  const turn=v.path.kind!=='lane';
  return {lane:(turn?v.path.inLane:v.path).id,turn:turn?v.path.outLane.id:null,
    lat:v.lat||0,s:v.s,speed:v.speed,move:v.lm&&{...v.lm},pull:v.pullDone};
}
export function saveRoads(roads) {
  const cars=[...roads.K.cars.values()].map(c=>[c.home,c.index]);
  const trips=[];
  for(const j of roads.active.values()) {
    const {fare,driver,block,v}=j;
    const rider=fare&&{id:fare.id,firm:fare.firm,price:fare.price,paid:fare.paid,label:fare.label,
      at:xy(fare.passenger.position),kind:fare.goal?.block?.kind};
    trips.push({home:j.home,driver:driver.id,at:xy(driver.position),place:j.place,kind:block?.kind,
      from:j.from.index,pickup:j.pickup?.index,end:j.end.index,walkLimit:j.walkLimit,phase:j.phase,elapsed:j.elapsed,
      previous:j.previous,rider,early:!!j.early,route:v?.path?progress(v):null});
  }
  return {cars,trips};
}

function restoreVehicle(K,j,data) {
  const T=K.T,l=T.G.laneById.get(data?.lane);
  const turn=data?.turn&&l?.nexts.find(t=>t.outLane.id===data.turn);
  if(!l||(data.turn&&!turn)||!Number.isFinite(data.s)||data.s<0||data.s>(turn||l).len)return;
  const p=(turn||l).sample(data.s,{});
  const lat=Math.max(-2,Math.min(2,Number(data.lat)||0)),x=p.x-p.hz*lat,z=p.z+p.hx*lat;
  // Only regenerated ambient traffic may yield the saved space.
  for(const u of [...T.vehicles]) {
    if(u.isBus||u.emergency||u.keep||u.script||u.driven||!['hatch','taxi','estate','van'].includes(u.model))continue;
    const dx=u.x-x,dz=u.z-z;
    if(Math.abs(dx*p.hx+dz*p.hz)<u.half+2.6&&Math.abs(dx*p.hz-dz*p.hx)<u.wid/2+1.1)T._deactivate(u);
  }
  const v=T._free(j.model);
  if(!v)return;
  T._activate(v,l,turn?l.len:data.s,Math.min(16,Math.max(0,Number(data.speed)||0)));
  if(turn){v.n1=turn;T._advance(v,data.s);}
  Object.assign(v,{keep:true,tint:j.car.tint,lat,x,z,stillT:0});
  j.car.active=false;K.ctx.life.solid.staticDirty=true;
  v.prevYaw=v.yaw=Math.atan2(p.hx,p.hz);
  K.route(v,j.target);
  v.pullDone=data.pull;
  if(data.move&&Number.isFinite(data.move.sB))moveLat(v,v.s,data.move.sB,data.move.b);
  else if(lat<-.2&&j.phase!=='waiting'&&!v.pullDone)moveLat(v,v.s,v.s+8,0);
  T._sync(v);
  return v;
}

function startWalk(roads,n,pos) {
  roads.R.leave(n);
  roads.R.sys.walker.stop(n);
  n.exitVia=null;
  if(Number.isFinite(pos?.x)&&Number.isFinite(pos?.z))Object.assign(n.position,pos);
}
function restoreTrip(roads,d) {
  const {ctx,K,R}=roads,home=d?.home,n=ctx.npcs.get(d?.driver),car=K.cars.get(home),a=d?.rider;
  const valid=u=>u&&!u.override&&!u.onBus&&!u.carried&&!u.despawned&&!u.life?.dead&&!u.life?.hospital&&!roads.busy(u);
  if(!car||!valid(n)||n.home!==home||roads.active.has(home)||!R)return;
  const passenger=a&&(a.id==='player'?ctx.player:ctx.npcs.get(a.id));
  if(a&&!valid(passenger))return;
  const block=(passenger||n).plan?.find(b=>b.place===d.place&&b.kind===(a?.kind||d.kind));
  if(!block&&passenger!==ctx.player)return;
  const point=block?R.targetFor(passenger||n,d.place,block):ctx.world.doorOf?.(d.place)||ctx.layout.placePos?.(d.place);
  const from=K.at(d.from),pickup=K.at(d.pickup,true),end=K.at(d.end);
  if(!point||!from||!end||(a&&!pickup))return;
  const fare=a&&{...a,passenger,goal:block&&{...point,block,place:d.place}};
  const j={...d,home,driver:n,car,from,pickup,end,point,fare,block:a?null:block,model:a?'taxi':'hatch',
    target:a&&!a.paid?pickup:end};
  if(j.phase!=='walk') {
    j.v=restoreVehicle(K,j,d.route);
    if(!j.v)return;
  }
  startWalk(roads,n,d.at);
  roads.bind(j);
  n.goalBlock=j.block;
  if(j.v)roads.seat(j,n);
  else roads.walk(n,from.walk||from,a?'taxiDriver':'car',d.place);
  if(passenger===ctx.player) {
    if(!a.paid)roads.taxi.mark(j);
    else if(!roads.taxi.mount(j))return roads.finish(j,'ride interrupted');
  } else if(passenger) {
    startWalk(roads,passenger,a.at);
    passenger.goalBlock=block;
    if(a.paid)roads.seat(j,passenger,true);
    else roads.walk(passenger,pickup.walk||pickup,'taxi',d.place);
  }
  roads.note(j,'resumed');
}
export function loadRoads(roads,data) {
  for(const j of roads.active.values()) {
    if(j.v)roads.K.release(j.v);
    for(const n of [j.driver,j.fare?.passenger])if(n?.driving?.road){n.driving=null;n.hidden=false;}
  }
  roads.active.clear();roads.people.clear();roads.events.length=0;
  roads.K.clear();
  for(const row of Array.isArray(data?.cars)?data.cars:[]) {
    if(!Array.isArray(row))continue;
    const b=roads.K.bays[row[1]];
    if(b&&typeof row[0]==='string')roads.K.park(row[0],b);
  }
  for(const d of Array.isArray(data?.trips)?data.trips.slice(0,6):[])restoreTrip(roads,d);
}
