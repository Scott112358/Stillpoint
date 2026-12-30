// NPCs take the same timed trips as household drivers. Player fares use
// the traffic fleet and its ordinary signalling, collision and routing.
const stops=['home','station','hospital','market','library','townhall','pub','gym','vet','supermarket','cafe'];
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const door=(ctx,id)=>ctx.world?.doorOf?.(id)||ctx.layout?.placePos?.(id);
export function fares(E,n) {
  const {ctx}=E,p=n||ctx.player;
  if(!p?.position||!p.teleport||p.driving||p.riding||p.carried||p.onBus||p.override)return [];
  if(n){
    const g=n.goal;
    if(n.inside||n.hidden||n.settled||n.chatWith||g?.kind!=='place'||!g.place||!n.nav?.path)return [];
    const d=distance(p.position,g);
    if(!(d>65))return [];
    const wet=['rain','storm'].includes(E.weather||ctx.world?.weather);
    const need=Math.min(1,d/420+(wet ? .25 : 0)+(n.hurry ? .2 : 0)+(n.needs?.energy<.3 ? .25 : 0));
    return [{id:g.place,label:'Taxi to '+(ctx.layout?.place?.(g.place)?.name||g.place),need}];
  }
  if((ctx.world?.playerIndoors&&!ctx.life?.roadTrips)||ctx.pursuits?.cycling||p.carrying||p.anchored||p.resting||p.state==='down'||
    ctx.story?.prologueRunning)return [];
  const options=[];
  for(const id of stops){
    const q=door(ctx,id);
    if(q&&distance(p.position,q)>18)options.push({id,label:ctx.layout?.place?.(id)?.name||id,need:1});
  }
  return options;
}

function pickup(ctx,at,to){
  const life=ctx.life,dispatch=life?.dispatch;
  if(!dispatch?.laneFor||!life.spawnVehicle||!ctx.player.enterVehicle)return null;
  const drop=dispatch.laneFor(to.x,to.z,75),from=dispatch.laneFor(at.x,at.z,75);
  if(!from||!drop)return null;
  const lane=from.lane;
  for(const offset of [0,10,-10,20,-20]){
    const s=from.s+offset;
    if(s<7||s>lane.stopS-4||lane.vehicles.some(u=>Math.abs(u.s-s)<10))continue;
    if(drop.lane===lane&&drop.s<s+8)continue;
    const q=lane.sample(s,{});
    if(life.vehicleAt?.(q.x,q.z,3))continue;
    const v=life.spawnVehicle('taxi',{laneId:lane.id,s,speed:0});
    if(!v)return null;
    dispatch._goal(v,drop,false);
    v.keep=true;v.stillT=0;
    return v;
  }
  return null;
}

export function takeFare(E,n,option,worker){
  const {ctx}=E,p=ctx.player;
  if(n){
    const g=n.goal,seconds=120+distance(n.position,g)/9;
    n.teleport(g.x,g.z);
    n.driving={until:ctx.time.worldSeconds+seconds,place:g.place,taxi:worker.id};
    n.hidden=true;n.hurry=false;
    return option.label;
  }
  const to=door(ctx,option.id);
  const v=pickup(ctx,p.position,to);
  if(v){
    const h=p.enterVehicle(v,{taxi:true});
    const release=()=>{
      v.keep=false;v.goalLane=null;v.stopLane=null;v.stillT=0;v.moment=null;
      if(worker.override?.taxiFare===v.id){
        worker.teleport?.(to.x,to.z);
        worker.setOverride?.(null);
      }
    };
    if(h){
      // Keep the driver out of their usual routine for the duration of the
      // fare. A new emergency or story override takes precedence on release.
      if(!worker.override&&!worker.driving&&!worker.onBus)
        worker.setOverride?.({type:'idle',hidden:true,taxiFare:v.id});
      v.moment=worker.name+' is driving you to '+option.label+'.';
      h.to=option.id;h.destination=to;h.label=option.label;h.driver=worker.id;h.release=release;
      let elapsed=0;
      h.checkArrival=()=>{
        const dt=ctx.time.simDt;
        if(!(dt>0))return;
        elapsed+=dt;
        // A permanently blocked route must never strand a passenger.
        if(v.active&&!v.broken&&elapsed<120&&!ctx.life.dispatch._arrived(v,dt)){
          if(worker.override?.taxiFare===v.id&&worker.position){
            worker.position.x=v.x;worker.position.z=v.z;
          }
          return;
        }
        p.exitVehicle({stop:{...to,id:option.id}});
        ctx.ui?.toast?.('Arrived at '+option.label+'.',{secs:4});
      };
      return (worker.first||worker.name)+' is driving you to '+option.label+'. Press E to finish the journey early.';
    }
    release();
  }
  // Some doorways have no accessible lane, or every taxi is deployed.
  p.teleport(to.x,to.z);
  return 'Taxi to '+option.label+' complete.';
}
