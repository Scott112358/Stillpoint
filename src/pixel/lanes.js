import { roadInset } from '../core/lanes.js';
import { paths } from '../core/woodland.js';
import { farmPaths, country, structures } from '../core/countryside.js';
import { greenPaths } from '../core/green.js';

// Bake the curved lanes after the rectangular plots, before water and buildings.
// The path centreline doubles as the NPC route. Cut short spurs out to front doors.
export function paintLanes(L, M, put, margin) {
  const stamp = (p, w, mat) => {
    // Store distance to the verge for pixel-resolution bends, including the gate spurs.
    const rad = mat === M.dirt ? w + 1.6 : w;
    for (let z = Math.floor(p.z - rad); z < p.z + rad; z++) for (let x = Math.floor(p.x - rad); x < p.x + rad; x++) {
      const distance = Math.hypot(x + 0.5 - p.x, z + 0.5 - p.z);
      if (distance <= w) put(x, z, mat);
      if (mat === M.dirt) margin(x, z, w - distance);
    }
  };
  for (const r of L.FOOTPATHS) {
    const h = r.axis === 'x';
    for (let s = r.start + 6; s < r.end - 6; s++) for (let t = -11; t < 11; t++) {
      if (h) put(s, r.fixed + t, M.lawn); else put(r.fixed + t, s, M.lawn);
    }
  }
  for (const a of L.INTERSECTIONS) if (!a.degree) stamp(a, 10, M.lawn);
  const stroke=(a,b,w,m)=>{
    const n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)*2));
    for(let i=0;i<=n;i++)stamp({x:a.x+(b.x-a.x)*i/n,z:a.z+(b.z-a.z)*i/n},w,m);
  };
  for(const {id,lane,start,end,shared,site,via=[]} of L.FRONTAGES){
    if(site)continue; // The roof conversion adds its landing when works start.
    if(shared==='bank'){
      // The bank colonnade is a single flagged forecourt. Extending it
      // to the bend also covers the narrow wedge beside the chamber doors.
      const road=L.FRONTAGES.find(t=>t.id===shared).lane;
      for(let z=Math.floor(Math.min(start.z,end.z)-1);z<Math.max(start.z,end.z)+1;z++){
        for(let x=Math.floor(L.centre(road,z+.5)+L.ROAD_W/2);x<end.x+1.2;x++)put(x,z,M.pave);
      }
      continue;
    }
    const points=[start,...via,end];
    for(let i=1;i<points.length;i++){
      if(shared)stroke(points[i-1],points[i],1.02,M.pave);
      else if(id==='gate')stroke(points[i-1],points[i],1.45,M.dirt);
      else stroke(points[i-1],points[i],1.23,lane.walk?M.cobble:M.pave);
    }
  }
  for (const r of L.FOOTPATHS) {
    for (let s = r.start; s <= r.end; s += 0.5) {
      const p = L.point(r, s), width = 2.2 + Math.sin(s * 0.37) * 0.27;
      stamp(p, width, M.dirt);
    }
  }
  // West Lane is already paved to the yards. Draw only the outer links here.
  for(const path of farmPaths)if(path.length===3){
    const p=path[1],shop=country.farmshop;
    const start=p.z===shop.z?{x:shop.x+structures.farmshop[0]/2+2.1,z:p.z}:p;
    stroke(start,path[2],1.5,M.dirt);
  }
  for(const path of greenPaths)for(let i=1;i<path.length;i++)stroke(path[i-1],path[i],1.4,M.dirt);
  stamp(greenPaths[0][0],2.6,M.dirt);
  for(const path of L.MEWS)for(let i=1;i<path.length;i++){
    const p=path[i];
    stroke(path[i-1],p,p.z>104?.96:1.1,M.dirt);
  }
  // Carry the harbour walk past the south end of the basins to the
  // curved promenade pavement, preserving the service road kerb.
  const quay=L.ROADS.find(r=>r.id==='Rx_3_3');
  stroke({x:131.5,z:116},L.point(quay,131.5,-8.5),1.45,M.pave);
  // The same polylines carry walkers and the timber cart. Feather their
  // margins with the lane shader, including the narrower gate approaches.
  for (const [i, path] of paths.entries()) {
    for (let j=1; j<path.length; j++) {
      const a=path[j-1], b=path[j], dx=b.x-a.x, dz=b.z-a.z;
      const steps=Math.ceil(Math.hypot(dx,dz)*2);
      for (let n=0; n<=steps; n++) {
        const t=n/steps, x=a.x+dx*t, z=a.z+dz*t;
        stamp({x,z}, (i<2 ? 1.84 : 1.28)+0.14*Math.sin(x*.64+z*.58), M.dirt);
      }
    }
  }
}

// Preserve the sub-cell position of the kerb. Store signed distances in the
// ground texture at 16 steps/metre. Codes 128 and up are inside the kerb.
export const GUTTER = 0.75;
export function roadField(L, at, size) {
  const depth = new Uint8Array(size), half = L.ROAD_W / 2;
  for (const r of L.ROADS) {
    const reach=Math.ceil(Math.max(half+L.SIDEWALK_W+2,r.radiusA||0,r.radiusB||0));
    for (let s = r.start - reach; s < r.end + reach; s++) {
      const c = L.centre(r, s + 0.5);
      for (let t = Math.floor(c - reach); t < c + reach; t++) {
        const k = r.axis === 'x' ? at(s, t) : at(t, s);
        const d = roadInset(r, s + 0.5, t + 0.5, half);
        depth[k] = Math.max(depth[k], 127 + Math.ceil(16 * d));
      }
    }
  }
  return depth;
}
