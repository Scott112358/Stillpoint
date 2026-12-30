// Restore bodies against the new day's actual timetable and room objects.
// Vehicles, story actions, hospital beds and accepted tasks have their own
// load paths. Never replay arrival events for someone already there.
import {railStops} from '../core/rail-line.js';

const point=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z)?{x:p.x,z:p.z}:null;
const kinds=new Set(['place','front','spot','roam','bench','bus','checkout']);
const fields=['at','inside','hidden','settled','animMode','floorY','seatY','hurry',
  'queueSince','pubSeat','backUntil','shopping','carryingBag','mood','yaw','exitVia','doorScene'];

export function saveJourney(sys,n) {
  const g=n.goal,b=n.goalBlock,nav=n.nav,R=sys.routine;
  if(n.role==='story'||!n.plan||n.override||(n.onBus&&!g?.away)||n.carried||n.driving||
     n.tableRun||!g||!b||!kinds.has(g.kind)||sys.ctx.life?.roadTrips?.busy(n))return;
  const i=n.plan.indexOf(b);
  const dest=!n.settled&&!nav.arrived&&point(nav.dest);
  const spot=n.spot&&{place:n.spot.place,i:n.spot.i,...point(n.spot)};
  return {
    i,s:b.s,kind:b.kind,place:b.place,position:point(n.position),
    state:Object.fromEntries(fields.map(k=>[k,n[k]])),wander:n.wanderT,trip:n._trip,
    awayAt:n.onBus&&g.away?n.boardedAt:undefined,
    goal:{kind:g.kind,place:g.place,x:g.x,z:g.z,enter:g.enter,face:g.face,near:g.near,order:g.order,
      from:g.from?.id,to:g.to?.id,tram:g.tram,away:g.away,final:g.final},
    spot,bench:n.bench?R.benchSeats().indexOf(n.bench):null,
    front:n.frontSpot?R.frontage(n.at).indexOf(n.frontSpot):null,
    queue:n.queueStop?.id,walk:dest?{...dest,direct:nav.direct,run:nav.run,room:nav.approach,operator:nav.operator}:null,
    // School gates and road crossings can have intermediate mandatory
    // waypoints. Keep the checked remainder of the route, not live nodes.
    path:dest&&nav.path?nav.path.slice(nav.i).map(w=>({
      x:w.x,z:w.z,via:w.via,aisle:w.aisle,cont:w.cont,edge:w.edge?.crossing?{
        crossing:true,intersection:w.edge.intersection,crossesAxis:w.edge.crossesAxis
      }:undefined
    })):null,crossing:nav.crossing,waiting:n.waitingCross,
  };
}

function placeBody(sys,n,d) {
  const R=sys.routine,b=n.plan[d.i]||n.plan.find(q=>q.s===d.s&&q.kind===d.kind&&q.place===d.place);
  if(!b||b.kind!==d.kind||b.place!==d.place||!point(d.position)||!kinds.has(d.goal?.kind))return false;
  const g={...d.goal,block:b};
  if(g.kind==='bus'){
    const stops=g.tram?railStops:sys.busRides.stops;
    g.from=stops.find(x=>x.id===g.from);
    g.to=stops.find(x=>x.id===g.to);
    if(!g.from||(!g.to&&!g.away))return false;
  }
  const s=d.spot,seat=s&&sys.ctx.world?.interiors?.[s.place]?.spots?.[s.i];
  const bench=d.bench>=0&&d.bench!=null&&R.benchSeats()[d.bench];
  const front=d.front>=0&&d.front!=null&&R.frontage(d.state.at)[d.front];
  if(s&&(!seat||Math.hypot(seat.x-s.x,seat.z-s.z)>.1||R.spotUse.get(s.place)?.has(s.i)))return false;
  if(bench?.taken||front?.taken||(g.kind==='bench'&&!bench)||(g.kind==='front'&&!front)||(g.kind==='spot'&&!seat))return false;
  const occupied=sys.ctx.player?.sitting,claim=seat||bench;
  if(occupied&&claim&&Math.hypot(claim.x-occupied.x,claim.z-occupied.z)<.45)return false;

  for(const k of fields)n[k]=d.state[k];
  n.goalBlock=b;
  n.goal=g;
  if(g.kind==='bus'&&g.away&&Number.isFinite(d.awayAt)){
    n.onBus=true;n.boardedAt=d.awayAt;sys.busRides.riders.add(n);
  }
  n.wanderT=d.wander??Infinity;
  n._trip=d.trip;
  n.position.x=d.position.x;
  n.position.z=d.position.z;
  if(seat) {
    if(!R.spotUse.has(s.place))R.spotUse.set(s.place,new Set());
    R.spotUse.get(s.place).add(s.i);
    n.spot={place:s.place,i:s.i,...seat};
  }
  if(bench){n.bench=bench;bench.taken=n;}
  if(front){n.frontSpot=front;front.taken=n;}
  if(d.queue&&g.from?.id===d.queue)R.joinQueue(n,g.from);
  if(point(d.walk)){
    const nav=n.nav;
    if(d.path?.length&&d.path.every(point)) {
      Object.assign(nav,{dest:point(d.walk),run:d.walk.run,direct:d.walk.direct,path:d.path,
        i:0,refine:true,approach:d.walk.room,operator:d.walk.operator,stage:0,arrived:false,tries:{},gaveUp:false,crossing:!!d.crossing,
        pI:-1,wpi:-1,laneI:-1,cutI:-1,stuckT:0});
      n.waitingCross=!!d.waiting;
    } else sys.walker.go(n,d.walk.x,d.walk.z,d.walk);
  } else n.nav.arrived=true;
  n._dirty=true;
  sys.snapY(n);
  return true;
}

export function restoreJourneys(sys) {
  const t=sys.ctx.time,records=sys.loadedWalks;
  sys.loadedWalks=null;
  sys.lastWorld=t.worldSeconds;
  sys.lastDay=t.day;
  const fallback=[],ready=[];
  // Release regenerated seats first. Reserving in a single pass makes the
  // outcome depend on whether the old occupant appears later in the list.
  for(const n of sys.list) {
    if(n.role==='story'||n.override||n.carried||n.despawned||!n.plan)continue;
    const d=records?.get(n.id);
    sys.social.endChat(n);
    sys.routine.leave(n);
    sys.walker.stop(n);
    if(n.onBus){sys.busRides.riders.delete(n);n.onBus=false;}
    n.exitVia=null;
    if(d&&n._loadedRoutineDay===t.day&&!n.life?.hospital&&!n.life?.dead)ready.push([n,d]);
    else fallback.push(n);
  }
  for(const [n,d] of ready)if(!placeBody(sys,n,d))fallback.push(n);
  if(fallback.length)sys.resyncAll(fallback);
}
