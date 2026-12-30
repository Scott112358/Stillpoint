import { route, tractorRoute, routeLength } from '../rural/routes.js';

const strips=new Map();
// Match each painted strip to the point where the implement passes over
// its centre. Do this once per strip, never scan a path on each frame.
function passedAt(site,x,z){
  const key=x*1000+z;
  if(strips.has(key))return strips.get(key);
  const path=tractorRoute(site);
  let before=routeLength(route('barn',site)),best=Infinity,at=0;
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],dx=b.x-a.x,dz=b.z-a.z;
    const len=Math.hypot(dx,dz);
    const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(len*len||1)));
    const d=Math.hypot(a.x+dx*t-x,a.z+dz*t-z);
    if(d<best){best=d;at=before+t*len;}
    before+=len;
  }
  const f=(at+2.45)/(before+routeLength(route(site,'barn')));
  strips.set(key,f);
  return f;
}

export function rowPhase(rural,site,x,z,phase){
  const v=rural?.s?.transport?.tractor;
  if(v?.mode!=='field'||v.site!==site)return phase;
  const done=(rural.U.now()-v.start)/(v.end-v.start);
  if(done<passedAt(site,x,z))return phase;
  return v.job.endsWith('sow')?1:0;
}
