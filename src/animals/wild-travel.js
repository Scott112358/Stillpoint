import { distance } from './wild-families.js';
import { wildClear } from './motion.js';
import { parcels, wooded } from '../core/woodland.js';

const point=p=>({x:p.x,z:p.z});

// A plot can change underneath a stationary or off-camera body. Move only
// newly trapped bodies to the nearest clear edge, just like a loaded player.
export function clearNewWalls(ctx,wild){
  const land=ctx.town?.land;
  if(!land||!ctx.world)return;
  for(const plot of parcels){
    if(wooded(land.get(plot.id)))continue;
    for(const a of wild){
      const p=a.position,x=plot.x,z=plot.z;
      if(Math.abs(x-p.x)>9.2||Math.abs(z-p.z)>6.6||wildClear(ctx,a,p.x,p.z))continue;
      const edges=[{x:p.x,z:z+7.1},{x:p.x,z:z-7.1},{x:x+9.4,z:p.z},{x:x-9.4,z:p.z},plot.gate];
      const free=edges.sort((a,b)=>distance(p,a)-distance(p,b)).find(q=>
        wildClear(ctx,a,q.x,q.z)&&(!ctx.player?.position||distance(ctx.player.position,q)>1.7)&&
        !wild.some(other=>other!==a&&distance(q,other.position)<1.65));
      if(free)Object.assign(p,free);
    }
  }
}

// Prefer the same public paths, drives and crossings as the villagers. A garden
// along the route offers cover, but never grants a meal on the way through.
export function plan(ctx,f,start,goal,gardens){
  const d=distance(start,goal);
  let via;
  if(goal.kind==='coop'&&d>15){
    let best=1.25*d;
    for(const g of gardens){
      if(g.kind!=='garden'||g.risk>.6||distance(start,g)<6||distance(goal,g)<5)continue;
      const length=distance(start,g)+distance(g,goal);
      if(length<best){via=g;best=length;}
    }
  }
  const path=[];
  for(const to of via?[via,goal]:[goal]){
    const from=path.at(-1)||start;
    const direct=distance(from,to);
    if(direct>22&&ctx.layout?.findPath){
      const nodes=[];
      for(const q of ctx.layout.findPath(from.x,from.z,to.x,to.z)){
        const prev=nodes.at(-1),before=nodes.at(-2);
        if(before&&(before.x===prev.x&&q.x===prev.x||before.z===prev.z&&q.z===prev.z))nodes.pop();
        nodes.push(q);
      }
      const length=nodes.reduce((sum,p,i)=>sum+distance(p,nodes[i-1]||from),0);
      if(length<direct*1.85){
        for(const q of nodes.slice(0,-1))if(distance(q,path.at(-1)||from)>2)path.push(point(q));
      }
    }
    path.push(point(to));
  }
  f.via=via?.name||null;
  f.path=path;f.closest=Infinity;f.stuck=0;f.retries=0;
}

// Bounded local repair when a previously open gate, hedge or driveway blocks
// the route. The steering code still tests every physical step against solids.
function bypass(ctx,a,target){
  const p=a.position,nodes=[{x:p.x,z:p.z,cost:0}],seen=new Set();
  const offsets=[[1,0],[0,1],[0,-1],[-1,0],[1,-1],[-1,-1],[1,1],[-1,1]];
  let best=nodes[0],remaining=distance(p,target);
  for(let i=0;i<96&&nodes.length;i++){
    const head=nodes.pop();
    const d=distance(head,target);
    if(d<remaining){remaining=d;best=head;}
    if(d<1.1||d<distance(target,p)-4)break;
    for(const [dx,dz] of offsets){
      const x=head.x+dx,z=head.z+dz,key=Math.round(x)*1000+Math.round(z);
      if(seen.has(key))continue;
      seen.add(key);
      if(!wildClear(ctx,a,x,z))continue;
      const cost=head.cost+(dx&&dz?1.42:1);
      const next={x,z,cost,prev:head,rank:cost+1.7*Math.hypot(target.x-x,target.z-z)};
      let j=nodes.length;
      while(j&&nodes[j-1].rank<next.rank)j--;
      nodes.splice(j,0,next);
    }
  }
  const result=[];
  for(let n=best;n.prev;n=n.prev)result.unshift(point(n));
  return result;
}
export function advance(ctx,f,a,dt){
  const p=a.position;
  if(distance(p,f.target)<1.58)return 'arrived';
  const path=f.path;
  while(path.length>1&&distance(p,path[0])<(path[0].repair?.7:1.32)){
    path.shift();f.closest=Infinity;f.stuck=0;
  }
  const d=distance(p,path[0]);
  if(f.closest==null||d<f.closest-.18){f.closest=d;f.stuck=0;}
  else f.stuck+=dt;
  if(f.stuck<3.5)return 'moving';
  f.stuck=0;f.closest=Infinity;
  if(++f.retries>6)return 'blocked';
  while(path.length>1&&(path[0].repair||distance(p,path[0])<3))path.shift();
  const via=bypass(ctx,a,path[0]);
  if(!via.length&&path.length>1)path.shift();
  else path.unshift(...via.map(q=>({...q,repair:true})));
  return 'moving';
}

export function follow(f,a,leader,seconds){
  const p=leader.position;
  if(a===leader){
    if(f.members.length>1){
      const trail=f.trail??=[];
      if(!trail.length||distance(trail[0],p)>.66){
        trail.unshift(point(p));trail.length=Math.min(16,trail.length);
      }
    }
    if(f.target)return f.path[0];
    const q=f.nest||a.origin,phase=seconds*.23+a.number;
    const r=f.action==='rest'?1.15:3;
    return {x:q.x+Math.sin(phase)*r,z:q.z+Math.cos(phase*.61)*r*.54};
  }
  const i=f.members.indexOf(a.id);
  if(leader.moving&&f.trail?.length>2){
    let j=Math.min(f.trail.length-1,i*3);
    for(let k=j+1;k<f.trail.length;k++)if(distance(a.position,f.trail[k])<distance(a.position,f.trail[j]))j=k;
    return f.trail[Math.max(0,j-1)];
  }
  const t=seconds*.36+i*2.8;
  return {x:p.x+Math.sin(t)*1.65,z:p.z+Math.cos(t)*1.5};
}
