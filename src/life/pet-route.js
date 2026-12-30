import { NavFix } from '../npc/navfix.js';

const distance=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);
export const petRadius=a=>Math.min(.33,(a.kind==='dog'?.30:.23)*a.scale);

// Follow the same furniture and walls as pedestrians. Only search when the
// direct path is blocked. A moving owner shouldn't trigger A* every frame.
export class PetRoutes {
  constructor(ctx) {
    this.nav=new NavFix(ctx);
    this.paths=new WeakMap();
  }
  clear(a,p){
    return this.nav.clear(a.x,a.z,p.x,p.z,petRadius(a)-.005);
  }
  beside(a,p) {
    const w=this.nav.W,r=petRadius(a);
    for(const [dx,dz] of [[.8,.8],[-.8,.8],[.8,-.8],[-.8,-.8],[0,.6],[0,-.6],[0,0]]){
      const q={x:p.x+dx,z:p.z+dz};
      if(!w?.blocked?.(q.x,q.z,r)&&this.nav.clear(p.x,p.z,q.x,q.z,r))return q;
    }
    return this.nav.freeSpot(p.x,p.z)||p;
  }
  sniff(a,owner,angle,radius) {
    for(let i=0;i<8;i++){
      const t=angle+i*Math.PI/4;
      const p={x:owner.x+Math.cos(t)*radius,z:owner.z+Math.sin(t)*radius};
      if(!this.nav.W?.blocked?.(p.x,p.z,petRadius(a))&&
        this.nav.clear(owner.x,owner.z,p.x,p.z,petRadius(a)))return p;
    }
    return this.beside(a,owner);
  }
  rest(a){
    if(a.state==='walk'&&!a.owner){
      a.state='idle';a.t=1.7;a.toPerch=null;a.sub='sit';
    }
    a.moving=false;a.speed=0;a.goal=null;a.pose='sit';
    return null;
  }
  target(a,goal,dt){
    let route=this.paths.get(a);
    if(route){
      route.timer-=dt;
      if(route.timer<=0&&(distance(route,goal)>.65||route.wait||distance(a,route.from)>2.5)){
        this.paths.delete(a);route=null;
      }
    }
    if(!route){
      if(this.clear(a,goal))return goal;
      const path=this.nav.detour(a.x,a.z,goal.x,goal.z,7);
      route={x:goal.x,z:goal.z,from:{x:a.x,z:a.z},timer:.45,path,wait:!path?.length,stuck:0};
      this.paths.set(a,route);
    }
    if(route.wait)return this.rest(a);
    const path=route.path;
    while(path.length&&distance(a,path[0])<.11)path.shift();
    if(!path.length){
      this.paths.delete(a);
      if(this.clear(a,goal))return goal;
      route.wait=true;route.timer=1.2;this.paths.set(a,route);
      return this.rest(a);
    }
    return path[0];
  }
  progress(a,dt,requested,actual){
    const route=this.paths.get(a);
    if(!route)return;
    route.stuck=actual<requested*.12?route.stuck+dt:0;
    if(route.stuck>.42){
      route.wait=true;route.timer=1.3;
      this.rest(a);
    }
  }
  reset(a){this.paths.delete(a);}
}
