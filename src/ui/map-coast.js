import { crossing, signedCrossing } from '../core/lane-plan.js';

// Landmark detail sits below navigation and place pins. The seafront
// furniture follows the same setting-out as the promenade and marina.
export function waterfront(g,L,ctx,block,mini,s) {
  const sea=L.SEA_Z,P=L.PROMENADE,world=ctx?.world?.W;
  const quay=ctx?.world?.marina?.quay;
  if(quay){
    const {x0,z0,x1,z1}=quay,cx=(x0+x1)/2;
    block(x0,z0-4,x1-x0,z1-z0+4,1,'#9a9078');
    block(cx-3,z0+.5,6,5,.5,'#b66945');
    block(cx-2,z1-5,4,4,1,'#f1d6ab');
    block(cx-1.35,z1-4.35,2.7,2.7,1,'#ba4e38');
  }
  const z=(P.z0+sea)/2+2;
  for(const x of L.SHELTERS||[]){
    block(x-4,z-2.5,8,5,.65,'#3b554e');
    block(x-3.6,z-2.1,7.2,2,.5,'#87b0a2');
  }
  if(mini)return;
  for(const b of world?.benchSpots||[])if(b.z>sea-4&&b.z<sea)
    block(b.x-1.3,b.z-.48,2.6,.96,.24,'#624a3d');
  for(const l of world?.lampAt||[])if(l.style==='prom'&&l.z>sea-2)
    block(l.x-.65,l.z-1.2,1.3,1.3,.65,'#ead399');
  for(const {x,z} of world?.bollards||[])block(x-.35,z-.35,.7,.7,.35,'#4c473d');
  block(-64,sea-9.6,4,3.2,.5,'#b45942');
  if(s<1.05)return;
  for(const dir of [-1,1])for(let k=0;k<4;k++){
    const x=(dir===1?P.x1+14:P.x0-14)+dir*k*4.2;
    block(x-1.9,sea-7.7,3.8,3.5,.25,'#5a4836');
    block(x-1.65,sea-7.5,3.3,2.6,.25,k%2?'#8bb6ac':'#c58364');
    block(x-1.65,sea-7.5,3.3,.7,.1,'#f2d6a2');
    block(x-.5,sea-5.4,1,.9,.1,'#f4ebcb');
  }
}

// A crossing symbol only where the actual paint and Belishas are present.
export function zebras(L,block){
  for(const r of L.ROADS)for(const first of [true,false]){
    const p=L.INTERSECTIONS.find(j=>j.id===(first?r.a:r.b));
    if(!signedCrossing(p,r.axis,first))continue;
    const s=(first?r.start:r.end)+(first?1:-1)*crossing(r,first);
    for(let k=-4;k<=4;k+=2){
      const q=L.point(r,s,k),h=r.axis==='x';
      block(q.x-(h?1.5:.5),q.z-(h ? .5:1.5),h?3:1,h?1:3,.1,'#e8dfc0ac');
    }
  }
}
