import { requestPass } from './home-yield.js';

// Horizontal body capsules in metres. Pixel art is anchored between the feet.
// Use the same contact geometry for the animal and the player.
const shapes={doe:[.62,.5],fox:[.47,.32],hare:[.19,.24],dog:[.22,.31],cat:[.16,.24],
  hen:[.14,.21],cow:[.75,.47],sheep:[.49,.36]};
export function shape(a){
  const [long,r]=shapes[a.kind]||[0,.15];
  a.half=long*(a.scale||1);a.radius=r*(a.scale||1);
}
export function wildClear(ctx,a,x,z){
  const w=ctx.world,r=a.radius;
  if(x<-249||x>246||z< -171||z>154||w?.isIndoors?.(x,z))return false;
  if(w?.blocked?.(x,z,r,a.id))return false;
  if(a.half>.24&&(w?.blocked?.(x-a.half,z,r,a.id)||w?.blocked?.(x+a.half,z,r,a.id)))return false;
  return true;
}
function contact(a,x,z,r){
  const p=a.position,dx=x-p.x,dz=z-p.z;
  if(Math.abs(dx)>a.half+a.radius+r||Math.abs(dz)>a.radius+r)return false;
  const u=dx-Math.max(-a.half,Math.min(a.half,dx));
  return u*u+dz*dz<(r+a.radius)**2;
}

// Sweep a step in small increments, sliding on the free axis. Never eject
// the walker through a wall, even when loading inside a moving body.
export function collide(ctx,list,to,r,from){
  if(!from)return to;
  const dx=to.x-from.x,dz=to.z-from.z;
  const steps=Math.ceil(Math.hypot(dx,dz)/.16);
  if(!steps||steps>80)return to;
  const near=[];
  for(const a of list){
    const p=a.position;
    if(a.hidden||!a.alive||a.flying||a.raw?.carried||Math.abs(from.y-p.y)>1.35||
      Math.abs(from.x-p.x)>2.5+Math.abs(dx)||Math.abs(from.z-p.z)>2+Math.abs(dz))continue;
    near.push(a);
  }
  if(!near.length)return to;
  let x=from.x,z=from.z;
  function allowed(u,v){
    for(const a of near)if(contact(a,u,v,r)){
      const p=a.position;
      if(!contact(a,x,z,r)||Math.hypot(u-p.x,v-p.z)<=Math.hypot(x-p.x,z-p.z)){
        requestPass(ctx,a,from,dx,dz,r);
        return false;
      }
    }
    return true;
  }
  const clear=(u,v)=>allowed(u,v)&&!ctx.world?.blocked?.(u,v,r);
  for(let j=0;j<steps;j++){
    const u=x+dx/steps,v=z+dz/steps;
    if(allowed(u,v)){x=u;z=v;}
    else if(dx&&clear(u,z))x=u;
    else if(dz&&clear(x,v))z=v;
    else break;
  }
  to.x=x;to.z=z;return to;
}

const speeds={doe:5.7,fox:4.6,hare:5.2,hen:2.6,cow:2.2,sheep:3.1};
const angles=[0,.62,-.62,1.22,-1.22,1.64,-1.64];
export function move(ctx,a,dt,target,mode,herd,threat){
  const p=a.position,player=ctx.player?.position;
  const reacting=mode!=='idle'&&player;
  const goal=threat||(reacting?player:target);
  let dx=goal.x-p.x,dz=goal.z-p.z;
  const d=Math.hypot(dx,dz);
  if(mode==='flee'){dx=-dx;dz=-dz;}
  let speed=mode==='flee'?speeds[a.kind]:mode==='approach'?1.4:a.wild?(a.pace||1.12):.62;
  if(mode==='watch'||mode==='stay'||(mode==='approach'&&d<1.07+a.radius))speed=0;
  const oldX=p.x,oldZ=p.z;
  const free=(x,z)=>{
    if(a.pen&&(x<a.pen[0]||x>a.pen[1]||z<a.pen[2]||z>a.pen[3]))return false;
    if(a.wild&&!a.travelling&&ctx.layout?.isOnRoad?.(x,z)&&!ctx.layout.isOnRoad(p.x,p.z))return false;
    const person=a.passer?.position;
    if(person&&Math.hypot(person.x-x,person.z-z)<a.radius+.55&&
      Math.hypot(person.x-x,person.z-z)<Math.hypot(person.x-p.x,person.z-p.z))return false;
    if(player&&contact(a,player.x+p.x-x,player.z+p.z-z,.42)&&
      Math.hypot(player.x-x,player.z-z)<Math.hypot(player.x-p.x,player.z-p.z))return false;
    for(const other of herd)if(other!==a&&contact(other,x,z,a.radius+.12)&&
      Math.hypot(other.position.x-x,other.position.z-z)<=Math.hypot(other.position.x-p.x,other.position.z-p.z))return false;
    if(a.wild)return wildClear(ctx,a,x,z);
    const world=ctx.world;
    if(world?.blocked?.(x,z,a.radius,a.id))return false;
    if(a.half>.4&&(world?.blocked?.(x-a.half,z,a.radius,a.id)||
      world?.blocked?.(x+a.half,z,a.radius,a.id)))return false;
    return true;
  };
  if(speed&&d>.03){
    const step=Math.min(speed*dt,mode==='idle'?d:Infinity);
    for(const bend of angles){
      const heading=Math.atan2(dz,dx)+bend*a.side;
      const x=p.x+step*Math.cos(heading),z=p.z+step*Math.sin(heading);
      if(!free(x,z))continue;
      p.x=x;p.z=z;break;
    }
  }
  const travelled=Math.hypot(p.x-oldX,p.z-oldZ);
  if(Math.abs(p.x-oldX)>.0001)p.flip=p.x<oldX;
  else if(reacting&&Math.abs(dx)>.1)p.flip=dx<0;
  a.stride+=travelled;
  const beat=a.stride*(a.kind==='hare'||a.kind==='hen'?4:1.7);
  p.frame=travelled>.0001?Math.floor(beat)%2:mode==='idle'||mode==='stay'?2:0;
  p.lift=travelled>.0001?Math.abs(Math.sin(Math.PI*beat))*
    (a.kind==='hare' ? .23 : mode==='flee' ? .12 : .036):0;
  a.moving=travelled>.0001;
}
