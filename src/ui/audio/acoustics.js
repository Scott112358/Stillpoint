// All distances in world metres. In the top-down view east is screen right.
// A room is an address, including separate homes behind a shared facade.
export function listenerAt(ctx) {
  const o=ctx.observer;
  if(o?.active){
    const site=o.site;
    if(site)return {x:site.x,z:site.z,room:site.loft||null};
    const n=o.target;
    const v=n&&ctx.rooms?.position(n), p=v||n?.position;
    if(p)return {x:p.x,z:p.z,room:v?.unit?.id||(v?.patient?'hospital':n.inside&&!n.doorScene?n.at:null)};
  }
  const car=ctx.player?.driving;
  if(car)return {x:car.x,z:car.z,room:null};
  const p=ctx.player?.position;
  return p?{x:p.x,z:p.z,room:ctx.world?.playerIndoors||null}:null;
}

const inside=(b,p)=>p.x>=b.minX&&p.x<=b.maxX&&p.z>=b.minZ&&p.z<=b.maxZ;
// Test a ray only against nearby building footprints. End rooms are handled
// separately so an interior listener never pays twice for the same wall.
function obstruction(p,q,buildings){
  const dx=q.x-p.x,dz=q.z-p.z;
  for(const b of buildings){
    if(inside(b,p)||inside(b,q))continue;
    let near=0,far=1;
    if(!dx){if(p.x<=b.minX||p.x>=b.maxX)continue;}
    else{
      const a=(b.minX-p.x)/dx,c=(b.maxX-p.x)/dx;
      near=Math.max(near,Math.min(a,c));far=Math.min(far,Math.max(a,c));
    }
    if(!dz){if(p.z<=b.minZ||p.z>=b.maxZ)continue;}
    else{
      const a=(b.minZ-p.z)/dz,c=(b.maxZ-p.z)/dz;
      near=Math.max(near,Math.min(a,c));far=Math.min(far,Math.max(a,c));
    }
    if(far>near)return true;
  }
  return false;
}

export function spatial(p,q,buildings=[]){
  const x=q.x-p.x,z=q.z-p.z,d=Math.hypot(x,z);
  if(!(d<q.radius)||!(q.level>0))return null;
  const range=d/q.radius;
  const same=(p.room||null)===(q.room||null);
  const walls=(!same?(p.room&&q.room?2:1):0)+
    (!q.wide&&d>3&&(!same||!p.room)&&obstruction(p,q,buildings)?1:0);
  const pan=q.wide?0:.92*x/Math.hypot(d,1.8);
  const direct=(1-range*range)**2/(1+range*2.1);
  // Air absorption darkens the far end of the street. A source towards
  // the bottom of the screen is behind a north-facing listener.
  const hz=18200/(1+2.6*range+Math.max(0,z)/(d+1)*.65);
  const cutoff=Math.min(hz,walls>=2?510:walls?1250:20000);
  return {pan,cutoff,gain:q.level*direct*(walls>=2?.085:walls?.32:1),walls,distance:d};
}

export function nearBuildings(ctx,p){
  const out=[];
  for(const {b} of ctx.pixel?.statics?.recs||[]){
    if(!b.noCut&&b.maxX>p.x-105&&b.minX<p.x+105&&b.maxZ>p.z-105&&b.minZ<p.z+105)out.push(b);
  }
  return out;
}
