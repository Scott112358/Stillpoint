import { announceArrival } from './everyday.js';
import { available } from './handover.js';

const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const visit=b=>['shop','eat','pub','errand','browse'].includes(b?.kind) ||
  b?.kind==='leisure' && (b.place==='gym'||b.act?.startsWith('errand/'));

// Prefer the public side of the till. Keep customer destinations separate
// from staff spots and other shoppers, without reserving a seat or stock.
export function tillPoint(ctx,n,place,counter){
  const room=ctx.world?.interiors?.[place],t=counter||room?.till;
  if(!t)return;
  const others=ctx.npcs.list.filter(q=>q!==n&&q.at===place&&!q.hidden);
  const busy=p=>others.some(q=>dist(p,q.position)<.65 ||
    q.goal?.kind==='checkout'&&dist(p,q.goal)<.65);
  const angle=Math.atan2(room.center.z-t.z,room.center.x-t.x);
  for(const r of [.55,.95,1.4,1.8,2.2])for(const step of [0,1,-1,2,-2,3,-3,4,-4]){
    const a=angle+step*Math.PI/8;
    const p={x:t.x+r*Math.cos(a),z:t.z+r*Math.sin(a)};
    if(ctx.world.isIndoors(p.x,p.z,n.position.y)!==place || ctx.world.blocked?.(p.x,p.z,.32) ||
       busy(p) || ctx.player?.position&&dist(ctx.player.position,p)<.65)continue;
    return p;
  }
}

function purchase(ctx,n,place){
  const p=ctx.town?.agency?.of?.(n.id)?.plan;
  if(p?.status!=='active')return;
  const step=p.steps[p.index];
  const order=step?.kind==='travel'&&step.place===place?p.steps[p.index+1]:step;
  return order?.kind==='buy'&&order.place===place?order:null;
}

// Residents already in the shop can get up and take their own order to
// the till. The plan checks the price and accepts or declines the sale.
export function personalOrder(R,n){
  if(!n.inside||!n.settled||n.hidden||n.talkingToPlayer||n.chatWith||!n.goal)return;
  const g=n.goal;
  if(g.kind!=='checkout' && !R.ctx.world?.interiors?.[n.at]?.till)return;
  const order=purchase(R.ctx,n,n.at);
  if(g.kind==='checkout'){
    if(g.order&&!order){
      n.settled=false;
      n.goal={...g,kind:'place',order:false};
      R.arrive(n);
    }
    return;
  }
  if(order?.counter!=null && g.place===n.at && !n.life?.hospital && !n._hzHold &&
     !['work','school','sleep'].includes(g.block?.kind) && !atTill(R.ctx,n,n.at))
    routeToTill(R,n,g,false,true);
}

export function routeToTill(R,n,g,errand=false,fromSeat=false){
  const {ctx}=R,place=g.place;
  const order=fromSeat||g.block?.act==='agency'&&!!purchase(ctx,n,place);
  const second=g.block?.act==='second-hand shopping';
  if(!ctx.world?.interiors?.[place]?.till || !ctx.econ?.shops?.[place] ||
     !second&&!errand&&!order&&!visit(g.block))return false;
  const stall=second&&place==='market'&&ctx.world.interiors.market.spots?.find(s=>s.kind==='stand'&&s.trade==='junk');
  const point=tillPoint(ctx,n,place,stall);
  if(fromSeat){
    if(!point)return false;
    R.releaseSpot(n);n.floorY=null;
  }
  n.at=place;n.inside=true;n.hidden=false;n.settled=false;
  n.goal={...g,...point,kind:'checkout',order};
  if(!point){
    n.animMode='idle';n.settled=true;
    if(errand){n.nav.gaveUp=true;R.overrideArrived(n);}
    else {n.goal=g;R.arrive(n);}
    return true;
  }
  n.animMode='walk';
  const desks=ctx.staffing;
  if(desks?.isDesk?.(place)&&!desks.present(place).length)desks.ring?.(place);
  const W=R.sys.walker;
  W.go(n,point.x,point.z,{direct:true});
  // Indoor seat routes normally ignore furniture. A till can be across
  // a supermarket, so use the walker's own collision-checked detour here.
  n.nav.path=W.fix.refine(n.position.x,n.position.z,n.nav.path);
  return true;
}

export function atTill(ctx,n,place){
  const room=ctx.world?.interiors?.[place],p=n.position;
  return !!room?.till && available(n) && !n.life?.hospital && n.inside && n.at===place && !n.nav?.gaveUp &&
    dist(p,room.till)<2.6 && ctx.world.isIndoors(p.x,p.z,p.y)===place &&
    !ctx.npcs.fireClosed?.(place) && ctx.econ.isOpen(place) && !ctx.time.paused;
}

// This is the only payment point for normal planned visits to a shop
// with a till. The goal and remaining walk are saved by journey-state.js.
export function checkout(R,n){
  const {ctx}=R,g=n.goal,{place,block}=g;
  if(block?.act==='second-hand shopping'){
    n.settled=true;n.animMode='idle';
    const trips=ctx.town?.possessions?.commerce?.trips,visit=trips?.visits.get(n.id);
    if(!n.nav?.gaveUp&&visit&&!visit.done&&visit.place===place&&visit.person===trips.O.identity(n))
      trips.arrive(n,visit);
    return;
  }
  if(g.order){
    n.settled=true;n.animMode='idle';return;
  }
  if(block && block===n.goalBlock && ctx.time.hour<block.e && atTill(ctx,n,place) &&
     (!ctx.staffing?.isDesk?.(place)||ctx.staffing.present(place).length)){
    if(block.act?.startsWith('errand/')){
      // A promised basket has its own purchase and receipt checks.
      n.settled=true;n.animMode='idle';return;
    }
    if(n._econVisit!==ctx.time.day+':'+block.s)announceArrival(R.sys,n,place);
  }
  if(n.goal!==g||n.override||n.despawned)return;
  // Rejoin the ordinary seat/frontage selection. Already at this place,
  // so the door cannot trigger a second visit.
  n.goal={...g,kind:'place'};
  R.arrive(n);
  if(n.life?.counterMeal&&n.nav.path&&!n.settled){
    const W=R.sys.walker;
    if(n.frontSpot){
      const door=R.doorOf(place);
      if(door)n.nav.path.unshift({x:door.x,z:door.z});
    }
    n.nav.path=W.fix.refine(n.position.x,n.position.z,n.nav.path);
  }
}
