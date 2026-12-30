// Old field boundaries left a few islands behind the hospital, on the
// bank below the tram and above the sea wall. Keep through routes open.
import { nearWalk } from '../core/green.js';
import { paths } from '../core/woodland.js';
import { farmPaths } from '../core/countryside.js';

const groups = [
  [[173,-143],[179,-144],[184,-142],[185,-136],[190,-133]],
  [[136,-124],[141,-125],[148,-124],[157,-121],[165,-115]],
  [[173,-97],[171,-90],[169,-84]],
  [[-111,-128],[-116,-129],[-124,-127]],
  [[-29,-129],[-26,-126],[-19,-128]],
  [[-177,57],[-174,63],[-175,68],[-172,72]],
  [[113,126],[120,127],[126,126]],
  [[152,123],[156,126],[162,127],[166,125]],
  [[-178,136],[-181,141],[-186,142]],
  [[190,64],[194,69],[193,76]],
];

export function laneGardens(W){
  const L=W.L;
  const trails=[...paths,...farmPaths,...L.MEWS,...(L.NAV.publicWalks||[]),...L.FRONTAGES.map(p=>[p.start,...(p.via||[]),p.end])];
  const open=(x,z)=>{
    if(L.isOnRoad(x,z,5.4))return false;
    if(W.coll.blocked(x,z,1.45)||W.trees.some(p=>(p.x-x)**2+(p.z-z)**2<9))return false;
    return !nearWalk(trails,x,z,3.5);
  };
  for(const [j,group] of groups.entries()){
    for(const [i,[x,z]] of group.entries()){
      if(open(x,z))W.trees.push({x,z,y:L.KERB_H,kind:[3,0,0,1][(i+j)%4],s:.78+.1*((i+j)%3)});
      const u=x+2.4,v=z+(i%2?1.8:-1.8);
      if(open(u,v))W.gardens.push({x:u,z:v,kind:i%2?'fern':'bells',bank:true,seed:j%4});
    }
  }
}

