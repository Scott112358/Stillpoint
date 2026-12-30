import { parked } from '../core/countryside.js';
import { animals, meadowAnimal, herds, grazingAnimal } from '../core/herd.js';
import { forestryPose, woodland } from './forestry.js';
import { yardActions } from './yard-actions.js';

const size={hen:[.34,.21],cow:[1.19,.47],sheep:[.82,.36]};
const cell=(x,z)=>Math.floor(x/8)*1024+Math.floor(z/8);

// Each rectangle is local to its vehicle. A turn does not produce a
// square hitbox filling the empty corners of a junction.
function contact(b,x,z,r,out){
  const dx=x-b.x,dz=z-b.z;
  if(Math.abs(dx)>b.radius+r||Math.abs(dz)>b.radius+r)return false;
  const u=dx*b.c-dz*b.s,v=dx*b.s+dz*b.c;
  const a=b.hw+r-Math.abs(u),d=b.hl+r-Math.abs(v);
  if(a<=0||d<=0)return false;
  if(out){
    const du=a<d?(a+.0001)*(u<0?-1:1):0,dv=a<d?0:(d+.0001)*(v<0?-1:1);
    out.x+=du*b.c+dv*b.s;out.z+=dv*b.c-du*b.s;
  }
  return true;
}

export function yard(R){
  const {ctx}=R;
  const cells=new Map(),bodies=new Map(),empty=[],animalBodies=[];
  let animalCount=0;
  let current,snapshot,sim,revision,interact,herdFrame;
  const simTime=()=>ctx.pixel?.uniforms?.uSimTime?.value??0;
  function box(o,x,z,hw,hl,yaw=0){
    const radius=o.hw===hw&&o.hl===hl?o.radius:Math.hypot(hw,hl);
    const b=o;
    b.x=x;b.z=z;b.hw=hw;b.hl=hl;b.c=Math.cos(yaw);b.s=Math.sin(yaw);b.radius=radius;
    bodies.set(b.id,b);
    // Broad phase covers normal pedestrian and vehicle radii.
    const edge=radius+2.5;
    for(let i=Math.floor((x-edge)/8);i<=Math.floor((x+edge)/8);i++){
      for(let j=Math.floor((z-edge)/8);j<=Math.floor((z+edge)/8);j++){
        const key=i*1024+j;
        let list=cells.get(key);
        if(!list)cells.set(key,list=[]);
        list.push(b);
      }
    }
  }
  // Only the spatial index needs live bodies. Reuse its livestock records
  // across traffic steps, including when a different herd takes a field.
  function animal(id,kind,site,x,z){
    let b=animalBodies[animalCount++];
    if(!b)animalBodies.push(b={animal:true});
    b.id=id;b.kind=kind;b.site=site;
    const dims=size[kind];
    box(b,x,z-.18,dims[0],dims[1]);
  }
  function update(){
    const now=R.U.now(),clock=simTime(),land=ctx.town?.land;
    if(snapshot===R.s&&current===now&&sim===clock&&revision===land?.revision&&herdFrame===ctx.animals?.frame)return;
    herdFrame=ctx.animals?.frame;
    snapshot=R.s;current=now;sim=clock;revision=land?.revision;
    for(const c of cells.values())c.length=0;
    bodies.clear();
    animalCount=0;
    for(let i=0;i<animals.length;i++){
      const {kind,x,z}=ctx.animals?.get('meadow'+i)?.position??meadowAnimal(i,clock);
      animal('meadow'+i,kind,kind==='hen'?'coop':'pasture',x,z);
    }
    for(const {id} of R.sites()){
      if(!woodland.has(id))continue;
      const lot=land?.get(id),animals=herds[lot?.use];
      if(lot?.stage!=='open')continue;
      if(animals){
        const [kind,count]=animals;
        for(let i=0;i<count;i++){
          const {x,z}=ctx.animals?.get(id+'_'+i)?.position??grazingAnimal(woodland.get(id),i,now);
          animal(id+'_'+i,kind,id,x,z);
        }
      }else if(lot.use==='forestry'&&R.s.tasks[id]){
        const p=forestryPose(R,id);
        if(p)box({id:'cutter'+id,kind:'cutter',site:id,worker:p.work.id},p.x,p.z,1.12,1.95);
      }
    }
    for(const v of R.vehicles()){
      const t=v.kind==='tractor';
      const base={id:v.id,kind:v.kind,vehicle:v.id,site:t?'barn':'depot',cargo:v.cargo};
      box(base,v.x,v.z,t?1.1:.99,t?1.98:2.29,v.yaw);
      if(t)box({...base,id:'implement',kind:'implement'},v.x-2.55*Math.sin(v.yaw),
        v.z-2.55*Math.cos(v.yaw),1.47,.56,v.yaw);
    }
    for(const [i,[x,z]] of parked.entries())
      box({id:'park'+i,kind:'parked',site:i?'garage':'farm'},x,z-.8,2.04,.8);
  }
  function bodiesAt(x,z){
    update();
    return cells.get(cell(x,z))||empty;
  }
  function blocked(x,z,r=0,ignoreAnimal){
    for(const b of bodiesAt(x,z))if(b.id!==ignoreAnimal&&contact(b,x,z,r))return true;
    return false;
  }
  function collide(p,r=.35){
    let any=false;
    for(let i=0;i<3;i++){
      let hit=false;
      for(const b of bodiesAt(p.x,p.z))if(contact(b,p.x,p.z,r,p))hit=any=true;
      if(!hit)break;
    }
    return any;
  }
  function get(id){update();const b=bodies.get(id);return b?.animal?{...b}:b;}
  // Two adjoining bodies, or a vehicle beside a wall, can push back into
  // each other. Search outwards only on a failed projection.
  function separate(p,r,solid){
    if(!blocked(p.x,p.z,r))return;
    for(let step=1;step<=20;step++){
      for(let i=0;i<16;i++){
        const x=p.x+Math.sin(i*Math.PI/8)*step*.2,z=p.z+Math.cos(i*Math.PI/8)*step*.2;
        if(blocked(x,z,r)||solid(x,z,r))continue;
        p.x=x;p.z=z;
        return;
      }
    }
  }
  // A single prompt tracks the nearest surface. No per-animal or
  // per-delivery registrations on saves or when new farms open.
  ctx.interact?.register?.({
    id:'rural_yard',kind:'task',height:1.15,radius:3.5,priority:2.3,
    getPosition(out){
      const p=ctx.player?.position;
      interact=null;
      if(!p)return out.set(0,-100,0);
      let best=Infinity;
      for(const b of bodiesAt(p.x,p.z)){
        const d=Math.hypot(p.x-b.x,p.z-b.z);
        if(d>(b.animal?2.05:3.5)||d>=best)continue;
        const f=ctx.player.forward;
        if(f&&((b.x-p.x)*f.x+(b.z-p.z)*f.z)<-.2*d)continue;
        interact=b;best=d;
      }
      if(interact?.animal)interact={...interact};
      return interact?out.set(interact.x,0,interact.z):out.set(0,-100,0);
    },
    actions:()=>interact?yardActions(R,interact):[]
  });
  return {get,blocked,collide,separate,invalidate(){snapshot=null;}};
}
