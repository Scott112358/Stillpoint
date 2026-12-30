import { CLOSED } from './schedule.js';
import { holdVisit, visitSeat } from './visit.js';

const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export const following=n=>n.override?.type==='follow'&&n.override.target==='player';
const moving=n=>n.nav.pending||n.nav.path&&!n.nav.arrived;
const closed=(R,id)=>id&&(CLOSED.has(id)||R.sys.hazard?.closed?.(id));
const limit=3*3600;

export function beginFollow(R,n,o){
  const now=R.ctx.time.worldSeconds;
  o.until=Number.isFinite(o.until)?Math.min(o.until,now+limit):now+limit;
  R.sys.social.endChat(n);
  R.sys.walker.stop(n);
  R.releaseFront(n);R.leaveQueue(n);R.releaseBench(n);R.releaseSpot(n);
  n.goalBlock=n.goal=n.doorScene=n.walkWith=null;
  n.hurry=n.hidden=n.settled=false;
  n.animMode='idle';
  if(!n.inside)n.at=null;
}

// Prioritise a free place across the same table when the player sits down.
// A full café still leaves room to stand nearby. Never claim the till, an
// outdoor table, an occupied chair or the one the player is moving into.
function companionSpot(R,n,id,p){
  const {world,player}=R.ctx,seated=player.sitting;
  const used=R.spotUse.get(id)||new Set();
  const spots=world.interiors?.[id]?.spots||[];
  const target=seated&&Number.isFinite(seated.x)?seated:p;
  let best=Infinity,spot;
  spots.forEach((s,i)=>{
    if(used.has(i)||s.outdoor||!['seat','stand'].includes(s.kind)||s.tag==='staff'||id==='signals'&&s.tag==='rail')return;
    const d=range(s,target);
    if(d<.7||d>2.15||range(s,p)<.65||s.kind==='stand'&&s.tag==='queue')return;
    const score=d+(s.kind==='seat'?0:1)+(seated&&s.table?0:.5);
    if(score<best){best=score;spot={...s,i,place:id};}
  });
  if(spot){used.add(spot.i);R.spotUse.set(id,used);return spot;}
  for(let i=0;i<16;i++){
    const x=p.x+1.3*Math.sin(i*Math.PI/8),z=p.z+1.3*Math.cos(i*Math.PI/8);
    const gate=id==='signals'&&world.interiors?.signals?.staffGate;
    if(gate&&z<gate.z)continue;
    if(world.isIndoors&&world.isIndoors(x,z,p.y)!==id||world.blocked?.(x,z,.3))continue;
    if(R.sys.list.some(a=>a!==n&&a.at===id&&range(a.spot||a.position,{x,z})<.7))continue;
    return {place:id,x,z,kind:'stand',y:p.y};
  }
  return {place:id,x:n.position.x,z:n.position.z,kind:'stand'};
}

function walk(R,n,target,kind,place){
  const d=range(n.position,target);
  n.settled=false;n.animMode='walk';n.storyGesture=null;
  n.goal={kind,place};
  const direct=n.inside||d<20&&R.sys.walker.fix.clear(n.position.x,n.position.z,target.x,target.z);
  R.sys.walker.go(n,target.x,target.z,{direct,run:!n.inside&&d>6});
  // Indoor seat routes normally skip obstacle checks. Include the door frame
  // and tables on the longer walk between the pavement and a companion.
  if(n.inside&&n.nav.path)n.nav.path=R.sys.walker.fix.refine(n.position.x,n.position.z,n.nav.path);
}

function join(R,n,id,p){
  const o=n.override;
  if(n.spot&&n.at===id){
    const atTable=!!R.ctx.player.sitting;
    if(o.seated===atTable&&range(n.spot,p)<2.25&&range(n.spot,p)>.6){
      if(n.settled){
        n.yaw=Math.atan2(p.x-n.position.x,p.z-n.position.z);
        n._dirty=true;
      }
      return;
    }
  }
  R.releaseSpot(n);
  n.at=id;n.inside=true;n.hidden=false;n.floorY=null;
  n.spot=companionSpot(R,n,id,p);
  o.seated=!!R.ctx.player.sitting;
  walk(R,n,n.spot,'spot',id);
}

function waitForPlayer(R,n,wait){
  const {player}=R.ctx;
  if(wait.place!==(n.inside?n.at:null))return R.sys.setOverride(n,null);
  if(wait.seat!=null&&n.spot?.i===wait.seat){
    if(n.settled||moving(n))return;
    return walk(R,n,n.spot,'spot',n.at);
  }
  if(!wait.here){
    const used=R.spotUse.get(n.at)||new Set();
    const seat=wait.seat!=null&&visitSeat(R.ctx,n,used,wait.seat);
    R.sys.walker.stop(n);
    R.releaseSpot(n);
    n.storyGesture=null;
    if(seat){
      used.add(seat.i);R.spotUse.set(n.at,used);
      n.spot=seat;
      wait.seat=seat.i;
      return walk(R,n,seat,'spot',n.at);
    }
    n.goal=null;
    wait.here=true;wait.seat=null;
    if(n.inside)n.spot={place:n.at,x:n.position.x,z:n.position.z,kind:'stand'};
    n.animMode='idle';n.settled=true;
  }
  if(range(n.position,player.position)<2.5){
    n.yaw=Math.atan2(player.position.x-n.position.x,player.position.z-n.position.z);
    n._dirty=true;
  }
}

// Never chase an indoor coordinate over the street graph. Walk to the public
// entrance first, then use the same indoor spot leg as a scheduled visitor.
export function followPlayer(R,n){
  const {player,world,time}=R.ctx,o=n.override,p=player?.position;
  if(time.worldSeconds>=o.until||n.life?.dead||n.life?.collapsed||n.life?.hospital||
    n._hzHold||closed(R,n.at)||closed(R,o.place)||R.ctx.justice?.isHeld?.(n.id)){
    R.sys.setOverride(n,null);return;
  }
  if(!p)return;
  if(o.wait)return waitForPlayer(R,n,o.wait);
  const id=world?.isIndoors?world.isIndoors(p.x,p.z,p.y):world?.playerIndoors;
  const door=id&&R.doorOf(id);
  if(n.inside){
    if(id&&id===n.at&&!closed(R,id))return join(R,n,id,p);
    if(n.goal?.kind==='followExit'&&moving(n))return;
    const exit=R.doorOf(n.at);
    if(exit&&range(n.position,exit)>.45){
      R.releaseSpot(n);n.floorY=null;delete o.arrived;
      return walk(R,n,exit,'followExit',n.at);
    }
    R.releaseSpot(n);n.floorY=null;n.inside=false;n.at=null;n.settled=false;
    delete o.arrived;
    R.sys.walker.stop(n);
  }
  if(door){
    if(!closed(R,id)&&range(n.position,door)<.8)return join(R,n,id,p);
    if(range(n.position,door)<.8||n.goal?.kind==='followDoor'&&n.goal.place===id&&moving(n))return;
    return walk(R,n,door,'followDoor',id);
  }
  const d=range(n.position,p),dist=o.dist||2;
  if(d<=dist||!moving(n)&&d<=dist+.5){
    R.sys.walker.stop(n);n.animMode='idle';n.settled=true;
    n.yaw=Math.atan2(p.x-n.position.x,p.z-n.position.z);n._dirty=true;
    return;
  }
  if(n.nav.crossing||n.nav.pending)return;
  if(!moving(n)||!n.nav.dest||range(n.nav.dest,p)>1.5)walk(R,n,p,'followStreet');
}

export function followArrived(R,n){
  if(n.goal?.kind==='spot'&&n.spot){
    R.settleAtSpot(n);
    n.override.arrived=n.at;
    const outing=n.conversation?.outing;
    if(outing&&R.ctx.player.sitting&&n.spot.table&&!n.override.wait&&(!outing.place||outing.place===n.at))
      holdVisit(n,{place:n.at,seat:n.spot.i});
    if(!outing&&/tea|cuppa|coffee|drink/i.test(n.override.activity||''))n.storyGesture='cup';
  }else n.animMode='idle';
  followPlayer(R,n);
}

export function saveFollow(n){
  if(!following(n))return;
  const {dist,activity,place,until,wait}=n.override,{x,y,z}=n.position;
  return {dist,activity,place,until,x,y,z,room:n.inside?n.at:null,
    wait:wait&&{seat:wait.seat,place:wait.place}};
}

export function loadFollow(sys,n,f){
  if(!f||!Number.isFinite(f.until)||f.until<=sys.ctx.time.worldSeconds||
    !Number.isFinite(f.x)||!Number.isFinite(f.z)||n.carried||n.life?.dead||n.override?.hazard)return;
  const {dist,activity,place,until}=f;
  sys.routine.leave(n);
  n.exitVia=null;
  Object.assign(n.position,{x:f.x,y:f.y||0,z:f.z});
  n.at=f.room||null;n.inside=!!n.at;
  sys.setOverride(n,{type:'follow',target:'player',dist,activity,place,until,wait:f.wait&&{...f.wait}});
}
